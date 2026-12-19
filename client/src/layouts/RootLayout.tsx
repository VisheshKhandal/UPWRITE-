import { Outlet } from "react-router-dom";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { AuthBootstrap } from "../components/layout/AuthBootstrap";
import { ToastViewport } from "../components/ui/ToastViewport";
import { RouteMotionBoundary, MotionProvider } from "../motion/MotionProvider";
import { PwaStatus } from "../pwa/PwaStatus";
import { baseApi } from "../services/baseApi";
import {
  applyAppearanceToDocument,
  getBrowserThemeColor,
  readCachedAppearance,
  triggerThemeTransition,
  writeCachedAppearance
} from "../utils/appearance";
import { claimUserScopedStorage } from "../utils/userLocalData";

export const RootLayout = () => {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.ui.theme);
  const previewAppearance = useAppSelector((state) => state.ui.previewAppearance);
  const userAppearance = useAppSelector((state) => state.auth.user?.appearanceSettings);
  const userId = useAppSelector((state) => state.auth.user?._id);
  const previousUserIdRef = useRef<string | undefined>(userId ? String(userId) : undefined);
  const hadPreviewRef = useRef(false);

  const effectiveAppearance = useMemo(() => {
    const cached = readCachedAppearance(userId ? String(userId) : undefined);
    return { ...(cached ?? {}), ...(userAppearance ?? {}), theme };
  }, [theme, userAppearance, userId]);

  const activeTheme = previewAppearance?.theme ?? theme;
  const displayAppearance = useMemo(
    () =>
      previewAppearance
        ? { ...effectiveAppearance, ...previewAppearance }
        : effectiveAppearance,
    [effectiveAppearance, previewAppearance]
  );

  useEffect(() => {
    const normalizedId = userId ? String(userId) : undefined;
    if (previousUserIdRef.current !== normalizedId) {
      dispatch(baseApi.util.resetApiState());
    }
    previousUserIdRef.current = normalizedId;
    if (normalizedId) claimUserScopedStorage(normalizedId);
  }, [dispatch, userId]);

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const resolvedTheme =
        activeTheme === "system" ? (media.matches ? "dark" : "light") : activeTheme;
      document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
      document.documentElement.dataset.themePreference = activeTheme;
      // Keep the browser/installed-app title bar in step with the active theme + surface palette.
      const metaColor = getBrowserThemeColor(resolvedTheme, displayAppearance.surfacePalette);
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
        meta.content = metaColor;
      });
    };

    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [activeTheme, displayAppearance.surfacePalette]);

  useLayoutEffect(() => {
    const isPreviewing = Boolean(previewAppearance);
    if (isPreviewing || hadPreviewRef.current) {
      triggerThemeTransition();
    }
    hadPreviewRef.current = isPreviewing;

    const applied = applyAppearanceToDocument(displayAppearance);
    // Never overwrite cached user appearance during ephemeral announcement previews.
    if (userId && !isPreviewing) {
      writeCachedAppearance(String(userId), applied);
    }
  }, [displayAppearance, previewAppearance, userId]);

  return (
    <MotionProvider>
      <div className="app-shell">
        <AuthBootstrap />
        <RouteMotionBoundary><Outlet /></RouteMotionBoundary>
        <ToastViewport />
        <PwaStatus />
      </div>
    </MotionProvider>
  );
};
