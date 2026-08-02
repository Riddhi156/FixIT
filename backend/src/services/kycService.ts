import { createHmac, timingSafeEqual } from "node:crypto";
import { env, hypervergeConfigured } from "../config/env";
import { query, queryOne, withTransaction } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";
import { logger } from "../observability/logger";

// ─── HyperVerge KYC ─────────────────────────────────────────────────────────
//
// Two-step, matching HyperVerge's ID verification product:
//
//   1. POST /kyc/session  — the API asks HyperVerge for a short-lived access
//      token and returns it plus a transactionId. The worker's app hands that
//      token to the HyperVerge SDK, which runs document + liveness capture. The
//      documents never touch our servers.
//   2. POST /webhooks/hyperverge — HyperVerge posts the decision asynchronously.
//      We verify it, record it, and update workers.verification_status.
//
// Until a worker reaches 'verified' they are excluded from matching in SQL
// (see matchingEngine.ts) and cannot go online (PUT /worker/availability).

export interface KycSession {
  transactionId: string;
  /** Short-lived token for the client SDK. Null when unconfigured. */
  accessToken: string | null;
  expiresInSeconds: number | null;
  configured: boolean;
  workflowId: string;
  callbackUrl: string;
}

/**
 * Starts a verification session for a worker.
 *
 * With no credentials the row is still created and a session is returned with
 * accessToken = null, so the endpoint, the DB record and the webhook path can all
 * be exercised without a HyperVerge account.
 */
