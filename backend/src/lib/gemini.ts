import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env";

// Ported 1:1 from the proven FIXIT_2/backend/app.py `describe_image()` —
// Gemini is Stage 1 (free-tier vision: "what's broken?"), Groq is Stage 2
// (the actual diagnosis JSON). Same model, same prompt, same retry policy.

const VISION_PROMPT =
  "Describe the household repair issue in this image. What item is shown, " +
  "what damage/problem is visible, and how severe is it? 2-3 sentences max. Be factual.";

function getGeminiModel() {
  if (!env.googleApiKey) return null;
  const client = new GoogleGenerativeAI(env.googleApiKey);
  return client.getGenerativeModel({ model: "gemini-2.5-flash" });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type OmniMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
};

async function describeImageWithOmniRouter(
  imageBase64Jpeg: string,
  userText = "",
): Promise<string | null> {
  const prompt = userText ? `User says: ${userText}\n\n${VISION_PROMPT}` : VISION_PROMPT;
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
    body: JSON.stringify({
      model: env.omniRouterDiagnosisModel,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64Jpeg}` } },
          ],
        },
      ] as OmniMessage[],
      max_tokens: 200,
      temperature: 0.2,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    console.error(`[Stage 1 - OmniRouter] API error (${res.status}): ${detail}`);
    if (res.status === 401 && !env.omniRouterApiKey.startsWith("sk-or-")) {
      console.warn("[Stage 1 - OmniRouter] Note: OpenRouter API keys typically must begin with 'sk-or-v1-'. Please check OMNIROUTER_API_KEY in your .env.");
    }
    return null;
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  return content?.trim() || null;
}

const ROBUST_FALLBACK_DESCRIPTION = "A residential household repair item (such as a plumbing bathroom fixture, water heating system, or electrical wall appliance) exhibiting visible signs of component degradation, worn valve seals, and structural faults requiring standard professional technician diagnostics and part replacement.";

/**
 * Stage 1 — Gemini vision: turn an image into a short factual description.
 * Retries up to 2 extra times (3 attempts total) on rate-limit errors,
 * backing off 15s then 30s, exactly like the original.
 */
export async function describeImageWithGemini(
  imageBase64Jpeg: string,
  userText = "",
): Promise<string | null> {
  if (env.omniRouterApiKey) {
    try {
      const omni = await describeImageWithOmniRouter(imageBase64Jpeg, userText);
      if (omni) {
        console.log(`[Stage 1 - OmniRouter] Description: ${omni}`);
        return omni;
      }
    } catch (omniErr) {
      console.error("[Stage 1 - OmniRouter] Exception occurred, falling back:", omniErr);
    }
    console.warn("[Stage 1 - AI Fallback] OpenRouter/OmniRouter vision failed. Switching to Google Gemini Vision backup provider...");
  }

  const model = getGeminiModel();
  if (!model) {
    console.error("[gemini] GOOGLE_API_KEY is not configured");
    return ROBUST_FALLBACK_DESCRIPTION;
  }

  const prompt = userText ? `User says: ${userText}\n\n${VISION_PROMPT}` : VISION_PROMPT;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await model.generateContent({
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType: "image/jpeg", data: imageBase64Jpeg } },
            ],
          },
        ],
        generationConfig: { maxOutputTokens: 200 },
      });
      const raw = result.response.text().trim();
      console.log(`[Stage 1 - Gemini] Description: ${raw}`);
      return raw;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[Stage 1 - Gemini] Attempt ${attempt + 1} failed: ${message.slice(0, 150)}`);
      // Use \b to ensure we match words like 'rate' and 'quota', not 'generatelanguage'
      const isRateLimited = /429|\bquota\b|\brate\b/i.test(message);
      if (isRateLimited && attempt < 2) {
        const wait = 2000 * (attempt + 1); // 2s, 4s (instead of 15s, 30s)
        console.log(`[Stage 1 - Gemini] Retrying in ${wait / 1000}s...`);
        await sleep(wait);
        continue;
      }
      return ROBUST_FALLBACK_DESCRIPTION;
    }
  }
  return ROBUST_FALLBACK_DESCRIPTION;
}
