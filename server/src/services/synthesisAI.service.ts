import crypto from "crypto";
import { z } from "zod";
import {
  SYNTHESIS_MAX_CONCEPTS,
  SYNTHESIS_MAX_CONNECTIONS,
  SYNTHESIS_MAX_SECTIONS,
  SYNTHESIS_SECTION_CONTENT_MAX_LENGTH,
  SynthesisConnectionRelationship,
  SynthesisContentOrigin,
  SynthesisModel,
  SynthesisStatus,
  SynthesisSuggestionStatus
} from "../models/Synthesis";
import { AppError } from "../utils/AppError";
import type {
  AnalyzeSynthesisInput,
  AssistSynthesisInput,
  GenerateSynthesisInput
} from "../validations/synthesis.validation";
import {
  callGeminiMessages,
  callOpenRouterMessages,
  consumeUserAiQuota,
  refundUserAiQuota
} from "./ai.service";
import { env } from "../config/env";
import {
  normalizePassagePosition,
  synthesisCitationService,
  type SynthesisCitationRecord
} from "./synthesisCitation.service";
import {
  synthesisSourceService,
  type HydratedSourceItem
} from "./synthesisSource.service";

const PROMPT_VERSION = "synthesis-v1";
const MAX_TOTAL_CONTEXT_CHARS = 14_000;
const MAX_ITEM_TEXT_CHARS = 900;
const ANALYSIS_CACHE_TTL_MS = 15 * 60 * 1000;
const ANALYSIS_CACHE_MAX_ENTRIES = 200;

interface CachedAnalysisEntry {
  expiresAt: number;
  value: {
    concepts: Array<{
      id: string;
      name: string;
      description: string;
      sourceItemIds: string[];
      status: SynthesisSuggestionStatus;
      origin: "ai";
      position: number;
    }>;
    connections: Array<{
      id: string;
      fromConceptId: string;
      toConceptId: string;
      relationship: SynthesisConnectionRelationship;
      explanation: string;
      status: SynthesisSuggestionStatus;
    }>;
    contradictions: string[];
    missingContext: string[];
    suggestedOutline: Array<{ heading: string; purpose: string }>;
  };
}

const analysisCache = new Map<string, CachedAnalysisEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

const setBoundedAnalysisCache = (key: string, entry: CachedAnalysisEntry) => {
  const now = Date.now();
  if (analysisCache.size >= ANALYSIS_CACHE_MAX_ENTRIES) {
    for (const [k, v] of analysisCache.entries()) {
      if (v.expiresAt <= now) analysisCache.delete(k);
    }
    if (analysisCache.size >= ANALYSIS_CACHE_MAX_ENTRIES) {
      const oldestKey = analysisCache.keys().next().value;
      if (oldestKey) analysisCache.delete(oldestKey);
    }
  }
  analysisCache.set(key, entry);
};

const hashRequestKey = (parts: Record<string, unknown>) =>
  crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);

const resolveRequestId = (candidate?: string): string => {
  if (candidate && /^[a-zA-Z0-9_-]{1,64}$/.test(candidate)) return candidate;
  return `syn_${crypto.randomUUID().slice(0, 12)}`;
};

const throwRevisionConflict = (currentRevision: number, message: string): never => {
  throw new AppError(message, 409, {
    code: "SYNTHESIS_REVISION_CONFLICT",
    currentRevision
  });
};

const analyzeOutputSchema = z.object({
  concepts: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(550).default(""),
        sourceAliases: z.array(z.string().trim().min(1).max(16)).max(30).default([])
      })
    )
    .min(1)
    .max(SYNTHESIS_MAX_CONCEPTS),
  connections: z
    .array(
      z.object({
        fromConceptId: z.string().trim().min(1).max(40),
        toConceptId: z.string().trim().min(1).max(40),
        relationship: z
          .enum([
            "related",
            "similar",
            "supporting",
            "complementary",
            "contradiction",
            "dependency"
          ])
          .default("related"),
        explanation: z.string().trim().max(480).default("")
      })
    )
    .max(SYNTHESIS_MAX_CONNECTIONS)
    .default([]),
  contradictions: z.array(z.string().trim().min(1).max(480)).max(10).default([]),
  missingContext: z.array(z.string().trim().min(1).max(480)).max(10).default([]),
  suggestedOutline: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(140),
        purpose: z.string().trim().max(300).default("")
      })
    )
    .max(12)
    .default([])
});

const generateOutputSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  overview: z.string().trim().max(1000).optional(),
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(160),
        content: z.string().trim().min(1).max(SYNTHESIS_SECTION_CONTENT_MAX_LENGTH),
        sourceAliases: z.array(z.string().trim().min(1).max(16)).max(20).default([])
      })
    )
    .min(1)
    .max(SYNTHESIS_MAX_SECTIONS),
  takeaways: z.array(z.string().trim().min(1).max(500)).max(12).default([]),
  openQuestions: z.array(z.string().trim().min(1).max(500)).max(12).default([]),
  reflectionPrompts: z.array(z.string().trim().min(1).max(300)).max(8).default([])
});

const assistOutputSchema = z.object({
  suggestion: z.string().trim().min(1).max(6000),
  notes: z.string().trim().max(1200).optional(),
  sourceAliases: z.array(z.string().trim().min(1).max(16)).max(15).default([]),
  followUpQuestions: z.array(z.string().trim().min(1).max(240)).max(5).default([])
});

const clip = (text: string | undefined, maxLen: number): string => {
  const normalized = (text ?? "").replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
};

const toCleanStringList = (raw: unknown, maxItems: number, maxLen: number): string[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (typeof entry === "string") return clip(entry, maxLen);
      if (entry && typeof entry === "object") {
        const record = entry as Record<string, unknown>;
        const candidate = record.text ?? record.point ?? record.question ?? record.prompt ?? record.summary;
        if (typeof candidate === "string") return clip(candidate, maxLen);
      }
      return "";
    })
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
};

const toAliasList = (raw: unknown, maxItems = 20): string[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" || typeof item === "number" ? String(item).trim() : ""))
    .filter((item) => item.length > 0 && item.length <= 16)
    .slice(0, maxItems);
};

const normalizeRawAiPayload = (raw: unknown): unknown => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const obj = { ...(raw as Record<string, unknown>) };

  if (typeof obj.title === "string") {
    const trimmedTitle = clip(obj.title, 180);
    if (trimmedTitle) obj.title = trimmedTitle;
    else delete obj.title;
  } else if (obj.title === null) {
    delete obj.title;
  }

  if (typeof obj.overview === "string") {
    obj.overview = clip(obj.overview, 1000);
  } else if (obj.overview === null) {
    delete obj.overview;
  }

  if (Array.isArray(obj.concepts)) {
    obj.concepts = obj.concepts
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
      .slice(0, SYNTHESIS_MAX_CONCEPTS)
      .map((entry, idx) => ({
        id:
          typeof entry.id === "string" || typeof entry.id === "number"
            ? clip(String(entry.id), 40) || `c${idx + 1}`
            : `c${idx + 1}`,
        name: typeof entry.name === "string" ? clip(entry.name, 120) : "",
        description: typeof entry.description === "string" ? clip(entry.description, 550) : "",
        sourceAliases: toAliasList(entry.sourceAliases, 30)
      }))
      .filter((entry) => entry.name.length > 0);
  }

  if (Array.isArray(obj.connections)) {
    const validRelationships = new Set([
      "related",
      "similar",
      "supporting",
      "complementary",
      "contradiction",
      "dependency"
    ]);
    obj.connections = obj.connections
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
      .slice(0, SYNTHESIS_MAX_CONNECTIONS)
      .map((entry) => ({
        fromConceptId:
          typeof entry.fromConceptId === "string" || typeof entry.fromConceptId === "number"
            ? clip(String(entry.fromConceptId), 40)
            : "",
        toConceptId:
          typeof entry.toConceptId === "string" || typeof entry.toConceptId === "number"
            ? clip(String(entry.toConceptId), 40)
            : "",
        relationship:
          typeof entry.relationship === "string" &&
          validRelationships.has(entry.relationship.trim().toLowerCase())
            ? entry.relationship.trim().toLowerCase()
            : "related",
        explanation: typeof entry.explanation === "string" ? clip(entry.explanation, 480) : ""
      }))
      .filter((entry) => entry.fromConceptId.length > 0 && entry.toConceptId.length > 0);
  }

  if (Array.isArray(obj.suggestedOutline)) {
    obj.suggestedOutline = obj.suggestedOutline
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
      .slice(0, 12)
      .map((entry) => ({
        heading: typeof entry.heading === "string" ? clip(entry.heading, 140) : "",
        purpose: typeof entry.purpose === "string" ? clip(entry.purpose, 300) : ""
      }))
      .filter((entry) => entry.heading.length > 0);
  }

  if (Array.isArray(obj.sections)) {
    obj.sections = obj.sections
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
      .slice(0, SYNTHESIS_MAX_SECTIONS)
      .map((entry, idx) => {
        const rawHeading = typeof entry.heading === "string" ? clip(entry.heading, 160) : "";
        const rawContent =
          typeof entry.content === "string"
            ? entry.content.trim().slice(0, SYNTHESIS_SECTION_CONTENT_MAX_LENGTH)
            : "";
        return {
          heading: rawHeading || `Section ${idx + 1}`,
          content: rawContent,
          sourceAliases: toAliasList(entry.sourceAliases, 20)
        };
      })
      .filter((entry) => entry.content.length > 0);
  }

  if ("contradictions" in obj) {
    obj.contradictions = toCleanStringList(obj.contradictions, 10, 480);
  }
  if ("missingContext" in obj) {
    obj.missingContext = toCleanStringList(obj.missingContext, 10, 480);
  }
  if ("takeaways" in obj) {
    obj.takeaways = toCleanStringList(obj.takeaways, 12, 500);
  }
  if ("openQuestions" in obj) {
    obj.openQuestions = toCleanStringList(obj.openQuestions, 12, 500);
  }
  if ("reflectionPrompts" in obj) {
    obj.reflectionPrompts = toCleanStringList(obj.reflectionPrompts, 8, 300);
  }
  if ("followUpQuestions" in obj) {
    obj.followUpQuestions = toCleanStringList(obj.followUpQuestions, 5, 240);
  }
  if ("sourceAliases" in obj) {
    obj.sourceAliases = toAliasList(obj.sourceAliases, 15);
  }

  if (Array.isArray(obj.notes)) {
    obj.notes = toCleanStringList(obj.notes, 8, 300).join("\n");
  } else if (obj.notes === null) {
    delete obj.notes;
  } else if (typeof obj.notes === "string") {
    obj.notes = clip(obj.notes, 1200);
  }

  if (typeof obj.suggestion === "string") {
    obj.suggestion = obj.suggestion.trim().slice(0, 6000);
  }

  return obj;
};

