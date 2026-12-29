import type { ReactNode } from "react";
import type { HTMLMotionProps } from "framer-motion";
import { motion } from "framer-motion";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

export type SocialProvider = "google" | "github";

interface SocialLoginButtonProps extends Omit<HTMLMotionProps<"button">, "children" | "ref"> {
  provider: SocialProvider;
  loading?: boolean;
}

const providerContent: Record<SocialProvider, { label: string; loadingLabel: string; icon: ReactNode }> = {
  google: {
    label: "Continue with Google",
    loadingLabel: "Connecting…",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.03 14.02c-.25-.73-.39-1.52-.39-2.32s.14-1.59.39-2.32V6.24H1.02A11.98 11.98 0 0 0 0 11.7c0 1.93.46 3.76 1.02 5.46l4.01-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.24l4.01 3.14c.98-2.94 3.73-5.13 6.97-5.13Z"
        />
      </svg>
    )
  },
  github: {
    label: "Continue with GitHub",
    loadingLabel: "Connecting…",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 fill-current">
        <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.09 3.29 9.4 7.86 10.92.58.11.79-.25.79-.56v-2.15c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.95 10.95 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.42-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.68.79.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
      </svg>
    )
  }
};

export const SocialLoginButton = ({
  provider,
  loading = false,
  className,
  disabled,
  onClick,
  ...props
}: SocialLoginButtonProps) => {
  const reducedMotion = useReducedMotionPreference();
  const content = providerContent[provider];
  const isDisabled = Boolean(disabled || loading);

  return (
    <motion.button
      type="button"
      whileHover={isDisabled || reducedMotion ? undefined : { y: -1 }}
      whileTap={isDisabled || reducedMotion ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.14, ease: MOTION_EASE.out }}
      disabled={isDisabled}
      onClick={onClick}
      className={cn(
        "group inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-3 text-[13.5px] font-medium transition-[background-color,border-color,box-shadow,transform] duration-150",
        "border-default bg-surface text-content-primary shadow-panel",
        "hover:border-strong hover:bg-surface-hover active:bg-surface-subtle",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...props}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      ) : (
        <span className="transition-transform duration-150 group-hover:scale-105">{content.icon}</span>
      )}
      <span>{loading ? content.loadingLabel : content.label}</span>
    </motion.button>
  );
};
