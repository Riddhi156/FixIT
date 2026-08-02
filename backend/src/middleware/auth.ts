import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  bearerFromHeader,
  verifySupabaseToken,
  type AppRole,
  type SupabaseClaims,
} from "../auth/supabaseAuth";
import { resolveIdentity, type Identity } from "../services/identityService";
import { ApiError } from "./errorHandler";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Verified identity. Present on every route behind requireAuth(). */
      auth?: Identity;
      /** Raw verified token claims, for the rare route that needs them. */
      claims?: SupabaseClaims;
    }
  }
}

/**
 * Gate a route behind a valid Supabase access token.
 *
 * `requireAuth()`                 — any authenticated account
 * `requireAuth("worker")`         — workers only
 * `requireAuth("client","admin")` — either role
 *
 * On success req.auth holds the resolved identity, including the users.id /
 * workers.id the caller owns. Handlers must read ids from there, never from
 * the request body.
 */
export function requireAuth(...roles: AppRole[]): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = bearerFromHeader(req.headers.authorization);
      const claims = await verifySupabaseToken(token);
      const identity = await resolveIdentity(claims);

      if (roles.length > 0 && !roles.includes(identity.role)) {
        throw new ApiError(
          403,
          `This endpoint requires the ${roles.join(" or ")} role; this account is a ${identity.role}.`,
        );
      }

      req.claims = claims;
      req.auth = identity;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Attaches req.auth when a token is present, but never rejects. */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  if (!req.headers.authorization) return next();
  try {
    const claims = await verifySupabaseToken(
      bearerFromHeader(req.headers.authorization),
    );
    req.claims = claims;
    req.auth = await resolveIdentity(claims);
  } catch {
    // A bad token on an optional route is treated as no token at all.
  }
  next();
};

/** The verified identity, or a 500 if the route forgot requireAuth(). */
export function auth(req: Request): Identity {
  if (!req.auth) {
    throw new ApiError(500, "Route is missing requireAuth() middleware");
  }
  return req.auth;
}

/** Wraps an async handler so rejections reach the error middleware. */
export const asyncHandler =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };
