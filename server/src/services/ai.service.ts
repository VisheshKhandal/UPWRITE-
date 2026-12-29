import crypto from "crypto";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";
import type { AiAction } from "../validations/ai.validation";
import { AiUsageModel } from "../models/AiUsage";
interface ArticleContext {
  id?: string;
  title: string;
  excerpt?: string | null;
  content: string;
  authorName?: string | null;
}

interface AiRequest {
  action: AiAction;
  article?: ArticleContext;
  articleContent?: string;
  articleDraft?: string;
  selectedText?: string;
  question?: string;
  targetLanguage?: string;
  allowFallback?: boolean;
}
type AiProvider = "openrouter" | "gemini" | "local-fallback";

interface CacheEntry {
  response: string;
  provider: AiProvider;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 24;
const FALLBACK_CACHE_TTL_MS = 1000 * 60 * 5;
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;
const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

const actionPrompts: Record<AiAction, string> = {
  summarize: "Write a concise summary of the article in 4-6 bullets. Focus on understanding, not hype.",
  takeaways: "Extract the most important key takeaways. Make each takeaway specific and useful for later recall.",
  eli15: "Explain the article like the reader is 15: clear, respectful, concrete, and free of jargon where possible.",
  insights: "Turn the article into actionable insights. Include practical ways a reader could apply the knowledge.",
  custom: "Answer the reader's question using only the article as source context. Say when the article does not contain enough evidence.",
  "explain-selection": "Explain the selected passage in context of the full article.",
  "summarize-selection": "Summarize the selected passage in context of the full article.",
  "simplify-selection": "Simplify the selected passage while preserving its meaning and nuance.",
  "translate-selection": "Translate the selected passage contextually, preserving meaning rather than translating word-for-word.",
  "learning-mode": "Create 5-8 useful revision flashcards. Return only valid JSON in this exact shape: {\"flashcards\":[{\"question\":\"...\",\"answer\":\"...\"}]}. Keep questions specific and answers concise. Do not use Markdown or add summary notes.",
  "generate-flashcards": "Create 5-8 concise study flashcards grounded only in the source. Return valid JSON with a flashcards array containing question and answer fields.",
  "generate-notes": "Create concise, structured summary notes grounded only in the source.",
  "writing-clarity": "Review the draft for clarity. Return improvement suggestions and weak sections only; do not rewrite or generate the article.",
  "title-suggestions": "Suggest five accurate title options based on the draft. Do not add claims absent from the draft.",
  "excerpt-suggestions": "Suggest three concise excerpt options based on the draft. Do not invent facts.",
  "tag-suggestions": "Suggest 5-8 relevant knowledge areas based on the draft. Return concise labels only."
};

const createCacheKey = (request: AiRequest) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify(request))
    .digest("hex");

const buildPrompt = (request: AiRequest) => {
  const selected = request.selectedText ? `\nSelected text:\n${request.selectedText}` : "";
  const question = request.question ? `\nReader question:\n${request.question}` : "";
  const targetLanguage = request.targetLanguage ? `\nTarget language: ${request.targetLanguage}` : "";

  const article = request.article ?? { title: request.articleDraft ? "Article draft" : "Article", content: request.articleDraft ?? request.articleContent ?? "" };
  return [
    "You are Upwrite's learning assistant. Help readers understand, retain, and apply knowledge.",
    "Be accurate, concise, warm, and grounded in the provided article. Do not invent facts.",
    actionPrompts[request.action],
    question,
    targetLanguage,
    selected,
    `\nArticle title: ${article.title}`,
    article.excerpt ? `Article excerpt: ${article.excerpt}` : "",
    article.authorName ? `Author: ${article.authorName}` : "",
    `\n${request.articleDraft ? "Article draft" : "Article content"}:\n${article.content}`
  ]
    .filter(Boolean)
    .join("\n");
};

const readGeminiText = (payload: unknown) => {
  const data = payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
};

const readOpenRouterText = (payload: unknown) => {
  const data = payload as {
    choices?: Array<{
      finish_reason?: string;
      message?: {
        content?: string | Array<{ text?: string; content?: string }>;
        refusal?: string;
      };
    }>;
  };
  const message = data.choices?.[0]?.message;
  const content = message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text ?? part?.content ?? ""))
      .join("")
      .trim();
  }
  return "";
};

const parseResetAt = (headers: Headers) => {
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return new Date(Date.now() + seconds * 1000).toISOString();
    const date = new Date(retryAfter);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const reset = headers.get("x-ratelimit-reset") ?? headers.get("x-rate-limit-reset");
  if (!reset) return undefined;

  const numeric = Number(reset);
  if (Number.isFinite(numeric)) {
    return new Date(numeric > 10_000_000_000 ? numeric : numeric * 1000).toISOString();
  }

  const date = new Date(reset);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const buildRateLimitDetails = (provider: "openrouter" | "gemini", response: Response, body: string) => ({
  code: "AI_PRIMARY_RATE_LIMITED",
  provider,
  fallbackProvider: "gemini",
  fallbackAvailable: provider === "openrouter" && !!env.GEMINI_API_KEY,
  resetAt: parseResetAt(response.headers),
  retryAfterSeconds: Number(response.headers.get("retry-after")) || undefined,
  message:
    provider === "openrouter"
      ? "OpenRouter free AI quota is exhausted or temporarily rate-limited."
      : "Gemini fallback is exhausted or temporarily rate-limited.",
  providerMessage: body.slice(0, 500)
});

const stripMarkdown = (value: string) =>
  value
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_>`~\-[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const getSentences = (value: string) =>
  stripMarkdown(value)
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 35)
    .slice(0, 12);

const pickImportantSentences = (value: string, limit: number) => {
  const sentences = getSentences(value);
  const scored = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    const score =
      (lower.includes("important") ? 3 : 0) +
      (lower.includes("because") ? 2 : 0) +
      (lower.includes("therefore") ? 2 : 0) +
      (lower.includes("learn") ? 2 : 0) +
      (lower.includes("understand") ? 2 : 0) +
      Math.max(0, 4 - index * 0.25);
    return { sentence, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.sentence);
};

const buildLocalFallback = (request: AiRequest) => {
  const article = request.article ?? { title: "Article draft", content: request.articleDraft ?? request.articleContent ?? "" };
  const source = request.selectedText?.trim() || article.content;
  const important = pickImportantSentences(source, 6);
  const title = article.title;
  const bullets = important.length ? important : [article.excerpt || `This article explains ${title}.`];

  if (request.action === "learning-mode" || request.action === "generate-flashcards") {
    const flashcards = bullets.slice(0, 5).map((sentence) => {
      const answer = sentence.length > 180 ? `${sentence.slice(0, 177)}...` : sentence;
      return { question: `What is one key idea from "${title}"?`, answer };
    });
    return JSON.stringify({ flashcards });
  }

  if (request.action === "takeaways" || request.action === "insights") {
    return bullets.slice(0, 5).map((sentence) => `- ${sentence}`).join("\n");
  }

  if (request.action === "eli15" || request.action === "simplify-selection") {
    return [
      `Here is the simple version of "${title}":`,
      "",
      ...bullets.slice(0, 4).map((sentence) => `- ${sentence}`)
    ].join("\n");
  }

  if (request.action === "translate-selection") {
    return [
      "Contextual translation needs the AI provider, but the current free-tier limit is exhausted.",
      "",
      "Selected meaning to preserve:",
      request.selectedText || bullets[0]
    ].join("\n");
  }

  if (request.action === "custom") {
    return [
      "The AI provider is rate-limited, so here is the closest article-grounded answer available locally:",
      "",
      ...bullets.slice(0, 4).map((sentence) => `- ${sentence}`)
    ].join("\n");
  }

  return [
    `## ${title}`,
    "",
    ...bullets.slice(0, 5).map((sentence) => `- ${sentence}`)
  ].join("\n");
};

const isRateLimitResponse = (status: number, body: string) =>
  status === 429 || body.toLowerCase().includes("quota") || body.toLowerCase().includes("rate limit");

export interface OpenRouterCompletionOptions {
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  excludeReasoning?: boolean;
  maxAttempts?: number;
}

