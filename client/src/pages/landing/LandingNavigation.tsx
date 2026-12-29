import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Menu, X } from "lucide-react";
import { BrandLogo } from "../../components/brand/BrandLogo";
import { useAppSelector } from "../../app/hooks";

export function LandingNavigation() {
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 780px)");
    const closeOnResize = () => { if (desktop.matches) setMobileOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButton.current?.focus();
      }
    };
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setMobileOpen(false);
    };
    desktop.addEventListener("change", closeOnResize);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      desktop.removeEventListener("change", closeOnResize);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [mobileOpen]);

  const closeMenu = () => setMobileOpen(false);
  const followSection = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!mobileOpen || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = document.getElementById(event.currentTarget.hash.slice(1));
    // Let the browser resolve the fragment before hiding the active menu link.
    window.requestAnimationFrame(() => {
      closeMenu();
      target?.focus({ preventScroll: true });
    });
  };

  return (
    <header className="uw-landing-nav" data-scrolled={scrolled} data-open={mobileOpen} ref={header}>
      <div className="uw-landing-container uw-nav-inner">
        <BrandLogo size="md" />
        <button
          type="button"
          ref={menuButton}
          className="uw-icon-button uw-menu-toggle"
          aria-controls="landing-navigation"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav id="landing-navigation" aria-label="Primary navigation" className="uw-nav-links">
          <div className="uw-nav-sections">
            <a href="#journey" onClick={followSection}>How it works</a>
            <a href="#product" onClick={followSection}>Product</a>
            <Link to="/about" onClick={closeMenu}>About</Link>
          </div>
          <div className="uw-nav-account">
            {!accessToken && <Link to="/login" onClick={closeMenu}>Sign in</Link>}
            <Link to={accessToken ? "/today" : "/register"} className="uw-button uw-button-primary" onClick={closeMenu}>
              {accessToken ? "Open Today" : "Get started"} <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
