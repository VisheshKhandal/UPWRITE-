import { cn } from "../../utils/cn";

interface ReadCoverFallbackProps {
  topic?: string;
  authorName?: string;
  variant?: "lead" | "row";
  className?: string;
}

/**
 * Restrained geometric monogram cover fallback.
 * Intentionally avoids repeating the article headline inside the thumbnail frame.
 */
export const ReadCoverFallback = ({
  topic,
  authorName,
  variant = "row",
  className
}: ReadCoverFallbackProps) => {
  const seed = (topic?.trim() || authorName?.trim() || "Upwrite").replace(/^#/, "");
  const monogram = seed.charAt(0).toUpperCase() || "U";
  const isLead = variant === "lead";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden bg-surface-subtle",
        className
      )}
      style={{
        backgroundImage:
          "radial-gradient(circle at 80% 18%, color-mix(in srgb, var(--accent-primary) 16%, transparent) 0%, transparent 58%), radial-gradient(circle at 18% 84%, color-mix(in srgb, var(--accent-primary) 9%, transparent) 0%, transparent 56%)"
      }}
    >
      {/* Subtle architectural hairline frame */}
      <span
        className="pointer-events-none absolute inset-2.5 rounded-[calc(var(--radius-md)-2px)] border border-subtle/70"
      />
      <span
        className={cn(
          "read-headline relative select-none font-semibold tracking-tight text-content-accent/80",
          isLead ? "text-5xl sm:text-6xl" : "text-2xl sm:text-[1.75rem]"
        )}
      >
        {monogram}
      </span>
    </div>
  );
};
