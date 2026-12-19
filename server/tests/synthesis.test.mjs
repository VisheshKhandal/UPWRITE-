import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

// Ensure test portability even if .env is absent in CI
process.env.MONGO_URI ??= "mongodb://127.0.0.1:27017/upwrite-test";
process.env.ACCESS_TOKEN_SECRET ??= "test-access-token-secret-minimum-24-chars";
process.env.REFRESH_TOKEN_SECRET ??= "test-refresh-token-secret-minimum-24-chars";
process.env.RESEND_API_KEY ??= "re_test_key";
process.env.ADMIN_EMAIL ??= "admin@example.com";
process.env.REPLY_TO_EMAIL ??= "reply@example.com";
process.env.OPENROUTER_API_KEY ??= "or_test_key";

const require = createRequire(import.meta.url);

const {
  SYNTHESIS_MAX_SOURCE_ITEMS,
  SynthesisModel,
  SynthesisSourceItemType,
  SynthesisStatus,
  SynthesisVisibility
} = require("../src/models/Synthesis.ts");
const { SynthesisCollectionModel } = require("../src/models/SynthesisCollection.ts");
const { AiUsageModel } = require("../src/models/AiUsage.ts");
const { ArticleModel } = require("../src/models/Article.ts");
const { FollowModel } = require("../src/models/Follow.ts");
const { HighlightModel } = require("../src/models/Highlight.ts");
const { ReaderNoteModel } = require("../src/models/ReaderNote.ts");
const { TagModel } = require("../src/models/Tag.ts");

const {
  createSynthesisSchema,
  synthesisSourcesQuerySchema,
  updateSynthesisSchema,
  updateSynthesisSourcesSchema
} = require("../src/validations/synthesis.validation.ts");

const { synthesisSourceService } = require("../src/services/synthesisSource.service.ts");
const { synthesisCitationService } = require("../src/services/synthesisCitation.service.ts");
const {
  prepareSourceContext,
  synthesisAIService
} = require("../src/services/synthesisAI.service.ts");
const { synthesisService } = require("../src/services/synthesis.service.ts");

const USER_A = "111111111111111111111111";
const USER_B = "222222222222222222222222";
const ARTICLE_1 = "aaaaaaaaaaaaaaaaaaaaaaaa";
const ARTICLE_2 = "bbbbbbbbbbbbbbbbbbbbbbbb";
const HIGHLIGHT_1 = "cccccccccccccccccccccccc";
const NOTE_1 = "dddddddddddddddddddddddd";
const SYNTHESIS_1 = "eeeeeeeeeeeeeeeeeeeeeeee";
const COLLECTION_1 = "ffffffffffffffffffffffff";

const makeSelectLean = (result) => ({
  select: () => ({
    lean: async () => result,
    populate: () => ({
      lean: async () => result
    })
  }),
  sort: () => ({
    select: () => ({
      lean: async () => result
    })
  })
});

test("synthesis validations enforce limits, ObjectIds, date formats, and non-empty updates", () => {
  const validCreate = createSynthesisSchema.safeParse({
    body: {
      title: "React Performance Synthesis",
      sourceItems: [{ itemType: "highlight", itemId: HIGHLIGHT_1 }]
    }
  });
  assert.equal(validCreate.success, true);

  const tooManySources = createSynthesisSchema.safeParse({
    body: {
      sourceItems: Array.from({ length: SYNTHESIS_MAX_SOURCE_ITEMS + 1 }, (_, i) => ({
        itemType: "highlight",
        itemId: i.toString(16).padStart(24, "0")
      }))
    }
  });
  assert.equal(tooManySources.success, false);

  const badId = updateSynthesisSourcesSchema.safeParse({
    params: { id: "not-an-object-id" },
    body: { mode: "add", items: [{ itemType: "highlight", itemId: HIGHLIGHT_1 }] }
  });
  assert.equal(badId.success, false);

  const emptyPatch = updateSynthesisSchema.safeParse({
    params: { id: SYNTHESIS_1 },
    body: {}
  });
  assert.equal(emptyPatch.success, false);

  const invalidDateQuery = synthesisSourcesQuerySchema.safeParse({
    query: { from: "not-a-date" }
  });
  assert.equal(invalidDateQuery.success, false);

  const validDateQuery = synthesisSourcesQuerySchema.safeParse({
    query: { from: "2026-01-01", to: "2026-12-31", itemType: "note" }
  });
  assert.equal(validDateQuery.success, true);
});

