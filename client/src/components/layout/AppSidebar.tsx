import {
  BookOpen,
  Bookmark,
  CalendarDays,
  Layers3,
  PenTool,
  Settings,
  Sparkles
} from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useRef, useState, type ComponentType, type MouseEvent, type PointerEvent } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useMyArticlesQuery } from "../../features/articles/articlesApi";
import { useFlashcardsQuery } from "../../features/flashcards/flashcardsApi";
import { setSidebarCollapsed, toggleSidebarCollapsed } from "../../features/ui/uiSlice";
import { MOTION_DURATION, MOTION_EASE, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import { useInstallAction } from "../../pwa/InstallApp";
import { cn } from "../../utils/cn";
import { getImageSrc } from "../../utils/image";
import { BrandLogo } from "../brand/BrandLogo";
import { Avatar } from "../ui/Avatar";

export type SidebarItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  matchPaths?: string[];
  tourId?: string;
};

export const primaryNavItems: SidebarItem[] = [
  { to: "/", label: "Today", icon: CalendarDays, matchPaths: ["/", "/today"], tourId: "today" },
  { to: "/read", label: "Read", icon: BookOpen, matchPaths: ["/read", "/search"], tourId: "read" },
  { to: "/library", label: "Library", icon: Bookmark, matchPaths: ["/library", "/saved"], tourId: "library" },
  { to: "/synthesis", label: "Synthesis", icon: Sparkles, matchPaths: ["/synthesis"], tourId: "synthesis" },
  { to: "/learn", label: "Learn", icon: Layers3, matchPaths: ["/learn", "/review"], tourId: "learn" }
];

export const studioNavItem: SidebarItem = {
  to: "/studio",
  label: "Studio",
  icon: PenTool,
  matchPaths: ["/studio"],
  tourId: "studio"
};

export const settingsNavItem: SidebarItem = {
  to: "/settings/profile",
  label: "Settings",
  icon: Settings,
  matchPaths: ["/settings"],
  tourId: "settings"
};

const COLLAPSED_PX = 68;
const EXPANDED_PX = 228;
const MAX_DRAG_PX = 256;
const SNAP_THRESHOLD_PX = 148;

const SIDEBAR_PRELOADERS: Record<string, () => Promise<unknown>> = {
  "/": () => import("../../pages/feed/FeedPage"),
  "/read": () => import("../../pages/search/SearchPage"),
  "/library": () => import("../../pages/collections/SavedPage"),
  "/synthesis": () => import("../../pages/synthesis/SynthesisPage"),
  "/learn": () => import("../../pages/review/ReviewPage"),
  "/studio": () => import("../../pages/studio/StudioPage"),
  "/settings/profile": () => import("../../pages/settings/ProfileSettingsPage")
};

const preloadSidebarRoute = (to: string) => {
  const loader = SIDEBAR_PRELOADERS[to];
  if (loader) {
    void loader();
  }
};

const isItemActive = (pathname: string, item: SidebarItem): boolean => {
  if (item.to === "/") {
    return pathname === "/" || pathname === "/today";
  }
  const prefixes = item.matchPaths ?? [item.to];
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
};

const navItemClass = (isActive: boolean) =>
  cn(
    "group/nav relative isolate flex h-10 w-full items-center gap-3 rounded-md border border-transparent px-[13px] text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
    isActive
      ? "font-semibold text-content-primary"
      : "text-content-secondary hover:bg-surface-hover hover:text-content-primary"
  );

const iconClass = (isActive: boolean) =>
  cn(
    "relative z-10 h-4 w-4 shrink-0 transition-colors duration-150",
    isActive
      ? "text-content-accent"
      : "text-content-muted group-hover/nav:text-content-primary"
  );

const CollapsedTooltip = ({ label, detail }: { label: string; detail?: string }) => (
  <span
    role="tooltip"
    aria-hidden="true"
    className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 flex -translate-y-1/2 translate-x-1 items-center gap-1.5 whitespace-nowrap rounded-md border border-subtle bg-surface-elevated px-2.5 py-1 text-xs font-medium text-content-primary opacity-0 shadow-elevated transition-[opacity,transform] duration-150 group-hover/nav:translate-x-0 group-hover/nav:opacity-100 group-focus-visible/nav:translate-x-0 group-focus-visible/nav:opacity-100 group-hover/install:translate-x-0 group-hover/install:opacity-100 group-focus-visible/install:translate-x-0 group-focus-visible/install:opacity-100 group-hover/profile:translate-x-0 group-hover/profile:opacity-100 group-focus-visible/profile:translate-x-0 group-focus-visible/profile:opacity-100"
  >
    <span>{label}</span>
    {detail ? <span className="text-[11px] font-semibold text-content-accent">{detail}</span> : null}
  </span>
);

