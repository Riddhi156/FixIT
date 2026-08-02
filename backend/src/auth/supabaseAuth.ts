import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from "jose";
import { env, supabaseAuthConfigured } from "../config/env";
import { ApiError } from "../middleware/errorHandler";

// ─── Supabase access-token verification ─────────────────────────────────────
//
// Supabase signs access tokens two ways depending on project age/settings:
//
//   * Asymmetric (current):  ES256 / RS256, public keys published at
//     <project>/auth/v1/.well-known/jwks.json. Preferred — the API never
//     needs to hold a signing secret.
//   * Symmetric (legacy):    HS256 with the project's shared JWT secret.
//
// Both are supported; the token's own `alg` header decides which key to use,
// so rotating a project from HS256 to JWKS needs no code change.

export type AppRole = "client" | "worker" | "admin";

export interface SupabaseClaims extends JWTPayload {
  sub: string;
  email?: string;
  phone?: string;
  /** Postgres role ("authenticated" / "anon") — NOT the application role. */
  role?: string;
  /** Service-role-writable. Safe to trust for authorization. */
  app_metadata?: Record<string, unknown>;
  /** End-user-writable via supabase.auth.updateUser(). NEVER trust for authz. */
  user_metadata?: Record<string, unknown>;
  session_id?: string;
}

let jwks: JWTVerifyGetKey | null = null;
function getJwks(): JWTVerifyGetKey {
  if (!jwks) {
    // Caches keys in-process and refetches on unknown `kid`, so key rotation
    // is handled without a restart.
    jwks = createRemoteJWKSet(new URL(env.supabaseJwksUrl), {
      cooldownDuration: 30_000,
      cacheMaxAge: 10 * 60_000,
    });
  }
  return jwks;
}

function hmacKey(): Uint8Array {
  return new TextEncoder().encode(env.supabaseJwtSecret);
}

/**
 * Verifies signature, expiry, issuer and audience. Throws ApiError(401) for
 * anything that isn't a valid, live Supabase access token.
 */
export async function verifySupabaseToken(
  token: string,
): Promise<SupabaseClaims> {
  if (!supabaseAuthConfigured) {
    throw new ApiError(
      503,
      "Auth is not configured on this server (SUPABASE_URL or SUPABASE_JWT_SECRET missing).",
    );
  }

  let alg: string | undefined;
  try {
    alg = decodeProtectedHeader(token).alg;
  } catch {
    throw new ApiError(401, "Malformed access token");
  }

  const symmetric = alg === "HS256";
  if (symmetric && !env.supabaseJwtSecret) {
    throw new ApiError(
      401,
      "Token is HS256-signed but SUPABASE_JWT_SECRET is not configured",
    );
  }
  if (!symmetric && !env.supabaseJwksUrl) {
    throw new ApiError(
      401,
      `Token is ${alg}-signed but SUPABASE_URL is not configured for JWKS lookup`,
    );
  }

  // Supabase stamps every access token with aud "authenticated". Issuer is
  // only checked when we know the project URL.
  const options = {
    audience: "authenticated",
    ...(env.supabaseJwtIssuer ? { issuer: env.supabaseJwtIssuer } : {}),
    clockTolerance: 5,
  };

  try {
    const { payload } = symmetric
      ? await jwtVerify(token, hmacKey(), { ...options, algorithms: ["HS256"] })
      : await jwtVerify(token, getJwks(), {
          ...options,
          algorithms: ["ES256", "RS256"],
        });

    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      throw new ApiError(401, "Access token has no subject");
    }
    return payload as SupabaseClaims;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const code = (err as { code?: string }).code;
    if (code === "ERR_JWT_EXPIRED") {
      throw new ApiError(401, "Access token has expired");
    }
    throw new ApiError(401, "Invalid access token");
  }
}

/**
 * The app role as asserted by the token itself, if the project has been set up
 * to stamp one. Read from app_metadata only: user_metadata is writable by the
 * end user, so trusting it would let anyone promote themselves to worker.
 * Returns null when the claim is absent — callers fall back to the profiles
 * table, which is the authoritative store.
 */
export function roleFromClaims(claims: SupabaseClaims): AppRole | null {
  const candidate =
    (claims.app_metadata as { role?: unknown } | undefined)?.role ??
    // Supabase also supports a top-level custom claim via an auth hook.
    (claims as Record<string, unknown>)["app_role"];

  return candidate === "client" || candidate === "worker" || candidate === "admin"
    ? candidate
    : null;
}

/** Pulls the Bearer token out of an Authorization header. */
export function bearerFromHeader(header: string | undefined): string {
  if (!header) {
    throw new ApiError(401, "Missing Authorization header");
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    throw new ApiError(
      401,
      'Malformed Authorization header — expected "Bearer <supabase_access_token>"',
    );
  }
  return match[1].trim();
}