test("validateAndPrepareSourceItems rejects cross-user items, unavailable articles, deduplicates, and derives authoritative sourceId", async () => {
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });

    // 1. Cross-user highlight/note ID returns 404 (owned query returns empty for requester)
    HighlightModel.find = () => makeSelectLean([]);
    ReaderNoteModel.find = () => makeSelectLean([]);
    await assert.rejects(
      () =>
        synthesisSourceService.validateAndPrepareSourceItems(USER_A, [
          { itemType: SynthesisSourceItemType.HIGHLIGHT, itemId: HIGHLIGHT_1 }
        ]),
      (err) => err.statusCode === 404 && /unavailable/i.test(err.message)
    );

    // 2. Deleted or inaccessible article rejects selection
    HighlightModel.find = () => makeSelectLean([{ _id: HIGHLIGHT_1, article: ARTICLE_1 }]);
    ArticleModel.find = () => makeSelectLean([]);
    await assert.rejects(
      () =>
        synthesisSourceService.validateAndPrepareSourceItems(USER_A, [
          { itemType: SynthesisSourceItemType.HIGHLIGHT, itemId: HIGHLIGHT_1 }
        ]),
      (err) => err.statusCode === 404 && /no longer available/i.test(err.message)
    );

    // 3. Valid items deduplicate and ignore client-spoofed sourceId
    HighlightModel.find = () => makeSelectLean([{ _id: HIGHLIGHT_1, article: ARTICLE_1 }]);
    ReaderNoteModel.find = () => makeSelectLean([{ _id: NOTE_1, article: ARTICLE_2 }]);
    ArticleModel.find = () =>
      makeSelectLean([
        { _id: ARTICLE_1, status: "published", author: USER_B },
        { _id: ARTICLE_2, status: "draft", author: USER_A }
      ]);

    const prepared = await synthesisSourceService.validateAndPrepareSourceItems(USER_A, [
      { itemType: SynthesisSourceItemType.HIGHLIGHT, itemId: HIGHLIGHT_1, sourceId: ARTICLE_2 },
      { itemType: SynthesisSourceItemType.HIGHLIGHT, itemId: HIGHLIGHT_1, sourceId: ARTICLE_2 },
      { itemType: SynthesisSourceItemType.NOTE, itemId: NOTE_1 }
    ]);

    assert.equal(prepared.length, 2);
    assert.equal(String(prepared[0].sourceId), ARTICLE_1);
    assert.equal(String(prepared[1].sourceId), ARTICLE_2);
  } finally {
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
  }
});

test("hydrateSourceMaterial batches DB lookups and marks deleted source items unavailable without failing", async () => {
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;

  let highlightQueries = 0;
  let noteQueries = 0;
  let articleQueries = 0;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    HighlightModel.find = () => {
      highlightQueries += 1;
      return makeSelectLean([
        {
          _id: HIGHLIGHT_1,
          article: ARTICLE_1,
          text: "Reconciliation diffs the virtual tree.",
          color: "yellow",
          startOffset: 10,
          endOffset: 48,
          createdAt: new Date("2026-06-01T10:00:00Z")
        }
      ]);
    };
    // Simulate NOTE_1 deleted after selection
    ReaderNoteModel.find = () => {
      noteQueries += 1;
      return makeSelectLean([]);
    };
    ArticleModel.find = () => {
      articleQueries += 1;
      return makeSelectLean([
        {
          _id: ARTICLE_1,
          title: "React Reconciliation",
          slug: "react-reconciliation",
          tags: ["react"],
          status: "published",
          author: { _id: USER_B, name: "Ada", username: "ada" }
        }
      ]);
    };

    const hydrated = await synthesisSourceService.hydrateSourceMaterial(USER_A, [
      { itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1, selectedAt: new Date() },
      { itemType: "note", itemId: NOTE_1, sourceId: ARTICLE_2, selectedAt: new Date() }
    ]);

    assert.equal(highlightQueries, 1);
    assert.equal(noteQueries, 1);
    assert.equal(articleQueries, 1);
    assert.equal(hydrated.missingSourceCount, 1);
    assert.equal(hydrated.hydratedSources[0].available, true);
    assert.equal(hydrated.hydratedSources[0].text, "Reconciliation diffs the virtual tree.");
    assert.equal(hydrated.hydratedSources[0].passagePosition?.startOffset, 10);
    assert.equal(hydrated.hydratedSources[1].available, false);
  } finally {
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
  }
});

