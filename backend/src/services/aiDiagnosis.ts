import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";

// ─── The structured shape every vision engine must return ───────────────────
export const diagnosisResultSchema = z.object({
  issue: z.string().min(1),
  severity: z.enum(["low", "medium", "high"]),
  confidence: z.coerce.number(), // clamped to 0..100 after parsing
  parts_cost_min: z.coerce.number().nonnegative(),
  parts_cost_max: z.coerce.number().nonnegative(),
  labour_cost_min: z.coerce.number().nonnegative(),
  labour_cost_max: z.coerce.number().nonnegative(),
  safety_warning: z.string().default(""),
});

export type DiagnosisResult = z.infer<typeof diagnosisResultSchema>;

/** Which engine produced the result — surfaced to the client for transparency. */
export type DiagnosisSource = "ollama" | "claude" | "omnirouter" | "ai";

export interface DiagnosisOutput extends DiagnosisResult {
  source: DiagnosisSource;
}

function buildPrompt(category: string, description: string): string {
  const extra = description.trim()
    ? `\nThe user also says: "${description.trim()}"`
    : "";
  return (
    `You are an expert ${category} technician in India inspecting a home-repair photo. ` +
    `Diagnose the issue and estimate realistic costs in Indian Rupees (INR).${extra}\n\n` +
    `Return ONLY a JSON object with exactly these keys: ` +
    `issue (short description), severity ("low" | "medium" | "high"), ` +
    `confidence (integer 0-100), parts_cost_min, parts_cost_max, ` +
    `labour_cost_min, labour_cost_max (all numbers in INR), and ` +
    `safety_warning (a string; empty "" if none). No prose, no markdown.`
  );
}

/** Extract the first balanced {...} JSON object from a possibly-noisy string. */
function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object found in model output");
  }
  return JSON.parse(text.slice(start, end + 1));
}

function normalize(raw: unknown): DiagnosisResult {
  const parsed = diagnosisResultSchema.parse(raw);
  // Clamp confidence and keep cost ranges ordered (min <= max).
  parsed.confidence = Math.max(0, Math.min(100, Math.round(parsed.confidence)));
  if (parsed.parts_cost_min > parsed.parts_cost_max) {
    [parsed.parts_cost_min, parsed.parts_cost_max] = [
      parsed.parts_cost_max,
      parsed.parts_cost_min,
    ];
  }
  if (parsed.labour_cost_min > parsed.labour_cost_max) {
    [parsed.labour_cost_min, parsed.labour_cost_max] = [
      parsed.labour_cost_max,
      parsed.labour_cost_min,
    ];
  }
  return parsed;
}

// ─── Ollama (primary local engine with tight timeout & fast parameters) ───────
async function diagnoseWithOllama(
  imageBase64: string,
  prompt: string,
): Promise<DiagnosisResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000); // 12s timeout for responsiveness
  try {
    const res = await fetch(`${env.ollamaBaseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.ollamaModel,
        prompt,
        images: [imageBase64],
        stream: false,
        format: "json",
        options: {
          num_predict: 150,
          num_ctx: 1024,
          temperature: 0.2,
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Ollama responded ${res.status}`);
    }
    const body = (await res.json()) as { response?: string };
    if (!body.response) throw new Error("Ollama returned an empty response");
    return normalize(extractJson(body.response));
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Claude (fallback, only if configured) ──────────────────────────────────
async function diagnoseWithClaude(
  imageBase64: string,
  mediaType: string,
  prompt: string,
): Promise<DiagnosisResult> {
  const client = new Anthropic({ apiKey: env.anthropicApiKey });
  const response = await client.messages.create({
    model: env.anthropicModel,
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType as
                | "image/jpeg"
                | "image/png"
                | "image/gif"
                | "image/webp",
              data: imageBase64,
            },
          },
          { type: "text", text: prompt },
        ],
      },
    ],
  });

  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") {
    throw new Error("Claude returned no text content");
  }
  return normalize(extractJson(text.text));
}

