import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { ApiError } from "../middleware/errorHandler";
import { diagnoseImage } from "../services/aiDiagnosis";
import {
  createDiagnosis,
  getDiagnosisById,
  listDiagnosesForUser,
} from "../services/diagnosisService";
import { parseImageInput, saveImage } from "../utils/image";
import { requireUserId } from "../services/identityService";

export const diagnosisRouter = Router();

const createSchema = z.object({
  category: z.string().trim().min(2).max(40),
  description: z.string().trim().max(2000).default(""),
  // data URL or raw base64
  image_base64: z.string().min(16, "An image is required"),
  media_type: z.string().optional(),
});

/**
 * POST /diagnose — run AI diagnosis on a photo and persist it against the
 * authenticated client. The owner is the token's user id; there is no
 * client_id in the request body to spoof.
 *
 * Rate limited separately in middleware/rateLimit.ts — this is the most
 * expensive call in the API.
 */
diagnosisRouter.post(
  "/",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    const userId = requireUserId(auth(req));

    const { base64, mediaType } = await parseImageInput(
      body.image_base64,
      body.media_type,
    );

    const result = await diagnoseImage({
      category: body.category,
      description: body.description,
      imageBase64: base64,
      mediaType,
    });

    const imageUrl = await saveImage(base64, mediaType);
    const row = await createDiagnosis({
      userId,
      category: body.category,
      imageUrl,
      result,
    });

    res.status(201).json({ diagnosis: row, source: result.source });
  }),
);

/** GET /diagnose — the caller's own diagnoses. */
diagnosisRouter.get(
  "/",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const rows = await listDiagnosesForUser(requireUserId(auth(req)));
    res.json({ diagnoses: rows });
  }),
);

/**
 * GET /diagnose/:id — a single diagnosis.
 *
 * Scoped to the owning client. A worker (even one assigned to the resulting
 * job) cannot read it here; workers see the job's public summary via
 * /jobs/:id instead.
 */
diagnosisRouter.get(
  "/:id",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const row = await getDiagnosisById(id, requireUserId(auth(req)));
    if (!row) throw new ApiError(404, "Diagnosis not found");
    res.json({ diagnosis: row });
  }),
);
