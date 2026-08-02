import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import {
  acceptBid,
  listBookingsForUser,
  updateBookingStatus,
} from "../services/bookingService";
import { requireUserId, requireWorkerId } from "../services/identityService";

export const bookingsRouter = Router();

// Legacy bid-accept flow. The event-driven jobs pipeline (/jobs) is the primary
// path; these remain for the quote-and-choose flow and are all identity-scoped.

const acceptSchema = z.object({ bid_id: z.string().uuid() });

const statusSchema = z.object({
  status: z.enum([
    "en_route",
    "arrived",
    "in_progress",
    "completed",
    "cancelled",
  ]),
});

/** POST /bookings — the client accepts a bid, creating a booking. */
bookingsRouter.post(
  "/",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const { bid_id } = acceptSchema.parse(req.body);
    const booking = await acceptBid(requireUserId(auth(req)), bid_id);
    res.status(201).json({ booking });
  }),
);

/** GET /bookings — the caller's own bookings. */
bookingsRouter.get(
  "/",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const bookings = await listBookingsForUser(requireUserId(auth(req)));
    res.json({ bookings });
  }),
);

/** PATCH /bookings/:id/status — worker advances, client cancels. */
bookingsRouter.patch(
  "/:id/status",
  requireAuth("client", "worker"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const { status } = statusSchema.parse(req.body);
    const identity = auth(req);

    const booking = await updateBookingStatus(
      id,
      identity.role === "worker"
        ? { role: "worker", id: requireWorkerId(identity) }
        : { role: "client", id: requireUserId(identity) },
      status,
    );
    res.json({ booking });
  }),
);
