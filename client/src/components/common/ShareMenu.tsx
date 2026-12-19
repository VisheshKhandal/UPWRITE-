import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, Copy, ExternalLink, Link2, MessageCircle, Share2 } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import { useIncrementArticleShareMutation } from "../../features/articles/articlesApi";
import { pushToast } from "../../features/ui/uiSlice";
import { cn } from "../../utils/cn";
import {
  buildLinkedInShareUrl,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  canUseNativeShare,
  copyTextToClipboard,
  displayShareUrl,
  isLocalhostUrl,
  type ShareTarget
} from "../../utils/share";
import { Button } from "../ui/Button";
import { FloatingDropdown } from "../ui/FloatingDropdown";
import { MobileBottomSheet } from "../ui/MobileBottomSheet";

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(DESKTOP_MEDIA_QUERY).matches : true
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

export interface ShareButtonProps {
  target: ShareTarget;
  variant?: "ghost" | "secondary";
  size?: "sm" | "md" | "icon";
  compact?: boolean;
  quiet?: boolean;
  label?: string;
  align?: "left" | "right" | "center";
  className?: string;
  ariaLabel?: string;
}

export const ShareButton = ({
  target,
  variant = "ghost",
  size,
  compact = false,
  quiet = false,
  label = "Share",
  align = "right",
  className,
  ariaLabel
}: ShareButtonProps) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const resolvedSize = size ?? (compact ? "icon" : "sm");
  const accessibleLabel = ariaLabel ?? `Share ${target.title}`;

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant={variant}
        size={resolvedSize}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={accessibleLabel}
        title="Share"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          quiet && "h-8 px-2 text-xs text-content-muted transition-[background-color,color,transform] duration-150 hover:text-content-primary active:scale-95",
          open && "bg-surface-hover text-content-primary",
          className
        )}
      >
        <Share2 className={cn(compact ? "h-[18px] w-[18px]" : quiet ? "h-3.5 w-3.5" : "h-4 w-4")} aria-hidden="true" />
        {compact ? null : <span>{label}</span>}
      </Button>

      <ShareOverlay
        isOpen={open}
        onClose={() => setOpen(false)}
        triggerRef={triggerRef}
        target={target}
        align={align}
      />
    </>
  );
};

interface ShareOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  target: ShareTarget;
  align?: "left" | "right" | "center";
}