test("synthesisService enforces ownership, collection seeding, revision-checked autosave, and citation provenance", async () => {
  const origSynFindOne = SynthesisModel.findOne;
  const origSynUpdate = SynthesisModel.findOneAndUpdate;
  const origSynCreate = SynthesisModel.create;
  const origColFindOne = SynthesisCollectionModel.findOne;
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });

    // 1. Cross-user access denied cleanly (404)
    SynthesisModel.findOne = (filter) => {
      assert.equal(filter.user, USER_B);
      return { lean: async () => null };
    };
    await assert.rejects(
      () => synthesisService.getById(SYNTHESIS_1, USER_B),
      (err) => err.statusCode === 404
    );

    // 2. Create synthesis from owned collection seeds title & starter section in private draft state
    SynthesisCollectionModel.findOne = () => ({
      lean: async () => ({
        _id: COLLECTION_1,
        user: USER_A,
        name: "React Performance",
        items: [{ itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1 }]
      })
    });
    HighlightModel.find = () =>
      makeSelectLean([{ _id: HIGHLIGHT_1, article: ARTICLE_1, text: "Memoization skips work." }]);
    ReaderNoteModel.find = () => makeSelectLean([]);
    ArticleModel.find = () =>
      makeSelectLean([
        {
          _id: ARTICLE_1,
          title: "Memoization",
          slug: "memoization",
          status: "published",
          author: { _id: USER_B, name: "Ada", username: "ada" }
        }
      ]);

    let createdPayload;
    SynthesisModel.create = async (payload) => {
      createdPayload = payload;
      return {
        toObject: () => ({ _id: SYNTHESIS_1, ...payload })
      };
    };

    const createdResult = await synthesisService.create(USER_A, { collectionId: COLLECTION_1 });
    assert.equal(createdPayload.title, "React Performance");
    assert.equal(createdPayload.status, SynthesisStatus.DRAFT);
    assert.equal(createdPayload.visibility, SynthesisVisibility.PRIVATE);
    assert.equal(createdPayload.revision, 1);
    assert.equal(createdPayload.sections.length, 1);
    assert.equal(createdResult.hydratedSources.length, 1);

    // 3. Autosave throws 409 Conflict when expectedRevision is stale
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        status: SynthesisStatus.DRAFT,
        revision: 3,
        sourceItems: [{ itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1 }],
        citations: []
      }),
      select: () => ({
        lean: async () => ({ revision: 3 })
      })
    });
    SynthesisModel.findOneAndUpdate = () => ({ lean: async () => null });

    await assert.rejects(
      () =>
        synthesisService.updateDocument(SYNTHESIS_1, USER_A, {
          expectedRevision: 2,
          title: "Updated title"
        }),
      (err) => err.statusCode === 409 && err.details?.code === "SYNTHESIS_REVISION_CONFLICT"
    );

    // 4. Archived synthesis blocks edits
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        status: SynthesisStatus.ARCHIVED,
        revision: 3,
        sourceItems: [],
        citations: []
      })
    });
    await assert.rejects(
      () => synthesisService.updateDocument(SYNTHESIS_1, USER_A, { title: "Blocked edit" }),
      (err) => err.statusCode === 400 && /archived/i.test(err.message)
    );

    // 5. Citation provenance prevents attaching unowned/unselected sources or tampering existing citation IDs
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        status: SynthesisStatus.DRAFT,
        revision: 3,
        sourceItems: [{ itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1 }],
        citations: [
          {
            id: "cit-1",
            sourceType: "article",
            sourceId: ARTICLE_1,
            highlightId: HIGHLIGHT_1
          }
        ]
      })
    });
    await assert.rejects(
      () =>
        synthesisService.updateDocument(SYNTHESIS_1, USER_A, {
          citations: [
            {
              id: "cit-1",
              sourceType: "article",
              sourceId: ARTICLE_2,
              noteId: NOTE_1
            }
          ]
        }),
      (err) => err.statusCode === 400 && /citation/i.test(err.message)
    );

    // 6. Removing a source item prunes orphaned sourceItemIds from concepts and increments revision
    const originalSelectedAt = new Date("2026-05-01T00:00:00Z");
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        status: SynthesisStatus.DRAFT,
        revision: 4,
        sourceItems: [
          { itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1, selectedAt: originalSelectedAt },
          { itemType: "note", itemId: NOTE_1, sourceId: ARTICLE_2, selectedAt: originalSelectedAt }
        ],
        concepts: [
          {
            id: "c1",
            name: "Reconciliation",
            sourceItemIds: [HIGHLIGHT_1, NOTE_1],
            position: 0
          }
        ]
      })
    });

    let updatePayload;
    SynthesisModel.findOneAndUpdate = (_filter, update) => {
      updatePayload = update;
      return {
        lean: async () => ({
          _id: SYNTHESIS_1,
          user: USER_A,
          status: SynthesisStatus.DRAFT,
          revision: 5,
          sourceItems: update.$set.sourceItems,
          concepts: update.$set.concepts
        })
      };
    };

    const afterRemove = await synthesisService.updateSources(SYNTHESIS_1, USER_A, {
      mode: "remove",
      items: [{ itemType: "highlight", itemId: HIGHLIGHT_1 }],
      expectedRevision: 4
    });

    assert.equal(updatePayload.$inc.revision, 1);
    assert.equal(afterRemove.synthesis.sourceItems.length, 1);
    assert.equal(String(afterRemove.synthesis.sourceItems[0].itemId), NOTE_1);
    assert.deepEqual(afterRemove.synthesis.concepts[0].sourceItemIds, [NOTE_1]);
  } finally {
    SynthesisModel.findOne = origSynFindOne;
    SynthesisModel.findOneAndUpdate = origSynUpdate;
    SynthesisModel.create = origSynCreate;
    SynthesisCollectionModel.findOne = origColFindOne;
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
  }
});

