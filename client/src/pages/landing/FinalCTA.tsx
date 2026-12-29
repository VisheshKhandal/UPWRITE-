import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useAppSelector } from "../../app/hooks";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";

export function FinalCTA() {
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const reducedMotion = useReducedMotionPreference();

  return (
    <section className="uw-landing-section uw-final" aria-labelledby="final-cta-heading">
      <motion.div
        className="uw-landing-container"
        initial={reducedMotion ? false : "hidden"}
        whileInView="visible"
        viewport={{ once: true, amount: 0.3 }}
        variants={{ visible: { transition: { staggerChildren: reducedMotion ? 0 : 0.08 } } }}
      >
        <h2 id="final-cta-heading" className="uw-landing-serif">
          <motion.span variants={reducedMotion ? undefined : { hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }} transition={{ duration: 0.55, ease: MOTION_EASE.out }}>
            Don&apos;t just collect information.
          </motion.span>{" "}
          <motion.em variants={reducedMotion ? undefined : { hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0 } }} transition={{ duration: 0.55, ease: MOTION_EASE.out }}>
            Become someone who understands.
          </motion.em>
        </h2>
        <motion.div variants={reducedMotion ? undefined : { hidden: { opacity: 0 }, visible: { opacity: 1 } }} transition={{ duration: 0.45 }}>
          <Link to={accessToken ? "/today" : "/register"} className="uw-button uw-button-primary">
            Get started with Upwrite <ArrowRight aria-hidden="true" />
          </Link>
        </motion.div>
      </motion.div>
    </section>
  );
}
