import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { MOTION_DURATION, useReducedMotionPreference } from "../../motion/system";

export function StudioIconButton({
  icon: Icon, label, ...props
}: ComponentProps<"button"> & { icon: LucideIcon; label: string }) {
  return (
    <button {...props} type="button" className="studio-icon-button" aria-label={label} title={label}>
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

export function StudioState({
  icon: Icon, title, children, retry
}: { icon: LucideIcon; title: string; children?: ReactNode; retry?: () => void }) {
  return (
    <div className="studio-state">
      <span className="studio-state-icon"><Icon size={23} aria-hidden="true" /></span>
      <p className="studio-state-title">{title}</p>
      {children && <p className="studio-muted">{children}</p>}
      {retry && <button type="button" className="studio-button" onClick={retry}>Try again</button>}
    </div>
  );
}

export function StudioSkeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div className="studio-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true"><span /><span /><span /></div>
      ))}
    </div>
  );
}

export function StudioReveal({ children, className }: { children: ReactNode; className?: string }) {
  const reducedMotion = useReducedMotionPreference();
  return (
    <motion.div
      className={className}
      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : MOTION_DURATION.reveal }}
    >
      {children}
    </motion.div>
  );
}