test("prepareSourceContext and synthesisAIService validate JSON, strip hallucinated aliases, preserve user concepts, and refund quota on malformed output", async () => {
  const prepared = prepareSourceContext([
    {
      itemType: "highlight",
      itemId: HIGHLIGHT_1,
      sourceType: "article",
      sourceId: ARTICLE_1,
      selectedAt: "2026-06-01T00:00:00Z",
      available: true,
      text: "Memoization prevents unnecessary child re-renders.",
      article: { _id: ARTICLE_1, title: "Memoization", slug: "memoization", tags: ["react"] }
    },
    {
      itemType: "note",
      itemId: NOTE_1,
      sourceType: "article",
      sourceId: ARTICLE_2,
      selectedAt: "2026-06-01T00:00:00Z",
      available: false,
      body: "Deleted note should be skipped"
    }
  ]);

  assert.equal(prepared.availableCount, 1);
  assert.equal(prepared.includedCount, 1);
  assert.equal(prepared.contextEntries[0].alias, "S1");
  assert.equal(prepared.aliasToItem.get("S1")?.itemId, HIGHLIGHT_1);

  const origSynFindOne = SynthesisModel.findOne;
  const origSynUpdate = SynthesisModel.findOneAndUpdate;
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;
  const origAiUsageUpdateOne = AiUsageModel.updateOne;
  const origAiUsageFindOneAndUpdate = AiUsageModel.findOneAndUpdate;
  const origFetch = globalThis.fetch;

  let quotaRefunded = false;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    HighlightModel.find = () =>
      makeSelectLean([
        { _id: HIGHLIGHT_1, article: ARTICLE_1, text: "React reconciliation diffs virtual trees." }
      ]);
    ReaderNoteModel.find = () => makeSelectLean([]);
    ArticleModel.find = () =>
      makeSelectLean([
        {
          _id: ARTICLE_1,
          title: "React Reconciliation",
          slug: "react-reconciliation",
          tags: ["react"],
          status: "published",
          author: { _id: USER_B, name: "Ada", username: "ada" }
        }
      ]);

    AiUsageModel.updateOne = async (_filter, update) => {
      if (update?.$inc?.count === -1) quotaRefunded = true;
      return { acknowledged: true };
    };
    AiUsageModel.findOneAndUpdate = () => ({
      lean: async () => ({ count: 1 })
    });

    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        title: "Untitled synthesis",
        status: SynthesisStatus.DRAFT,
        revision: 1,
        sourceItems: [{ itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1 }],
        concepts: [
          {
            id: "user_c1",
            name: "User Custom Concept",
            description: "Kept by user",
            sourceItemIds: [HIGHLIGHT_1],
            status: "accepted",
            origin: "user",
            position: 0
          }
        ],
        connections: [],
        sections: [{ id: "s_init", heading: "Overview", content: "", citationIds: [], position: 0 }],
        citations: []
      })
    });

    // 1. Analyze strips hallucinated alias S99 and preserves user-accepted concept
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                concepts: [
                  {
                    id: "c1",
                    name: "Virtual Tree Diffing",
                    description: "Reconciliation compares trees.",
                    sourceAliases: ["S1", "S99"]
                  }
                ],
                connections: [],
                contradictions: [],
                missingContext: ["Needs benchmark measurements"],
                suggestedOutline: [{ heading: "Tree Diffing", purpose: "Explain reconciliation" }]
              })
            }
          }
        ]
      })
    });

    SynthesisModel.findOneAndUpdate = (_filter, update) => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        ...update.$set,
        revision: 2
      })
    });

    const analyzed = await synthesisAIService.analyzeSources(SYNTHESIS_1, USER_A, {
      preserveAccepted: true
    });
    assert.equal(analyzed.synthesis.concepts.length, 2);
    assert.equal(analyzed.synthesis.concepts[0].id, "user_c1");
    assert.deepEqual(analyzed.synthesis.concepts[1].sourceItemIds, [HIGHLIGHT_1]);

    // 2. Generate resolves verified citation records and sets draft metadata
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: "React Tree Diffing Notes",
                overview: "Connected notes on reconciliation.",
                sections: [
                  {
                    heading: "Reconciliation Mechanics",
                    content: "React diffs trees to minimize DOM updates.",
                    sourceAliases: ["S1", "FAKE_ALIAS"]
                  }
                ],
                takeaways: ["Diffing keeps DOM mutations small."],
                openQuestions: ["How do keys affect list diffing?"],
                reflectionPrompts: ["How does this change your component design?"]
              })
            }
          }
        ]
      })
    });

    const generated = await synthesisAIService.generateDraft(SYNTHESIS_1, USER_A, {
      tone: "analytical",
      includeReflectionPrompts: true,
      replaceExistingSections: false
    });
    assert.equal(generated.synthesis.title, "React Tree Diffing Notes");
    assert.equal(generated.synthesis.citations.length, 1);
    assert.equal(generated.synthesis.sections[0].citationIds.length, 1);
    assert.equal(generated.synthesis.reflectionAnswers.length, 1);

    // 3. Malformed AI JSON refunds quota and rejects cleanly with 502
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "not valid json {{" } }] })
    });
    await assert.rejects(
      () =>
        synthesisAIService.generateDraft(SYNTHESIS_1, USER_A, {
          tone: "concise",
          includeReflectionPrompts: false,
          replaceExistingSections: false
        }),
      (err) => err.statusCode === 502
    );
    assert.equal(quotaRefunded, true);
  } finally {
    SynthesisModel.findOne = origSynFindOne;
    SynthesisModel.findOneAndUpdate = origSynUpdate;
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
    AiUsageModel.updateOne = origAiUsageUpdateOne;
    AiUsageModel.findOneAndUpdate = origAiUsageFindOneAndUpdate;
    globalThis.fetch = origFetch;
  }
});

