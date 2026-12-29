import { motion } from "framer-motion";
import { ArrowUpRight, BookOpen, Globe2, Lock, NotebookPen } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";

export function KnowledgePortfolioShowcase() {
  const reducedMotion = useReducedMotionPreference();
  const reveal = {
    hidden: { opacity: 0, x: 10 },
    visible: { opacity: 1, x: 0 }
  };

  return (
    <section className="uw-landing-section uw-landing-ivory-band uw-portfolio" aria-labelledby="portfolio-heading">
      <div className="uw-landing-container uw-portfolio-grid">
        <header>
          <p className="uw-kicker">Living Knowledge Portfolio</p>
          <h2 id="portfolio-heading" className="uw-section-title">A body of work, built one idea at a time.</h2>
          <p className="uw-section-copy">As you publish, your Upwrite profile becomes a record of the topics you explore and the thinking you choose to share.</p>
          <p className="uw-portfolio-privacy"><Lock aria-hidden="true" /> Your private notes and drafts stay in your workspace.</p>
        </header>
        <motion.figure
          className="uw-portfolio-profile"
          initial={reducedMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.35 }}
          variants={{ visible: { transition: { staggerChildren: reducedMotion ? 0 : 0.11 } } }}
        >
          <figcaption className="uw-portfolio-topline">
            <span>Sample profile</span><span><Globe2 aria-hidden="true" /> Public view</span>
          </figcaption>
          <motion.div className="uw-portfolio-person" variants={reducedMotion ? undefined : reveal} transition={{ duration: 0.4, ease: MOTION_EASE.out }}>
            <div className="uw-profile-initials" aria-hidden="true">AM</div>
            <div><strong>Aarav Mehta</strong><p>How we learn, remember and teach.</p></div>
          </motion.div>
          <motion.div className="uw-portfolio-topics" variants={reducedMotion ? undefined : reveal} transition={{ duration: 0.4, ease: MOTION_EASE.out }}>
            <p className="uw-ui-label">Learning topics</p>
            <div><span>Active recall</span><span>Systems thinking</span><span>Technical writing</span></div>
          </motion.div>
          <motion.div className="uw-portfolio-work" variants={reducedMotion ? undefined : reveal} transition={{ duration: 0.4, ease: MOTION_EASE.out }}>
            <p className="uw-ui-label">Recent public work</p>
            <div className="uw-portfolio-entry">
              <BookOpen aria-hidden="true" />
              <div><span>Article</span><strong>What Teaching Sam Taught Me</strong></div>
              <ArrowUpRight aria-hidden="true" />
            </div>
            <div className="uw-portfolio-entry">
              <NotebookPen aria-hidden="true" />
              <div><span>Learning log</span><strong>Finding the gaps in my own explanation</strong></div>
              <ArrowUpRight aria-hidden="true" />
            </div>
          </motion.div>
        </motion.figure>
      </div>
    </section>
  );
}
