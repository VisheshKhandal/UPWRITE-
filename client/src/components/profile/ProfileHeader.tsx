import { CheckCircle2, ExternalLink, Github, Globe, Linkedin, Mail, MapPin, Twitter } from "lucide-react";
import type { User } from "../../types/models";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ShareButton } from "../common/ShareMenu";
import { buildProfileShareUrl } from "../../utils/share";
import { FollowButton } from "./FollowButton";

export const ProfileHeader = ({
  profile,
  isOwnProfile,
  onEdit,
  following,
  onOpenConnections
}: {
  profile: User;
  isOwnProfile?: boolean;
  onEdit?: () => void;
  following?: boolean;
  onOpenConnections?: (tab: "followers" | "following") => void;
}) => (
  <Card className="relative overflow-hidden rounded-3xl border-ink-200/80 p-6 shadow-panel dark:border-ink-800/80 sm:p-8">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-accent-500/10 via-accent-500/5 to-transparent dark:from-accent-400/10 dark:via-accent-400/5"
    />

    <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
        <div className="shrink-0 rounded-full p-0.5 ring-2 ring-accent-500/20 dark:ring-accent-400/20">
          <Avatar src={profile.avatar?.url} name={profile.name} size="xl" />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="type-page-title truncate">{profile.name}</h1>
            {profile.verified ? (
              <Badge className="rounded-full border-accent bg-accent-subtle px-2.5 py-0.5 text-content-accent">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verified
              </Badge>
            ) : null}
          </div>

          <p className="type-meta mt-0.5">@{profile.username}</p>

          <p className="type-body mt-3 max-w-2xl text-ink-700 dark:text-ink-300">
            {profile.bio ?? "This creator is still shaping their Upwrite profile."}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenConnections?.("followers")}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink-200/80 bg-ink-50/80 px-3.5 py-1.5 text-xs font-medium text-ink-700 transition hover:border-accent-500/50 hover:bg-white hover:text-ink-950 dark:border-ink-800 dark:bg-ink-900/80 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-ink-50"
            >
              <span className="font-semibold text-ink-950 tabular-nums dark:text-ink-50">
                {profile.stats?.followersCount ?? 0}
              </span>
              <span>Followers</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenConnections?.("following")}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink-200/80 bg-ink-50/80 px-3.5 py-1.5 text-xs font-medium text-ink-700 transition hover:border-accent-500/50 hover:bg-white hover:text-ink-950 dark:border-ink-800 dark:bg-ink-900/80 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-ink-50"
            >
              <span className="font-semibold text-ink-950 tabular-nums dark:text-ink-50">
                {profile.stats?.followingCount ?? 0}
              </span>
              <span>Following</span>
            </button>

            {profile.location ? (
              <span className="type-meta inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                <MapPin className="h-3.5 w-3.5" />
                {profile.location}
              </span>
            ) : null}

              {profile.createdAt ? (
              <span className="type-meta inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                <Globe className="h-3.5 w-3.5" />
                Joined {new Date(profile.createdAt).toLocaleDateString()}
              </span>
            ) : null}
            {profile.email ? (
              <span className="type-meta inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                <Mail className="h-3.5 w-3.5" />
                {profile.email}
              </span>
            ) : null}
          </div>

          {(profile.socialLinks?.website ||
            profile.socialLinks?.github ||
            profile.socialLinks?.linkedin ||
            profile.socialLinks?.twitter) ? (
            <div className="type-meta mt-3 flex flex-wrap gap-3">
              {profile.socialLinks?.website ? (
                <a
                  href={profile.socialLinks.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-content-accent hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Website
                </a>
              ) : null}
              {profile.socialLinks?.github ? (
                <a href={profile.socialLinks.github} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-content-secondary hover:text-content-primary">
                  <Github className="h-3.5 w-3.5" /> GitHub
                </a>
              ) : null}
              {profile.socialLinks?.linkedin ? (
                <a href={profile.socialLinks.linkedin} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-content-secondary hover:text-content-primary">
                  <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                </a>
              ) : null}
              {profile.socialLinks?.twitter ? (
                <a href={profile.socialLinks.twitter} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-content-secondary hover:text-content-primary">
                  <Twitter className="h-3.5 w-3.5" /> Twitter
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <ShareButton
          size="md"
          className="rounded-full"
          target={{
            kind: "profile",
            id: profile._id,
            title: `${profile.name} (@${profile.username}) on Upwrite`,
            subtitle: profile.bio || "Creator & learner on Upwrite",
            imageUrl: profile.avatar?.url,
            url: buildProfileShareUrl(profile.username)
          }}
        />
        {isOwnProfile ? (
          <Button variant="secondary" onClick={onEdit} className="rounded-full">
            Edit profile
          </Button>
        ) : (
          <FollowButton userId={profile._id} username={profile.username} following={following ?? profile.isFollowing} />
        )}
      </div>
    </div>

    {(profile.skills?.length || profile.interests?.length) ? (
      <div className="relative mt-5 flex flex-wrap gap-2 border-t border-subtle pt-4">
        {profile.skills?.map((skill) => (
          <Badge key={skill} className="rounded-full">{skill}</Badge>
        ))}
        {profile.interests?.map((interest) => (
          <Badge key={interest} className="rounded-full">{interest}</Badge>
        ))}
      </div>
    ) : null}
  </Card>
);
