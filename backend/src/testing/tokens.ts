import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { env } from "../config/env";
import type { AppRole } from "../auth/supabaseAuth";

// ─── Test / local-development token minting ─────────────────────────────────
//
// Mints tokens shaped exactly like a Supabase GoTrue access token, signed HS256
// with SUPABASE_JWT_SECRET — the same path a real Supabase project on the legacy
// symmetric secret uses. Nothing here bypasses verification: these tokens go
// through verifySupabaseToken() like any other.
//
// Used by the integration suite and by `npm run mint-token` for poking at the API
// with curl. Never import this from application code.

export interface MintOptions {
  authId?: string;
  role?: AppRole;
  email?: string;
  phone?: string;
  fullName?: string;
  expiresIn?: string;
  /** Omit the app_metadata.role claim, forcing a profiles-table lookup. */
  withoutRoleClaim?: boolean;
}

export interface MintedToken {
  token: string;
  authId: string;
  role: AppRole;
  email: string;
}

export async function mintAccessToken(
  options: MintOptions = {},
): Promise<MintedToken> {
  if (!env.supabaseJwtSecret) {
    throw new Error(
      "SUPABASE_JWT_SECRET must be set to mint local tokens. See AUTH.md.",
    );
  }

  const authId = options.authId ?? randomUUID();
  const role = options.role ?? "client";
  const email = options.email ?? `${role}-${authId.slice(0, 8)}@fixit.test`;

  const key = new TextEncoder().encode(env.supabaseJwtSecret);

  const jwt = new SignJWT({
    email,
    phone: options.phone ?? "",
    // The Postgres role Supabase stamps — not the application role.
    role: "authenticated",
    // Service-role-written in a real project, so this is the claim the API
    // trusts for authorization.
    ...(options.withoutRoleClaim ? {} : { app_metadata: { role } }),
    user_metadata: {
      full_name: options.fullName ?? `Test ${role}`,
      // Deliberately wrong: proves the API does not read the role from here.
      role: "admin",
    },
    session_id: randomUUID(),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(authId)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h");

  // Only assert the issuer when one is configured, so a local secret-only setup
  // still produces verifiable tokens.
  if (env.supabaseJwtIssuer) jwt.setIssuer(env.supabaseJwtIssuer);

  return { token: await jwt.sign(key), authId, role, email };
}

/** An expired token, for testing the 401 path. */
export async function mintExpiredToken(): Promise<string> {
  const key = new TextEncoder().encode(env.supabaseJwtSecret);
  return new SignJWT({ role: "authenticated", app_metadata: { role: "client" } })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(randomUUID())
    .setAudience("authenticated")
    .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
    .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
    .sign(key);
}

/** A token signed with the wrong key, for testing signature rejection. */
export async function mintForgedToken(): Promise<string> {
  const key = new TextEncoder().encode("not-the-real-secret-at-all-0000000000");
  return new SignJWT({ role: "authenticated", app_metadata: { role: "admin" } })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(randomUUID())
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
}

export function bearer(token: string): string {
  return `Bearer ${token}`;
}
