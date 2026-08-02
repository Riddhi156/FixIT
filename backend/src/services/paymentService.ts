import { createHmac, timingSafeEqual } from "node:crypto";
import { env, razorpayConfigured } from "../config/env";
import { query, queryOne, withTransaction } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";
import { logger } from "../observability/logger";
import { enqueueEscrowRelease, enqueueNotification } from "../queues";

// ─── Razorpay ───────────────────────────────────────────────────────────────
//
// Two rules the old implementation broke:
//
//   1. Payment status is set by Razorpay, never by the client. The browser used
//      to POST /payments/verify and we marked the payment paid. That endpoint is
//      gone; only the signed webhook writes status.
//   2. Amounts come from the server's own record of the job, never from the
//      request. The old code took payment_amount out of the request body.
//
// Money is handled in paise (integers) end to end. Rupee decimals are a display
// concern; arithmetic on NUMERIC-as-float invites rounding drift.

const RAZORPAY_API = "https://api.razorpay.com/v1";

export interface PaymentRow {
  id: string;
  job_id: string | null;
  booking_id: string | null;
  amount: string;
  amount_paise: string | null;
  currency: string;
  status:
    | "created"
    | "authorized"
    | "captured"
    | "paid"
    | "failed"
    | "refunded"
    | "released";
  payment_method: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  captured_at: string | null;
  failure_reason: string | null;
  created_at: string;
}

function authHeader(): string {
  return `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64")}`;
}

export interface OrderResult {
  payment_id: string;
  order_id: string;
  amount_paise: number;
  currency: "INR";
  /** Publishable key — safe to hand to the checkout widget. */
  key_id: string;
}

/**
 * Creates a Razorpay order for a job, on booking confirmation.
 *
 * The amount is `estimated_max` — the ceiling the customer agreed to. That is
 * what gets authorised and held in escrow; the Price-Lock check later compares
 * the worker's final amount against it.
 */
export async function createOrderForJob(
  jobId: string,
  clientProfileId: string,
): Promise<OrderResult> {
  if (!razorpayConfigured) {
    throw new ApiError(
      503,
      "Payments are not configured on this server. Set RAZORPAY_KEY_ID and " +
        "RAZORPAY_KEY_SECRET. See PRODUCTION_READINESS.md.",
    );
  }

  const job = await queryOne<{
    id: string;
    client_id: string;
    status: string;
    estimated_max: string | null;
  }>(`SELECT id, client_id, status, estimated_max FROM jobs WHERE id = $1`, [
    jobId,
  ]);
  if (!job) throw new ApiError(404, "Job not found");
  if (job.client_id !== clientProfileId) throw new ApiError(403, "Not your job");
  if (job.estimated_max === null) {
    throw new ApiError(
      409,
      "This job has no agreed price ceiling (estimated_max), so no amount can be authorised.",
    );
  }
  if (job.status === "cancelled" || job.status === "expired") {
    throw new ApiError(409, `Cannot take payment for a ${job.status} job.`);
  }

  // Reuse an open order rather than creating a duplicate on a retry.
  const existing = await queryOne<PaymentRow>(
    `SELECT * FROM payments
     WHERE job_id = $1 AND status IN ('created','authorized')
     ORDER BY created_at DESC LIMIT 1`,
    [jobId],
  );
  if (existing?.razorpay_order_id && existing.amount_paise) {
    return {
      payment_id: existing.id,
      order_id: existing.razorpay_order_id,
      amount_paise: Number(existing.amount_paise),
      currency: "INR",
      key_id: env.razorpayKeyId,
    };
  }

  const settled = await queryOne(
    `SELECT 1 FROM payments WHERE job_id = $1 AND status IN ('captured','paid','released')`,
    [jobId],
  );
  if (settled) throw new ApiError(409, "This job is already paid");

  const amountPaise = Math.round(Number(job.estimated_max) * 100);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new ApiError(409, "Job amount is invalid");
  }

  const res = await fetch(`${RAZORPAY_API}/orders`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: `job_${jobId}`,
      // Echoed back on every webhook for this order, which is how the handler
      // finds the job without trusting anything the client says.
      notes: { job_id: jobId, client_id: clientProfileId },
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    logger.error(
      { status: res.status, detail, job_id: jobId },
      "Razorpay order creation failed",
    );
    throw new ApiError(502, "Could not create a payment order with Razorpay");
  }

  const order = (await res.json()) as { id: string; amount: number };

  const rows = await query<PaymentRow>(
    `INSERT INTO payments
       (job_id, amount, amount_paise, currency, status, razorpay_order_id)
     VALUES ($1,$2,$3,'INR','created',$4)
     RETURNING *`,
    [jobId, amountPaise / 100, amountPaise, order.id],
  );

  logger.info(
    {
      evt: "payment.order_created",
      job_id: jobId,
      order_id: order.id,
      amount_paise: amountPaise,
    },
    "Razorpay order created",
  );

  return {
    payment_id: rows[0].id,
    order_id: order.id,
    amount_paise: amountPaise,
    currency: "INR",
    key_id: env.razorpayKeyId,
  };
}