export async function createKycSession(
  workerId: string,
  documentType: string,
): Promise<KycSession> {
  const worker = await queryOne<{
    id: string;
    name: string;
    verification_status: string;
  }>(`SELECT id, name, verification_status FROM workers WHERE id = $1`, [
    workerId,
  ]);
  if (!worker) throw new ApiError(404, "Worker not found");
  if (worker.verification_status === "verified") {
    throw new ApiError(409, "This worker is already verified");
  }

  // HyperVerge correlates the async callback by transactionId, so we generate
  // one we can recognise.
  const transactionId = `fixit_${workerId}_${Date.now()}`;
  const callbackUrl = `${env.publicUrl}/webhooks/hyperverge`;

  await query(
    `INSERT INTO kyc_verifications
       (worker_id, provider, transaction_id, status, document_type)
     VALUES ($1,'hyperverge',$2,'initiated',$3)`,
    [workerId, transactionId, documentType],
  );

  if (!hypervergeConfigured) {
    logger.warn(
      { evt: "kyc.unconfigured", worker_id: workerId, transaction_id: transactionId },
      "KYC session recorded but no HyperVerge credentials — returning a null access token",
    );
    return {
      transactionId,
      accessToken: null,
      expiresInSeconds: null,
      configured: false,
      workflowId: "default",
      callbackUrl,
    };
  }

  // HyperVerge's login endpoint exchanges appId/appKey for an SDK token.
  const res = await fetch(`${env.hypervergeBaseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      appId: env.hypervergeAppId,
      appKey: env.hypervergeAppKey,
      expiry: 900, // seconds
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    logger.error(
      { status: res.status, detail, worker_id: workerId },
      "HyperVerge session creation failed",
    );
    await query(
      `UPDATE kyc_verifications SET status = 'error', failure_reason = $2, completed_at = now()
       WHERE transaction_id = $1`,
      [transactionId, `Provider returned ${res.status}`],
    );
    throw new ApiError(502, "Could not start identity verification");
  }

  const body = (await res.json()) as {
    result?: { token?: string; expiry?: number };
    token?: string;
  };
  const token = body.result?.token ?? body.token ?? null;

  await query(
    `UPDATE kyc_verifications SET status = 'pending' WHERE transaction_id = $1`,
    [transactionId],
  );

  logger.info(
    { evt: "kyc.session_created", worker_id: workerId, transaction_id: transactionId },
    "KYC session created",
  );

  return {
    transactionId,
    accessToken: token,
    expiresInSeconds: body.result?.expiry ?? 900,
    configured: true,
    workflowId: "default",
    callbackUrl,
  };
}

/**
 * Authenticates a HyperVerge callback.
 *
 * HyperVerge signs callbacks with an HMAC over the raw body when a webhook secret
 * is configured on their side. Some deployments instead use a shared bearer
 * token; both are accepted, and with neither configured the callback is rejected
 * rather than trusted.
 */
export function verifyKycWebhook(
  rawBody: Buffer,
  headers: { signature?: string; authorization?: string },
): { ok: boolean; reason: string } {
  if (!env.hypervergeWebhookSecret) {
    return {
      ok: false,
      reason:
        "HYPERVERGE_WEBHOOK_SECRET is not set, so callbacks cannot be authenticated.",
    };
  }

  if (headers.signature) {
    const expected = createHmac("sha256", env.hypervergeWebhookSecret)
      .update(rawBody)
      .digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(headers.signature, "utf8");
    const ok = a.length === b.length && timingSafeEqual(a, b);
    return { ok, reason: ok ? "signature verified" : "signature mismatch" };
  }

  if (headers.authorization) {
    const provided = headers.authorization.replace(/^Bearer\s+/i, "");
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(env.hypervergeWebhookSecret, "utf8");
    const ok = a.length === b.length && timingSafeEqual(a, b);
    return { ok, reason: ok ? "bearer token verified" : "bearer token mismatch" };
  }

  return { ok: false, reason: "no signature or bearer token on the request" };
}

export interface KycCallbackBody {
  transactionId?: string;
  transaction_id?: string;
  status?: string;
  result?: {
    status?: string;
    summary?: { action?: string };
    details?: unknown;
  };
  [key: string]: unknown;
}

/** Maps HyperVerge's vocabulary onto our three-state verification_status. */
function decisionFrom(body: KycCallbackBody): "approved" | "rejected" | "pending" {
  const raw = (
    body.result?.summary?.action ??
    body.result?.status ??
    body.status ??
    ""
  )
    .toString()
    .toLowerCase();

  if (["approved", "auto_approved", "pass", "success", "yes"].includes(raw)) {
    return "approved";
  }
  if (["rejected", "auto_declined", "declined", "fail", "failure", "no"].includes(raw)) {
    return "rejected";
  }
  return "pending";
}

export interface KycOutcome {
  handled: boolean;
  workerId: string | null;
  decision: "approved" | "rejected" | "pending";
  verificationStatus: string | null;
  detail: string;
}

/** Applies a verified callback: records the result and sets the worker's status. */
export async function applyKycResult(
  body: KycCallbackBody,
): Promise<KycOutcome> {
  const transactionId = body.transactionId ?? body.transaction_id;
  if (!transactionId) {
    return {
      handled: false,
      workerId: null,
      decision: "pending",
      verificationStatus: null,
      detail: "Callback had no transactionId.",
    };
  }

  const decision = decisionFrom(body);

  return withTransaction(async (client) => {
    const record = (
      await client.query<{ id: string; worker_id: string; status: string }>(
        `SELECT id, worker_id, status FROM kyc_verifications
         WHERE transaction_id = $1 FOR UPDATE`,
        [transactionId],
      )
    ).rows[0];

    if (!record) {
      logger.warn({ transaction_id: transactionId }, "KYC callback for unknown transaction");
      return {
        handled: false,
        workerId: null,
        decision,
        verificationStatus: null,
        detail: `No KYC record for transaction ${transactionId}.`,
      };
    }

    // Already decided — a duplicate delivery.
    if (record.status === "approved" || record.status === "rejected") {
      return {
        handled: true,
        workerId: record.worker_id,
        decision,
        verificationStatus: record.status === "approved" ? "verified" : "rejected",
        detail: "Already decided — duplicate callback ignored.",
      };
    }

    await client.query(
      `UPDATE kyc_verifications SET
         status = $2,
         result = $3,
         failure_reason = $4,
         completed_at = CASE WHEN $2 IN ('approved','rejected') THEN now() ELSE completed_at END
       WHERE id = $1`,
      [
        record.id,
        decision,
        JSON.stringify(body),
        decision === "rejected"
          ? (body.result?.summary?.action ?? "Provider rejected the documents")
          : null,
      ],
    );

    let verificationStatus: string | null = null;
    if (decision === "approved") {
      verificationStatus = "verified";
      await client.query(
        `UPDATE workers SET
           verification_status = 'verified',
           verified_at = now(),
           verification_provider = 'hyperverge',
           updated_at = now()
         WHERE id = $1`,
        [record.worker_id],
      );
    } else if (decision === "rejected") {
      verificationStatus = "rejected";
      // Also force them offline: a worker who was somehow online must leave the
      // matching pool the moment verification fails.
      await client.query(
        `UPDATE workers SET
           verification_status = 'rejected',
           available = false,
           verified_at = NULL,
           verification_provider = 'hyperverge',
           updated_at = now()
         WHERE id = $1`,
        [record.worker_id],
      );
    }

    logger.info(
      {
        evt: "kyc.decided",
        worker_id: record.worker_id,
        transaction_id: transactionId,
        decision,
        verification_status: verificationStatus,
      },
      "KYC decision applied",
    );

    return {
      handled: true,
      workerId: record.worker_id,
      decision,
      verificationStatus,
      detail: `Worker verification set to ${verificationStatus ?? "pending"}.`,
    };
  });
}

export async function listKycForWorker(workerId: string) {
  return query(
    `SELECT id, provider, transaction_id, status, document_type,
            failure_reason, initiated_at, completed_at
     FROM kyc_verifications WHERE worker_id = $1
     ORDER BY initiated_at DESC`,
    [workerId],
  );
}

/**
 * Admin override, for the manual-review case where documents were checked out of
 * band. Recorded with provider 'manual' so it is distinguishable from a real
 * HyperVerge pass in an audit.
 */
export async function setVerificationManually(
  workerId: string,
  status: "verified" | "rejected" | "pending",
  note: string,
): Promise<void> {
  await withTransaction(async (client) => {
    const updated = await client.query(
      `UPDATE workers SET
         verification_status = $2,
         verified_at = CASE WHEN $2 = 'verified' THEN now() ELSE NULL END,
         verification_provider = 'manual',
         available = CASE WHEN $2 = 'verified' THEN available ELSE false END,
         updated_at = now()
       WHERE id = $1`,
      [workerId, status],
    );
    if (updated.rowCount === 0) throw new ApiError(404, "Worker not found");

    await client.query(
      `INSERT INTO kyc_verifications
         (worker_id, provider, transaction_id, status, result, completed_at)
       VALUES ($1,'manual',$2,$3,$4, now())`,
      [
        workerId,
        `manual_${workerId}_${Date.now()}`,
        status === "verified" ? "approved" : status === "rejected" ? "rejected" : "pending",
        JSON.stringify({ note, source: "admin_override" }),
      ],
    );
  });

  logger.warn(
    { evt: "kyc.manual_override", worker_id: workerId, status, note },
    "verification status set manually by an admin",
  );
}
