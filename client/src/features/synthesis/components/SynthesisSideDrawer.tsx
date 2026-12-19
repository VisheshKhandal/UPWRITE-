import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { MobileBottomSheet } from "../../../components/ui/MobileBottomSheet";
import { useBodyScrollLock, useModalFocusTrap } from "../../../motion/overlays";
import {
  getSidePanelVariants,
  useReducedMotionPreference
} from "../../../motion/system";
import { cn } from "../../../utils/cn";

interface SynthesisSideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  side: "left" | "right";
  title: string;
  subtitle?: string;
  children: ReactNode;
}

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isMobile;
}

export function SynthesisSideDrawer({
  isOpen,
  onClose,
  side,
  title,
  subtitle,
  children
}: SynthesisSideDrawerProps) {
  const isMobile = useIsMobileViewport();
  const reducedMotion = useReducedMotionPreference();
  useBodyScrollLock(isOpen && !isMobile);
  const drawerRef = useModalFocusTrap<HTMLDivElement>(isOpen && !isMobile, onClose);
  const panelVariants = getSidePanelVariants(reducedMotion, side);

  if (isMobile) {
    return (
      <MobileBottomSheet isOpen={isOpen} onClose={onClose} title={title}>
        <div className="px-4 pb-5 pt-2">{children}</div>
      </MobileBottomSheet>
    );
  }

  if (typeof document === "undefined" || !isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[64]">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/50"
      />

      <motion.aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        variants={panelVariants}
        initial="initial"
        animate="animate"
        className={cn(
          "synthesis-drawer-shell fixed top-3 bottom-3 z-[65] flex w-[min(25.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl outline-none",
          side === "right" ? "right-3" : "left-3"
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-subtle px-4 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold tracking-tight text-content-primary">
              {title}
            </h2>
            {subtitle ? (
              <p className="truncate text-[11px] text-content-muted">{subtitle}</p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="sidebar-scroll flex-1 overflow-y-auto px-4 py-4">
          {children}
        </div>
      </motion.aside>
    </div>,
    document.body
  );
}
