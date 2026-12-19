import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpen, Brain, Highlighter, PenTool } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useCompleteIntroMutation } from "../../features/auth/authApi";
import { setCurrentUser } from "../../features/auth/authSlice";
import { pushToast } from "../../features/ui/uiSlice";
import { useReducedMotionPreference } from "../../motion/system";
import { CinematicCanvas } from "../../features/intro/CinematicCanvas";

type IntroScene = 1 | 2 | 3 | 4 | 5;

const SCENE_DURATIONS_MS: Record<IntroScene, number> = {
  1: 4000,
  2: 4000,
  3: 5000,
  4: 4000,
  5: 0 // Final scene stays until user clicks CTA or Skip
};

const FLOATING_CARDS = [
  { title: "Systems Thinking", tag: "Article", posClass: "left-[6%] top-[14%] -rotate-6" },
  { title: "Memory & Recall", tag: "Research Note", posClass: "right-[7%] top-[16%] rotate-6" },
  { title: "Mental Models", tag: "Highlight", posClass: "left-[8%] bottom-[16%] rotate-3" },
  { title: "Deep Reading", tag: "Note", posClass: "right-[8%] bottom-[14%] -rotate-3" }
];

const CORE_ACTIONS = [
  { icon: BookOpen, label: "Read", detail: "Explore meaningful writing" },
  { icon: Highlighter, label: "Understand", detail: "Capture highlights & notes" },
  { icon: Brain, label: "Remember", detail: "Organize & revise ideas" },
  { icon: PenTool, label: "Create", detail: "Synthesize original work" }
];

