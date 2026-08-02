import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { createOrder } from "../services/paymentService";
import { requireUserId } from "../services/identityService";

export const paymentsRouter = Router();

const orderSchema = z.object({ booking_id: z.string().uuid() });

/** POST /payments/order — create a Razorpay order for one of the caller's bookings. */
paymentsRouter.post(
  "/order",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const { booking_id } = orderSchema.parse(req.body);
    const order = await createOrder(booking_id, requireUserId(auth(req)));
    res.status(201).json({ order });
  }),
);

/**
 * POST /payments/verify — retired.
 *
 * It marked a payment 'paid' on the strength of a request from the browser.
 * Payment state is now driven exclusively by Razorpay's signed webhook
 * (POST /payments/webhook/razorpay), so a client claiming success can no longer
 * create one.
 */
paymentsRouter.post("/verify", (_req, res) => {
  res.status(410).json({
    error:
      "Removed. Payment status is set only by Razorpay's signed webhook. " +
      "After checkout, poll GET /jobs/:id or subscribe to the job's realtime " +
      "row for the settled status. See README.md 'Payments'.",
  });
});
