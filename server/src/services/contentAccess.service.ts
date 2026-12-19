import { FollowModel } from "../models/Follow";
import { ContentVisibility } from "../types/content";

export const buildVisibilityFilter = async (viewerId?: string): Promise<Record<string, unknown>> => {
  const publicConditions: Record<string, unknown>[] = [
    { visibility: ContentVisibility.PUBLIC },
    { visibility: { $exists: false } }
  ];

  if (!viewerId) {
    return { $or: publicConditions };
  }

  const follows = await FollowModel.find({ follower: viewerId }).select("following").lean();
  const followingIds = follows.map((item) => item.following);

  const allowedConditions: Record<string, unknown>[] = [
    ...publicConditions,
    { author: viewerId }
  ];

  if (followingIds.length > 0) {
    allowedConditions.push({
      visibility: ContentVisibility.FOLLOWERS,
      author: { $in: followingIds }
    });
  }

  return { $or: allowedConditions };
};