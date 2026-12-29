import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, BookOpen, Check, Globe2, Highlighter, Layers3, Lock, PenLine, Sparkles } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";

const STAGES = [
  { name: "Read", workspace: "Reader", title: "Read with intention.", copy: "Start with an article worth your attention. Follow the author’s argument in a focused reader.", icon: BookOpen },
  { name: "Capture", workspace: "Highlights & notes", title: "Keep the thought with its source.", copy: "Highlight a passage and write a private reflection while the context is still fresh.", icon: Highlighter },
  { name: "Connect", workspace: "Synthesis", title: "Find the thread between ideas.", copy: "Bring sources and reflections into Synthesis. Use AI to surface a theme you can investigate for yourself.", icon: Sparkles },
  { name: "Remember", workspace: "Learning mode", title: "Make understanding last.", copy: "Turn the insight into a flashcard and revisit it through spaced repetition.", icon: Layers3 },
  { name: "Create", workspace: "Writing studio", title: "Write your own take.", copy: "Build an essay from the ideas you’ve worked through, keep the source citations and choose when to publish.", icon: PenLine }
] as const;

function JourneyWorkspace({ index, animate }: { index: number; animate: boolean }) {
  const stage = STAGES[index];
  const Icon = stage.icon;
  return (
    <div className="uw-journey-workspace" data-stage={stage.name.toLowerCase()}>
      <div className="uw-workspace-bar">
        <span><Icon aria-hidden="true" /> {stage.workspace}</span>
        <span>How to Learn by Teaching</span>
      </div>
      <div className="uw-workspace-inside">
        <motion.div className="uw-workspace-source" layout={animate ? "position" : false}>
          <span className="uw-ui-label">{index === 0 ? "From the article" : "Saved highlight"}</span>
          <p><mark>Explain it in simple words.</mark></p>
        </motion.div>
        <div className="uw-workspace-thread">
          <div className="uw-workspace-thread-line" aria-hidden="true" />
          <AnimatePresence initial={false}>
            <motion.div
              key={stage.name}
              className="uw-workspace-content"
              initial={animate ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={animate ? { opacity: 0, y: -6 } : undefined}
              transition={{ duration: animate ? 0.29 : 0, ease: MOTION_EASE.out }}
            >
              {index === 0 && <>
                <span className="uw-ui-label">Reading passage</span>
                <h4>How to Learn by Teaching</h4>
                <p>Choose one idea. Close the book. Imagine a friend is listening. Where do you pause?</p>
              </>}
              {index === 1 && <>
                <span className="uw-ui-label"><Lock aria-hidden="true" /> Private note</span>
                <h4>Could I teach this to Sam?</h4>
                <p>The moment I reach for jargon, I know what I need to revisit.</p>
              </>}
              {index === 2 && <>
                <span className="uw-ui-label"><Check aria-hidden="true" /> Two sources in Synthesis</span>
                <h4>Teaching shows you where you get stuck.</h4>
                <div className="uw-workspace-citations">
                  <span>How to Learn by Teaching</span><span>Finding the Gaps</span>
                </div>
              </>}
              {index === 3 && <>
                <span className="uw-ui-label">Active recall · Answer</span>
                <h4>What does teaching a friend reveal?</h4>
                <p>Where my explanation breaks down.</p>
                <div className="uw-workspace-citations uw-workspace-ratings"><span>Again</span><span>Good</span><span>Easy</span></div>
              </>}
              {index === 4 && <>
                <span className="uw-ui-label"><Globe2 aria-hidden="true" /> Published essay</span>
                <h4>What Teaching Sam Taught Me</h4>
                <p>I thought I knew it. Then Sam asked why. That pause showed me what to study.</p>
                <div className="uw-workspace-citations"><span>2 cited sources</span></div>
              </>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export function KnowledgeJourney() {
  const reducedMotion = useReducedMotionPreference();
  const rows = useRef<Array<HTMLElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 960px)");
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!desktop.matches) return;
      const readingLine = Math.min(window.innerHeight * 0.47, 400);
      let index = 0;
      for (const [rowIndex, row] of rows.current.entries()) {
        if (row && row.getBoundingClientRect().top <= readingLine) index = rowIndex;
      }
      setActiveIndex(index);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section id="journey" className="uw-landing-section uw-landing-ivory-band uw-journey" aria-labelledby="journey-heading" tabIndex={-1}>
      <div className="uw-landing-container">
        <header className="uw-journey-heading">
          <p className="uw-kicker">The knowledge journey</p>
          <h2 id="journey-heading" className="uw-section-title">One idea. Five ways to make it yours.</h2>
          <p className="uw-section-copy">Follow an idea from <em>How to Learn by Teaching</em> as it becomes a note, a connection and eventually a published essay.</p>
        </header>
        <div className="uw-journey-layout">
          <ol className="uw-journey-steps">
            {STAGES.map((stage, index) => (
              <li key={stage.name} ref={(node) => { rows.current[index] = node; }} data-active={index === activeIndex}>
                <div className="uw-journey-step">
                  <div className="uw-journey-icon"><stage.icon aria-hidden="true" /></div>
                  <div>
                    <p className="uw-kicker">{stage.name}</p>
                    <h3>{stage.title}</h3>
                    <p>{stage.copy}</p>
                  </div>
                </div>
                <div className="uw-journey-inline"><JourneyWorkspace index={index} animate={false} /></div>
              </li>
            ))}
          </ol>
          <div className="uw-journey-sticky" aria-label="Current journey demonstration">
            <div className="uw-journey-progress" aria-hidden="true">
              {STAGES.map((stage, index) => <span key={stage.name} data-complete={index <= activeIndex}>{stage.name}</span>)}
            </div>
            <JourneyWorkspace index={activeIndex} animate={!reducedMotion} />
            <div className="uw-journey-follow"><ArrowDown aria-hidden="true" /> Follow the idea as you scroll</div>
          </div>
        </div>
      </div>
    </section>
  );
}
