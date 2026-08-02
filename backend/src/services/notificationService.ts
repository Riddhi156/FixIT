import { readFileSync } from "node:fs";
import admin from "firebase-admin";
import { env, firebaseConfigured } from "../config/env";
import { query } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";
import { logger } from "../observability/logger";
import type { NotificationData } from "../queues";

// ─── Firebase Cloud Messaging ───────────────────────────────────────────────
//
// Sending is always a background task (see queues/workers/notificationWorker.ts);
// nothing here is called from a request handler, so a slow or failing FCM never
// delays a user's response.
//
// With no credentials configured, sends are recorded in the notifications table
// and logged as skipped. That keeps the whole pipeline — event, payload, audience
// resolution, delivery record — exercisable without a Firebase project.

let app: admin.app.App | null = null;
let initFailed = false;

function serviceAccount(): admin.ServiceAccount | null {
  try {
    if (env.firebaseServiceAccountJson) {
      return JSON.parse(env.firebaseServiceAccountJson) as admin.ServiceAccount;
    }
    if (env.firebaseServiceAccountPath) {
      return JSON.parse(
        readFileSync(env.firebaseServiceAccountPath, "utf8"),
      ) as admin.ServiceAccount;
    }
  } catch (err) {
    logger.error({ err }, "could not parse Firebase service account credentials");
  }
  return null;
}

function getApp(): admin.app.App | null {
  if (app || initFailed) return app;
  if (!firebaseConfigured) return null;

  const credentials = serviceAccount();
  if (!credentials) {
    initFailed = true;
    return null;
  }

  try {
    app = admin.apps.length
      ? admin.app()
      : admin.initializeApp({
          credential: admin.credential.cert(credentials),
          projectId: env.firebaseProjectId || undefined,
        });
    logger.info("Firebase Admin initialised");
  } catch (err) {
    initFailed = true;
    logger.error({ err }, "Firebase Admin initialisation failed");
  }
  return app;
}

export interface SendResult {
  sent: number;
  failed: number;
  skipped: boolean;
  reason?: string;
}

/**
 * Delivers one notification to every live device of a profile, and records the
 * attempt. Tokens FCM reports as dead are disabled so we stop retrying them.
 */
export async function sendNotification(
  data: NotificationData,
): Promise<SendResult> {
  const tokens = await query<{ id: string; token: string }>(
    `SELECT id, token FROM device_tokens
     WHERE profile_id = $1 AND disabled_at IS NULL`,
    [data.profileId],
  );

  const record = async (result: SendResult, error?: string) => {
    await query(
      `INSERT INTO notifications
         (profile_id, job_id, event, title, body, data, sent_count, failed_count, error)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        data.profileId,
        data.jobId ?? null,
        data.event,
        data.title,
        data.body,
        JSON.stringify(data.data ?? {}),
        result.sent,
        result.failed,
        error ?? null,
      ],
    );
  };

  if (tokens.length === 0) {
    const result = { sent: 0, failed: 0, skipped: true, reason: "no registered devices" };
    await record(result);
    logger.debug(
      { evt: "notify.skipped", profile_id: data.profileId, event: data.event },
      "no devices registered",
    );
    return result;
  }

  const messaging = getApp();
  if (!messaging) {
    const result = {
      sent: 0,
      failed: 0,
      skipped: true,
      reason: "Firebase not configured",
    };
    await record(result, "firebase_not_configured");
    logger.info(
      {
        evt: "notify.skipped",
        profile_id: data.profileId,
        event: data.event,
        devices: tokens.length,
      },
      "notification not sent — Firebase credentials missing (see PRODUCTION_READINESS.md)",
    );
    return result;
  }

  try {
    const response = await admin.messaging(messaging).sendEachForMulticast({
      tokens: tokens.map((t) => t.token),
      notification: { title: data.title, body: data.body },
      // FCM data values must all be strings.
      data: { event: data.event, ...(data.data ?? {}) },
      android: { priority: "high" },
      apns: {
        payload: { aps: { sound: "default", contentAvailable: true } },
      },
    });

    const deadTokenIds: string[] = [];
    response.responses.forEach((r, i) => {
      if (r.success) return;
      const code = r.error?.code;
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token" ||
        code === "messaging/invalid-argument"
      ) {
        deadTokenIds.push(tokens[i].id);
      }
    });

    if (deadTokenIds.length > 0) {
      await query(
        `UPDATE device_tokens SET disabled_at = now() WHERE id = ANY($1::uuid[])`,
        [deadTokenIds],
      );
      logger.info(
        { evt: "notify.tokens_disabled", count: deadTokenIds.length },
        "disabled dead FCM tokens",
      );
    }

    const result = {
      sent: response.successCount,
      failed: response.failureCount,
      skipped: false,
    };
    await record(result);

    logger.info(
      {
        evt: "notify.sent",
        profile_id: data.profileId,
        event: data.event,
        job_id: data.jobId ?? null,
        sent: result.sent,
        failed: result.failed,
      },
      "notification dispatched",
    );
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    await record({ sent: 0, failed: tokens.length, skipped: false }, message);
    // Rethrown so BullMQ retries with backoff.
    throw err;
  }
}

// ─── Device token registration ──────────────────────────────────────────────

export async function registerDeviceToken(input: {
  profileId: string;
  token: string;
  platform: "ios" | "android" | "web";
  deviceName?: string;
}): Promise<{ id: string }> {
  if (input.token.length < 20) {
    throw new ApiError(400, "That does not look like an FCM registration token");
  }

  // A token can migrate between accounts on a shared device, so re-registering
  // reassigns it rather than failing on the unique constraint.
  const rows = await query<{ id: string }>(
    `INSERT INTO device_tokens (profile_id, token, platform, device_name)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (token) DO UPDATE SET
       profile_id   = EXCLUDED.profile_id,
       platform     = EXCLUDED.platform,
       device_name  = COALESCE(EXCLUDED.device_name, device_tokens.device_name),
       disabled_at  = NULL,
       last_seen_at = now()
     RETURNING id`,
    [input.profileId, input.token, input.platform, input.deviceName ?? null],
  );
  return rows[0];
}

export async function unregisterDeviceToken(
  profileId: string,
  token: string,
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `DELETE FROM device_tokens WHERE profile_id = $1 AND token = $2 RETURNING id`,
    [profileId, token],
  );
  return rows.length > 0;
}

export async function listDevices(profileId: string) {
  return query(
    `SELECT id, platform, device_name, disabled_at, last_seen_at, created_at
     FROM device_tokens WHERE profile_id = $1 ORDER BY created_at DESC`,
    [profileId],
  );
}

export async function listNotifications(profileId: string, limit = 50) {
  return query(
    `SELECT id, job_id, event, title, body, data, sent_count, failed_count, created_at
     FROM notifications WHERE profile_id = $1
     ORDER BY created_at DESC LIMIT $2`,
    [profileId, limit],
  );
}
