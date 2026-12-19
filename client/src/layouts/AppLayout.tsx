import { useNavigate, useOutlet, useLocation } from "react-router-dom";
import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { AppSidebar } from "../components/layout/AppSidebar";
import { MobileNav } from "../components/layout/MobileNav";
import { TopBar } from "../components/layout/TopBar";
import { RecordingBackdropMock } from "../components/whatsNew/RecordingBackdropMock";
import { WhatsNewSpotlight } from "../components/whatsNew/WhatsNewSpotlight";
import {
  closeWhatsNew,
  openWhatsNew,
  setPreviewAppearance,
  toggleSidebarCollapsed
} from "../features/ui/uiSlice";
import {
  hasSeenWhatsNew,
  isRecordingWhatsNewSearch,
  markWhatsNewSeen,
  shouldAutoOpenWhatsNew,
  UPWRITE_RELEASE_VERSION
} from "../features/whatsNew/releaseUpdates";
import { RoutePageTransition } from "../motion/MotionProvider";
import { cn } from "../utils/cn";

export const AppLayout = () => {
  const dispatch = useAppDispatch();
  const { pathname, search } = useLocation();
  const outlet = useOutlet();
  const isWritePage = pathname === "/write" || pathname.startsWith("/write/");
  const navigate = useNavigate();
  const { accessToken, user, initialized } = useAppSelector((state) => state.auth);
  const whatsNewOpen = useAppSelector((state) => state.ui.whatsNewOpen);
  const recordingMode = isRecordingWhatsNewSearch(search);
  const [recordingModalOpen, setRecordingModalOpen] = useState(recordingMode);

  const isIntroPending = Boolean(
    !recordingMode &&
      accessToken &&
      (user as { introCompleted?: boolean } | null)?.introCompleted === false
  );
  useEffect(() => {
    if (isIntroPending && pathname !== "/intro") {
      navigate("/intro", { replace: true });
    }
  }, [isIntroPending, navigate, pathname]);

  useEffect(() => {
    setRecordingModalOpen(recordingMode);
  }, [recordingMode]);

  useEffect(() => {
    const alreadySeen = hasSeenWhatsNew(UPWRITE_RELEASE_VERSION, user?._id);
    if (
      !shouldAutoOpenWhatsNew({
        pathname,
        authInitialized: initialized,
        isIntroPending,
        hasSeen: alreadySeen,
        isRecordingMode: recordingMode
      })
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      markWhatsNewSeen(UPWRITE_RELEASE_VERSION, user?._id);
      dispatch(openWhatsNew());
    }, 550);
    return () => window.clearTimeout(timer);
  }, [dispatch, initialized, isIntroPending, pathname, recordingMode, user?._id]);

  const handleCloseWhatsNew = useCallback(() => {
    dispatch(setPreviewAppearance(null));
    if (!recordingMode) {
      markWhatsNewSeen(UPWRITE_RELEASE_VERSION, user?._id);
    }
    dispatch(closeWhatsNew());
  }, [dispatch, recordingMode, user?._id]);

  const handleRecordingComplete = useCallback(() => {
    dispatch(setPreviewAppearance(null));
    setRecordingModalOpen(false);
  }, [dispatch]);
  const sidebarCollapsed = useAppSelector((state) => state.ui.sidebarCollapsed);
  const [dragWidth, setDragWidth] = useState<number | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (typeof window !== "undefined" && window.innerWidth < 1024) return;
      if (event.metaKey || event.ctrlKey) {
        if (event.key === "\\") {
          event.preventDefault();
          dispatch(toggleSidebarCollapsed());
        }
        return;
      }
      if (event.altKey || event.shiftKey || event.key !== "[") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }
      event.preventDefault();
      dispatch(toggleSidebarCollapsed());
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch]);

  const effectiveCollapsed = dragWidth !== null ? dragWidth < 148 : sidebarCollapsed;
  const sidebarWidth =
    dragWidth !== null
      ? `${dragWidth}px`
      : sidebarCollapsed
        ? "4.25rem"
        : "14.25rem";

  if (recordingMode) {
    return (
      <div data-recording-mode="true" className="min-h-screen overflow-hidden">
        <RecordingBackdropMock />
        <WhatsNewSpotlight
          open={recordingModalOpen}
          recordingMode
          onClose={handleRecordingComplete}
          onRecordingComplete={handleRecordingComplete}
        />
      </div>
    );
  }

  return (
    <div
      data-app-layout
      data-sidebar-collapsed={effectiveCollapsed ? "true" : "false"}
      data-sidebar-dragging={dragWidth !== null ? "true" : "false"}
      className={isWritePage ? "h-dvh overflow-hidden" : "min-h-screen"}
      style={
        {
          "--sidebar-width": sidebarWidth,
          "--page-max-width": effectiveCollapsed ? "104rem" : "76rem"
        } as CSSProperties
      }
    >
      <AppSidebar dragWidth={dragWidth} onDragWidthChange={setDragWidth} />
      <div
        data-app-content-shell
        className={cn(
          "app-content-shell lg:pl-[var(--sidebar-width)]",
          isWritePage && "flex h-dvh min-w-0 flex-col"
        )}
      >
        <TopBar />
        <main
          data-app-main
          className={
            isWritePage
              ? "mx-auto min-h-0 w-full flex-1 overflow-hidden px-3 pb-[calc(6.25rem+env(safe-area-inset-bottom))] pt-2 sm:px-5 sm:pt-3 lg:px-8 lg:pb-4 lg:pt-4"
              : "mx-auto w-full px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-10"
          }
        >
          <Suspense
            fallback={
              <div className="grid min-h-[50vh] place-items-center" aria-busy="true" aria-label="Loading page">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-subtle border-t-accent" />
              </div>
            }
          >
            <RoutePageTransition className={isWritePage ? "flex h-full min-h-0 flex-col" : undefined}>
              {outlet}
            </RoutePageTransition>
          </Suspense>
        </main>
      </div>
      <MobileNav />
      <WhatsNewSpotlight open={whatsNewOpen} onClose={handleCloseWhatsNew} />
    </div>
  );
};
