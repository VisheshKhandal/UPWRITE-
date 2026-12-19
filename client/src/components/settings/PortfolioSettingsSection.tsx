import { useEffect, useMemo, useState } from "react";
import { Eye, Plus, Sparkles, X } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import {
  useOwnerPortfolioWorkspaceQuery,
  useUpdatePortfolioMutation,
  type PortfolioArtifactKind,
  type PortfolioFeaturedRef,
  type PublicPortfolioResponse
} from "../../features/profiles/profilesApi";
import { pushToast } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";
import { KnowledgePortfolioSection } from "../profile/KnowledgePortfolioSection";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Textarea } from "../ui/Textarea";
import { SettingsRow, SettingsSection, SettingsToggle } from "./SettingsPrimitives";

export function PortfolioSettingsSection() {
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch } = useOwnerPortfolioWorkspaceQuery();
  const [updatePortfolio, { isLoading: isSaving }] = useUpdatePortfolioMutation();

  const [enabled, setEnabled] = useState(false);
  const [description, setDescription] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [topicInput, setTopicInput] = useState("");
  const [featured, setFeatured] = useState<PortfolioFeaturedRef[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!data?.settings) return;
    setEnabled(data.settings.enabled);
    setDescription(data.settings.description);
    setTopics(data.settings.topics);
    setFeatured(data.settings.featuredArtifacts);
    setDirty(false);
  }, [data?.settings]);

  const addTopic = (raw: string) => {
    const cleaned = raw.trim().toLowerCase().replace(/^#/, "");
    if (!cleaned || topics.includes(cleaned) || topics.length >= 10) return;
    setTopics((prev) => [...prev, cleaned]);
    setTopicInput("");
    setDirty(true);
  };

  const toggleFeatured = (kind: PortfolioArtifactKind, id: string) => {
    setFeatured((prev) => {
      const exists = prev.some((item) => item.kind === kind && item.id === id);
      if (exists) {
        return prev.filter((item) => !(item.kind === kind && item.id === id));
      }
      if (prev.length >= 8) return prev;
      return [...prev, { kind, id }];
    });
    setDirty(true);
  };

  const previewPayload: PublicPortfolioResponse = useMemo(() => {
    const eligible = data?.eligibleArtifacts ?? [];
    const byKey = new Map(eligible.map((item) => [`${item.kind}:${item._id}`, item]));
    return {
      enabled,
      description,
      topics,
      featured: featured
        .map((ref) => byKey.get(`${ref.kind}:${ref.id}`))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
      topicEvidence: topics.map((topic) => ({
        topic,
        artifacts: eligible
          .filter((item) => item.tags.some((t) => t.toLowerCase() === topic))
          .slice(0, 4)
      })),
      recentArtifacts: eligible.slice(0, 8)
    };
  }, [data?.eligibleArtifacts, description, enabled, featured, topics]);

  const handleSave = async () => {
    try {
      await updatePortfolio({
        enabled,
        description: description.trim(),
        topics,
        featuredArtifacts: featured
      }).unwrap();
      setDirty(false);
      dispatch(pushToast({ title: "Knowledge portfolio updated", tone: "success" }));
    } catch (err) {
      dispatch(pushToast({ title: getErrorMessage(err, "Could not update portfolio"), tone: "error" }));
    }
  };

  return (
    <SettingsSection
      title="Living Knowledge Portfolio"
      description="Optionally showcase selected topics and published public work on your profile. Private notes, highlights, flashcards, and drafts are never exposed."
    >
      {isLoading ? (
        <p className="text-xs text-content-muted">Loading portfolio settings…</p>
      ) : isError ? (
        <div className="flex items-center justify-between gap-2 text-xs text-red-400">
          <span>Could not load portfolio settings.</span>
          <Button size="sm" variant="secondary" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          <SettingsRow
            title="Show Knowledge Portfolio on profile"
            description="When disabled, your portfolio section is hidden from public profile visitors."
          >
            <SettingsToggle
              checked={enabled}
              onChange={(next) => {
                setEnabled(next);
                setDirty(true);
              }}
              label="Toggle public knowledge portfolio"
            />
          </SettingsRow>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="portfolio-description" className="font-medium text-content-primary">
                Portfolio intro (optional)
              </label>
              <span className="tabular-nums text-content-muted">{description.length}/280</span>
            </div>
            <Textarea
              id="portfolio-description"
              value={description}
              maxLength={280}
              rows={2}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Briefly describe what you are currently exploring or building…"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-content-primary">
                Selected topics ({topics.length}/10)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {topics.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface-subtle px-2.5 py-1 text-xs text-content-primary"
                >
                  #{topic}
                  <button
                    type="button"
                    aria-label={`Remove topic ${topic}`}
                    onClick={() => {
                      setTopics((prev) => prev.filter((t) => t !== topic));
                      setDirty(true);
                    }}
                    className="text-content-muted hover:text-content-primary"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTopic(topicInput);
                  }
                }}
                placeholder="Add topic (e.g. distributed-systems)"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!topicInput.trim() || topics.length >= 10}
                onClick={() => addTopic(topicInput)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </Button>
            </div>
            {(data?.suggestedTopics ?? []).length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-content-muted">
                <span>Suggestions:</span>
                {(data?.suggestedTopics ?? [])
                  .filter((t) => !topics.includes(t))
                  .slice(0, 6)
                  .map((suggested) => (
                    <button
                      key={suggested}
                      type="button"
                      onClick={() => addTopic(suggested)}
                      className="rounded-full border border-dashed border-subtle px-2 py-0.5 hover:border-accent hover:text-content-accent"
                    >
                      +{suggested}
                    </button>
                  ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-content-primary">
                Featured public work ({featured.length}/8)
              </span>
              <span className="text-[11px] text-content-muted">
                Only published, public articles & syntheses are eligible
              </span>
            </div>
            {(data?.eligibleArtifacts ?? []).length === 0 ? (
              <p className="rounded-xl border border-subtle bg-surface-subtle/40 p-3 text-xs text-content-muted">
                Publish a public article or synthesis first to feature it here.
              </p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {(data?.eligibleArtifacts ?? []).map((item) => {
                  const selected = featured.some((f) => f.kind === item.kind && f.id === item._id);
                  return (
                    <label
                      key={`${item.kind}-${item._id}`}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-subtle bg-surface-subtle/40 px-3 py-2 text-xs hover:bg-surface-hover"
                    >
                      <span className="min-w-0 flex-1 truncate text-content-primary">
                        <span className="mr-2 rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium uppercase text-content-accent">
                          {item.kind}
                        </span>
                        {item.title}
                      </span>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleFeatured(item.kind, item._id)}
                        className="accent-[var(--accent-primary)]"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setShowPreview((prev) => !prev)}
              className="gap-1.5"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              {showPreview ? "Hide preview" : "Preview portfolio"}
            </Button>

            <div className="flex items-center gap-2">
              {dirty ? (
                <span className="text-[11px] text-amber-400">Unsaved changes</span>
              ) : null}
              <Button
                type="button"
                size="sm"
                loading={isSaving}
                onClick={() => void handleSave()}
                className="gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Save portfolio
              </Button>
            </div>
          </div>

          {showPreview ? (
            <div className="rounded-2xl border border-subtle bg-surface-subtle/30 p-4">
              <KnowledgePortfolioSection portfolio={previewPayload} />
            </div>
          ) : null}
        </div>
      )}
    </SettingsSection>
  );
}