test("citation verification, publish readiness, and public view prevent private note leakage", async () => {
  const origSynFindOne = SynthesisModel.findOne;
  const origSynUpdate = SynthesisModel.findOneAndUpdate;
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;
  const origTagBulkWrite = TagModel.bulkWrite;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    TagModel.bulkWrite = async () => ({});

    // 1. Preview catches blockers on untitled/empty draft
    const emptyPreview = await synthesisCitationService.verifyForPreview(USER_A, {
      title: "Untitled synthesis",
      sections: [{ id: "s1", heading: "Overview", content: "", citationIds: [] }],
      citations: []
    });
    assert.equal(emptyPreview.readiness.readyToPublish, false);
    assert.equal(emptyPreview.readiness.blockers.length, 2);

    // 2. Public citation resolution strips noteId and private note snapshot
    ArticleModel.find = () =>
      makeSelectLean([
        {
          _id: ARTICLE_1,
          title: "React Rendering",
          slug: "react-rendering",
          author: { _id: USER_B, name: "Ada", username: "ada" }
        }
      ]);

    const publicCitations = await synthesisCitationService.resolvePublicCitations([
      {
        id: "cit_h",
        sourceId: ARTICLE_1,
        highlightId: HIGHLIGHT_1,
        snapshot: "Public quote from article"
      },
      {
        id: "cit_n",
        sourceId: ARTICLE_1,
        noteId: NOTE_1,
        snapshot: "SECRET PRIVATE NOTE TEXT"
      }
    ]);

    assert.equal(publicCitations[0].snapshot, "Public quote from article");
    assert.equal(publicCitations[0].highlightId, HIGHLIGHT_1);
    assert.equal("noteId" in publicCitations[1], false);
    assert.equal("snapshot" in publicCitations[1], false);

    // 3. getPublicById omits private sourceItems, reflectionAnswers, generationMetadata, and hidden reflection
    SynthesisModel.findOne = () => ({
      populate: () => ({
        lean: async () => ({
          _id: SYNTHESIS_1,
          title: "Published React Synthesis",
          description: "Overview",
          status: SynthesisStatus.PUBLISHED,
          visibility: SynthesisVisibility.PUBLIC,
          tags: ["react"],
          user: { _id: USER_A, name: "Author", username: "author" },
          sourceItems: [{ itemType: "note", itemId: NOTE_1, sourceId: ARTICLE_1 }],
          concepts: [{ id: "c1", name: "Rendering", description: "Desc", status: "accepted", position: 0 }],
          sections: [{ id: "s1", heading: "Intro", content: "Body", contentOrigin: "user", citationIds: ["cit_n"], position: 0 }],
          citations: [{ id: "cit_n", sourceId: ARTICLE_1, noteId: NOTE_1, snapshot: "PRIVATE" }],
          reflection: "Private reflection hidden by user",
          reflectionPublic: false,
          reflectionAnswers: [{ promptId: "rp1", prompt: "Q", answer: "Private A" }],
          generationMetadata: { model: "secret-model" },
          publishedAt: new Date()
        })
      })
    });

    const pubDoc = await synthesisService.getPublicById(SYNTHESIS_1);
    assert.equal("sourceItems" in pubDoc, false);
    assert.equal("reflectionAnswers" in pubDoc, false);
    assert.equal("generationMetadata" in pubDoc, false);
    assert.equal(pubDoc.reflection, "");
    assert.equal("snapshot" in pubDoc.citations[0], false);

    // 4. Publish blocks incomplete draft and publishes valid draft
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        title: "Untitled synthesis",
        status: SynthesisStatus.DRAFT,
        sections: [{ id: "s1", heading: "Overview", content: "" }],
        citations: []
      })
    });
    await assert.rejects(
      () => synthesisService.publish(SYNTHESIS_1, USER_A, { includeReflection: true }),
      (err) => err.statusCode === 400
    );

    HighlightModel.find = () => makeSelectLean([{ _id: HIGHLIGHT_1, article: ARTICLE_1 }]);
    ReaderNoteModel.find = () => makeSelectLean([]);
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        title: "Final React Synthesis",
        status: SynthesisStatus.DRAFT,
        tags: ["React"],
        sections: [{ id: "s1", heading: "Core", content: "Clear explanation.", citationIds: ["cit_1"] }],
        citations: [{ id: "cit_1", sourceId: ARTICLE_1, highlightId: HIGHLIGHT_1, snapshot: "Quote" }]
      })
    });
    let publishedSet;
    SynthesisModel.findOneAndUpdate = (_f, update) => {
      publishedSet = update.$set;
      return {
        lean: async () => ({
          _id: SYNTHESIS_1,
          ...update.$set,
          revision: 2
        })
      };
    };

    const pubRes = await synthesisService.publish(SYNTHESIS_1, USER_A, {
      tags: ["React", "Performance"],
      includeReflection: false
    });
    assert.equal(publishedSet.status, SynthesisStatus.PUBLISHED);
    assert.equal(publishedSet.visibility, SynthesisVisibility.PUBLIC);
    assert.equal(publishedSet.reflectionPublic, false);
    assert.deepEqual(publishedSet.tags, ["react", "performance"]);
    assert.equal(pubRes.readiness.readyToPublish, true);
  } finally {
    SynthesisModel.findOne = origSynFindOne;
    SynthesisModel.findOneAndUpdate = origSynUpdate;
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
    TagModel.bulkWrite = origTagBulkWrite;
  }
});

