import { z } from "zod";
import {
  SYNTHESIS_DESCRIPTION_MAX_LENGTH,
  SYNTHESIS_MAX_CONCEPTS,
  SYNTHESIS_MAX_CONNECTIONS,
  SYNTHESIS_MAX_SECTIONS,
  SYNTHESIS_MAX_SOURCE_ITEMS,
  SYNTHESIS_REFLECTION_MAX_LENGTH,
  SYNTHESIS_SECTION_CONTENT_MAX_LENGTH,
  SYNTHESIS_SECTION_HEADING_MAX_LENGTH,
  SYNTHESIS_SNAPSHOT_MAX_LENGTH,
  SYNTHESIS_TITLE_MAX_LENGTH,
  SynthesisConnectionRelationship,
  SynthesisContentOrigin,
  SynthesisSourceItemType,
  SynthesisStatus,
  SynthesisSuggestionStatus
} from "../models/Synthesis";
import {
  SYNTHESIS_COLLECTION_DESCRIPTION_MAX_LENGTH,
  SYNTHESIS_COLLECTION_NAME_MAX_LENGTH
} from "../models/SynthesisCollection";
import { objectIdSchema, paginationQuerySchema } from "./common.validation";

export const synthesisIdParamsSchema = z.object({
  params: z.object({
    id: objectIdSchema
  })
});

export const synthesisDashboardQuerySchema = z.object({
  query: paginationQuerySchema.extend({
    status: z.nativeEnum(SynthesisStatus).optional()
  })
});

export const synthesisSourcesQuerySchema = z.object({
  query: paginationQuerySchema.extend({
    search: z.string().trim().max(120).optional(),
    topic: z.string().trim().max(80).optional(),
    sourceId: objectIdSchema.optional(),
    from: z.string().trim().refine((val) => !Number.isNaN(Date.parse(val)), "Invalid from date").optional(),
    to: z.string().trim().refine((val) => !Number.isNaN(Date.parse(val)), "Invalid to date").optional(),
    itemType: z.enum(["all", "highlight", "note"]).default("all")
  })
});

export const sourceSelectionItemSchema = z.object({
  itemType: z.nativeEnum(SynthesisSourceItemType),
  itemId: objectIdSchema,
  sourceId: objectIdSchema.optional()
});

const conceptInputSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(600).optional(),
  sourceItemIds: z.array(z.string().trim().min(1).max(64)).max(SYNTHESIS_MAX_SOURCE_ITEMS).default([]),
  status: z.nativeEnum(SynthesisSuggestionStatus).default(SynthesisSuggestionStatus.ACCEPTED),
  origin: z.enum(["ai", "user"]).default("user"),
  position: z.coerce.number().int().min(0).default(0)
});

const connectionInputSchema = z.object({
  id: z.string().trim().min(1).max(64),
  fromConceptId: z.string().trim().min(1).max(64),
  toConceptId: z.string().trim().min(1).max(64),
  relationship: z.nativeEnum(SynthesisConnectionRelationship).default(SynthesisConnectionRelationship.RELATED),
  explanation: z.string().trim().max(500).default(""),
  status: z.nativeEnum(SynthesisSuggestionStatus).default(SynthesisSuggestionStatus.ACCEPTED)
});

const sectionInputSchema = z.object({
  id: z.string().trim().min(1).max(64),
  heading: z
    .string()
    .trim()
    .max(SYNTHESIS_SECTION_HEADING_MAX_LENGTH)
    .transform((val) => (val.length > 0 ? val : "Untitled section")),
  content: z.string().max(SYNTHESIS_SECTION_CONTENT_MAX_LENGTH).default(""),
  contentOrigin: z.nativeEnum(SynthesisContentOrigin).default(SynthesisContentOrigin.USER),
  citationIds: z.array(z.string().trim().min(1).max(64)).max(40).default([]),
  position: z.coerce.number().int().min(0).default(0)
});

const citationInputSchema = z.object({
  id: z.string().trim().min(1).max(64),
  sourceType: z.literal("article").default("article"),
  sourceId: objectIdSchema,
  highlightId: objectIdSchema.optional(),
  noteId: objectIdSchema.optional(),
  passagePosition: z
    .object({
      startOffset: z.number().int().min(0).optional(),
      endOffset: z.number().int().min(0).optional(),
      prefix: z.string().max(240).optional(),
      suffix: z.string().max(240).optional(),
      revision: z
        .union([z.string().max(80), z.number().transform((v) => String(v))])
        .optional()
    })
    .optional(),
  snapshot: z.string().trim().max(SYNTHESIS_SNAPSHOT_MAX_LENGTH).optional()
});

const reflectionAnswerInputSchema = z
  .object({
    promptId: z.string().trim().min(1).max(64),
    prompt: z.string().trim().max(240).optional(),
    question: z.string().trim().max(240).optional(),
    answer: z.string().trim().max(2000).default("")
  })
  .transform((val) => ({
    promptId: val.promptId,
    prompt: (val.prompt || val.question || "Reflection prompt").slice(0, 240),
    answer: val.answer
  }));

export const createSynthesisSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(SYNTHESIS_TITLE_MAX_LENGTH).optional(),
    description: z.string().trim().max(SYNTHESIS_DESCRIPTION_MAX_LENGTH).optional(),
    collectionId: objectIdSchema.optional(),
    sourceItems: z.array(sourceSelectionItemSchema).max(SYNTHESIS_MAX_SOURCE_ITEMS).optional(),
    sections: z.array(sectionInputSchema).max(SYNTHESIS_MAX_SECTIONS).optional()
  })
});

