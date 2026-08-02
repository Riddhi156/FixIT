import { query, queryOne } from "../db/pool";
import type { DiagnosisOutput } from "./aiDiagnosis";

export interface DiagnosisRow {
  id: string;
  user_id: string;
  category: string;
  image_url: string | null;
  issue: string | null;
  severity: "low" | "medium" | "high" | null;
  confidence: number | null;
  parts_cost_min: string | null; // NUMERIC comes back as string from pg
  parts_cost_max: string | null;
  labour_cost_min: string | null;
  labour_cost_max: string | null;
  safety_warning: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export async function createDiagnosis(input: {
  userId: string;
  category: string;
  imageUrl: string;
  result: DiagnosisOutput;
}): Promise<DiagnosisRow> {
  const { result } = input;
  // Copy the job's location from the user's default address, if they have one,
  // so nearby workers can be matched to it later.
  const addr = await queryOne<{ latitude: number; longitude: number }>(
    `SELECT latitude, longitude FROM addresses
     WHERE user_id = $1 ORDER BY is_default DESC, created_at ASC LIMIT 1`,
    [input.userId],
  );

  const rows = await query<DiagnosisRow>(
    `INSERT INTO diagnoses
       (user_id, category, image_url, issue, severity, confidence,
        parts_cost_min, parts_cost_max, labour_cost_min, labour_cost_max,
        safety_warning, latitude, longitude)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
    [
      input.userId,
      input.category,
      input.imageUrl,
      result.issue,
      result.severity,
      result.confidence,
      result.parts_cost_min,
      result.parts_cost_max,
      result.labour_cost_min,
      result.labour_cost_max,
      result.safety_warning,
      addr?.latitude ?? null,
      addr?.longitude ?? null,
    ],
  );
  return rows[0];
}

export async function listDiagnosesForUser(
  userId: string,
): Promise<DiagnosisRow[]> {
  return query<DiagnosisRow>(
    "SELECT * FROM diagnoses WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
    [userId],
  );
}

export async function getDiagnosisById(
  id: string,
  userId: string,
): Promise<DiagnosisRow | null> {
  return queryOne<DiagnosisRow>(
    "SELECT * FROM diagnoses WHERE id = $1 AND user_id = $2",
    [id, userId],
  );
}
