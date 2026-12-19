import { useEffect, useLayoutEffect, useId, useRef, type ReactNode } from "react";
import { DOCK_MODAL_EVENT } from './scrollAwareDock';
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import {
  getDialogBackdropVariants,
  getDialogPanelVariants,
  getSidePanelVariants,
  useReducedMotionPreference
} from "./system";
import { cn } from "../utils/cn";

let activeScrollLocks = 0;
let savedBodyOverflow = "";

export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined") return () => undefined;
  if (activeScrollLocks === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeScrollLocks += 1;
  window.dispatchEvent(new CustomEvent(DOCK_MODAL_EVENT, { detail: true }));
  let released = false;
  return () => {
    if (released || typeof document === "undefined") return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks === 0) {
      document.body.style.overflow = savedBodyOverflow;
      window.dispatchEvent(new CustomEvent(DOCK_MODAL_EVENT, { detail: false }));
    }
  };
}

export function useBodyScrollLock(locked: boolean): void {
  useLayoutEffect(() => {
    if (!locked) return;
    return acquireBodyScrollLock();
  }, [locked]);
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useModalFocusTrap<T extends HTMLElement = HTMLDivElement>(
  open: boolean,
  containerRefOrOnClose: React.RefObject<T | null> | (() => void),
  maybeOnClose?: () => void
): React.RefObject<T | null> {
  const internalRef = useRef<T | null>(null);
  const containerRef =
    typeof containerRefOrOnClose === "function" ? internalRef : containerRefOrOnClose;
  const onClose =
    typeof containerRefOrOnClose === "function" ? containerRefOrOnClose : (maybeOnClose ?? (() => undefined));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const previousActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    previousActiveRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const frame = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      if (container.contains(document.activeElement)) return;
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      try {
        (firstFocusable ?? container).focus({ preventScroll: true });
      } catch {
        // Ignore if element is unmounted
      }
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const container = containerRef.current;
      if (!container) return;
      const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute("disabled") && el.tabIndex !== -1
      );
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      const previous = previousActiveRef.current;
      if (previous && document.contains(previous)) {
        window.requestAnimationFrame(() => {
          try {
            previous.focus({ preventScroll: true });
          } catch {
            // Ignore focus error
          }
        });
      }
    };
  }, [containerRef, open]);

  return containerRef;
}

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title?: string;
  description?: string;
  maxWidthClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  panelClassName?: string;
  bodyClassName?: string;
  backdropClassName?: string;
  zIndexClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export const ModalDialog = ({
  open,
  onClose,
  eyebrow,
  title,
  description,
  maxWidthClassName,
  ariaLabel,
  ariaLabelledBy,
  panelClassName,
  bodyClassName,
  backdropClassName,
  zIndexClassName = "z-[80]",
  footer,
  children
}: ModalDialogProps) => {
  const reducedMotion = useReducedMotionPreference();
  const panelRef = useModalFocusTrap<HTMLDivElement>(open, onClose);
  const fallbackId = useId();
  const titleId = ariaLabelledBy ?? fallbackId;

  useBodyScrollLock(open);

  if (typeof document === "undefined") return null;

  const backdropVariants = getDialogBackdropVariants(reducedMotion);
  const panelVariants = getDialogPanelVariants(reducedMotion);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="modal-dialog-root"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          transition={{ duration: reducedMotion ? 0.08 : 0.16 }}
          className={cn(
            "fixed inset-0 flex items-center justify-center overflow-hidden p-3 sm:p-5",
            !open && "pointer-events-none",
            zIndexClassName
          )}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabel ? undefined : titleId}
        >
          <motion.div
            variants={backdropVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
            aria-hidden="true"
            className={cn(
              "absolute inset-0 bg-black/50 backdrop-blur-md",
              !open && "pointer-events-none",
              backdropClassName
            )}
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            variants={panelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={cn(
              "glass-dialog-surface relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl text-content-primary outline-none sm:max-h-[calc(100dvh-2.5rem)]",
              maxWidthClassName,
              panelClassName
            )}
          >
            {title ? (
              <>
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-subtle/75 px-5 py-4 sm:px-6">
                  <div className="min-w-0">
                    {eyebrow ? (
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-content-accent">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                        {eyebrow}
                      </p>
                    ) : null}
                    <h2 id={titleId} className={cn("type-section-title text-lg font-semibold tracking-tight", eyebrow && "mt-1")}>
                      {title}
                    </h2>
                    {description ? (
                      <p className="type-body mt-1 text-xs leading-5 text-content-muted sm:text-sm">
                        {description}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close dialog"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-transparent text-content-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-subtle hover:bg-surface-hover hover:text-content-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div
                  className={cn(
                    "sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6",
                    bodyClassName
                  )}
                >
                  {children}
                </div>
                {footer ? (
                  <div className="shrink-0 border-t border-subtle/75 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_56%,transparent)] px-5 py-3.5 sm:px-6">
                    {footer}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
                {children}
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
};

interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  edge?: "right" | "left";
  panelClassName?: string;
  zIndexClassName?: string;
  children: ReactNode;
}

export const SlideOverDrawer = ({
  open,
  onClose,
  ariaLabel,
  edge = "right",
  panelClassName,
  zIndexClassName = "z-[75]",
  children
}: SlideOverDrawerProps) => {
  const reducedMotion = useReducedMotionPreference();
  const panelRef = useModalFocusTrap<HTMLDivElement>(open, onClose);

  useBodyScrollLock(open);

  if (typeof document === "undefined") return null;

  const backdropVariants = getDialogBackdropVariants(reducedMotion);
  const panelVariants = getSidePanelVariants(reducedMotion, edge);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div
          className={cn("fixed inset-0", zIndexClassName)}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            variants={backdropVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
            aria-hidden="true"
            className="absolute inset-0 bg-black/45 backdrop-blur-xs"
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            variants={panelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={cn(
              "surface-elevated absolute inset-y-0 flex w-full max-w-xl flex-col outline-none sm:w-[min(92vw,560px)]",
              edge === "right" ? "right-0 border-l border-subtle" : "left-0 border-r border-subtle",
              panelClassName
            )}
          >
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
};
