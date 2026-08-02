import { query, queryOne } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";

export interface WorkerRow {
  id: string;
  auth_id: string | null;
  phone: string | null;
  name: string;
  tier: "skilled" | "unskilled";
  category: string;
  experience_years: number;
  rating: string; // NUMERIC → string from pg
  rating_count: number;
  verification_status: "pending" | "verified" | "rejected";
  available: boolean;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
}

export interface PublicWorker {
  id: string;
  phone: string | null;
  name: string;
  tier: WorkerRow["tier"];
  category: string;
  experience_years: number;
  rating: number;
  rating_count: number;
  verification_status: WorkerRow["verification_status"];
  available: boolean;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export function toPublicWorker(row: WorkerRow): PublicWorker {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    tier: row.tier,
    category: row.category,
    experience_years: row.experience_years,
    rating: Number(row.rating),
    rating_count: row.rating_count,
    verification_status: row.verification_status,
    available: row.available,
    latitude: row.latitude,
    longitude: row.longitude,
    created_at: row.created_at,
  };
}

export async function findWorkerById(id: string): Promise<WorkerRow | null> {
  return queryOne<WorkerRow>("SELECT * FROM workers WHERE id = $1", [id]);
}

export async function findWorkerByAuthId(
  authId: string,
): Promise<WorkerRow | null> {
  return queryOne<WorkerRow>("SELECT * FROM workers WHERE auth_id = $1", [
    authId,
  ]);
}

/** Partial profile update. Only provided fields are changed. */
export async function updateWorker(
  id: string,
  patch: {
    tier?: "skilled" | "unskilled";
    category?: string;
    experienceYears?: number;
    available?: boolean;
    latitude?: number;
    longitude?: number;
  },
): Promise<WorkerRow> {
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (patch.tier !== undefined) add("tier", patch.tier);
  if (patch.category !== undefined) add("category", patch.category);
  if (patch.experienceYears !== undefined)
    add("experience_years", patch.experienceYears);
  if (patch.available !== undefined) add("available", patch.available);
  if (patch.latitude !== undefined) add("latitude", patch.latitude);
  if (patch.longitude !== undefined) add("longitude", patch.longitude);

  if (sets.length === 0) {
    const current = await findWorkerById(id);
    if (!current) throw new ApiError(404, "Worker not found");
    return current;
  }

  sets.push("updated_at = now()");
  params.push(id);
  const rows = await query<WorkerRow>(
    `UPDATE workers SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (rows.length === 0) throw new ApiError(404, "Worker not found");
  return rows[0];
}
