const JOURNEY_STEPS = [
  { label: "Read", detail: "Deep focus" },
  { label: "Reflect", detail: "Connect ideas" },
  { label: "Create", detail: "Publish essays" }
] as const;

export const AuthBrandPanel = () => (
  <aside
    aria-label="Upwrite brand identity"
    className="relative hidden overflow-hidden border-l border-subtle bg-surface lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-12 xl:px-20 xl:py-16"
  >
    {/* Subtle static architectural grid */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-[0.035] dark:opacity-[0.055]"
      style={{
        backgroundImage:
          "linear-gradient(to right, var(--border-strong) 1px, transparent 1px), linear-gradient(to bottom, var(--border-strong) 1px, transparent 1px)",
        backgroundSize: "56px 56px"
      }}
    />

    {/* Subtle static editorial corner framing rule */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-12 top-12 h-24 w-24 border-r border-t border-border-accent/50"
    />

    {/* Top editorial marker */}
    <div className="relative z-10 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-content-muted">
          Upwrite Editorial
        </span>
      </div>
      <span className="font-mono text-xs text-content-muted">upwrite.dev</span>
    </div>

    {/* Central editorial focal composition */}
    <div className="relative z-10 my-auto max-w-[460px] py-12">
      <div className="mb-8 h-px w-12 bg-accent" aria-hidden="true" />

      <h2 className="font-editorial-serif text-[2.5rem] font-normal leading-[1.14] tracking-[-0.02em] text-content-primary xl:text-[3rem]">
        Ideas deserve a place{" "}
        <span className="italic text-content-accent">to grow.</span>
      </h2>

      <p className="mt-6 max-w-md text-[15.5px] leading-7 text-content-secondary">
        Read deeply. Connect your thoughts. Create something worth sharing.
      </p>

      {/* Minimal connected visual journey */}
      <div className="mt-12 border-t border-subtle pt-8">
        <div className="flex items-center">
          {JOURNEY_STEPS.map((step, index) => (
            <div key={step.label} className="contents">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    index === JOURNEY_STEPS.length - 1
                      ? "bg-accent ring-4 ring-[var(--accent-subtle)]"
                      : "border border-accent bg-surface"
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold tracking-[-0.01em] text-content-primary">
                    {step.label}
                  </div>
                  <div className="text-[11.5px] text-content-muted">{step.detail}</div>
                </div>
              </div>
              {index < JOURNEY_STEPS.length - 1 ? (
                <div
                  aria-hidden="true"
                  className="mx-4 h-px flex-1 bg-gradient-to-r from-border-accent/70 to-border-subtle"
                />
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* Bottom quiet attribution */}
    <div className="relative z-10 flex items-center justify-between border-t border-subtle pt-6 text-xs text-content-muted">
      <span>Knowledge-first reading &amp; publishing</span>
      <span className="font-medium text-content-secondary">Built by Vishesh Khandal</span>
    </div>
  </aside>
);
