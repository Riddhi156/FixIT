import { query, queryOne } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";

export interface BidRow {
  id: string;
  diagnosis_id: string;
  worker_id: string;
  parts_price: string;
  labour_price: string;
  total_price: string;
  status: "pending" | "accepted" | "rejected" | "withdrawn";
  created_at: string;
}

/** A bid enriched with worker details, for the user choosing a professional. */
export interface BidWithWorker extends BidRow {
  worker_name: string;
  worker_tier: "skilled" | "unskilled";
  worker_rating: number;
  worker_rating_count: number;
  worker_verification: "pending" | "verified" | "rejected";
}

export interface SubmitBidResult {
  bid: BidRow;
  ownerId: string;
  diagnosisId: string;
}

export async function submitBid(input: {
  diagnosisId: string;
  workerId: string;
  partsPrice: number;
  labourPrice: number;
}): Promise<SubmitBidResult> {
  // The job must exist and match the worker's category.
  const diag = await queryOne<{ category: string; user_id: string }>(
    "SELECT category, user_id FROM diagnoses WHERE id = $1",
    [input.diagnosisId],
  );
  if (!diag) throw new ApiError(404, "Job not found");

  const worker = await queryOne<{ category: string }>(
    "SELECT category FROM workers WHERE id = $1",
    [input.workerId],
  );
  if (worker && worker.category !== diag.category) {
    throw new ApiError(
      403,
      `This job is a ${diag.category} job; your category is ${worker.category}.`,
    );
  }

  try {
    const rows = await query<BidRow>(
      `INSERT INTO bids (diagnosis_id, worker_id, parts_price, labour_price)
       VALUES ($1,$2,$3,$4)
       RETURNING *`,
      [input.diagnosisId, input.workerId, input.partsPrice, input.labourPrice],
    );
    return { bid: rows[0], ownerId: diag.user_id, diagnosisId: input.diagnosisId };
  } catch (err) {
    // Unique (diagnosis_id, worker_id) → 23505
    if (
      typeof err === "object" &&
      err !== null &&
      (err as { code?: string }).code === "23505"
    ) {
      throw new ApiError(409, "You have already bid on this job");
    }
    throw err;
  }
}

// ─── Removed: fabricated workers and fabricated bids ────────────────────────
//
// listBidsForDiagnosis() used to invent up to four "professionals" per trade
// (Ramesh Sharma, Anil Kumar, and so on), insert them into the workers table
// with verification_status = 'verified', a random phone number and the literal
// bcrypt string "$2a$10$abcdefghijklmnopqrstuu" as a password hash, then post
// bids from them derived from the AI's cost estimate. A customer choosing one of
// those "bids" was choosing a row this backend had made up.
//
// Those accounts were also verified, which under the event-driven matcher would
// have made them dispatchable — real jobs offered to people who do not exist.
// Workers now only exist by signing up through Supabase and completing
// onboarding, and bids only exist when a real worker submits one.

/** Bids on a diagnosis, sorted best-first for the customer. */
export async function listBidsForDiagnosis(
  diagnosisId: string,
): Promise<BidWithWorker[]> {
  return query<BidWithWorker>(
    `SELECT b.*,
            w.name AS worker_name,
            w.tier AS worker_tier,
            w.rating::float8 AS worker_rating,
            w.rating_count AS worker_rating_count,
            w.verification_status AS worker_verification
     FROM bids b
     JOIN workers w ON w.id = b.worker_id
     JOIN diagnoses d ON d.id = b.diagnosis_id
     WHERE b.diagnosis_id = $1
       AND b.status = 'pending'
       AND w.category = d.category
       -- An unverified worker's quote is never shown, matching the matching
       -- engine's eligibility rule.
       AND w.verification_status = 'verified'
     ORDER BY b.total_price ASC, w.rating DESC`,
    [diagnosisId],
  );
}

export async function listBidsForWorker(workerId: string): Promise<BidRow[]> {
  return query<BidRow>(
    "SELECT * FROM bids WHERE worker_id = $1 ORDER BY created_at DESC LIMIT 100",
    [workerId],
  );
}
