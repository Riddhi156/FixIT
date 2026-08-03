import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

/** Throw this from routes/services for expected, client-facing failures. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: "Not found", detail: "Not found" });
}

// Express identifies error handlers by their 4-arg signature — keep `next`.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Validation failed",
      detail: "Validation failed: " + err.issues.map((i) => i.message).join(", "),
      details: err.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, detail: err.message });
  }

  console.error("[error] unhandled:", err);
  const msg = err instanceof Error ? err.message : "Internal server error";
  return res.status(500).json({ error: msg, detail: msg });
}
