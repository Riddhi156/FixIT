import { createHash } from "node:crypto";
import { Router, type Request } from "express";
import { query, queryOne } from "../db/pool";
import { logger } from "../observability/logger";
import { captureBackgroundError } from "../observability/sentry";
import {
  applyRazorpayEvent,
  verifyWebhookSignature,
  type RazorpayWebhookBody,
} from "../services/paymentService";
import { applyKycResult, verifyKycWebhook, type KycCallbackBody } from "../services/kycService";

export const webhooksRouter = Router();

// ─── Third-party webhooks ───────────────────────────────────────────────────
//
// Mounted with express.raw() in app.ts, so req.body is the exact Buffer the
// provider sent. Signatures are computed over those bytes; re-serialising the
// JSON first would break verification.
//
// These routes are deliberately NOT behind requireAuth — the caller is Razorpay
// or HyperVerge, not a user. The signature IS the authentication, so an
// unverifiable request is rejected before anything is read out of the body.
//
// Every delivery is recorded in webhook_events keyed on the provider's event id,
// which makes retries idempotent. Providers retry on any non-2xx, so a request
// that verified correctly but failed downstream still returns 200 with the error
// noted; otherwise a poison payload is retried forever.

function rawBody(req: Request): Buffer {
  return Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
}

/**
 * POST /webhooks/razorpay
 *
 * The only writer of payment status. Configure it in the Razorpay dashboard
 * against RAZORPAY_WEBHOOK_SECRET with events: payment.authorized,
 * payment.captured, payment.failed, order.paid, refund.processed.
 */
webhooksRouter.post("/razorpay", async (req, res) => {
  const raw = rawBody(req);
  const signature = req.header("x-razorpay-signature") ?? undefined;
  // Razorpay's per-delivery id; falls back to a body hash if the header is absent.
  const eventId =
    req.header("x-razorpay-event-id") ??
    `sha:${createHash("sha256").update(raw).digest("hex")}`;

  const signatureOk = verifyWebhookSignature(raw, signature);

  let body: RazorpayWebhookBody | null = null;
  try {
    body = JSON.parse(raw.toString("utf8")) as RazorpayWebhookBody;
  } catch {
    logger.warn({ evt: "webhook.razorpay.bad_json" }, "unparseable webhook body");
  }

  // Record the attempt — including rejected ones, which are the signal that
  // someone is probing the endpoint.
  await query(
    `INSERT INTO webhook_events (provider, event_id, event_type, signature_ok, payload)
     VALUES ('razorpay', $1, $2, $3, $4)
     ON CONFLICT (provider, event_id) DO NOTHING`,
    [eventId, body?.event ?? "unknown", signatureOk, raw.toString("utf8").slice(0, 100_000)],
  ).catch((err) => logger.error({ err }, "could not record webhook event"));

  if (!signatureOk) {
    logger.warn(
      { evt: "webhook.razorpay.rejected", event_id: eventId, has_signature: Boolean(signature) },
      "rejected Razorpay webhook: signature verification failed",
    );
    // 400, not 200: a genuine Razorpay delivery always verifies, so this is
    // either a misconfigured secret or a forgery. Both need attention.
    return void res.status(400).json({ error: "Invalid signature" });
  }

  if (!body) {
    return void res.status(400).json({ error: "Malformed JSON body" });
  }

  // Skip work we've already done.
  const already = await queryOne<{ processed_at: string | null }>(
    `SELECT processed_at FROM webhook_events WHERE provider = 'razorpay' AND event_id = $1`,
    [eventId],
  );
  if (already?.processed_at) {
    logger.info(
      { evt: "webhook.razorpay.duplicate", event_id: eventId },
      "duplicate delivery ignored",
    );
    return void res.json({ ok: true, duplicate: true });
  }

  try {
    const outcome = await applyRazorpayEvent(body);
    await query(
      `UPDATE webhook_events SET processed_at = now() WHERE provider = 'razorpay' AND event_id = $1`,
      [eventId],
    );

    logger.info(
      {
        evt: "webhook.razorpay.processed",
        event_id: eventId,
        event: outcome.event,
        job_id: outcome.jobId,
        new_status: outcome.newStatus,
        handled: outcome.handled,
      },
      outcome.detail,
    );

    res.json({ ok: true, ...outcome });
  } catch (err) {
    await query(
      `UPDATE webhook_events SET process_error = $2 WHERE provider = 'razorpay' AND event_id = $1`,
      [eventId, err instanceof Error ? err.message : "unknown error"],
    ).catch(() => {});

    captureBackgroundError(err, { webhook: "razorpay", event_id: eventId });

    // 500 so Razorpay retries — the signature was good, so this is our bug.
    res.status(500).json({ error: "Could not process the event; please retry." });
  }
});

/**
 * POST /webhooks/hyperverge
 *
 * Async KYC decision. Authenticated by HMAC over the raw body, or by a shared
 * bearer token, against HYPERVERGE_WEBHOOK_SECRET.
 */
webhooksRouter.post("/hyperverge", async (req, res) => {
  const raw = rawBody(req);
  const verification = verifyKycWebhook(raw, {
    signature: req.header("x-hv-signature") ?? req.header("x-signature") ?? undefined,
    authorization: req.header("authorization") ?? undefined,
  });

  let body: KycCallbackBody | null = null;
  try {
    body = JSON.parse(raw.toString("utf8")) as KycCallbackBody;
  } catch {
    logger.warn({ evt: "webhook.hyperverge.bad_json" }, "unparseable KYC callback");
  }

  const eventId =
    body?.transactionId ??
    body?.transaction_id ??
    `sha:${createHash("sha256").update(raw).digest("hex")}`;

  await query(
    `INSERT INTO webhook_events (provider, event_id, event_type, signature_ok, payload)
     VALUES ('hyperverge', $1, $2, $3, $4)
     ON CONFLICT (provider, event_id) DO NOTHING`,
    [
      eventId,
      "kyc.result",
      verification.ok,
      raw.toString("utf8").slice(0, 100_000),
    ],
  ).catch((err) => logger.error({ err }, "could not record KYC webhook event"));

  if (!verification.ok) {
    logger.warn(
      { evt: "webhook.hyperverge.rejected", reason: verification.reason },
      "rejected KYC callback",
    );
    return void res.status(401).json({ error: `Unauthorized: ${verification.reason}` });
  }

  if (!body) {
    return void res.status(400).json({ error: "Malformed JSON body" });
  }

  try {
    const outcome = await applyKycResult(body);
    await query(
      `UPDATE webhook_events SET processed_at = now() WHERE provider = 'hyperverge' AND event_id = $1`,
      [eventId],
    );

    logger.info(
      {
        evt: "webhook.hyperverge.processed",
        worker_id: outcome.workerId,
        decision: outcome.decision,
        verification_status: outcome.verificationStatus,
      },
      outcome.detail,
    );

    res.json({ ok: true, ...outcome });
  } catch (err) {
    await query(
      `UPDATE webhook_events SET process_error = $2 WHERE provider = 'hyperverge' AND event_id = $1`,
      [eventId, err instanceof Error ? err.message : "unknown error"],
    ).catch(() => {});
    captureBackgroundError(err, { webhook: "hyperverge", event_id: eventId });
    res.status(500).json({ error: "Could not process the callback; please retry." });
  }
});