const SidebarNavItem = ({
  item,
  pathname,
  collapsed,
  badge,
  badgeTone = "muted",
  tooltipDetail,
  onNavigate
}: {
  item: SidebarItem;
  pathname: string;
  collapsed: boolean;
  badge?: string | number;
  badgeTone?: "accent" | "muted";
  tooltipDetail?: string;
  onNavigate?: () => void;
}) => {
  const active = isItemActive(pathname, item);
  const reducedMotion = useReducedMotionPreference();

  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      data-tour={item.tourId ?? item.label.toLowerCase()}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed && tooltipDetail ? `${item.label} (${tooltipDetail})` : item.label}
      onMouseEnter={() => preloadSidebarRoute(item.to)}
      onFocus={() => preloadSidebarRoute(item.to)}
      onTouchStart={() => preloadSidebarRoute(item.to)}
      onClick={onNavigate}
      className={() => navItemClass(active)}
    >
      {active ? (
        <motion.span
          layoutId={reducedMotion ? undefined : "sidebar-active-indicator"}
          transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
          className="pointer-events-none absolute inset-0 rounded-md border border-accent/60 bg-accent-subtle shadow-xs before:absolute before:left-0 before:top-1/2 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-accent"
          aria-hidden="true"
        />
      ) : null}

      <motion.span
        animate={reducedMotion ? undefined : { scale: active ? 1.06 : 1 }}
        transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
        className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center transition-transform duration-150 group-hover/nav:scale-105"
      >
        <item.icon className={iconClass(active)} />
        {collapsed && badge !== undefined ? (
          <span
            aria-hidden="true"
            className={cn(
              "absolute -right-1 -top-1 h-2 w-2 rounded-full ring-2 ring-surface",
              badgeTone === "accent" ? "bg-accent" : "bg-content-muted"
            )}
          />
        ) : null}
      </motion.span>

      <span
        className={cn(
          "app-sidebar-label relative z-10 flex min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden whitespace-nowrap",
          collapsed
            ? "pointer-events-none -translate-x-1.5 opacity-0"
            : "translate-x-0 opacity-100 delay-75"
        )}
      >
        <span className="truncate">{item.label}</span>
        {badge !== undefined ? (
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
              badgeTone === "accent"
                ? "bg-accent-subtle text-content-accent"
                : "bg-surface-subtle text-content-muted"
            )}
          >
            {badge}
          </span>
        ) : null}
      </span>

      {collapsed ? <CollapsedTooltip label={item.label} detail={tooltipDetail} /> : null}
    </NavLink>
  );
};

const SidebarInstallButton = ({
  collapsed,
  onAction
}: {
  collapsed: boolean;
  onAction?: () => void;
}) => {
  const install = useInstallAction();
  if (install.mode === "hidden") return null;

  return (
    <div className="pt-0.5">
      <button
        type="button"
        onClick={() => {
          onAction?.();
          void install.onClick();
        }}
        disabled={install.disabled}
        data-tour="install-app"
        aria-label={install.label}
        aria-haspopup={install.mode === "guide" ? "dialog" : undefined}
        className="group/install relative flex h-9 w-full items-center gap-3 rounded-md border border-transparent px-[13px] text-xs font-medium text-content-muted transition-[background-color,color,transform] duration-150 hover:bg-surface-hover hover:text-content-secondary active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-wait disabled:opacity-60"
      >
        <install.Icon className="h-4 w-4 shrink-0 text-content-muted transition-colors group-hover/install:text-content-secondary" />
        <span
          className={cn(
            "app-sidebar-label min-w-0 truncate whitespace-nowrap",
            collapsed
              ? "pointer-events-none -translate-x-1.5 opacity-0"
              : "translate-x-0 opacity-100 delay-75"
          )}
        >
          {install.label}
        </span>
        {collapsed ? <CollapsedTooltip label={install.label} /> : null}
      </button>
      {install.guide}
    </div>
  );
};

const SidebarSectionHeading = ({
  label,
  collapsed
}: {
  label: string;
  collapsed: boolean;
}) => (
  <div className="px-[13px] pb-1 pt-2">
    <p
      aria-hidden={collapsed}
      className={cn(
        "app-sidebar-label overflow-hidden whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.1em] text-content-muted/80",
        collapsed
          ? "pointer-events-none -translate-x-1.5 opacity-0"
          : "translate-x-0 opacity-100 delay-75"
      )}
    >
      {label}
    </p>
  </div>
);