// ─── Webhook signature verification ─────────────────────────────────────────

/**
 * Verifies X-Razorpay-Signature: HMAC-SHA256 of the raw request body, keyed with
 * the webhook secret, compared in constant time.
 *
 * Must be handed the exact bytes Razorpay sent — a re-serialised JSON object
 * will not match, which is why the webhook route uses express.raw().
 */
export function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string | undefined,
): boolean {
  if (!signature || !env.razorpayWebhookSecret) return false;

  const expected = createHmac("sha256", env.razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  // timingSafeEqual throws on a length mismatch, so check length first.
  return a.length === b.length && timingSafeEqual(a, b);
}

interface RazorpayEntity {
  id: string;
  order_id?: string;
  amount?: number;
  method?: string;
  error_description?: string;
  error_reason?: string;
  notes?: Record<string, string>;
}

export interface RazorpayWebhookBody {
  event: string;
  payload: {
    payment?: { entity: RazorpayEntity };
    order?: { entity: RazorpayEntity };
    refund?: { entity: RazorpayEntity };
  };
}

export interface WebhookOutcome {
  handled: boolean;
  event: string;
  jobId: string | null;
  newStatus: string | null;
  detail: string;
}

/**
 * Applies a verified webhook.
 *
 * Idempotency: the caller records the event in webhook_events with a unique
 * (provider, event_id) first, so Razorpay's retries can't release escrow twice.
 */
export async function applyRazorpayEvent(
  body: RazorpayWebhookBody,
): Promise<WebhookOutcome> {
  const payment = body.payload.payment?.entity;
  const refund = body.payload.refund?.entity;
  const order = body.payload.order?.entity;

  switch (body.event) {
    case "payment.captured":
    case "order.paid": {
      const entity = payment ?? order;
      if (entity) return await markCaptured(entity);
      break;
    }

    case "payment.authorized": {
      if (payment) return await updateByOrder(payment, "authorized", null);
      break;
    }

    case "payment.failed": {
      if (payment) {
        return await updateByOrder(
          payment,
          "failed",
          payment.error_description ?? payment.error_reason ?? "Payment failed",
        );
      }
      break;
    }

    case "refund.processed":
    case "refund.created": {
      if (refund) return await markRefunded(refund);
      break;
    }
  }

  return {
    handled: false,
    event: body.event,
    jobId: null,
    newStatus: null,
    detail: `Event "${body.event}" is not one this API acts on.`,
  };
}

/** Captured funds → escrow held; the release clock starts on completion. */
async function markCaptured(entity: RazorpayEntity): Promise<WebhookOutcome> {
  const orderId = entity.order_id ?? entity.id;

  const result = await withTransaction(async (client) => {
    const row = (
      await client.query<PaymentRow & { job_status: string | null }>(
        `SELECT p.*, j.status AS job_status
         FROM payments p LEFT JOIN jobs j ON j.id = p.job_id
         WHERE p.razorpay_order_id = $1
         FOR UPDATE OF p`,
        [orderId],
      )
    ).rows[0];

    if (!row) {
      logger.warn({ order_id: orderId }, "webhook for an unknown order");
      return null;
    }

    // Already settled — a duplicate delivery.
    if (row.status === "captured" || row.status === "released") {
      return { row, alreadyDone: true };
    }

    await client.query(
      `UPDATE payments SET
         status = 'captured',
         razorpay_payment_id = COALESCE($2, razorpay_payment_id),
         payment_method = COALESCE($3, payment_method),
         captured_at = now()
       WHERE id = $1`,
      [row.id, entity.id, entity.method ?? null],
    );

    if (row.job_id) {
      // Funds are held, not paid out. Release happens on client confirmation or
      // after ESCROW_HOLD_HOURS from completion, whichever comes first.
      await client.query(
        `UPDATE jobs SET escrow_state = 'held', updated_at = now() WHERE id = $1`,
        [row.job_id],
      );
    }

    return { row, alreadyDone: false };
  });

  if (!result) {
    return {
      handled: false,
      event: "payment.captured",
      jobId: null,
      newStatus: null,
      detail: `No payment matches Razorpay order ${orderId}.`,
    };
  }

  if (result.alreadyDone) {
    return {
      handled: true,
      event: "payment.captured",
      jobId: result.row.job_id,
      newStatus: result.row.status,
      detail: "Already settled — duplicate delivery ignored.",
    };
  }

  logger.info(
    {
      evt: "payment.captured",
      job_id: result.row.job_id,
      order_id: orderId,
      payment_id: entity.id,
    },
    "payment captured, escrow held",
  );

  // If the job was already completed before the money landed, start the hold
  // clock now.
  if (result.row.job_id && result.row.job_status === "completed") {
    await scheduleEscrowRelease(result.row.job_id);
  }

  return {
    handled: true,
    event: "payment.captured",
    jobId: result.row.job_id,
    newStatus: "captured",
    detail: "Payment captured; funds held in escrow.",
  };
}

async function updateByOrder(
  entity: RazorpayEntity,
  status: "authorized" | "failed",
  failureReason: string | null,
): Promise<WebhookOutcome> {
  const orderId = entity.order_id ?? entity.id;
  const rows = await query<PaymentRow>(
    `UPDATE payments SET
       status = $2,
       razorpay_payment_id = COALESCE($3, razorpay_payment_id),
       payment_method = COALESCE($4, payment_method),
       failure_reason = $5
     WHERE razorpay_order_id = $1
       -- Never walk backwards from a settled state.
       AND status NOT IN ('captured','released','refunded')
     RETURNING *`,
    [orderId, status, entity.id, entity.method ?? null, failureReason],
  );

  if (rows.length === 0) {
    return {
      handled: false,
      event: `payment.${status}`,
      jobId: null,
      newStatus: null,
      detail: `No updatable payment for order ${orderId}.`,
    };
  }

  logger.info(
    { evt: `payment.${status}`, job_id: rows[0].job_id, order_id: orderId },
    `payment ${status}`,
  );

  return {
    handled: true,
    event: `payment.${status}`,
    jobId: rows[0].job_id,
    newStatus: status,
    detail: failureReason ?? `Payment ${status}.`,
  };
}

async function markRefunded(entity: RazorpayEntity): Promise<WebhookOutcome> {
  const rows = await query<PaymentRow>(
    `UPDATE payments SET status = 'refunded'
     WHERE razorpay_payment_id = $1
     RETURNING *`,
    [entity.id],
  );
  if (rows.length === 0) {
    return {
      handled: false,
      event: "refund.processed",
      jobId: null,
      newStatus: null,
      detail: `No payment matches ${entity.id}.`,
    };
  }

  if (rows[0].job_id) {
    await query(
      `UPDATE jobs SET escrow_state = 'refunded', updated_at = now() WHERE id = $1`,
      [rows[0].job_id],
    );
  }

  logger.info(
    { evt: "payment.refunded", job_id: rows[0].job_id, payment_id: entity.id },
    "payment refunded",
  );

  return {
    handled: true,
    event: "refund.processed",
    jobId: rows[0].job_id,
    newStatus: "refunded",
    detail: "Refund recorded; escrow marked refunded.",
  };
}

/** Schedules the auto-release task ESCROW_HOLD_HOURS from now. */
export async function scheduleEscrowRelease(jobId: string): Promise<void> {
  const releaseAt = new Date(Date.now() + env.escrowHoldHours * 3_600_000);
  await query(
    `UPDATE jobs SET escrow_release_at = $2, updated_at = now()
     WHERE id = $1 AND escrow_state = 'held'`,
    [jobId, releaseAt],
  );
  await enqueueEscrowRelease(
    { jobId, trigger: "auto_hold_elapsed" },
    env.escrowHoldHours * 3_600_000,
  );
  logger.info(
    {
      evt: "escrow.scheduled",
      job_id: jobId,
      release_at: releaseAt.toISOString(),
    },
    "escrow auto-release scheduled",
  );
}

export async function getPaymentForJob(
  jobId: string,
): Promise<PaymentRow | null> {
  return queryOne<PaymentRow>(
    `SELECT * FROM payments WHERE job_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [jobId],
  );
}

/** Notify helper shared with the escrow service. */
export async function notifyPaymentReleased(
  jobId: string,
  workerProfileId: string | null,
  amount: number,
): Promise<void> {
  if (!workerProfileId) return;
  await enqueueNotification({
    profileId: workerProfileId,
    event: "payment_released",
    jobId,
    title: "Payment released",
    body: `Rs ${amount.toFixed(2)} has been released to you.`,
    data: { job_id: jobId, kind: "payment_released" },
  }).catch(() => {});
}

/** Legacy booking-based order creation, for the /bookings quote flow. */
export async function createOrder(
  bookingId: string,
  userId: string,
): Promise<{
  payment_id: string;
  order_id: string;
  amount_paise: number;
  key_id: string;
}> {
  if (!razorpayConfigured) {
    throw new ApiError(503, "Payments are not configured on this server.");
  }

  const row = await queryOne<{ id: string; total_price: string }>(
    `SELECT bk.id, b.total_price
     FROM bookings bk JOIN bids b ON b.id = bk.bid_id
     WHERE bk.id = $1 AND bk.user_id = $2`,
    [bookingId, userId],
  );
  if (!row) throw new ApiError(404, "Booking not found");

  const amountPaise = Math.round(Number(row.total_price) * 100);
  const res = await fetch(`${RAZORPAY_API}/orders`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: `booking_${bookingId}`,
      notes: { booking_id: bookingId },
    }),
  });
  if (!res.ok) {
    throw new ApiError(502, "Could not create a payment order with Razorpay");
  }
  const order = (await res.json()) as { id: string };

  const inserted = await query<PaymentRow>(
    `INSERT INTO payments (booking_id, amount, amount_paise, currency, status, razorpay_order_id)
     VALUES ($1,$2,$3,'INR','created',$4) RETURNING *`,
    [bookingId, amountPaise / 100, amountPaise, order.id],
  );

  return {
    payment_id: inserted[0].id,
    order_id: order.id,
    amount_paise: amountPaise,
    key_id: env.razorpayKeyId,
  };
}