export const callOpenRouterMessages = async ({
  messages,
  maxTokens = 2800,
  temperature = 0.25,
  timeoutMs = 45_000,
  excludeReasoning = true,
  maxAttempts = 2
}: OpenRouterCompletionOptions): Promise<{ text: string; model: string }> => {
  if (!env.OPENROUTER_API_KEY) {
    throw new AppError("OpenRouter is not configured on this server.", 503);
  }

  let includeReasoningHint = excludeReasoning;
  let lastError: AppError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response: Response;
    try {
      const payload: Record<string, unknown> = {
        model: env.OPENROUTER_MODEL,
        messages,
        temperature,
        top_p: 0.9,
        max_tokens: maxTokens,
        ...(includeReasoningHint ? { reasoning: { effort: "minimal", exclude: true } } : {})
      };

      response = await fetch(OPENROUTER_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          "HTTP-Referer": env.CLIENT_URL || env.CLIENT_ORIGIN,
          "X-Title": "Upwrite"
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        lastError = new AppError(
          "AI provider timed out while processing your request. Please try again.",
          504
        );
      } else {
        lastError = new AppError("Could not reach the AI provider right now. Please try again.", 502);
      }
      if (attempt < maxAttempts) continue;
      throw lastError;
    }

    if (!response.ok) {
      const body = await response.text();
      if (isRateLimitResponse(response.status, body)) {
        throw new AppError(
          "OpenRouter free AI quota has been reached.",
          429,
          buildRateLimitDetails("openrouter", response, body)
        );
      }

      if (
        response.status === 400 &&
        includeReasoningHint &&
        body.toLowerCase().includes("reasoning") &&
        attempt < maxAttempts
      ) {
        includeReasoningHint = false;
        continue;
      }

      lastError = new AppError(
        "OpenRouter AI response failed. Please try again in a moment.",
        response.status >= 500 ? 502 : 400
      );
      if (response.status >= 500 && attempt < maxAttempts) continue;
      throw lastError;
    }

    const json = (await response.json()) as {
      model?: string;
      choices?: Array<{ finish_reason?: string }>;
    };
    const text = readOpenRouterText(json);
    if (text) {
      return { text, model: json.model || env.OPENROUTER_MODEL };
    }

    console.warn(
      "[OpenRouter] Empty message content returned",
      JSON.stringify({
        attempt,
        model: json?.model ?? env.OPENROUTER_MODEL,
        finishReason: json?.choices?.[0]?.finish_reason ?? null
      })
    );
    lastError = new AppError("OpenRouter returned an empty response. Please try again.", 502);
  }

  throw lastError ?? new AppError("OpenRouter returned an empty response. Please try again.", 502);
};

const callOpenRouter = async (request: AiRequest) => {
  const { text } = await callOpenRouterMessages({
    messages: [{ role: "user", content: buildPrompt(request) }],
    temperature: 0.35,
    maxTokens:
      request.action === "learning-mode" ||
      request.action === "generate-flashcards" ||
      request.action === "generate-notes"
        ? 1600
        : 900
  });
  return text;
};

