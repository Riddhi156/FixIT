import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app";
import { pool, query } from "../src/db/pool";
import { clearIdentityCache } from "../src/services/identityService";
import { mintAccessToken } from "../src/testing/tokens";
import type { AppRole } from "../src/auth/supabaseAuth";

let app: Express | null = null;

export function testApp(): Express {
  app ??= createApp();
  return app;
}

/** Wipes every mutable table between test files. */
export async function resetDatabase(): Promise<void> {
  await query(`
    TRUNCATE
      worker_locations, job_dispatches, job_status_events, payouts, disputes,
      webhook_events, notifications, device_tokens, kyc_verifications,
      worker_fairness, payments, reviews, bookings, bids, jobs, diagnoses,
      iot_telemetry, appliances, properties, addresses, workers, users, profiles
    RESTART IDENTITY CASCADE
  `);
  clearIdentityCache();
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}

export interface TestActor {
  authId: string;
  token: string;
  auth: string;
  role: AppRole;
  email: string;
  /** users.id or workers.id, filled in once the account is provisioned. */
  domainId: string | null;
}

/**
 * Creates an account by minting a token and hitting GET /auth/me, which is the
 * real provisioning path — no direct row inserts, so the tests exercise the same
 * code a live signup does.
 */
export async function createActor(
  role: AppRole,
  overrides: { email?: string; fullName?: string } = {},
): Promise<TestActor> {
  const minted = await mintAccessToken({ role, ...overrides });
  const auth = `Bearer ${minted.token}`;

  const res = await request(testApp()).get("/auth/me").set("Authorization", auth);
  if (res.status !== 200) {
    throw new Error(`Provisioning a ${role} failed: ${res.status} ${res.text}`);
  }

  return {
    authId: minted.authId,
    token: minted.token,
    auth,
    role,
    email: minted.email,
    domainId: res.body.user_id ?? res.body.worker_id ?? null,
  };
}

export interface TestWorker extends TestActor {
  workerId: string;
}

/**
 * Creates a worker, completes onboarding, marks them verified (as the KYC webhook
 * would) and brings them online — the state required to be matchable.
 */
export async function createVerifiedWorker(options: {
  category: string;
  latitude?: number;
  longitude?: number;
  tier?: "skilled" | "unskilled";
  experienceYears?: number;
  rating?: number;
  ratingCount?: number;
  fullName?: string;
}): Promise<TestWorker> {
  const actor = await createActor("worker", { fullName: options.fullName });

  const onboard = await request(testApp())
    .post("/worker/onboard")
    .set("Authorization", actor.auth)
    .send({
      category: options.category,
      tier: options.tier ?? "skilled",
      experience_years: options.experienceYears ?? 5,
      latitude: options.latitude,
      longitude: options.longitude,
    });
  if (onboard.status !== 201) {
    throw new Error(`Worker onboarding failed: ${onboard.status} ${onboard.text}`);
  }
  const workerId: string = onboard.body.worker.id;

  // Verification is what the HyperVerge webhook grants; set it directly here so
  // matching tests don't each have to replay a KYC callback.
  await query(
    `UPDATE workers SET
       verification_status = 'verified',
       verified_at = now(),
       verification_provider = 'test',
       rating = $2,
       rating_count = $3
     WHERE id = $1`,
    [workerId, options.rating ?? 4.5, options.ratingCount ?? 10],
  );

  const online = await request(testApp())
    .put("/worker/availability")
    .set("Authorization", actor.auth)
    .send({
      available: true,
      latitude: options.latitude,
      longitude: options.longitude,
    });
  if (online.status !== 200) {
    throw new Error(`Going online failed: ${online.status} ${online.text}`);
  }

  return { ...actor, workerId, domainId: workerId };
}

/** Promotes an existing profile to admin (an operator action in Supabase). */
export async function makeAdmin(authId: string): Promise<void> {
  await query(`UPDATE profiles SET role = 'admin' WHERE id = $1`, [authId]);
  clearIdentityCache();
}

/** Polls until `check` returns a truthy value, or throws after `timeoutMs`. */
export async function waitFor<T>(
  check: () => Promise<T | null | undefined | false>,
  options: { timeoutMs?: number; intervalMs?: number; label?: string } = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const intervalMs = options.intervalMs ?? 150;
  const deadline = Date.now() + timeoutMs;

  let last: unknown = null;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result as T;
    last = result;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for ${options.label ?? "condition"} (last: ${JSON.stringify(last)})`,
  );
}

export async function jobStatus(jobId: string): Promise<string | null> {
  const rows = await query<{ status: string }>(
    `SELECT status FROM jobs WHERE id = $1`,
    [jobId],
  );
  return rows[0]?.status ?? null;
}

export { request };