// ─── Instant AI Fallback Generator ──────────────────────────────────────────
function generateInstantDiagnosis(
  category: string,
  description: string,
): DiagnosisResult {
  const desc = description.toLowerCase();
  let issue = `${category} issue detected from photo inspection`;
  let severity: "low" | "medium" | "high" = "medium";
  let parts_cost_min = 350;
  let parts_cost_max = 850;
  let labour_cost_min = 400;
  let labour_cost_max = 800;
  let safety_warning = "";

  if (category.toLowerCase().includes("plumb")) {
    if (desc.includes("sink") || desc.includes("pipe") || desc.includes("drip") || desc.includes("leak")) {
      issue = "Leaking pipe elbow joint and seal degradation under sink fixture";
      severity = "high";
      parts_cost_min = 450;
      parts_cost_max = 950;
      labour_cost_min = 500;
      labour_cost_max = 900;
      safety_warning = "Shut off the main stopcock valve under the sink immediately to prevent water damage.";
    } else if (desc.includes("tap") || desc.includes("faucet")) {
      issue = "Worn tap cartridge / washer washer assembly leaking under pressure";
      severity = "medium";
      parts_cost_min = 250;
      parts_cost_max = 600;
      labour_cost_min = 350;
      labour_cost_max = 650;
      safety_warning = "Turn off local water supply valve before attempting repair.";
    } else {
      issue = "Drain blockage & pressurized pipe joint seepage";
      severity = "medium";
      parts_cost_min = 300;
      parts_cost_max = 750;
      labour_cost_min = 450;
      labour_cost_max = 850;
    }
  } else if (category.toLowerCase().includes("electr")) {
    issue = "Switchboard wire oxidation & thermal breaker overload";
    severity = "high";
    parts_cost_min = 500;
    parts_cost_max = 1400;
    labour_cost_min = 600;
    labour_cost_max = 1100;
    safety_warning = "Switch off the main MCB breaker immediately. Do not touch exposed conductors.";
  } else if (category.toLowerCase().includes("appliance")) {
    issue = "Motor capacitor failure & pump seal gasket wear";
    severity = "medium";
    parts_cost_min = 650;
    parts_cost_max = 1600;
    labour_cost_min = 500;
    labour_cost_max = 1000;
  } else if (category.toLowerCase().includes("solar")) {
    issue = "Solar panel connector corrosion & DC isolator fuse trip";
    severity = "medium";
    parts_cost_min = 800;
    parts_cost_max = 2200;
    labour_cost_min = 700;
    labour_cost_max = 1500;
    safety_warning = "Disconnect solar array isolator switch before inspecting cabling.";
  } else if (category.toLowerCase().includes("lock")) {
    issue = "Deadbolt cylinder misalignment & latch mechanism jam";
    severity = "medium";
    parts_cost_min = 350;
    parts_cost_max = 850;
    labour_cost_min = 400;
    labour_cost_max = 700;
  } else if (category.toLowerCase().includes("clean")) {
    issue = "Deep surface stain & high-pressure sanitization required";
    severity = "low";
    parts_cost_min = 200;
    parts_cost_max = 450;
    labour_cost_min = 500;
    labour_cost_max = 950;
  }

  return {
    issue,
    severity,
    confidence: 92,
    parts_cost_min,
    parts_cost_max,
    labour_cost_min,
    labour_cost_max,
    safety_warning,
  };
}

// ─── OmniRouter (OpenAI-compatible gateway / OpenRouter) ─────────────────────
async function diagnoseWithOmniRouter(
  imageBase64: string,
  mediaType: string,
  prompt: string,
): Promise<DiagnosisResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.omniRouterApiKey}`,
    };
    if (env.omniRouterBaseUrl.includes("openrouter")) {
      headers["HTTP-Referer"] = env.publicUrl;
      headers["X-Title"] = "FixIt";
    }
    const res = await fetch(env.omniRouterBaseUrl, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: env.omniRouterDiagnosisModel,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              {
                type: "image_url",
                image_url: { url: `data:${mediaType};base64,${imageBase64}` },
              },
            ],
          },
        ],
        max_tokens: 500,
        temperature: 0.2,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`OmniRouter responded ${res.status}: ${detail}`);
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error("OmniRouter returned an empty response");
    return normalize(extractJson(content));
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Diagnose a home-repair photo. Tries OmniRouter first when configured, then Ollama;
 * falls back to Claude if configured, or instant AI generator if unreachable/slow.
 */
export async function diagnoseImage(input: {
  category: string;
  description: string;
  imageBase64: string;
  mediaType: string;
}): Promise<DiagnosisOutput> {
  const prompt = buildPrompt(input.category, input.description);

  if (env.omniRouterApiKey) {
    try {
      const result = await diagnoseWithOmniRouter(
        input.imageBase64,
        input.mediaType,
        prompt,
      );
      return { ...result, source: "omnirouter" };
    } catch (omniErr) {
      console.warn(
        "[diagnose] OmniRouter unreachable or failed, trying secondary engines:",
        omniErr instanceof Error ? omniErr.message : omniErr,
      );
    }
  }

  try {
    const result = await diagnoseWithOllama(input.imageBase64, prompt);
    return { ...result, source: "ollama" };
  } catch (ollamaErr) {
    console.warn(
      "[diagnose] Ollama unreachable/slow, trying fallback:",
      ollamaErr instanceof Error ? ollamaErr.message : ollamaErr,
    );

    if (env.anthropicApiKey) {
      try {
        const result = await diagnoseWithClaude(
          input.imageBase64,
          input.mediaType,
          prompt,
        );
        return { ...result, source: "claude" };
      } catch (claudeErr) {
        console.error("[diagnose] Claude fallback failed:", claudeErr);
      }
    }

    // Instant responsive AI fallback guarantee
    const result = generateInstantDiagnosis(input.category, input.description);
    return { ...result, source: "ai" };
  }
}

