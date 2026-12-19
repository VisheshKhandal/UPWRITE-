import { BookOpen, Bookmark, CalendarDays, Layers3, PenLine, Search, Sparkles } from "lucide-react";

const DEMO_NAV_ITEMS = [
  { label: "Today", icon: CalendarDays, active: true },
  { label: "Read", icon: BookOpen, active: false },
  { label: "Library", icon: Bookmark, active: false },
  { label: "Synthesis", icon: Sparkles, active: false },
  { label: "Learn", icon: Layers3, active: false }
] as const;

const DEMO_FEED_ITEMS = [
  {
    tag: "Systems",
    title: "Designing Calm Interfaces That Respect Reading Attention",
    excerpt:
      "Thoughtful rhythm, clear hierarchy, and deliberate pacing let complex ideas settle naturally.",
    author: "Elena Vance",
    time: "6 min read"
  },
  {
    tag: "Learning",
    title: "From Highlighted Passages to Durable Mental Models",
    excerpt:
      "Connecting margin notes across essays turns scattered curiosity into a living reference graph.",
    author: "Aarav Mehta",
    time: "5 min read"
  },
  {
    tag: "Craft",
    title: "Why Citations Ground AI-Assisted Synthesis",
    excerpt:
      "Every generated insight stays anchored to the exact passage and source you chose to trust.",
    author: "Nadia Lin",
    time: "4 min read"
  }
] as const;

/**
 * Clean, deterministic static workspace rendered behind the modal in `?whatsNew=recording` mode.
 * Uses safe demonstration data with zero personal user state or network dependencies.
 */
export function RecordingBackdropMock() {
  return (
    <div
      className="today-workspace min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none"
      aria-hidden="true"
    >
      {/* Static Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-[228px] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-5 lg:flex">
        <div className="flex items-center gap-2.5 px-2.5 pb-6">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent-primary)] text-sm font-bold text-[var(--text-on-accent)]">
            U
          </div>
          <span className="font-editorial text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Upwrite
          </span>
        </div>

        <nav className="space-y-1">
          {DEMO_NAV_ITEMS.map((item) => (
            <div
              key={item.label}
              className={
                item.active
                  ? "flex h-10 items-center gap-3 rounded-md border border-[var(--border-accent)] bg-[var(--accent-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                  : "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-[var(--text-secondary)]"
              }
            >
              <item.icon
                className={
                  item.active
                    ? "h-4 w-4 text-[var(--accent-text)]"
                    : "h-4 w-4 text-[var(--text-muted)]"
                }
              />
              <span>{item.label}</span>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="lg:pl-[228px]">
        <header className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-6 lg:px-8">
          <div className="flex h-10 w-full max-w-[26rem] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 text-sm text-[var(--text-muted)]">
            <Search className="h-4 w-4" />
            <span>Search articles, topics, or authors…</span>
          </div>
          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-3.5 text-sm font-medium text-[var(--text-on-accent)]">
              <PenLine className="h-4 w-4" />
              Write
            </span>
          </div>
        </header>

        <main className="mx-auto grid max-w-[76rem] gap-8 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-8">
          <section className="space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-text)]">
                  Today
                </p>
                <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--text-primary)]">
                  Your Daily Reading Stream
                </h1>
              </div>
              <div className="flex gap-2">
                <span className="rounded-full bg-[var(--accent-subtle)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
                  Articles
                </span>
                <span className="rounded-full px-3 py-1 text-xs font-medium text-[var(--text-muted)]">
                  Learning Logs
                </span>
                <span className="rounded-full px-3 py-1 text-xs font-medium text-[var(--text-muted)]">
                  Syntheses
                </span>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {DEMO_FEED_ITEMS.map((item) => (
                <article key={item.title} className="py-5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                    {item.tag}
                  </span>
                  <h2 className="font-editorial mt-1 text-xl font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    {item.excerpt}
                  </p>
                  <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                    {item.author} · {item.time}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <aside className="hidden space-y-4 lg:block">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                Continue Reading
              </p>
              <p className="font-editorial mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                The Craft of Deep Reading
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">64% complete · 2 min left</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Learn Studio
              </p>
              <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                4 flashcards due today
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Spaced recall keeps key ideas fresh
              </p>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}
