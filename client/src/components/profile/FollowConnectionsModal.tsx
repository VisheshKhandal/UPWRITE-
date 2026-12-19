import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { useAppSelector } from "../../app/hooks";
import {
  useFollowersQuery,
  useFollowingQuery,
  type FollowUserSummary
} from "../../features/profiles/profilesApi";
import { ModalDialog } from "../../motion/overlays";
import { getImageSrc } from "../../utils/image";
import { Avatar } from "../ui/Avatar";
import { Tabs } from "../ui/Tabs";
import { FollowButton } from "./FollowButton";

export type FollowConnectionsTab = "followers" | "following";

interface FollowConnectionsModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  profileName: string;
  activeTab: FollowConnectionsTab;
  onTabChange: (tab: FollowConnectionsTab) => void;
  followersCount: number;
  followingCount: number;
}

export function FollowConnectionsModal({
  open,
  onClose,
  userId,
  profileName,
  activeTab,
  onTabChange,
  followersCount,
  followingCount
}: FollowConnectionsModalProps) {
  const currentUser = useAppSelector((state) => state.auth.user);

  const followersQuery = useFollowersQuery(
    { id: userId, limit: 50 },
    { skip: !open || !userId || activeTab !== "followers" }
  );
  const followingQuery = useFollowingQuery(
    { id: userId, limit: 50 },
    { skip: !open || !userId || activeTab !== "following" }
  );
  const myFollowingQuery = useFollowingQuery(
    { id: currentUser?._id ?? "", limit: 100 },
    { skip: !open || !currentUser?._id }
  );

  const myFollowingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of myFollowingQuery.data ?? []) {
      if (entry.following?._id) ids.add(entry.following._id);
    }
    return ids;
  }, [myFollowingQuery.data]);

  const activeQuery = activeTab === "followers" ? followersQuery : followingQuery;

  const people = useMemo(() => {
    const list: FollowUserSummary[] = [];
    for (const item of activeQuery.data ?? []) {
      const person = activeTab === "followers" ? item.follower : item.following;
      if (person && person._id) {
        list.push(person);
      }
    }
    return list;
  }, [activeQuery.data, activeTab]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow={profileName}
      title={activeTab === "followers" ? "Followers" : "Following"}
      maxWidthClassName="max-w-lg"
    >
      <div className="space-y-4">
        <Tabs<FollowConnectionsTab>
          value={activeTab}
          onChange={onTabChange}
          items={[
            { value: "followers", label: `Followers (${followersCount})` },
            { value: "following", label: `Following (${followingCount})` }
          ]}
          className="w-full"
        />

        <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
          {activeQuery.isLoading ? (
            <div className="space-y-2.5 py-2">
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 rounded-xl border border-ink-200/70 p-3 dark:border-ink-800"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 animate-pulse rounded-full bg-ink-200 dark:bg-ink-800" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-ink-200 dark:bg-ink-800" />
                      <div className="h-3 w-20 animate-pulse rounded bg-ink-100 dark:bg-ink-900" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : people.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-200 py-10 text-center dark:border-ink-800">
              <Users className="h-8 w-8 text-ink-400" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-ink-800 dark:text-ink-200">
                {activeTab === "followers" ? "No followers yet" : "Not following anyone yet"}
              </p>
              <p className="mt-1 text-xs text-ink-500">
                {activeTab === "followers"
                  ? "People who follow this profile will appear here."
                  : "Creators followed by this profile will appear here."}
              </p>
            </div>
          ) : (
            people.map((person) => {
              const isSelf = currentUser?._id === person._id;
              return (
                <div
                  key={person._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-ink-200/70 p-3 transition hover:border-ink-300 dark:border-ink-800 dark:hover:border-ink-700"
                >
                  <Link
                    to={`/profile/${person.username}`}
                    onClick={onClose}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <Avatar src={getImageSrc(person.avatar)} name={person.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-950 dark:text-ink-50">
                        {person.name}
                      </p>
                      <p className="truncate text-xs text-ink-500">@{person.username}</p>
                      {person.bio ? (
                        <p className="mt-0.5 truncate text-xs text-ink-600 dark:text-ink-400">
                          {person.bio}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                  {!isSelf ? (
                    <FollowButton
                      userId={person._id}
                      username={person.username}
                      following={myFollowingIds.has(person._id)}
                    />
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
