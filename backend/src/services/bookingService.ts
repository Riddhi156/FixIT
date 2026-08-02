import { query, queryOne, withTransaction } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";

export type BookingStatus =
  | "assigned"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

// Linear progression a worker advances through.
const WORKER_FLOW: BookingStatus[] = [
  "assigned",
  "en_route",
  "arrived",
  "in_progress",
  "completed",
];

export interface BookingRow {
  id: string;
  user_id: string;
  worker_id: string;
  bid_id: string;
  status: BookingStatus;
  scheduled_time: string | null;
  worker_latitude: number | null;
  worker_longitude: number | null;
  created_at: string;
  updated_at: string;
}

/** Booking joined with the info each side needs to display it. */
export interface BookingDetail extends BookingRow {
  issue: string | null;
  category: string;
  total_price: string;
  counterparty_name: string; // worker name (for user) or user name (for worker)
  paid: boolean;
}

/**
 * User accepts a bid → creates a booking, marks that bid accepted and all other
 * pending bids on the same job rejected. Fully transactional.
 */
export async function acceptBid(
  userId: string,
  bidId: string,
): Promise<BookingRow> {
  return withTransaction(async (client) => {
    // Lock the bid row and fetch its job's owner.
    const bidRes = await client.query<{
      id: string;
      worker_id: string;
      diagnosis_id: string;
      status: string;
      owner_id: string;
    }>(
      `SELECT b.id, b.worker_id, b.diagnosis_id, b.status, d.user_id AS owner_id
       FROM bids b JOIN diagnoses d ON d.id = b.diagnosis_id
       WHERE b.id = $1 FOR UPDATE OF b`,
      [bidId],
    );
    const bid = bidRes.rows[0];
    if (!bid) throw new ApiError(404, "Bid not found");
    if (bid.owner_id !== userId) {
      throw new ApiError(403, "You can only accept bids on your own job");
    }
    if (bid.status !== "pending") {
      throw new ApiError(409, "This bid is no longer available");
    }

    // One booking per job.
    const existing = await client.query(
      `SELECT 1 FROM bookings bk
       JOIN bids bd ON bd.id = bk.bid_id
       WHERE bd.diagnosis_id = $1`,
      [bid.diagnosis_id],
    );
    if ((existing.rowCount ?? 0) > 0) {
      throw new ApiError(409, "This job already has a booking");
    }

    const bookingRes = await client.query<BookingRow>(
      `INSERT INTO bookings (user_id, worker_id, bid_id, status)
       VALUES ($1, $2, $3, 'assigned')
       RETURNING *`,
      [userId, bid.worker_id, bid.id],
    );

    await client.query("UPDATE bids SET status = 'accepted' WHERE id = $1", [
      bid.id,
    ]);
    await client.query(
      `UPDATE bids SET status = 'rejected'
       WHERE diagnosis_id = $1 AND id <> $2 AND status = 'pending'`,
      [bid.diagnosis_id, bid.id],
    );

    return bookingRes.rows[0];
  });
}

export async function listBookingsForUser(
  userId: string,
): Promise<BookingDetail[]> {
  return query<BookingDetail>(
    `SELECT bk.*, d.issue, d.category, b.total_price, w.name AS counterparty_name,
            EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = bk.id AND p.status = 'paid') AS paid
     FROM bookings bk
     JOIN bids b ON b.id = bk.bid_id
     JOIN diagnoses d ON d.id = b.diagnosis_id
     JOIN workers w ON w.id = bk.worker_id
     WHERE bk.user_id = $1
     ORDER BY bk.created_at DESC`,
    [userId],
  );
}

export async function listBookingsForWorker(
  workerId: string,
): Promise<BookingDetail[]> {
  return query<BookingDetail>(
    `SELECT bk.*, d.issue, d.category, b.total_price, u.name AS counterparty_name,
            EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = bk.id AND p.status = 'paid') AS paid
     FROM bookings bk
     JOIN bids b ON b.id = bk.bid_id
     JOIN diagnoses d ON d.id = b.diagnosis_id
     JOIN users u ON u.id = bk.user_id
     WHERE bk.worker_id = $1
     ORDER BY bk.created_at DESC`,
    [workerId],
  );
}

/**
 * Advance / cancel a booking. Workers move it forward through the service flow;
 * users may cancel while it's still in progress.
 */
export async function updateBookingStatus(
  bookingId: string,
  actor: { role: "client" | "worker"; id: string },
  next: BookingStatus,
): Promise<BookingRow> {
  const booking = await queryOne<BookingRow>(
    "SELECT * FROM bookings WHERE id = $1",
    [bookingId],
  );
  if (!booking) throw new ApiError(404, "Booking not found");

  const ownsIt =
    actor.role === "worker"
      ? booking.worker_id === actor.id
      : booking.user_id === actor.id;
  if (!ownsIt) throw new ApiError(403, "Not your booking");

  if (booking.status === "completed" || booking.status === "cancelled") {
    throw new ApiError(409, `Booking is already ${booking.status}`);
  }

  if (next === "cancelled") {
    if (actor.role !== "client") {
      throw new ApiError(403, "Only the customer can cancel a booking");
    }
  } else {
    if (actor.role !== "worker") {
      throw new ApiError(403, "Only the worker can advance the job status");
    }
    const from = WORKER_FLOW.indexOf(booking.status);
    const to = WORKER_FLOW.indexOf(next);
    if (to === -1) throw new ApiError(400, `Invalid status "${next}"`);
    if (to <= from) {
      throw new ApiError(
        409,
        `Cannot move from "${booking.status}" back to "${next}"`,
      );
    }
  }

  const rows = await query<BookingRow>(
    "UPDATE bookings SET status = $1, updated_at = now() WHERE id = $2 RETURNING *",
    [next, bookingId],
  );
  return rows[0];
}
