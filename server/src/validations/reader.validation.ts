import { z } from 'zod';
const id = z.string().regex(/^[a-f\d]{24}$/i);
const anchor = { text: z.string().min(1).max(6000), startOffset: z.number().int().min(0).optional(), endOffset: z.number().int().min(0).optional(), prefix: z.string().max(80).optional(), suffix: z.string().max(80).optional() };
export const highlightInput = z.object({ article: id, ...anchor, revision: z.string().max(80).optional(), color: z.enum(['yellow','green','blue','pink']).optional() }).refine(v => v.startOffset === undefined || (v.endOffset !== undefined && v.endOffset > v.startOffset), 'Invalid passage offsets');
export const noteInput = z.object({ article: id, body: z.string().trim().min(1).max(20000), highlight: id.optional(), visibility: z.literal('private').optional() });
export const noteUpdate = z.object({ body: z.string().trim().min(1).max(20000) });
export const progressInput = z.object({ article: id, progressPercent: z.number().min(0).max(100), clientUpdatedAt: z.number().int().positive().optional(), lastScrollPosition: z.number().min(0).optional(), bodyPosition: z.number().min(0).max(1).optional(), anchor: z.object(anchor).optional(), completedAt: z.string().datetime().optional() });
const topicsInput = z
  .array(z.string().trim().toLowerCase().min(1).max(40))
  .max(10)
  .transform((items) => Array.from(new Set(items)));

export const flashcardCreateInput = z.object({
  article: id.optional(),
  collection: id.optional(),
  front: z.string().trim().min(1, "Question is required").max(1000),
  back: z.string().trim().min(1, "Answer is required").max(3000),
  sourceText: z.string().trim().max(6000).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  topics: topicsInput.optional()
});

export const flashcardUpdateInput = z
  .object({
    collection: id.nullable().optional(),
    front: z.string().trim().min(1).max(1000).optional(),
    back: z.string().trim().min(1).max(3000).optional(),
    sourceText: z.string().trim().max(6000).optional(),
    difficulty: z.enum(["easy", "medium", "hard"]).optional(),
    topics: topicsInput.optional(),
    dueAt: z.string().datetime().optional(),
    lastReviewedAt: z.string().datetime().optional(),
    interval: z.number().min(1).max(3650).optional(),
    easeFactor: z.number().min(1.3).max(5).optional(),
    repetitions: z.number().int().min(0).max(1000).optional(),
    lapses: z.number().int().min(0).max(1000).optional()
  })
  .refine((value) => Object.keys(value).length > 0, "At least one field is required");
const glossaryItem = z.object({
  term: z.string().trim().min(1).max(160),
  definition: z.string().trim().min(1).max(1000)
});

export const studyPackCreateInput = z.object({
  article: id,
  summaryNotes: z.string().trim().max(20000).optional(),
  keyTakeaways: z.array(z.string().trim().min(1).max(500)).max(25).optional(),
  glossary: z.array(glossaryItem).max(50).optional(),
  flashcards: z.array(id).max(50).optional(),
  generatedByModel: z.string().trim().max(120).optional()
});

export const studyPackUpdateInput = z
  .object({
    summaryNotes: z.string().trim().max(20000).optional(),
    keyTakeaways: z.array(z.string().trim().min(1).max(500)).max(25).optional(),
    glossary: z.array(glossaryItem).max(50).optional(),
    flashcards: z.array(id).max(50).optional(),
    generatedByModel: z.string().trim().max(120).optional()
  })
  .refine((value) => Object.keys(value).length > 0, "At least one field is required");