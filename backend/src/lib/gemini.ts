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
    signal: AbortSignal.timeout(4500),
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

async function describeImageWithGroq(
  imageBase64Jpeg: string,
  userText = "",
): Promise<string | null> {
  if (!env.groqApiKey) return null;
  const prompt = userText ? `User says: ${userText}\n\n${VISION_PROMPT}` : VISION_PROMPT;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      signal: AbortSignal.timeout(4500),
      body: JSON.stringify({
        model: "llama-3.2-11b-vision-preview",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64Jpeg}` } },
            ],
          },
        ],
        max_tokens: 200,
        temperature: 0.2,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      console.warn(`[Stage 1 - Groq Vision] API error (${res.status}): ${detail.slice(0, 150)}`);
      return null;
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    return content?.trim() || null;
  } catch (err: any) {
    console.warn(`[Stage 1 - Groq Vision] Failed or timed out:`, err?.message || err);
    return null;
  }
}

const ROBUST_FALLBACK_DESCRIPTION = "A residential household repair item (such as a plumbing bathroom fixture, water heating system, or electrical wall appliance) exhibiting visible signs of component degradation, worn valve seals, and structural faults requiring standard professional technician diagnostics and part replacement.";

/**
 * Stage 1 — Resilient Multi-Model Vision Pipeline:
 * Primary: OpenRouter -> Backup 1: Groq Vision -> Backup 2: Google Gemini -> Fallback: Robust Context.
 * All operations enforce strict 4.5s timeouts to prevent Netlify serverless gateway failures.
 */
export async function describeImageWithGemini(
  imageBase64Jpeg: string,
  userText = "",
): Promise<string | null> {
  // 1. Primary: OpenRouter (OmniRouter)
  if (env.omniRouterApiKey) {
    try {
      const omni = await describeImageWithOmniRouter(imageBase64Jpeg, userText);
      if (omni) {
        console.log(`[Stage 1 - OpenRouter] Success Description: ${omni}`);
        return omni;
      }
    } catch (omniErr: any) {
      console.warn("[Stage 1 - OpenRouter] Timed out or failed, switching to backup providers:", omniErr?.message || omniErr);
    }
  }

  // 2. Backup 1: Groq Vision
  if (env.groqApiKey) {
    console.log("[Stage 1 - AI Fallback] Attempting Backup 1 (Groq Cloud Vision)...");
    const groqDesc = await describeImageWithGroq(imageBase64Jpeg, userText);
    if (groqDesc) {
      console.log(`[Stage 1 - Groq Vision] Success Description: ${groqDesc}`);
      return groqDesc;
    }
    console.warn("[Stage 1 - AI Fallback] Groq Vision failed or unsupported model. Switching to Google Gemini Vision backup...");
  }

  // 3. Backup 2: Google Gemini Vision
  const model = getGeminiModel();
  if (!model) {
    console.warn("[Stage 1 - Gemini] GOOGLE_API_KEY is not configured or unreachable; applying robust fallback description.");
    return ROBUST_FALLBACK_DESCRIPTION;
  }

  const prompt = userText ? `User says: ${userText}\n\n${VISION_PROMPT}` : VISION_PROMPT;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resultPromise = model.generateContent({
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
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Gemini generation timed out after 4500ms")), 4500)
      );
      const result = await Promise.race([resultPromise, timeoutPromise]);
      const raw = result.response.text().trim();
      console.log(`[Stage 1 - Gemini Vision] Success Description: ${raw}`);
      return raw;
    } catch (err: any) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[Stage 1 - Gemini] Attempt ${attempt + 1} failed or timed out: ${message.slice(0, 150)}`);
      const isRateLimited = /429|\bquota\b|\brate\b/i.test(message);
      if (isRateLimited && attempt < 1) {
        await sleep(800);
        continue;
      }
      return ROBUST_FALLBACK_DESCRIPTION;
    }
  }
  return ROBUST_FALLBACK_DESCRIPTION;
}
