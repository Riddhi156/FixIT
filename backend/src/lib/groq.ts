import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const FIXIT_TITLE = "FixIt";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
};

type ChatProvider =
  | {
      type: "openai-compatible";
      name: string;
      apiKey: string;
      baseUrl: string;
      model: string;
    }
  | {
      type: "gemini";
      name: string;
      apiKey: string;
      model: string;
    };

/**
 * Builds an ordered fallback sequence of available AI inference providers.
 * Primary: OpenRouter/OmniRouter -> Backup 1: Groq Cloud -> Backup 2: Google Gemini
 */
function getDiagnosisProviders(): ChatProvider[] {
  const providers: ChatProvider[] = [];

  if (env.omniRouterApiKey) {
    providers.push({
      type: "openai-compatible",
      name: "OpenRouter (Primary)",
      apiKey: env.omniRouterApiKey,
      baseUrl: env.omniRouterBaseUrl,
      model: env.omniRouterDiagnosisModel,
    });
  }

  if (env.groqApiKey) {
    providers.push({
      type: "openai-compatible",
      name: "Groq Cloud (Backup 1)",
      apiKey: env.groqApiKey,
      baseUrl: GROQ_CHAT_URL,
      model: env.groqDiagnosisModel,
    });
  }

  if (env.googleApiKey) {
    providers.push({
      type: "gemini",
      name: "Google Gemini (Backup 2)",
      apiKey: env.googleApiKey,
      model: "gemini-2.5-flash",
    });
  }

  if (providers.length === 0) {
    throw new ApiError(
      500,
      "No AI provider API keys (OMNIROUTER_API_KEY, GROQ_API_KEY, or GOOGLE_API_KEY) configured on backend",
    );
  }

  return providers;
}

/**
 * Resilient completion engine that automatically fails over to the next backup AI agent
 * if any provider experiences downtime, rate limiting, or API errors.
 */
async function resilientChatCompletion(opts: {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const providers = getDiagnosisProviders();
  const errors: string[] = [];

  for (const provider of providers) {
    try {
      if (provider.type === "openai-compatible") {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${provider.apiKey}`,
        };

        if (provider.baseUrl.includes("openrouter")) {
          headers["HTTP-Referer"] = env.publicUrl;
          headers["X-Title"] = FIXIT_TITLE;
        }

        const res = await fetch(provider.baseUrl, {
          method: "POST",
          headers,
          signal: AbortSignal.timeout(5000),
          body: JSON.stringify({
            model: provider.model,
            messages: opts.messages,
            max_tokens: opts.maxTokens ?? 1000,
            temperature: opts.temperature ?? 0.2,
          }),
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => res.statusText);
          throw new Error(`HTTP ${res.status}: ${detail.slice(0, 150)}`);
        }

        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content;
        if (!content) {
          throw new Error("Provider returned empty content");
        }
        console.log(`[AI Service] Success using provider: ${provider.name} (${provider.model})`);
        return content;
      } else if (provider.type === "gemini") {
        const client = new GoogleGenerativeAI(provider.apiKey);
        
        let systemPrompt = "";
        let promptText = "";
        for (const msg of opts.messages) {
          const contentStr = typeof msg.content === "string"
            ? msg.content
            : msg.content.map(c => c.type === "text" ? c.text : "[Image item]").join("\n");
          if (msg.role === "system") {
            systemPrompt += contentStr + "\n\n";
          } else {
            promptText += `${msg.role.toUpperCase()}: ${contentStr}\n\n`;
          }
        }
        
        const fullPrompt = (systemPrompt ? `SYSTEM INSTRUCTIONS:\n${systemPrompt}\n\n` : "") + promptText;
        const model = client.getGenerativeModel({ model: provider.model });
        
        const resultPromise = model.generateContent({
          contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
          generationConfig: {
            maxOutputTokens: opts.maxTokens ?? 1000,
            temperature: opts.temperature ?? 0.2,
          },
        });
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Gemini generation timed out after 5000ms")), 5000)
        );
        const result = await Promise.race([resultPromise, timeoutPromise]);
        
        const content = result.response.text();
        if (!content) {
          throw new Error("Gemini returned empty content");
        }
        console.log(`[AI Service] Success using provider: ${provider.name} (${provider.model})`);
        return content;
      }
    } catch (err: any) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(`[AI Fallback] Provider "${provider.name}" failed (${errMsg}). Switching to backup provider...`);
      errors.push(`${provider.name}: ${errMsg}`);
    }
  }

  throw new ApiError(502, `All AI fallback providers failed! Diagnostics: ${errors.join(" | ")}`);
}

/** Stage 2 — AI LLM: full structured diagnosis JSON from problem text + context with resilient multi-provider fallback. */
export async function runGroqDiagnosis(
  systemPrompt: string,
  userMessage: string,
): Promise<string> {
  return resilientChatCompletion({
    maxTokens: 2000,
    temperature: 0.2,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
  });
}

/** Free-form follow-up chat, used by the AI Chat panel on the Diagnose page with resilient multi-provider fallback. */
export async function runGroqChat(
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
): Promise<string> {
  return resilientChatCompletion({
    maxTokens: 600,
    temperature: 0.4,
    messages: [{ role: "system", content: systemPrompt }, ...messages],
  });
}

/**
 * Ported 1:1 from the proven FIXIT_2/backend/app.py `extract_json()` —
 * strips a single pair of ``` fences (and a leading "json" language tag)
 * if the model added them, then parses.
 */
export function extractJson(text: string): unknown {
  let trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    trimmed = trimmed.split("```")[1] ?? trimmed;
    if (trimmed.toLowerCase().startsWith("json")) {
      trimmed = trimmed.slice(4);
    }
    trimmed = trimmed.trim();
  }
  return JSON.parse(trimmed);
}
