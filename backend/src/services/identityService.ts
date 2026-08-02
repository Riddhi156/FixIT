import { query, queryOne, withTransaction } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";
import { roleFromClaims, type AppRole, type SupabaseClaims } from "../auth/supabaseAuth";

// ─── Token → application identity ───────────────────────────────────────────
//
// A verified Supabase token gives us an auth uid and (sometimes) a role claim.
// Everything else the API needs — which role this account actually has, and
// which domain row (users / workers) it owns — is resolved here, once per
// request, and attached to req.auth. Route handlers never see a raw id from a
// request body again.

export interface Identity {
  /** Supabase auth.users.id — the JWT `sub`. */
  authId: string;
  role: AppRole;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  /** Set when role === 'client'. */
  userId: string | null;
  /** Set when role === 'worker' AND worker onboarding is complete. */
  workerId: string | null;
}

export interface ProfileRow {
  id: string;
  role: AppRole;
  email: string | null;
  phone: string | null;
  full_name: string | null;
  created_at: string;
  updated_at: string;
}

// Short-lived cache so a burst of requests from one user doesn't become a
// burst of identity lookups. Role changes take effect within TTL_MS, and
// anything that mutates a profile calls invalidateIdentity() directly.
const TTL_MS = 15_000;
const cache = new Map<string, { identity: Identity; expires: number }>();

export function invalidateIdentity(authId: string): void {
  cache.delete(authId);
}

export function clearIdentityCache(): void {
  cache.clear();
}

/**
 * Supabase sends `"phone": ""` (not absent) for an email-only signup. Storing
 * that empty string collides on the UNIQUE index over users.phone / workers.phone
 * as soon as a second email-only account is created, so blanks become NULL —
 * Postgres treats NULLs as distinct under a unique constraint.
 */
function blankToNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function displayNameFromClaims(claims: SupabaseClaims): string | null {
  const meta = claims.user_metadata as Record<string, unknown> | undefined;
  for (const key of ["full_name", "name", "display_name"]) {
    const value = meta?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  if (typeof claims.email === "string" && claims.email.includes("@")) {
    return claims.email.split("@")[0];
  }
  return null;
}

/**
 * Finds (or provisions) the profile + domain row for a verified token.
 *
 * First sight of an auth uid creates the profile. The role comes from the
 * token's app_metadata when present (service-role-written, so trustworthy),
 * otherwise defaults to 'client' — self-promotion to worker is impossible
 * because user_metadata is never consulted.
 */
export async function resolveIdentity(
  claims: SupabaseClaims,
): Promise<Identity> {
  const authId = claims.sub;
  const cached = cache.get(authId);
  if (cached && cached.expires > Date.now()) return cached.identity;

  const email = blankToNull(claims.email);
  const phone = blankToNull(claims.phone);
  const claimedRole = roleFromClaims(claims);

  const identity = await withTransaction(async (client) => {
    let profile = (
      await client.query<ProfileRow>(
        `SELECT * FROM profiles WHERE id = $1`,
        [authId],
      )
    ).rows[0];

    if (!profile) {
      profile = (
        await client.query<ProfileRow>(
          `INSERT INTO profiles (id, role, email, phone, full_name)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (id) DO UPDATE SET email = COALESCE(EXCLUDED.email, profiles.email)
           RETURNING *`,
          [
            authId,
            claimedRole ?? "client",
            email,
            phone,
            displayNameFromClaims(claims),
          ],
        )
      ).rows[0];
    } else if (claimedRole && claimedRole !== profile.role && (profile.role !== "admin" || claimedRole === "admin")) {
      // The token's app_metadata is authoritative when it disagrees with our
      // copy — unless an operator has elevated the DB profile to admin.
      profile = (
        await client.query<ProfileRow>(
          `UPDATE profiles SET role = $2 WHERE id = $1 RETURNING *`,
          [authId, claimedRole],
        )
      ).rows[0];
    }

    let userId: string | null = null;
    let workerId: string | null = null;

    if (profile.role === "client") {
      const existing = (
        await client.query<{ id: string }>(
          `SELECT id FROM users WHERE auth_id = $1`,
          [authId],
        )
      ).rows[0];
      userId =
        existing?.id ??
        (
          await client.query<{ id: string }>(
            `INSERT INTO users (auth_id, name, phone)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [authId, profile.full_name ?? "FixIt Customer", phone],
          )
        ).rows[0].id;
    } else if (profile.role === "worker") {
      // Workers are NOT auto-provisioned: a worker row needs a trade category
      // and location, which only the worker can supply. Until they call
      // POST /worker/onboard, workerId stays null and worker-only routes
      // return a 409 telling them to finish onboarding.
      workerId =
        (
          await client.query<{ id: string }>(
            `SELECT id FROM workers WHERE auth_id = $1`,
            [authId],
          )
        ).rows[0]?.id ?? null;
    }

    return {
      authId,
      role: profile.role,
      email: profile.email,
      phone: profile.phone,
      fullName: profile.full_name,
      userId,
      workerId,
    } satisfies Identity;
  });

  cache.set(authId, { identity, expires: Date.now() + TTL_MS });
  return identity;
}

/** The client's users.id, or a 409 if the caller isn't a provisioned client. */
export function requireUserId(identity: Identity): string {
  if (!identity.userId) {
    throw new ApiError(409, "This account has no customer profile");
  }
  return identity.userId;
}

/** The worker's workers.id, or a 409 pointing at onboarding. */
export function requireWorkerId(identity: Identity): string {
  if (!identity.workerId) {
    throw new ApiError(
      409,
      "Worker onboarding is incomplete — POST /worker/onboard with your trade category first",
    );
  }
  return identity.workerId;
}

/**
 * Completes worker onboarding for a token whose profile role is already
 * 'worker'. Idempotent: calling it again updates the existing worker row.
 */
export async function onboardWorker(
  identity: Identity,
  input: {
    name?: string;
    phone?: string;
    category: string;
    tier: "skilled" | "unskilled";
    experienceYears: number;
    latitude?: number;
    longitude?: number;
  },
): Promise<{ id: string }> {
  if (identity.role !== "worker") {
    throw new ApiError(
      403,
      "This account is not a worker account. A Supabase admin must set app_metadata.role = 'worker'.",
    );
  }

  const rows = await query<{ id: string }>(
    `INSERT INTO workers
       (auth_id, name, phone, category, tier, experience_years,
        latitude, longitude, verification_status, available)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',false)
     ON CONFLICT (auth_id) WHERE auth_id IS NOT NULL DO UPDATE SET
       name             = COALESCE(EXCLUDED.name, workers.name),
       phone            = COALESCE(EXCLUDED.phone, workers.phone),
       category         = EXCLUDED.category,
       tier             = EXCLUDED.tier,
       experience_years = EXCLUDED.experience_years,
       latitude         = COALESCE(EXCLUDED.latitude, workers.latitude),
       longitude        = COALESCE(EXCLUDED.longitude, workers.longitude),
       updated_at       = now()
     RETURNING id`,
    [
      identity.authId,
      input.name ?? identity.fullName ?? "FixIt Professional",
      input.phone ?? identity.phone,
      input.category,
      input.tier,
      input.experienceYears,
      input.latitude ?? null,
      input.longitude ?? null,
    ],
  );

  invalidateIdentity(identity.authId);
  return rows[0];
}

export async function getProfile(authId: string): Promise<ProfileRow | null> {
  return queryOne<ProfileRow>(`SELECT * FROM profiles WHERE id = $1`, [authId]);
}

/**
 * Best-effort write of the app role into the Supabase user's app_metadata so
 * subsequent tokens carry it as a claim and don't need a profiles lookup.
 * Requires the service-role key; silently skipped when it isn't configured.
 */
export async function syncRoleToSupabase(
  authId: string,
  role: AppRole,
): Promise<boolean> {
  const { env } = await import("../config/env");
  if (!env.supabaseServiceRoleKey || !env.supabaseUrl) return false;

  try {
    const res = await fetch(`${env.supabaseUrl}/auth/v1/admin/users/${authId}`, {
      method: "PUT",
      headers: {
        apikey: env.supabaseServiceRoleKey,
        Authorization: `Bearer ${env.supabaseServiceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ app_metadata: { role } }),
    });
    if (!res.ok) {
      console.warn(
        `[auth] could not sync role to Supabase app_metadata (${res.status})`,
      );
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[auth] role sync to Supabase failed:", err);
    return false;
  }
}