const extractJsonObject = (rawText: string): unknown => {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    const firstBrace = stripped.indexOf("{");
    const lastBrace = stripped.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
      } catch {
        // Fall through to explicit error
      }
    }
    throw new AppError("AI returned an invalid structured response. Please try again.", 502);
  }
};

export const estimatePromptTokens = (text: string): number => Math.ceil(text.length / 4);

/**
 * Prepares bounded, source-attributed context with deterministic short aliases (`S1..Sn`).
 * Distinguishes article highlights from personal user notes and respects context budgets.
 */
export const prepareSourceContext = (hydratedSources: readonly HydratedSourceItem[]) => {
  const availableItems = hydratedSources.filter((item) => item.available);
  const aliasToItem = new Map<string, HydratedSourceItem>();
  const contextEntries: Array<{
    alias: string;
    itemType: "highlight" | "note";
    articleTitle: string;
    authorName: string;
    tags: string[];
    text: string;
  }> = [];

  let usedChars = 0;

  for (let i = 0; i < availableItems.length; i += 1) {
    const item = availableItems[i];
    const rawText = item.itemType === "highlight" ? item.text : item.body;
    const clippedText = clip(rawText, MAX_ITEM_TEXT_CHARS);
    if (!clippedText) continue;

    if (usedChars + clippedText.length > MAX_TOTAL_CONTEXT_CHARS && contextEntries.length >= 3) {
      break;
    }

    const alias = `S${contextEntries.length + 1}`;
    aliasToItem.set(alias, item);
    usedChars += clippedText.length;

    contextEntries.push({
      alias,
      itemType: item.itemType,
      articleTitle: item.article?.title ?? "Untitled article",
      authorName: item.article?.author?.name ?? item.article?.author?.username ?? "Upwrite writer",
      tags: item.article?.tags ?? [],
      text: clippedText
    });
  }

  return {
    availableCount: availableItems.length,
    includedCount: contextEntries.length,
    truncatedCount: Math.max(0, availableItems.length - contextEntries.length),
    estimatedTokens: estimatePromptTokens(JSON.stringify(contextEntries)),
    aliasToItem,
    contextEntries
  };
};

