import { env } from "../config/env";
import { logger } from "./logger";

// ─── Per-call telemetry for AI diagnosis ────────────────────────────────────
//
// Every diagnosis emits one structured line with the numbers you need to answer
// "is this getting slower / dumber / more expensive?" without opening a trace:
//
//   {"level":30,"ts":1..,"evt":"ai.diagnosis","total_ms":4120,"vision_ms":1180,
//    "reasoning_ms":2810,"confidence":82,"severity":"Medium","had_image":true,
//    "est_cost_usd":0.00042,"model":"llama-3.3-70b-versatile","outcome":"ok"}
//
// Cost is an estimate: neither Groq nor Gemini returns a per-request price, so
// it is derived from published per-million-token rates and a character-based
// token estimate. It is labelled `est_` and `cost_basis` records how it was
// arrived at, so nobody mistakes it for billing data.

/** USD per million tokens, output side, for the models in this pipeline. */
const OUTPUT_RATE_PER_MTOK: Record<string, number> = {
  "llama-3.3-70b-versatile": 0.79,
  "llama-3.1-8b-instant": 0.08,
};

const GEMINI_FLASH_IMAGE_USD = 0.0000387; // ~1 image at 512x512 + short prompt

export interface DiagnosisCallMetrics {
  authId: string | null;
  hadImage: boolean;
  language: string;
  /** Stage 1 (image → description) latency. 0 when text-only. */
  visionMs: number;
  /** Stage 2 (description → diagnosis JSON) latency. */
  reasoningMs: number;
  totalMs: number;
  confidence: number | null;
  severity: string | null;
  outcome: "ok" | "non_json_response" | "error";
  responseChars: number;
}

function estimateCostUsd(m: DiagnosisCallMetrics): number | null {
  const rate = OUTPUT_RATE_PER_MTOK[env.groqDiagnosisModel];
  if (rate === undefined) return null;
  // ~4 characters per token is the usual rule of thumb for English JSON.
  const outputTokens = m.responseChars / 4;
  const groq = (outputTokens / 1_000_000) * rate;
  return Number((groq + (m.hadImage ? GEMINI_FLASH_IMAGE_USD : 0)).toFixed(8));
}

export function logDiagnosisCall(m: DiagnosisCallMetrics): void {
  const cost = estimateCostUsd(m);

  logger.info({
    evt: "ai.diagnosis",
    // Hashing isn't necessary — this is our own user id, not a credential — but
    // it is the field you group by when hunting an abusive caller.
    auth_id: m.authId,
    had_image: m.hadImage,
    language: m.language,
    vision_ms: m.visionMs,
    reasoning_ms: m.reasoningMs,
    total_ms: m.totalMs,
    confidence: m.confidence,
    severity: m.severity,
    outcome: m.outcome,
    response_chars: m.responseChars,
    vision_model: m.hadImage ? "gemini-2.5-flash" : null,
    model: env.groqDiagnosisModel,
    est_cost_usd: cost,
    cost_basis: cost === null ? "unknown_model" : "published_rate_char_estimate",
  });
}
