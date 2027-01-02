import { GoogleGenAI } from "@google/genai";
import { ApiError } from "../server/errors.js";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash-lite"];
const REQUEST_TIMEOUT_MS = 30_000;

/** Read server-side Gemini config without ever exposing secrets to the browser. */
export function getGeminiConfig() {
  if (typeof window !== "undefined") {
    throw new Error("Gemini client is strictly server-only.");
  }
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const modeEnv = (process.env.GEMINI_API_MODE || "developer").trim().toLowerCase();
  const useVertex = modeEnv === "vertex";
  return { apiKey, model, useVertex, configured: Boolean(apiKey) };
}

export function isGeminiConfigured() {
  return getGeminiConfig().configured;
}

/**
 * Create a GoogleGenAI client for either Gemini Developer API (AI Studio)
 * or Vertex AI Express API depending on key format / GEMINI_API_MODE.
 */
function createClient({ apiKey, useVertex }) {
  return useVertex ? new GoogleGenAI({ vertexai: true, apiKey }) : new GoogleGenAI({ apiKey });
}

function mapGeminiError(err) {
  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  const rawMsg = String(err?.message || "");

  if (/timeout|aborted/i.test(rawMsg)) {
    return new ApiError(504, "AI_TIMEOUT", "ProjectVault AI Assistant took too long to respond. Please try again.");
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg)) {
    return new ApiError(429, "AI_RATE_LIMITED", "The AI service is temporarily busy or quota-limited. Please wait a moment and retry.");
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|invalid api key/i.test(rawMsg)) {
    return new ApiError(503, "AI_AUTH_ERROR", "The Gemini API key is missing, invalid, or lacks permission for the selected model. Please check GEMINI_API_KEY in your environment settings.");
  }
  if (status === 404 || /NOT_FOUND|model.*not found/i.test(rawMsg)) {
    return new ApiError(503, "AI_MODEL_UNAVAILABLE", "The configured Gemini model is unavailable. Check GEMINI_MODEL in environment variables.");
  }
  if (status === 400 && /SAFETY|BLOCKED/i.test(rawMsg)) {
    return new ApiError(400, "AI_SAFETY_BLOCKED", "That request could not be answered due to safety policies. Please rephrase your question.");
  }
  return new ApiError(502, "AI_UNAVAILABLE", "ProjectVault AI Assistant is temporarily unavailable. Please try again in a moment.");
}

/**
 * Generate a grounded assistant reply using the official @google/genai SDK.
 * Accepts dependency-injected `generateFn` for deterministic unit testing.
 */
export async function generateGeminiReply({
  systemInstruction,
  history = [],
  userMessage,
  generateFn = null,
}) {
  const cfg = getGeminiConfig();
  if (!generateFn && !cfg.configured) {
    throw new ApiError(
      503,
      "AI_NOT_CONFIGURED",
      "ProjectVault AI Assistant is not configured yet. Add GEMINI_API_KEY to your server environment variables."
    );
  }

  const contents = [
    ...history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content || "") }],
    })),
    { role: "user", parts: [{ text: String(userMessage || "") }] },
  ];

  const payload = {
    model: cfg.model,
    contents,
    config: {
      systemInstruction,
      temperature: 0.35,
      maxOutputTokens: 1400,
    },
  };

  let timer = null;
  try {
    const invoke = generateFn
      ? () => generateFn(payload, cfg)
      : async () => {
          const ai = createClient(cfg);
          const candidates = [cfg.model, ...FALLBACK_MODELS.filter((m) => m !== cfg.model)];
          let lastErr = null;
          for (const candidate of candidates) {
            try {
              const res = await ai.models.generateContent({ ...payload, model: candidate });
              payload.model = candidate;
              return res;
            } catch (e) {
              lastErr = e;
              const status = Number(e?.status || e?.statusCode || 0);
              if (status === 404 || /no longer available|not found/i.test(String(e?.message || ""))) {
                continue;
              }
              throw e;
            }
          }
          throw lastErr;
        };

    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("AI request timeout")), REQUEST_TIMEOUT_MS);
    });

    const response = await Promise.race([invoke(), timeout]);
    const text = String(response?.text || "").trim();
    if (!text) {
      throw new ApiError(502, "AI_EMPTY_RESPONSE", "ProjectVault AI Assistant returned an empty response. Please try rephrasing your question.");
    }
    return {
      text,
      model: payload.model,
      usage: response?.usageMetadata
        ? {
            promptTokens: response.usageMetadata.promptTokenCount ?? null,
            outputTokens: response.usageMetadata.candidatesTokenCount ?? null,
            totalTokens: response.usageMetadata.totalTokenCount ?? null,
          }
        : null,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw mapGeminiError(err);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