export const ShareOverlay = ({
  isOpen,
  onClose,
  triggerRef,
  target,
  align = "right"
}: ShareOverlayProps) => {
  const isDesktop = useIsDesktop();
  const dispatch = useAppDispatch();
  const [incrementShare] = useIncrementArticleShareMutation();
  const [copied, setCopied] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setThumbFailed(false);
  }, [target.imageUrl]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!isOpen || !isDesktop) return;
    const frame = window.requestAnimationFrame(() => {
      const firstItem = listRef.current?.querySelector<HTMLElement>("button, a[href]");
      firstItem?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, isDesktop]);

  const recordShare = () => {
    if (target.kind !== "article" || !target.id) return;
    const key = `article-shared-${target.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "true");
    } catch {
      // Proceed without sessionStorage guard when storage is restricted.
    }
    void incrementShare(target.id);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(target.url);
    if (ok) {
      setCopied(true);
      recordShare();
      dispatch(pushToast({ title: "Link copied", tone: "success" }));
      window.setTimeout(onClose, 220);
    } else {
      dispatch(pushToast({ title: "Could not copy link. Copy it from your address bar.", tone: "error" }));
    }
  };

  const handleNativeShare = async () => {
    if (!canUseNativeShare()) return;
    try {
      await navigator.share({
        title: target.title,
        text: target.authorName ? `${target.title} by ${target.authorName} on Upwrite` : target.title,
        url: target.url
      });
      recordShare();
      onClose();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      dispatch(pushToast({ title: "Native sharing is unavailable on this device.", tone: "info" }));
    }
  };

  const handleKeyNavigation = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const container = listRef.current;
    if (!container) return;
    const items = Array.from(container.querySelectorAll<HTMLElement>("button, a[href]"));
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    let nextIndex = 0;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = items.length - 1;
    else if (current < 0) nextIndex = event.key === "ArrowUp" ? items.length - 1 : 0;
    else nextIndex = (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  const nativeShareAvailable = useMemo(() => canUseNativeShare(), []);
  const whatsappUrl = useMemo(() => buildWhatsAppShareUrl(target), [target]);
  const xUrl = useMemo(() => buildXShareUrl(target), [target]);
  const linkedInUrl = useMemo(() => buildLinkedInShareUrl(target), [target]);
  const shortUrl = useMemo(() => displayShareUrl(target.url), [target.url]);
  const showLocalNotice = useMemo(() => isLocalhostUrl(target.url), [target.url]);

  const previewThumb = target.imageUrl && !thumbFailed ? target.imageUrl : "/UPWRITE logo.png";
  const metaLine = [
    target.authorName ? `By ${target.authorName}` : null,
    target.readingTimeMinutes ? `${target.readingTimeMinutes} min read` : null,
    target.subtitle && !target.authorName ? target.subtitle : null
  ]
    .filter(Boolean)
    .join(" · ");

  const content = (
    <div className="space-y-2.5" onKeyDown={handleKeyNavigation}>
      <div className="flex items-center gap-3 rounded-lg border border-subtle bg-surface-subtle/70 p-2.5">
        <img
          src={previewThumb}
          alt=""
          onError={() => setThumbFailed(true)}
          className="h-11 w-11 shrink-0 rounded-md border border-subtle bg-surface object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-xs font-semibold leading-snug text-content-primary">
            {target.title}
          </p>
          {metaLine ? (
            <p className="mt-0.5 truncate text-[11px] text-content-muted">{metaLine}</p>
          ) : null}
          <p className="mt-1 inline-flex max-w-full items-center gap-1 text-[11px] text-content-accent">
            <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{shortUrl}</span>
          </p>
        </div>
      </div>

      {showLocalNotice ? (
        <p className="rounded-md bg-surface-subtle px-2.5 py-1.5 text-[11px] leading-4 text-content-muted">
          Localhost URLs cannot be scraped by WhatsApp for preview cards. Use a public domain or tunnel (`VITE_PUBLIC_APP_URL`) to test rich previews.
        </p>
      ) : null}

      <div ref={listRef} className="grid gap-1" role="none">
        <button
          type="button"
          role="menuitem"
          onClick={() => void handleCopy()}
          className={cn(
            "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-content-primary transition-colors",
            "hover:bg-surface-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          )}
        >
          <span className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-surface-subtle text-content-secondary">
              {copied ? <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            </span>
            <span>{copied ? "Link copied" : "Copy link"}</span>
          </span>
          <span className="text-[11px] text-content-muted">{copied ? "Ready" : "URL"}</span>
        </button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          role="menuitem"
          onClick={() => {
            recordShare();
            onClose();
          }}
          className={cn(
            "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-content-primary transition-colors",
            "hover:bg-surface-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          )}
        >
          <span className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>WhatsApp</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
        </a>

        <a
          href={xUrl}
          target="_blank"
          rel="noopener noreferrer"
          role="menuitem"
          onClick={() => {
            recordShare();
            onClose();
          }}
          className={cn(
            "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-content-primary transition-colors",
            "hover:bg-surface-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          )}
        >
          <span className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-surface-subtle text-xs font-bold text-content-primary">
              𝕏
            </span>
            <span>Share on X</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
        </a>

        <a
          href={linkedInUrl}
          target="_blank"
          rel="noopener noreferrer"
          role="menuitem"
          onClick={() => {
            recordShare();
            onClose();
          }}
          className={cn(
            "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-content-primary transition-colors",
            "hover:bg-surface-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          )}
        >
          <span className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-sky-500/15 text-xs font-bold text-sky-600 dark:text-sky-400">
              in
            </span>
            <span>LinkedIn</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
        </a>

        {nativeShareAvailable ? (
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleNativeShare()}
            className={cn(
              "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-content-primary transition-colors",
              "hover:bg-surface-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            )}
          >
            <span className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-surface-subtle text-content-secondary">
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>More apps…</span>
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <FloatingDropdown
        isOpen={isOpen}
        onClose={onClose}
        triggerRef={triggerRef}
        align={align}
        minWidth="w-80 max-w-[calc(100vw-2rem)]"
        className="p-2.5"
      >
        {content}
      </FloatingDropdown>
    );
  }

  return (
    <MobileBottomSheet isOpen={isOpen} onClose={onClose} title="Share">
      {content}
    </MobileBottomSheet>
  );
};
