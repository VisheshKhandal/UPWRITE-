import { motion } from "framer-motion";
import { Bookmark, FileText, Highlighter, Link2 } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";

const FRAGMENTS = [
  { label: "Saved article", title: "How to Learn by Teaching", icon: Bookmark, offset: -20, rotate: -6 },
  { label: "Open tab", title: "Finding the Gaps", icon: FileText, offset: 18, rotate: 5 },
  { label: "Highlight", title: "Explain it in simple words", icon: Highlighter, offset: 16, rotate: -4 }
] as const;

export function InformationProblem() {
  const reducedMotion = useReducedMotionPreference();

  return (
    <section className="uw-landing-section uw-problem" aria-labelledby="problem-heading">
      <div className="uw-landing-container uw-problem-grid">
        <div>
          <p className="uw-kicker">The information problem</p>
          <h2 id="problem-heading" className="uw-section-title">We read more than ever. <em>But how much stays with us?</em></h2>
          <p className="uw-section-copy">An article in your bookmarks, a quote in your notes, a tab you meant to revisit. Ideas slip away when they stay scattered across separate tools instead of growing together in one workspace.</p>
        </div>
        <motion.div className="uw-problem-visual" initial={reducedMotion ? false : "scattered"} whileInView="connected" viewport={{ once: true, amount: 0.35 }}>
          <div className="uw-fragments">
            {FRAGMENTS.map(({ label, title, icon: Icon, offset, rotate }, index) => (
              <motion.div
                key={label}
                className="uw-fragment"
                variants={{ scattered: { x: offset, y: index === 1 ? -16 : -6, rotate }, connected: { x: 0, y: 0, rotate: 0 } }}
                transition={{ delay: reducedMotion ? 0 : index * 0.08, duration: reducedMotion ? 0 : 0.72, ease: MOTION_EASE.out }}
              >
                <Icon aria-hidden="true" /><span>{label}</span><strong>{title}</strong>
              </motion.div>
            ))}
          </div>
          <motion.div
            className="uw-problem-link"
            aria-hidden="true"
            variants={{ scattered: { scaleY: 0 }, connected: { scaleY: 1 } }}
            transition={{ duration: reducedMotion ? 0 : 0.5, delay: reducedMotion ? 0 : 0.28 }}
          />
          <motion.div
            className="uw-problem-result"
            variants={{ scattered: { opacity: 0.42, y: 8 }, connected: { opacity: 1, y: 0 } }}
            transition={{ duration: reducedMotion ? 0 : 0.55, delay: reducedMotion ? 0 : 0.38, ease: MOTION_EASE.out }}
          >
            <span className="uw-ui-label"><Link2 aria-hidden="true" /> Connected in Synthesis</span>
            <p>Teaching shows you where you get stuck.</p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
