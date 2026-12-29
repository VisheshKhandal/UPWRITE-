import { Link } from "react-router-dom";
import { BrandLogo } from "../../components/brand/BrandLogo";

export function LandingFooter() {
  return (
    <footer className="uw-landing-footer">
      <div className="uw-landing-container uw-footer-grid">
        <div>
          <BrandLogo size="md" />
          <p>Knowledge worth keeping.</p>
        </div>
        <nav aria-label="Footer navigation" className="uw-footer-links">
          <div>
            <a href="#journey">How it works</a>
            <a href="#product">Product</a>
            <a href="#film">Upwrite Film</a>
          </div>
          <div>
            <Link to="/about">About</Link>
            <Link to="/help">Contact &amp; support</Link>
            <Link to="/login">Sign in</Link>
          </div>
        </nav>
      </div>
    </footer>
  );
}
