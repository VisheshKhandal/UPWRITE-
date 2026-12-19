import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

process.env.MONGO_URI ??= "mongodb://127.0.0.1:27017/upwrite-test";
process.env.ACCESS_TOKEN_SECRET ??= "test-access-token-secret-minimum-24-chars";
process.env.REFRESH_TOKEN_SECRET ??= "test-refresh-token-secret-minimum-24-chars";
process.env.RESEND_API_KEY ??= "re_test_key";
process.env.ADMIN_EMAIL ??= "admin@example.com";
process.env.REPLY_TO_EMAIL ??= "reply@example.com";

const require = createRequire(import.meta.url);

const { UserModel } = require("../src/models/User.ts");
const { ArticleModel } = require("../src/models/Article.ts");
const { SynthesisModel } = require("../src/models/Synthesis.ts");
const { updatePortfolioSchema } = require("../src/validations/user.validation.ts");
const { portfolioService } = require("../src/services/portfolio.service.ts");

const USER_A = "111111111111111111111111";
const ARTICLE_PUB = "aaaaaaaaaaaaaaaaaaaaaaaa";
const ARTICLE_DRAFT = "bbbbbbbbbbbbbbbbbbbbbbbb";
const SYNTHESIS_PUB = "cccccccccccccccccccccccc";
const STALE_ID = "dddddddddddddddddddddddd";

const makeQueryChain = (result) => ({
  select: () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => result
      })
    }),
    lean: async () => result
  })
});

test("updatePortfolioSchema enforces description length, topic limits, and ObjectIds", () => {
  const valid = updatePortfolioSchema.safeParse({
    body: {
      enabled: true,
      description: "Exploring distributed systems and React rendering.",
      topics: ["systems", "react"],
      featuredArtifacts: [{ kind: "article", id: ARTICLE_PUB }]
    }
  });
  assert.equal(valid.success, true);

  const badId = updatePortfolioSchema.safeParse({
    body: { featuredArtifacts: [{ kind: "article", id: "not-an-object-id" }] }
  });
  assert.equal(badId.success, false);

  const tooManyTopics = updatePortfolioSchema.safeParse({
    body: { topics: Array.from({ length: 11 }, (_, i) => `topic-${i}`) }
  });
  assert.equal(tooManyTopics.success, false);

  const tooLongDesc = updatePortfolioSchema.safeParse({
    body: { description: "a".repeat(281) }
  });
  assert.equal(tooLongDesc.success, false);
});

test("getPublicPortfolio omits all data when disabled and enforces private profile 403", async () => {
  const origUserFindOne = UserModel.findOne;
  try {
    UserModel.findOne = () => ({
      select: () => ({
        lean: async () => ({
          _id: USER_A,
          username: "vishesh",
          privacySettings: { profileVisibility: "public" },
          portfolioSettings: {
            enabled: false,
            description: "Should not leak",
            topics: ["react"],
            featuredArtifacts: [{ kind: "article", id: ARTICLE_PUB }]
          }
        })
      })
    });

    const disabled = await portfolioService.getPublicPortfolio("vishesh");
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.description, "");
    assert.deepEqual(disabled.topics, []);
    assert.deepEqual(disabled.featured, []);
    assert.deepEqual(disabled.recentArtifacts, []);

    UserModel.findOne = () => ({
      select: () => ({
        lean: async () => ({
          _id: USER_A,
          username: "vishesh",
          privacySettings: { profileVisibility: "private" },
          portfolioSettings: { enabled: true }
        })
      })
    });

    await assert.rejects(
      () => portfolioService.getPublicPortfolio("vishesh"),
      (err) => err.statusCode === 403
    );
  } finally {
    UserModel.findOne = origUserFindOne;
  }
});

