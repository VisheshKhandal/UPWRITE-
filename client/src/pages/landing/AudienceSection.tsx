import { Code2, Compass, GraduationCap, PenTool } from "lucide-react";

const AUDIENCES = [
  { title: "Students", description: "Turn course reading into review cards and revisit the concepts you struggle to explain.", icon: GraduationCap },
  { title: "Developers", description: "Keep a technical decision alongside the articles, notes and trade-offs that shaped it.", icon: Code2 },
  { title: "Writers", description: "Bring research into a draft with the original sources close at hand.", icon: PenTool },
  { title: "Curious minds", description: "Follow a question across several articles and give the ideas you find a place to build on each other.", icon: Compass }
] as const;

export function AudienceSection() {
  return (
    <section className="uw-landing-section uw-audience" aria-labelledby="audience-heading">
      <div className="uw-landing-container uw-audience-grid">
        <header>
          <p className="uw-kicker">Who it’s for</p>
          <h2 id="audience-heading" className="uw-section-title">For people who like to follow an idea.</h2>
        </header>
        <ul className="uw-audience-list">
          {AUDIENCES.map(({ title, description, icon: Icon }) => (
            <li key={title}>
              <Icon aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
