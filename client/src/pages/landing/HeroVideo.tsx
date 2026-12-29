import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotionPreference } from "../../motion/system";
import { HERO_POSTER, heroVideoSource } from "./media";

type NetworkInformation = EventTarget & { saveData?: boolean; effectiveType?: string };

function usePreviewConditions() {
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  const isConstrained = () => Boolean(connection?.saveData || /[23]g/.test(connection?.effectiveType ?? ""));
  const [constrained, setConstrained] = useState(isConstrained);

  useEffect(() => {
    const updateVisibility = () => setPageVisible(!document.hidden);
    const updateNetwork = () => setConstrained(isConstrained());
    document.addEventListener("visibilitychange", updateVisibility);
    connection?.addEventListener("change", updateNetwork);
    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      connection?.removeEventListener("change", updateNetwork);
    };
  }, [connection]);

  return { constrained, pageVisible };
}

function startPreview(video: HTMLVideoElement, ambient: HTMLVideoElement | null) {
  const src = heroVideoSource();
  if (!video.hasAttribute("src")) video.src = src;
  video.muted = true;
  void video.play().catch(() => {
    // The poster and Play preview button remain available if autoplay is blocked.
  });

  if (ambient && window.matchMedia("(min-width: 960px)").matches) {
    if (!ambient.hasAttribute("src")) ambient.src = src;
    ambient.muted = true;
    if (Math.abs(ambient.currentTime - video.currentTime) > 0.35) {
      try {
        ambient.currentTime = video.currentTime;
      } catch {
        // Ignore seek before metadata loads.
      }
    }
    void ambient.play().catch(() => undefined);
  }
}

export function HeroVideo({ filmOpen }: { filmOpen: boolean }) {
  const reducedMotion = useReducedMotionPreference();
  const { constrained, pageVisible } = usePreviewConditions();
  const videoRef = useRef<HTMLVideoElement>(null);
  const ambientRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [failed, setFailed] = useState(false);
  const canPlay = inView && pageVisible && !filmOpen;
  const wantsPlay = !reducedMotion && !constrained;

  const pauseBoth = useCallback(() => {
    videoRef.current?.pause();
    ambientRef.current?.pause();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.08
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (canPlay && wantsPlay && !failed) startPreview(video, ambientRef.current);
    else pauseBoth();
  }, [canPlay, wantsPlay, failed, pauseBoth]);

  return (
    <figure className="uw-hero-film">
      <div className="uw-hero-canvas" ref={canvasRef}>
        {!failed && !reducedMotion && !constrained && (
          <video
            ref={ambientRef}
            className="uw-hero-video-ambient"
            poster={HERO_POSTER}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            tabIndex={-1}
          />
        )}
        <video
          ref={videoRef}
          className="uw-hero-video-stage"
          width={1600}
          height={900}
          poster={HERO_POSTER}
          muted
          loop
          playsInline
          preload="auto"
          aria-label="Muted preview of the Upwrite product film"
          onPlaying={() => {
            const primary = videoRef.current;
            const ambient = ambientRef.current;
            if (primary && ambient && window.matchMedia("(min-width: 960px)").matches) {
              if (!ambient.hasAttribute("src")) ambient.src = primary.currentSrc || heroVideoSource();
              if (Math.abs(ambient.currentTime - primary.currentTime) > 0.35) {
                try {
                  ambient.currentTime = primary.currentTime;
                } catch {
                  // Ignore seek errors while loading.
                }
              }
              if (ambient.paused) void ambient.play().catch(() => undefined);
            }
          }}
          onPause={() => {
            ambientRef.current?.pause();
          }}
          onError={() => {
            setFailed(true);
          }}
        />
        {failed && <img className="uw-hero-video-stage" src={HERO_POSTER} alt="" />}
      </div>
    </figure>
  );
}