export const AppSidebar = ({
  dragWidth,
  onDragWidthChange
}: {
  dragWidth?: number | null;
  onDragWidthChange?: (width: number | null) => void;
}) => {
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const storedCollapsed = useAppSelector((state) => state.ui.sidebarCollapsed);
  const [seamActive, setSeamActive] = useState(false);
  const dragMovedRef = useRef(false);

  const effectiveWidth = dragWidth ?? (storedCollapsed ? COLLAPSED_PX : EXPANDED_PX);
  const visuallyCollapsed = effectiveWidth < SNAP_THRESHOLD_PX;

  const { data: dueCards = [] } = useFlashcardsQuery({ due: true }, { skip: !user });
  const { data: drafts = [] } = useMyArticlesQuery({ status: "draft", limit: 20 }, { skip: !user });

  const dueCount = user && dueCards.length > 0 ? dueCards.length : 0;
  const draftCount = user && drafts.length > 0 ? drafts.length : 0;

  const discoverItems = primaryNavItems.slice(0, 2); // Today, Read
  const knowledgeItems = primaryNavItems.slice(2); // Library, Learn

  useEffect(() => {
    const timer = window.setTimeout(() => {
      Object.values(SIDEBAR_PRELOADERS).forEach((load) => {
        void load();
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  const handleSeamPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = storedCollapsed ? COLLAPSED_PX : EXPANDED_PX;
    dragMovedRef.current = false;
    setSeamActive(true);

    const onPointerMove = (moveEvent: globalThis.PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      if (Math.abs(delta) > 4) {
        dragMovedRef.current = true;
      }
      if (dragMovedRef.current) {
        const clamped = Math.max(COLLAPSED_PX, Math.min(MAX_DRAG_PX, Math.round(startWidth + delta)));
        onDragWidthChange?.(clamped);
      }
    };

    const onPointerUp = (upEvent: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      setSeamActive(false);

      if (dragMovedRef.current) {
        const finalWidth = Math.max(
          COLLAPSED_PX,
          Math.min(MAX_DRAG_PX, Math.round(startWidth + (upEvent.clientX - startX)))
        );
        onDragWidthChange?.(null);
        dispatch(setSidebarCollapsed(finalWidth < SNAP_THRESHOLD_PX));
      } else {
        onDragWidthChange?.(null);
        dispatch(toggleSidebarCollapsed());
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const handleBackgroundDoubleClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("a, button")) return;
    dispatch(toggleSidebarCollapsed());
  };

  return (
    <aside
      data-app-sidebar
      onDoubleClick={handleBackgroundDoubleClick}
      style={{ width: "var(--sidebar-width)" }}
      className="app-sidebar-shell fixed left-0 top-0 z-30 hidden h-screen flex-col overflow-visible border-r border-subtle bg-surface px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] select-none lg:flex"
      aria-label="Primary sidebar"
    >
      {/* Brand Header: Stationary 40px mark + smooth dissolving wordmark */}
      <div className="flex h-11 shrink-0 items-center pl-[2px]">
        <Link
          to="/"
          className="group/nav relative flex min-w-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          aria-label="Upwrite home"
        >
          <BrandLogo linked={false} size="md" showName={false} />
          <span
            className={cn(
              "app-sidebar-label ml-2.5 overflow-hidden whitespace-nowrap text-xl font-semibold tracking-tight text-ink-950 dark:text-ink-50",
              visuallyCollapsed
                ? "pointer-events-none -translate-x-1.5 opacity-0"
                : "translate-x-0 opacity-100 delay-75"
            )}
          >
            Upwrite
          </span>
          {visuallyCollapsed ? <CollapsedTooltip label="Upwrite" /> : null}
        </Link>
      </div>

      <nav
        className="mt-5 flex min-h-0 flex-1 flex-col justify-between overflow-visible"
        aria-label="Main navigation"
      >
        <div className="space-y-1">
          <SidebarSectionHeading label="Discover" collapsed={visuallyCollapsed} />
          <div className="space-y-0.5">
            {discoverItems.map((item) => (
              <SidebarNavItem
                key={item.to}
                item={item}
                pathname={pathname}
                collapsed={visuallyCollapsed}
              />
            ))}
          </div>

          <div className="pt-2">
            <div className="mx-[13px] mb-1 border-t border-subtle/60" aria-hidden="true" />
            <SidebarSectionHeading label="Workspace" collapsed={visuallyCollapsed} />
          </div>

          <div className="space-y-0.5">
            {knowledgeItems.map((item) => {
              const isLearn = item.to === "/learn";
              return (
                <SidebarNavItem
                  key={item.to}
                  item={item}
                  pathname={pathname}
                  collapsed={visuallyCollapsed}
                  badge={isLearn && dueCount > 0 ? `${dueCount} due` : undefined}
                  badgeTone={isLearn && dueCount > 0 ? "accent" : "muted"}
                  tooltipDetail={isLearn && dueCount > 0 ? `· ${dueCount} due` : undefined}
                />
              );
            })}

            {user ? (
              <SidebarNavItem
                item={studioNavItem}
                pathname={pathname}
                collapsed={visuallyCollapsed}
                badge={draftCount > 0 ? `${draftCount} ${draftCount === 1 ? "draft" : "drafts"}` : undefined}
                badgeTone="muted"
                tooltipDetail={draftCount > 0 ? `· ${draftCount} ${draftCount === 1 ? "draft" : "drafts"}` : undefined}
              />
            ) : null}
          </div>
        </div>

        {/* Bottom Utility & Creator Identity Zone */}
        <div className="space-y-1 border-t border-subtle pt-3">
          <SidebarNavItem
            item={settingsNavItem}
            pathname={pathname}
            collapsed={visuallyCollapsed}
          />
          <SidebarInstallButton collapsed={visuallyCollapsed} />

          {user ? (
            <div className="pt-1.5">
              <Link
                to={`/profile/${user.username}`}
                aria-label={`${user.name} (@${user.username})`}
                className="group/profile relative flex h-11 w-full items-center gap-2.5 rounded-md border border-transparent px-[7px] transition-[background-color,border-color,transform] duration-150 hover:border-subtle hover:bg-surface-hover active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Avatar
                  src={getImageSrc(user.avatar)}
                  name={user.name}
                  size="sm"
                  className="h-7 w-7 shrink-0"
                />
                <span
                  className={cn(
                    "app-sidebar-label min-w-0 flex-1 overflow-hidden whitespace-nowrap",
                    visuallyCollapsed
                      ? "pointer-events-none -translate-x-1.5 opacity-0"
                      : "translate-x-0 opacity-100 delay-75"
                  )}
                >
                  <span className="block truncate text-xs font-semibold text-content-primary">
                    {user.name}
                  </span>
                  <span className="block truncate text-[11px] text-content-muted">
                    @{user.username}
                  </span>
                </span>
                {visuallyCollapsed ? (
                  <CollapsedTooltip label={user.name} detail={`@${user.username}`} />
                ) : null}
              </Link>
            </div>
          ) : null}
        </div>
      </nav>

      {/* Button-free Interactive Edge Seam: hover glows subtly, click toggles, drag resizes smoothly */}
      <button
        type="button"
        role="separator"
        aria-orientation="vertical"
        aria-label={visuallyCollapsed ? "Expand sidebar (press [)" : "Collapse sidebar (press [)"}
        title={visuallyCollapsed ? "Drag or click to expand sidebar ([)" : "Drag or click to collapse sidebar ([)"}
        onPointerDown={handleSeamPointerDown}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            dispatch(toggleSidebarCollapsed());
          } else if (event.key === "ArrowLeft" && !storedCollapsed) {
            event.preventDefault();
            dispatch(setSidebarCollapsed(true));
          } else if (event.key === "ArrowRight" && storedCollapsed) {
            event.preventDefault();
            dispatch(setSidebarCollapsed(false));
          }
        }}
        className={cn(
          "group/seam absolute -right-[5px] top-0 bottom-0 z-40 flex w-[10px] cursor-ew-resize items-center justify-center focus-visible:outline-none",
          seamActive && "cursor-grabbing"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "h-full w-[2px] rounded-full transition-opacity duration-200",
            seamActive
              ? "bg-accent opacity-80"
              : "bg-accent/60 opacity-0 group-hover/seam:opacity-100 group-focus-visible/seam:opacity-100"
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute h-8 w-1 rounded-full bg-content-muted/50 transition-[opacity,background-color,height] duration-200",
            seamActive
              ? "h-11 bg-accent opacity-100"
              : "opacity-0 group-hover/seam:bg-accent group-hover/seam:opacity-100 group-focus-visible/seam:bg-accent group-focus-visible/seam:opacity-100"
          )}
        />
      </button>
    </aside>
  );
};