test("updateSources prunes removed citations and orphaned section citationIds without corrupting section content", async () => {
  const origSynFindOne = SynthesisModel.findOne;
  const origSynUpdate = SynthesisModel.findOneAndUpdate;
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    HighlightModel.find = () => makeSelectLean([]);
    ReaderNoteModel.find = () => makeSelectLean([{ _id: NOTE_1, article: ARTICLE_2, body: "Kept note" }]);
    ArticleModel.find = () =>
      makeSelectLean([
        {
          _id: ARTICLE_2,
          title: "Kept Article",
          slug: "kept-article",
          status: "published",
          author: { _id: USER_B, name: "Ada", username: "ada" }
        }
      ]);

    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        status: SynthesisStatus.DRAFT,
        revision: 2,
        sourceItems: [
          { itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1 },
          { itemType: "note", itemId: NOTE_1, sourceId: ARTICLE_2 }
        ],
        concepts: [{ id: "c1", name: "Idea", sourceItemIds: [HIGHLIGHT_1, NOTE_1], position: 0 }],
        citations: [
          { id: "cit_h1", sourceType: "article", sourceId: ARTICLE_1, highlightId: HIGHLIGHT_1 },
          { id: "cit_n1", sourceType: "article", sourceId: ARTICLE_2, noteId: NOTE_1 }
        ],
        sections: [
          {
            id: "sec_1",
            heading: "Overview",
            content: "Original user text stays intact.",
            contentOrigin: "user",
            citationIds: ["cit_h1", "cit_n1"],
            position: 0
          }
        ]
      })
    });

    let capturedUpdate;
    SynthesisModel.findOneAndUpdate = (_filter, update) => {
      capturedUpdate = update;
      return {
        lean: async () => ({
          _id: SYNTHESIS_1,
          user: USER_A,
          revision: 3,
          ...update.$set
        })
      };
    };

    const result = await synthesisService.updateSources(SYNTHESIS_1, USER_A, {
      mode: "remove",
      items: [{ itemType: "highlight", itemId: HIGHLIGHT_1 }],
      expectedRevision: 2
    });

    assert.equal(capturedUpdate.$set.citations.length, 1);
    assert.equal(capturedUpdate.$set.citations[0].id, "cit_n1");
    assert.deepEqual(result.synthesis.sections[0].citationIds, ["cit_n1"]);
    assert.equal(result.synthesis.sections[0].content, "Original user text stays intact.");
    assert.deepEqual(result.synthesis.concepts[0].sourceItemIds, [NOTE_1]);
  } finally {
    SynthesisModel.findOne = origSynFindOne;
    SynthesisModel.findOneAndUpdate = origSynUpdate;
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
  }
});

