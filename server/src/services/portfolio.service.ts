import { Types } from "mongoose";
import { ArticleModel, ArticleStatus } from "../models/Article";
import { SynthesisModel, SynthesisStatus, SynthesisVisibility } from "../models/Synthesis";
import { UserModel } from "../models/User";
import { ContentVisibility } from "../types/content";
import { AppError } from "../utils/AppError";
import type { UpdatePortfolioInput } from "../validations/user.validation";

export type PortfolioArtifactKind = "article" | "synthesis";

export interface PublicPortfolioArtifact {
  kind: PortfolioArtifactKind;
  _id: string;
  title: string;
  summary: string;
  slug?: string;
  authorUsername: string;
  tags: string[];
  readingTimeMinutes?: number;
  sectionsCount?: number;
  publishedAt?: Date | string;
}

export interface PublicPortfolioTopicEvidence {
  topic: string;
  artifacts: PublicPortfolioArtifact[];
}

export interface PublicPortfolioResponse {
  enabled: boolean;
  description: string;
  topics: string[];
  topicEvidence: PublicPortfolioTopicEvidence[];
  featured: PublicPortfolioArtifact[];
  recentArtifacts: PublicPortfolioArtifact[];
}

interface PortfolioSettingsRecord {
  enabled?: boolean;
  description?: string;
  topics?: string[];
  featuredArtifacts?: Array<{ kind: PortfolioArtifactKind; id: unknown }>;
}

const MAX_RECENT_ARTIFACTS = 8;
const MAX_EVIDENCE_PER_TOPIC = 4;

const normalizeTopics = (raw: string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    const cleaned = entry.trim().toLowerCase().replace(/^#/, "");
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= 10) break;
  }
  return result;
};

const fetchEligiblePublicArtifacts = async (
  userId: string | Types.ObjectId,
  authorUsername: string
): Promise<PublicPortfolioArtifact[]> => {
  const [articles, syntheses] = await Promise.all([
    ArticleModel.find({
      author: userId,
      status: ArticleStatus.PUBLISHED,
      visibility: ContentVisibility.PUBLIC,
      deletedAt: { $exists: false }
    })
      .select("_id title slug excerpt tags readingTimeMinutes publishedAt updatedAt")
      .sort({ publishedAt: -1, updatedAt: -1 })
      .limit(40)
      .lean(),
    SynthesisModel.find({
      user: userId,
      status: SynthesisStatus.PUBLISHED,
      visibility: SynthesisVisibility.PUBLIC,
      deletedAt: { $exists: false }
    })
      .select("_id title description tags sections.id publishedAt updatedAt")
      .sort({ publishedAt: -1, updatedAt: -1 })
      .limit(40)
      .lean()
  ]);

  const mappedArticles: PublicPortfolioArtifact[] = articles.map((article) => ({
    kind: "article",
    _id: String(article._id),
    title: article.title,
    summary: article.excerpt ?? "",
    slug: article.slug,
    authorUsername,
    tags: Array.isArray(article.tags) ? article.tags : [],
    readingTimeMinutes: article.readingTimeMinutes,
    publishedAt: article.publishedAt ?? article.updatedAt
  }));

  const mappedSyntheses: PublicPortfolioArtifact[] = syntheses.map((syn) => ({
    kind: "synthesis",
    _id: String(syn._id),
    title: syn.title,
    summary: syn.description ?? "",
    authorUsername,
    tags: Array.isArray(syn.tags) ? syn.tags : [],
    sectionsCount: Array.isArray(syn.sections) ? syn.sections.length : 0,
    publishedAt: syn.publishedAt ?? syn.updatedAt
  }));

  return [...mappedArticles, ...mappedSyntheses].sort((a, b) => {
    const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return tB - tA;
  });
};

