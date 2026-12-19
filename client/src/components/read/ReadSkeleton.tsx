export const ReadEditorialSkeleton = () => (
  <div className="space-y-8" aria-hidden="true">
    {/* Featured dual cards placeholder */}
    <div className="grid grid-cols-1 gap-5 border-b border-subtle pb-8 md:grid-cols-2 lg:gap-6">
      {[0, 1].map((item) => (
        <div key={item} className="rounded-xl border border-subtle/75 bg-surface/50 p-4 sm:p-5">
          <div className="aspect-[16/9] w-full animate-pulse rounded-lg bg-surface-subtle" />
          <div className="mt-4 flex items-center gap-2">
            <div className="h-3 w-6 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-3 w-20 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-3 w-16 animate-pulse rounded-xs bg-surface-subtle" />
          </div>
          <div className="mt-3 h-6 w-11/12 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="mt-2 h-6 w-3/4 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="mt-3 h-4 w-full animate-pulse rounded-xs bg-surface-subtle" />
          <div className="mt-1.5 h-4 w-4/5 animate-pulse rounded-xs bg-surface-subtle" />
        </div>
      ))}
    </div>

    {/* Editorial stream rows placeholder */}
    <div className="divide-y divide-[var(--border-subtle)]">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex items-start justify-between gap-4 py-6 first:pt-2 sm:gap-6">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="h-3 w-36 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-6 w-11/12 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-6 w-3/5 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-4 w-full animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-4 w-2/3 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="flex items-center justify-between pt-2">
              <div className="h-4 w-40 animate-pulse rounded-xs bg-surface-subtle" />
              <div className="h-6 w-20 animate-pulse rounded-xs bg-surface-subtle" />
            </div>
          </div>
          <div className="aspect-[16/10] w-24 shrink-0 animate-pulse rounded-lg bg-surface-subtle sm:w-36 md:w-44" />
        </div>
      ))}
    </div>
  </div>
);

export const ReadStreamOnlySkeleton = () => (
  <div className="divide-y divide-[var(--border-subtle)]" aria-hidden="true">
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className="flex items-start justify-between gap-4 py-6 first:pt-2 sm:gap-6">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="h-3 w-36 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-6 w-11/12 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-4 w-full animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-4 w-2/3 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-4 w-36 animate-pulse rounded-xs bg-surface-subtle" />
        </div>
        <div className="aspect-[16/10] w-24 shrink-0 animate-pulse rounded-lg bg-surface-subtle sm:w-36 md:w-44" />
      </div>
    ))}
  </div>
);
