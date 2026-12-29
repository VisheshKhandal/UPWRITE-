import type { MouseEventHandler } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Play } from "lucide-react";
import { useAppSelector } from "../../app/hooks";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { HeroVideo } from "./HeroVideo";

interface CinematicHeroProps {
  onWatchFilm: MouseEventHandler<HTMLButtonElement>;
  filmOpen: boolean;
}

export function CinematicHero({ onWatchFilm, filmOpen }: CinematicHeroProps) {
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const reducedMotion = useReducedMotionPreference();
  const enter = (delay: number, y = 16) => ({
    initial: reducedMotion ? false as const : { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reducedMotion ? 0 : 0.66, delay: reducedMotion ? 0 : delay, ease: MOTION_EASE.out }
  });

  return (
    <section className="uw-landing-hero-surface" aria-labelledby="hero-heading">
      <div className="uw-landing-container uw-hero-foreground">
        <div className="uw-hero-copy">
          <motion.p {...enter(0)} className="uw-kicker">A workspace for deeper learning</motion.p>
          <motion.h1 {...enter(0.04, 22)} id="hero-heading" className="uw-landing-serif">
            Turn what you read into <br className="uw-hero-break" /><em>what you know.</em>
          </motion.h1>
          <motion.p {...enter(0.1)} className="uw-hero-description">
            Upwrite brings reading, notes, spaced review and writing into one workspace, so the ideas you find can become ideas of your own.
          </motion.p>
          <motion.div {...enter(0.15)} className="uw-hero-actions">
            <Link to={accessToken ? "/today" : "/read"} className="uw-button uw-button-primary">
              Start exploring <ArrowRight aria-hidden="true" />
            </Link>
            <button type="button" onClick={onWatchFilm} className="uw-button uw-button-quiet" aria-haspopup="dialog">
              <Play aria-hidden="true" /> Watch Film
            </button>
          </motion.div>
        </div>
      </div>
      <div className="uw-hero-scrim" aria-hidden="true" />
      <div className="uw-hero-media">
        <HeroVideo filmOpen={filmOpen} />
      </div>
    </section>
  );
}