export const portfolioService = {
  async getPublicPortfolio(username: string, currentUserId?: string): Promise<PublicPortfolioResponse> {
    const user = await UserModel.findOne({
      username: username.toLowerCase(),
      deletedAt: { $exists: false }
    })
      .select("_id username privacySettings portfolioSettings")
      .lean();

    if (!user) throw new AppError("Profile not found", 404);

    const isOwner = Boolean(currentUserId && String(user._id) === String(currentUserId));
    if (!isOwner && user.privacySettings?.profileVisibility === "private") {
      throw new AppError("This profile is private", 403);
    }

    const settings = user.portfolioSettings as PortfolioSettingsRecord | undefined;
    if (!settings?.enabled) {
      return {
        enabled: false,
        description: "",
        topics: [],
        topicEvidence: [],
        featured: [],
        recentArtifacts: []
      };
    }

    const topics = normalizeTopics(settings.topics ?? []);
    const allPublic = await fetchEligiblePublicArtifacts(user._id as Types.ObjectId, String(user.username));
    const byKey = new Map(allPublic.map((item) => [`${item.kind}:${item._id}`, item]));

    const featured = (settings.featuredArtifacts ?? [])
      .map((ref) => byKey.get(`${ref.kind}:${String(ref.id)}`))
      .filter((item): item is PublicPortfolioArtifact => Boolean(item));

    const topicEvidence: PublicPortfolioTopicEvidence[] = topics.map((topic) => ({
      topic,
      artifacts: allPublic
        .filter((item) => item.tags.some((tag) => tag.toLowerCase() === topic))
        .slice(0, MAX_EVIDENCE_PER_TOPIC)
    }));

    return {
      enabled: true,
      description: settings.description ?? "",
      topics,
      topicEvidence,
      featured,
      recentArtifacts: allPublic.slice(0, MAX_RECENT_ARTIFACTS)
    };
  },

  async getOwnerPortfolioWorkspace(userId: string) {
    const user = await UserModel.findOne({
      _id: userId,
      deletedAt: { $exists: false }
    })
      .select("_id username interests portfolioSettings")
      .lean();

    if (!user) throw new AppError("User not found", 404);

    const eligibleArtifacts = await fetchEligiblePublicArtifacts(user._id as Types.ObjectId, String(user.username));
    const byKey = new Set(eligibleArtifacts.map((item) => `${item.kind}:${item._id}`));

    const settings: PortfolioSettingsRecord = (user.portfolioSettings as PortfolioSettingsRecord | undefined) ?? {
      enabled: false,
      description: "",
      topics: [],
      featuredArtifacts: []
    };

    const validFeatured = (settings.featuredArtifacts ?? [])
      .map((ref) => ({ kind: ref.kind, id: String(ref.id) }))
      .filter((ref) => byKey.has(`${ref.kind}:${ref.id}`));

    const suggestedTopics = normalizeTopics([
      ...((user.interests as string[] | undefined) ?? []),
      ...eligibleArtifacts.flatMap((a) => a.tags)
    ]);

    return {
      settings: {
        enabled: Boolean(settings.enabled),
        description: settings.description ?? "",
        topics: normalizeTopics(settings.topics ?? []),
        featuredArtifacts: validFeatured
      },
      eligibleArtifacts,
      suggestedTopics
    };
  },

  async updatePortfolioSettings(userId: string, input: UpdatePortfolioInput) {
    const existing = await UserModel.findOne({
      _id: userId,
      deletedAt: { $exists: false }
    })
      .select("_id username portfolioSettings")
      .lean();

    if (!existing) throw new AppError("User not found", 404);

    const updateSet: Record<string, unknown> = {};
    if (input.enabled !== undefined) {
      updateSet["portfolioSettings.enabled"] = input.enabled;
    }
    if (input.description !== undefined) {
      updateSet["portfolioSettings.description"] = input.description.trim();
    }
    if (input.topics !== undefined) {
      updateSet["portfolioSettings.topics"] = normalizeTopics(input.topics);
    }

    if (input.featuredArtifacts !== undefined) {
      const deduped: Array<{ kind: PortfolioArtifactKind; id: string }> = [];
      const seen = new Set<string>();
      for (const item of input.featuredArtifacts) {
        const key = `${item.kind}:${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduped.push(item);
        }
      }

      const eligible = await fetchEligiblePublicArtifacts(
        existing._id as Types.ObjectId,
        String(existing.username)
      );
      const eligibleKeys = new Set(eligible.map((item) => `${item.kind}:${item._id}`));

      for (const item of deduped) {
        if (!eligibleKeys.has(`${item.kind}:${item.id}`)) {
          throw new AppError(
            "Featured portfolio items must be your own published, publicly visible articles or syntheses.",
            400
          );
        }
      }

      updateSet["portfolioSettings.featuredArtifacts"] = deduped.map((item) => ({
        kind: item.kind,
        id: new Types.ObjectId(item.id)
      }));
    }

    const updated = await UserModel.findByIdAndUpdate(
      userId,
      { $set: updateSet },
      { new: true, runValidators: true }
    )
      .select("portfolioSettings")
      .lean();

    if (!updated) throw new AppError("User not found", 404);

    const saved = updated.portfolioSettings as PortfolioSettingsRecord | undefined;
    return {
      enabled: Boolean(saved?.enabled),
      description: saved?.description ?? "",
      topics: normalizeTopics(saved?.topics ?? []),
      featuredArtifacts: (saved?.featuredArtifacts ?? []).map((ref) => ({
        kind: ref.kind,
        id: String(ref.id)
      }))
    };
  }
};
