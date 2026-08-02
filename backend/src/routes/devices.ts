import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { ApiError } from "../middleware/errorHandler";
import {
  listDevices,
  listNotifications,
  registerDeviceToken,
  unregisterDeviceToken,
} from "../services/notificationService";
import { firebaseConfigured } from "../config/env";

export const devicesRouter = Router();

const registerSchema = z.object({
  token: z.string().trim().min(20).max(4096),
  platform: z.enum(["ios", "android", "web"]),
  device_name: z.string().trim().max(120).optional(),
});

/**
 * POST /devices — register this device's FCM token against the calling account.
 *
 * The client calls this after the user grants notification permission, and again
 * whenever FCM rotates the token. Re-registering the same token is safe: it is
 * reassigned to the current account and re-enabled.
 *
 * The owner is the token's profile, so nobody can register a device against
 * another account and receive their notifications.
 */
devicesRouter.post(
  "/",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    const { id } = await registerDeviceToken({
      profileId: auth(req).authId,
      token: body.token,
      platform: body.platform,
      deviceName: body.device_name,
    });

    res.status(201).json({
      id,
      registered: true,
      push_configured: firebaseConfigured,
      detail: firebaseConfigured
        ? "Device registered for push notifications."
        : "Device registered. Firebase credentials are not set on this server, so " +
          "notifications are recorded but not delivered yet.",
    });
  }),
);

/** GET /devices — the caller's registered devices. */
devicesRouter.get(
  "/",
  requireAuth(),
  asyncHandler(async (req, res) => {
    res.json({ devices: await listDevices(auth(req).authId) });
  }),
);

/** DELETE /devices — unregister on sign-out. Scoped to the caller's own tokens. */
devicesRouter.delete(
  "/",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { token } = z
      .object({ token: z.string().trim().min(20) })
      .parse(req.body);

    const removed = await unregisterDeviceToken(auth(req).authId, token);
    if (!removed) throw new ApiError(404, "That token is not registered to this account");
    res.json({ unregistered: true });
  }),
);

/** GET /devices/notifications — the caller's recent notification history. */
devicesRouter.get(
  "/notifications",
  requireAuth(),
  asyncHandler(async (req, res) => {
    res.json({
      notifications: await listNotifications(auth(req).authId),
    });
  }),
);
