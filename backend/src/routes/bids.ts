import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { submitBid } from "../services/bidService";
import { requireWorkerId } from "../services/identityService";

export const bidsRouter = Router();

const bidSchema = z.object({
  diagnosis_id: z.string().uuid(),
  parts_price: z.coerce.number().nonnegative().max(10_000_000),
  labour_price: z.coerce.number().nonnegative().max(10_000_000),
});

/**
 * POST /bids — a worker quotes on a job.
 *
 * The bidding worker comes from the token; the request body has no worker_id
 * to spoof.
 */
bidsRouter.post(
  "/",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const b = bidSchema.parse(req.body);
    const { bid } = await submitBid({
      diagnosisId: b.diagnosis_id,
      workerId: requireWorkerId(auth(req)),
      partsPrice: b.parts_price,
      labourPrice: b.labour_price,
    });
    res.status(201).json({ bid });
  }),
);