const runGuardedJsonCompletion = async <T>(options: {
  userId: string;
  actionLabel: string;
  requestId: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  maxTokens: number;
}): Promise<{ data: T; model: string }> => {
  const quota = await consumeUserAiQuota(options.userId, options.actionLabel);
  const maxAttempts = 2;
  const startedAt = Date.now();
  let lastError: unknown;

  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        let completion: { text: string; model: string };
        try {
          // Let this outer loop own retries so we never multiply attempt counts (2x2) and blow HTTP timeouts.
          completion = await callOpenRouterMessages({
            messages: [
              { role: "system", content: options.systemPrompt },
              { role: "user", content: options.userPrompt }
            ],
            maxTokens: options.maxTokens,
            temperature: attempt === 1 ? 0.25 : 0.15,
            timeoutMs: 38_000,
            maxAttempts: 1
          });
        } catch (openRouterError) {
          if (!env.GEMINI_API_KEY) throw openRouterError;
          completion = await callGeminiMessages({
            messages: [
              { role: "system", content: options.systemPrompt },
              { role: "user", content: options.userPrompt }
            ],
            maxTokens: options.maxTokens,
            temperature: attempt === 1 ? 0.25 : 0.15,
            timeoutMs: 38_000
          });
        }

        const { text, model } = completion;

        const parsedJson = normalizeRawAiPayload(extractJsonObject(text));
        const validated = options.schema.safeParse(parsedJson);
        if (!validated.success) {
          console.warn(
            "[SynthesisAI] Schema validation failed",
            JSON.stringify({
              requestId: options.requestId,
              action: options.actionLabel,
              attempt,
              issues: validated.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), code: i.code }))
            })
          );
          throw new AppError(
            "AI response did not match the expected structure. Please try again.",
            502,
            { code: "AI_SCHEMA_INVALID", requestId: options.requestId }
          );
        }
        return { data: validated.data, model };
      } catch (error) {
        lastError = error;
        const status = error instanceof AppError ? error.statusCode : 500;
        // Retry once only on transient upstream/format failures (502/500), never on 429 quota or 504 timeout.
        const retryable = status === 502 || status === 500;
        if (attempt < maxAttempts && retryable) {
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  } catch (error) {
    const status = error instanceof AppError ? error.statusCode : 500;
    console.warn(
      "[SynthesisAI] Completion failed",
      JSON.stringify({
        requestId: options.requestId,
        action: options.actionLabel,
        status,
        durationMs: Date.now() - startedAt,
        reason: error instanceof Error ? error.message : "unknown"
      })
    );
    // Refund quota on upstream timeout, provider error, rate limit, or malformed model output
    await refundUserAiQuota(options.userId, quota.dateKey);
    throw error;
  }
};

const withInFlightDedupe = async <T>(key: string, task: () => Promise<T>): Promise<T> => {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = task().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
};

const SYSTEM_BASE_RULES = [
  "You are Upwrite's Synthesis assistant.",
  "Your role is to help the user connect ideas across their own selected highlights and personal notes.",
  "STRICT RULES:",
  "1. Only use information present in the provided source items.",
  "2. Never invent facts, statistics, personal experiences, or source aliases.",
  "3. Clearly respect the boundary between published article highlights (itemType: highlight) and the user's personal notes (itemType: note).",
  "4. Reference sources strictly by their exact alias (e.g., S1, S2). If evidence is missing, explicitly mention the gap.",
  "5. Output ONLY valid JSON with no markdown code fences or commentary outside JSON."
].join("\n");