export default function IntroPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isReplay = searchParams.get("replay") === "1";
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.user);
  const reducedMotion = useReducedMotionPreference();

  const [scene, setScene] = useState<IntroScene>(1);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );
  const [completeIntro, { isLoading: isCompleting }] = useCompleteIntroMutation();

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const duration = SCENE_DURATIONS_MS[scene];
    if (!duration) return;
    const timer = window.setTimeout(() => {
      setScene((prev) => (prev < 5 ? ((prev + 1) as IntroScene) : prev));
    }, reducedMotion ? Math.min(duration, 2600) : duration);
    return () => window.clearTimeout(timer);
  }, [reducedMotion, scene]);

  const finishIntro = useCallback(async () => {
    if (!isReplay) {
      if (currentUser) {
        dispatch(setCurrentUser({ ...currentUser, introCompleted: true } as typeof currentUser));
      }
      try {
        await completeIntro().unwrap();
      } catch {
        // Proceed to Today even if network is slow; next login will still be safe
      }
      dispatch(
        pushToast({
          title: `Welcome to Upwrite${currentUser?.name ? `, ${currentUser.name.split(" ")[0]}` : ""}! Your space to read, understand, remember, and create.`,
          tone: "success"
        })
      );
    }
    navigate("/today", { replace: true });
  }, [completeIntro, currentUser, dispatch, isReplay, navigate]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        void finishIntro();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finishIntro]);

  const progressPercent = (scene / 5) * 100;

  return (
    <div
      className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#0a0d0c] px-5 text-[#f3f6f4] select-none"
      role="region"
      aria-label="Upwrite Introduction"
    >
      <CinematicCanvas scene={scene} reducedMotion={reducedMotion} isMobile={isMobile} />

      {/* Subtle top progress indicator */}
      <div className="fixed top-0 left-0 right-0 z-30 h-0.5 bg-white/10" aria-hidden="true">
        <motion.div
          className="h-full bg-gradient-to-r from-emerald-400 to-teal-300"
          animate={{ width: `${progressPercent}%` }}
          transition={{ duration: reducedMotion ? 0.1 : 0.6, ease: "easeOut" }}
        />
      </div>

      {/* Skip Intro button */}
      <button
        type="button"
        onClick={() => void finishIntro()}
        disabled={isCompleting}
        className="fixed top-5 right-5 z-30 rounded-full border border-emerald-400/25 bg-[#121816]/85 px-4 py-1.5 text-xs font-medium text-emerald-100/85 backdrop-blur-sm transition-colors hover:border-emerald-400/60 hover:bg-[#17201d] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        Skip Intro
      </button>

      {/* Edge-framed floating cards in Scene 1 (never overlap center title) */}
      {scene === 1 && !isMobile
        ? FLOATING_CARDS.map((card) => (
            <motion.div
              key={card.title}
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={reducedMotion ? { opacity: 0.7 } : { opacity: 0.78, y: [0, -8, 0] }}
              transition={{
                opacity: { duration: 0.8 },
                y: { duration: 5, repeat: Infinity, ease: "easeInOut" }
              }}
              className={`pointer-events-none fixed z-10 rounded-xl border border-emerald-400/20 bg-[#121816]/80 px-4 py-2.5 text-left backdrop-blur-sm ${card.posClass}`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-widest text-emerald-300/85">
                {card.tag}
              </p>
              <p className="text-xs font-medium text-white/90">{card.title}</p>
            </motion.div>
          ))
        : null}

      {/* Main 3D-perspective stage */}
      <main
        className="relative z-20 flex w-full max-w-3xl flex-col items-center justify-center text-center"
        style={{ perspective: "1100px" }}
      >
        <AnimatePresence mode="wait">
          {scene === 1 ? (
            <motion.div
              key="scene-1"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, z: -80 }}
              animate={{ opacity: 1, z: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.05 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.8 }}
              className="relative flex flex-col items-center space-y-4"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">
                The Information Universe
              </p>
              <h1 className="font-editorial text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                Knowledge is everywhere.
              </h1>
              <p className="max-w-md text-base text-emerald-100/75 sm:text-lg">
                But meaningful learning takes more.
              </p>
            </motion.div>
          ) : null}

          {scene === 2 ? (
            <motion.div
              key="scene-2"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.7 }}
              className="flex w-full max-w-lg flex-col items-center space-y-6"
            >
              <div className="w-full rounded-2xl border border-emerald-400/25 bg-[#121816]/85 p-5 text-left shadow-2xl backdrop-blur-md">
                <p className="mb-2 text-[11px] uppercase tracking-widest text-emerald-300">
                  Article Excerpt
                </p>
                <p className="text-sm leading-relaxed text-white/75">
                  Reading passively fills tabs, not understanding. When you pause to isolate a core
                  idea,{" "}
                  <motion.span
                    initial={{ backgroundColor: "rgba(52, 211, 153, 0)" }}
                    animate={{ backgroundColor: "rgba(16, 185, 129, 0.32)" }}
                    transition={{ duration: 1.1, delay: 0.4 }}
                    className="rounded px-1 text-white"
                  >
                    meaningful insights separate from noise
                  </motion.span>{" "}
                  and become reusable building blocks.
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="font-editorial text-3xl font-semibold tracking-tight sm:text-4xl">
                  Read what matters.
                </h2>
                <p className="text-base text-emerald-200/85">Capture what you understand.</p>
              </div>
            </motion.div>
          ) : null}

          {scene === 3 ? (
            <motion.div
              key="scene-3"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.7 }}
              className="flex flex-col items-center space-y-4"
            >
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-200">
                Highlights → Concepts → Connected Knowledge
              </span>
              <h2 className="font-editorial text-3xl font-semibold tracking-tight sm:text-5xl">
                Connect your ideas.
              </h2>
              <p className="max-w-md text-base text-white/75 sm:text-lg">
                Build knowledge that grows with you.
              </p>
            </motion.div>
          ) : null}

          {scene === 4 ? (
            <motion.div
              key="scene-4"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.8 }}
              className="flex flex-col items-center space-y-5"
            >
              <div className="rounded-2xl border border-emerald-400/30 bg-[#121816]/90 p-4 shadow-[0_0_50px_rgba(16,185,129,0.22)]">
                <img
                  src="/UPWRITE logo.png"
                  alt="Upwrite logo"
                  className="h-14 w-14 rounded-xl object-contain sm:h-16 sm:w-16"
                />
              </div>
              <div className="space-y-2">
                <h2 className="font-editorial text-3xl font-semibold tracking-tight sm:text-5xl">
                  Meet Upwrite.
                </h2>
                <p className="text-base text-emerald-200/85 sm:text-lg">
                  Your knowledge. Your growth.
                </p>
              </div>
            </motion.div>
          ) : null}

          {scene === 5 ? (
            <motion.div
              key="scene-5"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.6 }}
              className="flex w-full flex-col items-center space-y-7"
            >
              <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
                {CORE_ACTIONS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-left backdrop-blur-sm"
                    >
                      <Icon className="mb-2 h-4 w-4 text-emerald-300" aria-hidden="true" />
                      <p className="text-xs font-semibold uppercase tracking-wider text-white">
                        {item.label}
                      </p>
                      <p className="mt-1 text-[11px] leading-snug text-white/65">{item.detail}</p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3">
                <h2 className="font-editorial text-2xl font-semibold tracking-tight sm:text-4xl">
                  Turn what you learn into something meaningful.
                </h2>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void finishIntro()}
                  disabled={isCompleting}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3 text-sm font-semibold text-[#06130e] shadow-[0_0_30px_rgba(16,185,129,0.4)] transition-all hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-60"
                >
                  Start Your Journey
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}
