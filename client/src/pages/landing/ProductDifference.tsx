import { Link2 } from "lucide-react";

export function ProductDifference() {
  return (
    <section className="uw-difference" aria-labelledby="difference-heading">
      <div className="uw-landing-container uw-difference-grid">
        <div className="uw-difference-title">
          <Link2 aria-hidden="true" />
          <h2 id="difference-heading" className="uw-landing-serif">Pick up where your thinking left off.</h2>
        </div>
        <p className="uw-section-copy">Every highlight, private note, flashcard and synthesis thread stays connected over time. When you revisit an idea weeks later, your earlier context and learning history are already waiting to support what you build next.</p>
      </div>
    </section>
  );
}
