import { useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Highlighter, Layers3, PenLine, RotateCw, Sparkles } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";

const TABS = [
  {
    id: "reading", label: "Reading", icon: BookOpen, title: "Give good writing your attention.",
    copy: "Read in a focused layout, adjust the reading width and save articles to return to later.",
    alt: "The Upwrite reader showing the article How to Learn by Teaching and its saved status."
  },
  {
    id: "notebook", label: "Highlights & Notes", icon: Highlighter, title: "Annotate without leaving the page.",
    copy: "Highlight key lines as you read and attach private notes right alongside the text, linked back to the exact paragraph whenever you return.",
    alt: "The Upwrite reader with a highlighted passage and an attached private note."
  },
  {
    id: "synthesis", label: "Synthesis & AI", icon: Sparkles, title: "See what your sources have in common.",
    copy: "Group highlights and notes across multiple articles onto one canvas. Ask AI to surface underlying patterns or generate a starting draft anchored in your own citations.",
    alt: "The Upwrite Synthesis interface with source selections, a private note and the Generate AI draft action."
  },
  {
    id: "flashcards", label: "Flashcards", icon: Layers3, title: "Build durable recall on your schedule.",
    copy: "Review due cards pulled from your reading and rate each answer. Upwrite schedules the next review automatically so important concepts stay sharp.",
    alt: ""
  },
  {
    id: "writing", label: "Writing & Publishing", icon: PenLine, title: "Give your thinking a finished form.",
    copy: "Compose essays or learning logs beside your cited highlights, keep drafts private while they mature and publish finished work when ready.",
    alt: "The dark-themed Upwrite writing editor showing a draft with visibility, save and publish controls."
  }
] as const;

export function ProductShowcase() {
  const id = useId();
  const reducedMotion = useReducedMotionPreference();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const active = TABS[activeIndex];

  const selectTab = (index: number) => {
    if (index === activeIndex) return;
    setActiveIndex(index);
    setCardFlipped(false);
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % TABS.length; break;
      case "ArrowLeft": next = (index + TABS.length - 1) % TABS.length; break;
      case "Home": next = 0; break;
      case "End": next = TABS.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section id="product" className="uw-landing-section uw-product" aria-labelledby="product-heading" tabIndex={-1}>
      <div className="uw-landing-container">
        <header className="uw-product-heading">
          <p className="uw-kicker">Explore the workspace</p>
          <h2 id="product-heading" className="uw-section-title">A closer look at how Upwrite works.</h2>
        </header>
        <div className="uw-product-tabs" role="tablist" aria-label="Upwrite product capabilities">
          {TABS.map((tab, index) => (
            <button
              key={tab.id}
              ref={(node) => { tabRefs.current[index] = node; }}
              id={id + "-" + tab.id}
              type="button"
              role="tab"
              aria-selected={index === activeIndex}
              aria-controls={id + "-panel"}
              tabIndex={index === activeIndex ? 0 : -1}
              onClick={() => selectTab(index)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              <tab.icon aria-hidden="true" /> {tab.label}
            </button>
          ))}
        </div>
        <div className="uw-product-panel" id={id + "-panel"} role="tabpanel" aria-labelledby={id + "-" + active.id} tabIndex={0}>
          <div className="uw-product-intros">
            {TABS.map((tab) => (
              <div key={tab.id} className="uw-product-intro" data-current={active.id === tab.id}>
                <h3>{tab.title}</h3>
                <p>{tab.copy}</p>
              </div>
            ))}
          </div>
          <div className="uw-product-screen">
            <AnimatePresence initial={false}>
              <motion.div
                key={active.id}
                className="uw-product-screen-layer"
                initial={reducedMotion ? false : { opacity: 0, scale: 1.012 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.26, ease: MOTION_EASE.out }}
              >
                {active.id === "flashcards" ? (
                  <button type="button" className="uw-demo-card" onClick={() => setCardFlipped(!cardFlipped)}>
                    <span className="uw-ui-label">{cardFlipped ? "Answer" : "Question"}</span>
                    <strong>{cardFlipped ? "Where my explanation breaks down." : "What does teaching a friend reveal?"}</strong>
                    <span className="uw-demo-action"><RotateCw aria-hidden="true" /> {cardFlipped ? "Show question" : "Reveal answer"}</span>
                  </button>
                ) : (
                  <img src={"/media/upwrite-" + active.id + ".webp"} alt={active.alt} width={1280} height={720} loading="lazy" decoding="async" />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