export const updateSynthesisSourcesSchema = z.object({
  params: z.object({
    id: objectIdSchema
  }),
  body: z.object({
    mode: z.enum(["replace", "add", "remove"]).default("replace"),
    items: z.array(sourceSelectionItemSchema).max(SYNTHESIS_MAX_SOURCE_ITEMS),
    expectedRevision: z.coerce.number().int().min(1).optional()
  })
});

export const updateSynthesisSchema = z.object({
  params: z.object({
    id: objectIdSchema
  }),
  body: z
    .object({
      expectedRevision: z.coerce.number().int().min(1).optional(),
      title: z.string().trim().min(1).max(SYNTHESIS_TITLE_MAX_LENGTH).optional(),
      description: z.string().trim().max(SYNTHESIS_DESCRIPTION_MAX_LENGTH).optional(),
      concepts: z.array(conceptInputSchema).max(SYNTHESIS_MAX_CONCEPTS).optional(),
      connections: z.array(connectionInputSchema).max(SYNTHESIS_MAX_CONNECTIONS).optional(),
      sections: z.array(sectionInputSchema).max(SYNTHESIS_MAX_SECTIONS).optional(),
      citations: z.array(citationInputSchema).max(120).optional(),
      takeaways: z.array(z.string().trim().min(1).max(400)).max(12).optional(),
      openQuestions: z.array(z.string().trim().min(1).max(400)).max(12).optional(),
      contradictions: z.array(z.string().trim().min(1).max(500)).max(12).optional(),
      missingContext: z.array(z.string().trim().min(1).max(500)).max(12).optional(),
      tags: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
      reflection: z.string().max(SYNTHESIS_REFLECTION_MAX_LENGTH).optional(),
      reflectionPublic: z.boolean().optional(),
      reflectionAnswers: z.array(reflectionAnswerInputSchema).max(10).optional()
    })
    .refine(
      (data) =>
        data.title !== undefined ||
        data.description !== undefined ||
        data.concepts !== undefined ||
        data.connections !== undefined ||
        data.sections !== undefined ||
        data.citations !== undefined ||
        data.takeaways !== undefined ||
        data.openQuestions !== undefined ||
        data.contradictions !== undefined ||
        data.missingContext !== undefined ||
        data.tags !== undefined ||
        data.reflection !== undefined ||
        data.reflectionPublic !== undefined ||
        data.reflectionAnswers !== undefined,
      "At least one field must be provided to update synthesis"
    )
});

export const analyzeSynthesisSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    focusTopic: z.string().trim().max(120).optional(),
    preserveAccepted: z.boolean().default(true),
    expectedRevision: z.coerce.number().int().min(1).optional(),
    clientRequestId: z.string().trim().min(1).max(64).optional()
  })
});

export const generateSynthesisSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    customHeadings: z.array(z.string().trim().min(1).max(140)).max(12).optional(),
    tone: z.enum(["analytical", "explanatory", "concise"]).default("analytical"),
    includeReflectionPrompts: z.boolean().default(true),
    replaceExistingSections: z.boolean().default(false),
    expectedRevision: z.coerce.number().int().min(1).optional(),
    clientRequestId: z.string().trim().min(1).max(64).optional()
  })
});

export const assistSynthesisSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    action: z.enum([
      "explain-concept",
      "connect-sections",
      "find-repetition",
      "improve-clarity",
      "suggest-example",
      "check-unsupported",
      "suggest-questions"
    ]),
    sectionId: z.string().trim().min(1).max(64).optional(),
    secondarySectionId: z.string().trim().min(1).max(64).optional(),
    selectedText: z.string().trim().max(3000).optional(),
    customPrompt: z.string().trim().max(600).optional(),
    clientRequestId: z.string().trim().min(1).max(64).optional()
  })
});

export const publishSynthesisSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    tags: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
    includeReflection: z.boolean().default(true),
    expectedRevision: z.coerce.number().int().min(1).optional()
  })
});

export const publicSynthesisListQuerySchema = z.object({
  query: paginationQuerySchema.extend({
    author: z.string().trim().max(80).optional(),
    topic: z.string().trim().max(80).optional()
  })
});

export const createSynthesisCollectionSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, "Collection name is required").max(SYNTHESIS_COLLECTION_NAME_MAX_LENGTH),
    description: z.string().trim().max(SYNTHESIS_COLLECTION_DESCRIPTION_MAX_LENGTH).optional(),
    items: z.array(sourceSelectionItemSchema).max(SYNTHESIS_MAX_SOURCE_ITEMS).default([])
  })
});

export const updateSynthesisCollectionSchema = z.object({
  params: z.object({
    id: objectIdSchema
  }),
  body: z
    .object({
      name: z.string().trim().min(1).max(SYNTHESIS_COLLECTION_NAME_MAX_LENGTH).optional(),
      description: z.string().trim().max(SYNTHESIS_COLLECTION_DESCRIPTION_MAX_LENGTH).optional(),
      items: z.array(sourceSelectionItemSchema).max(SYNTHESIS_MAX_SOURCE_ITEMS).optional()
    })
    .refine(
      (data) => data.name !== undefined || data.description !== undefined || data.items !== undefined,
      "At least one field must be provided to update collection"
    )
});

export type SourceSelectionInputItem = z.infer<typeof sourceSelectionItemSchema>;
export type UpdateSynthesisInput = z.infer<typeof updateSynthesisSchema>["body"];
export type SynthesisSourcesQueryInput = z.infer<typeof synthesisSourcesQuerySchema>["query"];
export type AnalyzeSynthesisInput = z.infer<typeof analyzeSynthesisSchema>["body"];
export type GenerateSynthesisInput = z.infer<typeof generateSynthesisSchema>["body"];
export type AssistSynthesisInput = z.infer<typeof assistSynthesisSchema>["body"];
export type PublishSynthesisInput = z.infer<typeof publishSynthesisSchema>["body"];