test("getPublicPortfolio returns only public published artifacts, strips private fields, and ignores stale IDs", async () => {
  const origUserFindOne = UserModel.findOne;
  const origArticleFind = ArticleModel.find;
  const origSynthesisFind = SynthesisModel.find;

  try {
    UserModel.findOne = () => ({
      select: () => ({
        lean: async () => ({
          _id: USER_A,
          username: "vishesh",
          privacySettings: { profileVisibility: "public" },
          portfolioSettings: {
            enabled: true,
            description: "Notes on systems and UI architecture.",
            topics: ["React", "react", "systems"],
            featuredArtifacts: [
              { kind: "article", id: ARTICLE_PUB },
              { kind: "article", id: STALE_ID }
            ]
          }
        })
      })
    });

    ArticleModel.find = (filter) => {
      assert.equal(filter.status, "published");
      assert.equal(filter.visibility, "public");
      return makeQueryChain([
        {
          _id: ARTICLE_PUB,
          title: "React Rendering",
          slug: "react-rendering",
          excerpt: "How React schedules updates.",
          tags: ["react"],
          readingTimeMinutes: 6,
          publishedAt: new Date("2026-06-10T00:00:00Z")
        }
      ]);
    };

    SynthesisModel.find = (filter) => {
      assert.equal(filter.status, "published");
      assert.equal(filter.visibility, "public");
      return makeQueryChain([
        {
          _id: SYNTHESIS_PUB,
          title: "Distributed Consensus Notes",
          description: "Comparing Raft and Paxos.",
          tags: ["systems"],
          sections: [{ id: "s1" }, { id: "s2" }],
          publishedAt: new Date("2026-06-12T00:00:00Z")
        }
      ]);
    };

    const result = await portfolioService.getPublicPortfolio("vishesh");
    assert.equal(result.enabled, true);
    assert.deepEqual(result.topics, ["react", "systems"]);
    assert.equal(result.featured.length, 1);
    assert.equal(result.featured[0]._id, ARTICLE_PUB);
    assert.equal(result.recentArtifacts.length, 2);
    assert.equal(result.topicEvidence[0].topic, "react");
    assert.equal(result.topicEvidence[0].artifacts.length, 1);
    assert.equal(result.topicEvidence[1].topic, "systems");
    assert.equal(result.topicEvidence[1].artifacts.length, 1);
    assert.equal("reflection" in result.recentArtifacts[0], false);
    assert.equal("reflectionAnswers" in result.recentArtifacts[0], false);
  } finally {
    UserModel.findOne = origUserFindOne;
    ArticleModel.find = origArticleFind;
    SynthesisModel.find = origSynthesisFind;
  }
});

test("updatePortfolioSettings rejects unowned or unpublished featured artifacts and normalizes topics", async () => {
  const origUserFindOne = UserModel.findOne;
  const origUserUpdate = UserModel.findByIdAndUpdate;
  const origArticleFind = ArticleModel.find;
  const origSynthesisFind = SynthesisModel.find;

  try {
    UserModel.findOne = () => ({
      select: () => ({
        lean: async () => ({
          _id: USER_A,
          username: "vishesh",
          portfolioSettings: { enabled: false, topics: [], featuredArtifacts: [] }
        })
      })
    });

    ArticleModel.find = () =>
      makeQueryChain([{ _id: ARTICLE_PUB, title: "Pub", slug: "pub", tags: ["react"] }]);
    SynthesisModel.find = () => makeQueryChain([]);

    await assert.rejects(
      () =>
        portfolioService.updatePortfolioSettings(USER_A, {
          featuredArtifacts: [{ kind: "article", id: ARTICLE_DRAFT }]
        }),
      (err) => err.statusCode === 400
    );

    let savedSet;
    UserModel.findByIdAndUpdate = (_id, update) => {
      savedSet = update.$set;
      return {
        select: () => ({
          lean: async () => ({
            portfolioSettings: {
              enabled: true,
              description: "My learning focus",
              topics: savedSet["portfolioSettings.topics"],
              featuredArtifacts: savedSet["portfolioSettings.featuredArtifacts"]
            }
          })
        })
      };
    };

    const updated = await portfolioService.updatePortfolioSettings(USER_A, {
      enabled: true,
      description: "  My learning focus  ",
      topics: ["#React", "react", "TypeScript"],
      featuredArtifacts: [{ kind: "article", id: ARTICLE_PUB }]
    });

    assert.equal(updated.enabled, true);
    assert.deepEqual(updated.topics, ["react", "typescript"]);
    assert.equal(updated.featuredArtifacts.length, 1);
  } finally {
    UserModel.findOne = origUserFindOne;
    UserModel.findByIdAndUpdate = origUserUpdate;
    ArticleModel.find = origArticleFind;
    SynthesisModel.find = origSynthesisFind;
  }
});