export const synthesisAIService = {
  /**
   * Stage 1-4: Discovers concepts, inter-concept relationships, contradictions, missing context, and outline.
   */
  async analyzeSources(synthesisId: string, userId: string, input: AnalyzeSynthesisInput) {
    const requestId = resolveRequestId(input.clientRequestId);
    const dedupeKey = `analyze:${userId}:${synthesisId}:${hashRequestKey({
      focusTopic: input.focusTopic ?? "",
      preserveAccepted: input.preserveAccepted,
      expectedRevision: input.expectedRevision ?? null
    })}`;
    return withInFlightDedupe(dedupeKey, async () => {
      const existing = await SynthesisModel.findOne({
        _id: synthesisId,
        user: userId,
        deletedAt: { $exists: false }
      }).lean();

      if (!existing) throw new AppError("Synthesis document not found.", 404);
      if (existing.status === SynthesisStatus.ARCHIVED) {
        throw new AppError("Restore this archived synthesis before analyzing sources.", 400);
      }

      const currentRevision = existing.revision ?? 1;
      if (input.expectedRevision !== undefined && input.expectedRevision !== currentRevision) {
        throwRevisionConflict(
          currentRevision,
          "This synthesis changed before analysis started. Reload the latest version and try again."
        );
      }
      const baseRevision = currentRevision;

      const { hydratedSources } = await synthesisSourceService.hydrateSourceMaterial(
        userId,
        existing.sourceItems ?? []
      );
      const prepared = prepareSourceContext(hydratedSources);
      if (prepared.includedCount === 0) {
        throw new AppError(
          "Select at least one available highlight or note before analyzing concepts.",
          400
        );
      }

      const cacheKey = crypto
        .createHash("sha256")
        .update(
          JSON.stringify({
            userId,
            focusTopic: input.focusTopic ?? "",
            entries: prepared.contextEntries
          })
        )
        .digest("hex");

      let resultData: CachedAnalysisEntry["value"];
      const cached = analysisCache.get(cacheKey);

      if (cached && cached.expiresAt > Date.now()) {
        resultData = cached.value;
      } else {
        const userPrompt = JSON.stringify({
          task: "Analyze selected highlights and notes to suggest core concepts, connections between concepts, contradictions, missing context, and an outline.",
          title: existing.title,
          focusTopic: input.focusTopic || undefined,
          sources: prepared.contextEntries,
          requiredJsonShape: {
            concepts: [
              {
                id: "c1",
                name: "Short concept name",
                description: "Concise grounded summary",
                sourceAliases: ["S1", "S2"]
              }
            ],
            connections: [
              {
                fromConceptId: "c1",
                toConceptId: "c2",
                relationship: "related | similar | supporting | complementary | contradiction | dependency",
                explanation: "Why these concepts connect based on the sources"
              }
            ],
            contradictions: ["Optional tension or disagreement observed across sources"],
            missingContext: ["Optional gap where sources are insufficient"],
            suggestedOutline: [{ heading: "Section title", purpose: "What this section covers" }]
          }
        });

        const { data } = await runGuardedJsonCompletion({
          userId,
          actionLabel: "synthesis-analyze",
          requestId,
          systemPrompt: SYSTEM_BASE_RULES,
          userPrompt,
          schema: analyzeOutputSchema,
          maxTokens: 3000
        });

        // Map temporary AI concept IDs to stable UUIDs and validate every sourceAlias against aliasToItem
        const tempToRealConceptId = new Map<string, string>();
        const mappedConcepts = data.concepts.map((concept, index) => {
          const realId = `con_${crypto.randomUUID().slice(0, 8)}`;
          tempToRealConceptId.set(concept.id, realId);

          const verifiedItemIds = Array.from(
            new Set(
              concept.sourceAliases
                .map((alias) => prepared.aliasToItem.get(alias)?.itemId)
                .filter((id): id is string => Boolean(id))
            )
          );

          return {
            id: realId,
            name: concept.name,
            description: concept.description,
            sourceItemIds: verifiedItemIds,
            status: SynthesisSuggestionStatus.SUGGESTED,
            origin: "ai" as const,
            position: index
          };
        });

        const mappedConnections = data.connections
          .map((conn) => {
            const fromConceptId = tempToRealConceptId.get(conn.fromConceptId);
            const toConceptId = tempToRealConceptId.get(conn.toConceptId);
            if (!fromConceptId || !toConceptId || fromConceptId === toConceptId) return null;
            return {
              id: `rel_${crypto.randomUUID().slice(0, 8)}`,
              fromConceptId,
              toConceptId,
              relationship: conn.relationship as SynthesisConnectionRelationship,
              explanation: conn.explanation,
              status: SynthesisSuggestionStatus.SUGGESTED
            };
          })
          .filter((item): item is NonNullable<typeof item> => Boolean(item));

        resultData = {
          concepts: mappedConcepts,
          connections: mappedConnections,
          contradictions: data.contradictions,
          missingContext: data.missingContext,
          suggestedOutline: data.suggestedOutline
        };

        setBoundedAnalysisCache(cacheKey, {
          expiresAt: Date.now() + ANALYSIS_CACHE_TTL_MS,
          value: resultData
        });
      }

      // Preserve user-created or already-accepted concepts when re-analyzing if requested
      const existingAcceptedOrUserConcepts = input.preserveAccepted
        ? (existing.concepts ?? []).filter(
            (c) => c.origin === "user" || c.status === SynthesisSuggestionStatus.ACCEPTED
          )
        : [];
      const existingNames = new Set(
        existingAcceptedOrUserConcepts.map((c) => c.name.trim().toLowerCase())
      );

      const mergedConcepts = [
        ...existingAcceptedOrUserConcepts,
        ...resultData.concepts.filter((c) => !existingNames.has(c.name.trim().toLowerCase()))
      ].map((concept, idx) => ({ ...concept, position: idx }));

      const mergedConceptIds = new Set(mergedConcepts.map((c) => c.id));
      const existingAcceptedConnections = input.preserveAccepted
        ? (existing.connections ?? []).filter(
            (conn) =>
              conn.status === SynthesisSuggestionStatus.ACCEPTED &&
              mergedConceptIds.has(conn.fromConceptId) &&
              mergedConceptIds.has(conn.toConceptId)
          )
        : [];

      const mergedConnections = [
        ...existingAcceptedConnections,
        ...resultData.connections.filter(
          (conn) =>
            mergedConceptIds.has(conn.fromConceptId) && mergedConceptIds.has(conn.toConceptId)
        )
      ];

      // Atomically verify revision has not moved during the AI call to prevent silently overwriting user edits.
      const updated = await SynthesisModel.findOneAndUpdate(
        {
          _id: synthesisId,
          user: userId,
          deletedAt: { $exists: false },
          revision: baseRevision
        },
        {
          $set: {
            concepts: mergedConcepts,
            connections: mergedConnections,
            contradictions: resultData.contradictions,
            missingContext: resultData.missingContext
          },
          $inc: { revision: 1 }
        },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) {
        const latest = await SynthesisModel.findOne({
          _id: synthesisId,
          user: userId,
          deletedAt: { $exists: false }
        })
          .select("revision")
          .lean();
        if (!latest) throw new AppError("Synthesis document not found.", 404);
        throwRevisionConflict(
          latest.revision ?? 1,
          "Your synthesis changed while analysis was running. Reload the latest version and retry to avoid losing edits."
        );
      }

      return {
        synthesis: updated,
        suggestedOutline: resultData.suggestedOutline,
        contextMeta: {
          includedCount: prepared.includedCount,
          truncatedCount: prepared.truncatedCount,
          estimatedTokens: prepared.estimatedTokens
        },
        requestId
      };
    });
  },

  /**
   * Stage 5-9: Generates an editable draft structure with verified source citations.
   * Never auto-publishes and never silently overwrites non-empty user content unless `replaceExistingSections` is true.
   */
  async generateDraft(synthesisId: string, userId: string, input: GenerateSynthesisInput) {
    const requestId = resolveRequestId(input.clientRequestId);
    const dedupeKey = `generate:${userId}:${synthesisId}:${hashRequestKey({
      tone: input.tone,
      customHeadings: input.customHeadings ?? [],
      includeReflectionPrompts: input.includeReflectionPrompts,
      replaceExistingSections: input.replaceExistingSections,
      expectedRevision: input.expectedRevision ?? null
    })}`;
    return withInFlightDedupe(dedupeKey, async () => {
      const existing = await SynthesisModel.findOne({
        _id: synthesisId,
        user: userId,
        deletedAt: { $exists: false }
      }).lean();

      if (!existing) throw new AppError("Synthesis document not found.", 404);
      if (existing.status === SynthesisStatus.ARCHIVED) {
        throw new AppError("Restore this archived synthesis before generating a draft.", 400);
      }

      const currentRevision = existing.revision ?? 1;
      if (input.expectedRevision !== undefined && input.expectedRevision !== currentRevision) {
        throwRevisionConflict(
          currentRevision,
          "This synthesis changed before generation started. Reload the latest version and try again."
        );
      }
      const baseRevision = currentRevision;

      const { hydratedSources } = await synthesisSourceService.hydrateSourceMaterial(
        userId,
        existing.sourceItems ?? []
      );
      const prepared = prepareSourceContext(hydratedSources);
      if (prepared.includedCount === 0) {
        throw new AppError(
          "Select at least one available highlight or note before generating a synthesis draft.",
          400
        );
      }

      const activeConcepts = (existing.concepts ?? [])
        .filter((c) => c.status !== SynthesisSuggestionStatus.REJECTED)
        .map((c) => ({
          name: c.name,
          description: c.description ?? ""
        }));

      const userPrompt = JSON.stringify({
        task: "Generate a structured, editable synthesis draft grounded strictly in the provided source items.",
        currentTitle: existing.title,
        customHeadings: input.customHeadings?.length ? input.customHeadings : undefined,
        tone: input.tone ?? "analytical",
        conceptsToCover: activeConcepts.length ? activeConcepts : undefined,
        includeReflectionPrompts: input.includeReflectionPrompts !== false,
        sources: prepared.contextEntries,
        requiredJsonShape: {
          title: "Specific, accurate title",
          overview: "2-3 sentence synthesis overview",
          sections: [
            {
              heading: "Section heading",
              content: "Clear synthesis prose in Markdown connecting the sources without inventing facts.",
              sourceAliases: ["S1", "S2"]
            }
          ],
          takeaways: ["Key grounded takeaway"],
          openQuestions: ["Unresolved question worth exploring"],
          reflectionPrompts: [
            "Optional question prompting the user's own understanding"
          ]
        }
      });

      const { data, model } = await runGuardedJsonCompletion({
        userId,
        actionLabel: "synthesis-generate",
        requestId,
        systemPrompt: SYSTEM_BASE_RULES,
        userPrompt,
        schema: generateOutputSchema,
        maxTokens: 3800
      });

      // Stage 7 & 8: Resolve verified source aliases into real SynthesisCitation records
      const workingCitations: SynthesisCitationRecord[] = (existing.citations ?? []).map((c) => {
        const normalizedPassage = normalizePassagePosition(c.passagePosition);
        return {
          id: c.id,
          sourceType: "article" as const,
          sourceId: String(c.sourceId),
          ...(c.highlightId ? { highlightId: String(c.highlightId) } : {}),
          ...(c.noteId ? { noteId: String(c.noteId) } : {}),
          ...(normalizedPassage ? { passagePosition: normalizedPassage } : {}),
          ...(c.snapshot ? { snapshot: c.snapshot } : {})
        };
      });

      const generatedSections = data.sections.map((section, idx) => {
        const citationIds = Array.from(
          new Set(
            section.sourceAliases
              .map((alias) => prepared.aliasToItem.get(alias))
              .filter((item): item is HydratedSourceItem => Boolean(item))
              .map((item) =>
                synthesisCitationService.upsertCitationForSourceItem(item, workingCitations).id
              )
          )
        );

        return {
          id: `sec_${crypto.randomUUID().slice(0, 8)}`,
          heading: section.heading,
          content: section.content,
          contentOrigin: SynthesisContentOrigin.AI,
          citationIds,
          position: idx
        };
      });

      const existingHasContent = (existing.sections ?? []).some((s) => Boolean(s.content?.trim()));
      const finalSections =
        !existingHasContent || input.replaceExistingSections
          ? generatedSections
          : [...(existing.sections ?? []), ...generatedSections].map((s, idx) => ({
              ...s,
              position: idx
            }));

      const shouldUpdateTitle =
        Boolean(data.title?.trim()) &&
        (!existing.title?.trim() ||
          existing.title.trim().toLowerCase() === "untitled synthesis" ||
          input.replaceExistingSections);

      const reflectionAnswers =
        data.reflectionPrompts.length > 0 && !(existing.reflectionAnswers?.length)
          ? data.reflectionPrompts.slice(0, 6).map((prompt, index) => ({
              promptId: `rp_${index + 1}`,
              prompt: clip(prompt, 240),
              answer: ""
            }))
          : existing.reflectionAnswers ?? [];

      // Atomically verify revision has not moved during draft generation.
      const updated = await SynthesisModel.findOneAndUpdate(
        {
          _id: synthesisId,
          user: userId,
          deletedAt: { $exists: false },
          revision: baseRevision
        },
        {
          $set: {
            ...(shouldUpdateTitle ? { title: clip(data.title!.trim(), 180) } : {}),
            ...(!existing.description?.trim() && data.overview?.trim()
              ? { description: clip(data.overview.trim(), 500) }
              : {}),
            sections: finalSections,
            citations: workingCitations,
            takeaways: data.takeaways.slice(0, 10).map((t) => clip(t, 400)),
            openQuestions: data.openQuestions.slice(0, 10).map((q) => clip(q, 400)),
            reflectionAnswers,
            generationMetadata: {
              model,
              promptVersion: PROMPT_VERSION,
              generatedAt: new Date()
            }
          },
          $inc: { revision: 1 }
        },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) {
        const latest = await SynthesisModel.findOne({
          _id: synthesisId,
          user: userId,
          deletedAt: { $exists: false }
        })
          .select("revision")
          .lean();
        if (!latest) throw new AppError("Synthesis document not found.", 404);
        throwRevisionConflict(
          latest.revision ?? 1,
          "Your synthesis changed while the draft was generating. Reload the latest version and retry to avoid losing edits."
        );
      }

      return {
        synthesis: updated,
        contextMeta: {
          includedCount: prepared.includedCount,
          truncatedCount: prepared.truncatedCount,
          estimatedTokens: prepared.estimatedTokens
        },
        requestId
      };
    });
  },

  /**
   * Contextual section-level AI writing assistance (returns suggestions without overwriting user edits).
   */
  async assistSection(synthesisId: string, userId: string, input: AssistSynthesisInput) {
    const requestId = resolveRequestId(input.clientRequestId);
    const existing = await SynthesisModel.findOne({
      _id: synthesisId,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!existing) throw new AppError("Synthesis document not found.", 404);
    if (existing.status === SynthesisStatus.ARCHIVED) {
      throw new AppError("Restore this archived synthesis before requesting AI assistance.", 400);
    }

    const { hydratedSources } = await synthesisSourceService.hydrateSourceMaterial(
      userId,
      existing.sourceItems ?? []
    );
    const prepared = prepareSourceContext(hydratedSources);

    const targetSection = input.sectionId
      ? (existing.sections ?? []).find((s) => s.id === input.sectionId)
      : undefined;
    const secondarySection = input.secondarySectionId
      ? (existing.sections ?? []).find((s) => s.id === input.secondarySectionId)
      : undefined;

    const actionInstructions: Record<AssistSynthesisInput["action"], string> = {
      "explain-concept": "Explain the selected concept or passage clearly using only the attached sources.",
      "connect-sections": "Write a concise transition or explanation showing how these two sections relate conceptually.",
      "find-repetition": "Identify repeated or overlapping points across the section and suggest how to tighten them.",
      "improve-clarity": "Suggest a clearer, tighter rewrite of the provided passage while preserving meaning and source fidelity.",
      "suggest-example": "Suggest a concrete example grounded in the provided sources (or state clearly if sources lack one).",
      "check-unsupported": "Identify any claims in the section text that lack support in the attached sources.",
      "suggest-questions": "Suggest thoughtful follow-up questions to deepen the reader's understanding."
    };

    const userPrompt = JSON.stringify({
      task: actionInstructions[input.action],
      synthesisTitle: existing.title,
      targetSection: targetSection
        ? { heading: targetSection.heading, content: clip(targetSection.content, 3000) }
        : undefined,
      secondarySection: secondarySection
        ? { heading: secondarySection.heading, content: clip(secondarySection.content, 2000) }
        : undefined,
      selectedText: input.selectedText ? clip(input.selectedText, 2000) : undefined,
      customPrompt: input.customPrompt ? clip(input.customPrompt, 500) : undefined,
      sources: prepared.contextEntries,
      requiredJsonShape: {
        suggestion: "Clear, actionable suggestion or draft text",
        notes: "Brief explanation of source grounding or gaps",
        sourceAliases: ["S1"],
        followUpQuestions: ["Optional follow-up question"]
      }
    });

    const { data, model } = await runGuardedJsonCompletion({
      userId,
      actionLabel: `synthesis-${input.action}`,
      requestId,
      systemPrompt: SYSTEM_BASE_RULES,
      userPrompt,
      schema: assistOutputSchema,
      maxTokens: 2200
    });

    const referencedSources = data.sourceAliases
      .map((alias) => prepared.aliasToItem.get(alias))
      .filter((item): item is HydratedSourceItem => Boolean(item))
      .map((item) => ({
        itemId: item.itemId,
        itemType: item.itemType,
        sourceId: item.sourceId,
        articleTitle: item.article?.title
      }));

    return {
      action: input.action,
      suggestion: data.suggestion,
      notes: data.notes ?? "",
      referencedSources,
      followUpQuestions: data.followUpQuestions,
      model,
      requestId
    };
  }
};