test("analyzeSources and generateDraft return 409 SYNTHESIS_REVISION_CONFLICT when revision changes before or during AI call", async () => {
  const origSynFindOne = SynthesisModel.findOne;
  const origSynUpdate = SynthesisModel.findOneAndUpdate;
  const origHighlightFind = HighlightModel.find;
  const origNoteFind = ReaderNoteModel.find;
  const origArticleFind = ArticleModel.find;
  const origFollowFind = FollowModel.find;
  const origAiUsageUpdateOne = AiUsageModel.updateOne;
  const origAiUsageFindOneAndUpdate = AiUsageModel.findOneAndUpdate;
  const origFetch = globalThis.fetch;

  try {
    FollowModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    HighlightModel.find = () =>
      makeSelectLean([{ _id: HIGHLIGHT_1, article: ARTICLE_1, text: "State drives UI rendering." }]);
    ReaderNoteModel.find = () => makeSelectLean([]);
    ArticleModel.find = () =>
      makeSelectLean([
        {
          _id: ARTICLE_1,
          title: "State Rendering",
          slug: "state-rendering",
          status: "published",
          author: { _id: USER_B, name: "Ada", username: "ada" }
        }
      ]);
    AiUsageModel.updateOne = async () => ({ acknowledged: true });
    AiUsageModel.findOneAndUpdate = () => ({ lean: async () => ({ count: 1 }) });

    // 1. Stale expectedRevision rejected BEFORE calling provider
    SynthesisModel.findOne = () => ({
      lean: async () => ({
        _id: SYNTHESIS_1,
        user: USER_A,
        title: "Test",
        status: SynthesisStatus.DRAFT,
        revision: 5,
        sourceItems: [{ itemType: "highlight", itemId: HIGHLIGHT_1, sourceId: ARTICLE_1 }],
        concepts: [],
        connections: [],
        sections: [],
        citations: []
      }),
      select: () => ({ lean: async () => ({ revision: 6 }) })
    });

    await assert.rejects(
      () =>
        synthesisAIService.analyzeSources(SYNTHESIS_1, USER_A, {
          preserveAccepted: true,
          expectedRevision: 4
        }),
      (err) => err.statusCode === 409 && err.details?.code === "SYNTHESIS_REVISION_CONFLICT"
    );

    // 2. Revision changes DURING generateDraft AI call -> atomic filter returns null -> 409 Conflict
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: "Draft Title",
                overview: "Overview",
                sections: [
                  { heading: "Core", content: "State drives UI.", sourceAliases: ["S1"] }
                ],
                takeaways: [],
                openQuestions: [],
                reflectionPrompts: []
              })
            }
          }
        ]
      })
    });

    let updateFilter;
    SynthesisModel.findOneAndUpdate = (filter) => {
      updateFilter = filter;
      return { lean: async () => null };
    };

    await assert.rejects(
      () =>
        synthesisAIService.generateDraft(SYNTHESIS_1, USER_A, {
          tone: "analytical",
          includeReflectionPrompts: false,
          replaceExistingSections: false,
          expectedRevision: 5
        }),
      (err) =>
        err.statusCode === 409 &&
        err.details?.code === "SYNTHESIS_REVISION_CONFLICT" &&
        err.details?.currentRevision === 6
    );
    assert.equal(updateFilter.revision, 5);
  } finally {
    SynthesisModel.findOne = origSynFindOne;
    SynthesisModel.findOneAndUpdate = origSynUpdate;
    HighlightModel.find = origHighlightFind;
    ReaderNoteModel.find = origNoteFind;
    ArticleModel.find = origArticleFind;
    FollowModel.find = origFollowFind;
    AiUsageModel.updateOne = origAiUsageUpdateOne;
    AiUsageModel.findOneAndUpdate = origAiUsageFindOneAndUpdate;
    globalThis.fetch = origFetch;
  }
});
