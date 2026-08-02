import { queryOne } from "../db/pool";

// Credentials are Supabase's job (see auth/supabaseAuth.ts). This service is
// now purely a reader of the customer domain row; rows are provisioned by
// identityService.resolveIdentity() on first authenticated request.

export interface UserRow {
  id: string;
  auth_id: string | null;
  phone: string | null;
  name: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  phone: string | null;
  name: string;
  created_at: string;
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    created_at: row.created_at,
  };
}

export async function findUserById(id: string): Promise<UserRow | null> {
  return queryOne<UserRow>(
    "SELECT id, auth_id, phone, name, created_at FROM users WHERE id = $1",
    [id],
  );
}

export async function findUserByAuthId(
  authId: string,
): Promise<UserRow | null> {
  return queryOne<UserRow>(
    "SELECT id, auth_id, phone, name, created_at FROM users WHERE auth_id = $1",
    [authId],
  );
}