export const callGeminiMessages = async ({
  messages,
  maxTokens = 2800,
  temperature = 0.25,
  timeoutMs = 38_000
}: {
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<{ text: string; model: string }> => {
  if (!env.GEMINI_API_KEY) {
    throw new AppError("Gemini fallback is not configured on this server.", 503);
  }

  const systemInstruction = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n")
    .trim();

  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
      contents,
      generationConfig: {
        temperature,
        topP: 0.9,
        maxOutputTokens: maxTokens,
        responseMimeType: "application/json"
      }
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response.ok) {
    const body = await response.text();
    if (isRateLimitResponse(response.status, body)) {
      throw new AppError("Gemini fallback quota has been reached.", 429, buildRateLimitDetails("gemini", response, body));
    }
    throw new AppError("Gemini AI response failed. Please try again in a moment.", response.status >= 500 ? 502 : 400);
  }

  const text = readGeminiText(await response.json());
  if (!text) throw new AppError("Gemini returned an empty response. Please try again.", 502);
  return { text, model: env.GEMINI_MODEL };
};

const callGemini = async (request: AiRequest) => {
  if (!env.GEMINI_API_KEY) {
    throw new AppError("Gemini fallback is not configured on this server.", 503);
  }

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: buildPrompt(request) }] }],
      generationConfig: {
        temperature: 0.35,
        topP: 0.9,
        maxOutputTokens: request.action === "learning-mode" || request.action === "generate-flashcards" || request.action === "generate-notes" ? 1600 : 900
      }
    })
  });

  if (!response.ok) {
    const body = await response.text();
    if (isRateLimitResponse(response.status, body)) {
      throw new AppError("Gemini fallback quota has been reached.", 429, buildRateLimitDetails("gemini", response, body));
    }
    throw new AppError("Gemini AI response failed. Please try again in a moment.", response.status >= 500 ? 502 : 400);
  }

  const text = readGeminiText(await response.json());
  if (!text) throw new AppError("Gemini returned an empty response. Please try again.", 502);
  return text;
};

const getUtcDayInfo = () => {
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const resetAt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  ).toISOString();
  const expiresAt = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);
  return { dateKey, resetAt, expiresAt };
};

export const consumeUserAiQuota = (userId: string, actionLabel: string) =>
  consumeAiQuota(userId, actionLabel as AiAction);

export const refundUserAiQuota = (userId: string, dateKey: string) =>
  refundAiQuota(userId, dateKey);

const consumeAiQuota = async (userId: string, action: AiAction) => {
  const limit = env.AI_DAILY_LIMIT;
  const { dateKey, resetAt, expiresAt } = getUtcDayInfo();

  try {
    await AiUsageModel.updateOne(
      { user: userId, dateKey },
      { $setOnInsert: { user: userId, dateKey, count: 0, expiresAt } },
      { upsert: true }
    );
  } catch (error) {
    // Concurrent first request par duplicate-key race safe handle
    if ((error as { code?: number })?.code !== 11000) throw error;
  }

  const updated = await AiUsageModel.findOneAndUpdate(
    { user: userId, dateKey, count: { $lt: limit } },
    { $inc: { count: 1 }, $set: { lastAction: action } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(
      `Daily AI limit reached (${limit} requests/day). Try again after ${resetAt}.`,
      429,
      { code: "AI_USER_QUOTA_EXCEEDED", limit, resetAt }
    );
  }

  return { dateKey, remaining: Math.max(0, limit - updated.count), limit };
};

const refundAiQuota = async (userId: string, dateKey: string) => {
  await AiUsageModel.updateOne(
    { user: userId, dateKey, count: { $gt: 0 } },
    { $inc: { count: -1 } }
  ).catch(() => undefined);
};

export const generateLearningResponse = async (request: AiRequest, userId?: string) => {
  const key = createCacheKey(request);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { response: cached.response, cached: true, source: "cache", provider: cached.provider };
  }

  const quota = userId ? await consumeAiQuota(userId, request.action) : null;

  try {
    const text = await callOpenRouter(request);
    cache.set(key, { response: text, provider: "openrouter", expiresAt: Date.now() + CACHE_TTL_MS });
    return { response: text, cached: false, source: "openrouter", provider: "openrouter", quota };
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 429 && !request.allowFallback) {
      if (userId && quota) await refundAiQuota(userId, quota.dateKey);
      throw error;
    }

    if (request.allowFallback) {
      try {
        const text = await callGemini(request);
        cache.set(key, { response: text, provider: "gemini", expiresAt: Date.now() + CACHE_TTL_MS });
        return { response: text, cached: false, source: "gemini", provider: "gemini", quota };
      } catch (fallbackError) {
        if (fallbackError instanceof AppError && fallbackError.statusCode === 429) {
          if (userId && quota) await refundAiQuota(userId, quota.dateKey);
          throw fallbackError;
        }
      }
    }

    const fallback = buildLocalFallback(request);
    cache.set(key, { response: fallback, provider: "local-fallback", expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS });
    return { response: fallback, cached: false, source: "local-fallback", provider: "local-fallback", quota };
  }
};