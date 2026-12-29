import { useCallback, useState } from "react";
import type { MouseEvent } from "react";
import { Play } from "lucide-react";
import { AudienceSection } from "./AudienceSection";
import { CinematicHero } from "./CinematicHero";
import { FinalCTA } from "./FinalCTA";
import { InformationProblem } from "./InformationProblem";
import { KnowledgeJourney } from "./KnowledgeJourney";
import { KnowledgePortfolioShowcase } from "./KnowledgePortfolioShowcase";
import { LandingFooter } from "./LandingFooter";
import { LandingNavigation } from "./LandingNavigation";
import { ProductDifference } from "./ProductDifference";
import { ProductFilmDialog } from "./ProductFilmDialog";
import { ProductShowcase } from "./ProductShowcase";
import { FILM_POSTER } from "./media";
import "./landing.css";

export default function LandingPage() {
  const [filmTrigger, setFilmTrigger] = useState<HTMLButtonElement | null>(null);
  const watchFilm = (event: MouseEvent<HTMLButtonElement>) => setFilmTrigger(event.currentTarget);
  const closeFilm = useCallback(() => setFilmTrigger(null), []);

  return (
    <div className="uw-landing">
      <a className="uw-skip-link" href="#landing-main">Skip to content</a>
      <LandingNavigation />
      <main id="landing-main" tabIndex={-1}>
        <CinematicHero onWatchFilm={watchFilm} filmOpen={Boolean(filmTrigger)} />
        <InformationProblem />
        <KnowledgeJourney />
        <ProductShowcase />
        <KnowledgePortfolioShowcase />
        <AudienceSection />
        <ProductDifference />

        <section id="film" className="uw-landing-section uw-film-section" aria-labelledby="film-section-heading" tabIndex={-1}>
          <div className="uw-landing-container uw-film-grid">
            <div>
              <p className="uw-kicker">Product film <span>·</span> 1 min</p>
              <h2 id="film-section-heading" className="uw-section-title">See knowledge come together.</h2>
              <p className="uw-section-copy">
                Follow a single idea from the margins of an article to a piece of writing you can share.
              </p>
              <button type="button" className="uw-button uw-button-primary" onClick={watchFilm} aria-haspopup="dialog">
                <Play aria-hidden="true" /> Watch the Upwrite Film
              </button>
            </div>
            <button type="button" className="uw-film-poster" onClick={watchFilm} aria-label="Play the Upwrite product film" aria-haspopup="dialog">
              <img src={FILM_POSTER} alt="" width={1280} height={720} loading="lazy" decoding="async" />
              <span className="uw-film-play-icon"><Play aria-hidden="true" /></span>
            </button>
          </div>
        </section>
        <FinalCTA />
      </main>
      <LandingFooter />
      {filmTrigger && <ProductFilmDialog trigger={filmTrigger} onClose={closeFilm} />}
    </div>
  );
}
