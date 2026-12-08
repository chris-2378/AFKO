"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NAV_COPY, navLinks, ROUTES } from "@/lib/constants";
import { useCopy } from "@/lib/i18n/client";
import { LanguageSwitch } from "./language-switch";
import { OfflineBanner } from "./app/offline-banner";
import { Logo } from "./logo";

/**
 * Is a portal member signed in on this browser? Read locally from the Supabase
 * session cookie (no request to the server), loaded only after the page is up,
 * so public pages stay light. Signing in or out anywhere updates it.
 */
function usePortalSession() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    // no Supabase session cookie: nothing to load
    if (!document.cookie.includes("auth-token")) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;
    import("@/lib/supabase/browser").then(async ({ supabaseBrowser }) => {
      const auth = supabaseBrowser().auth;
      const { data } = await auth.getSession();
      if (cancelled) return;
      setSignedIn(!!data.session);
      unsub = auth.onAuthStateChange((_e, session) => setSignedIn(!!session)).data.subscription.unsubscribe;
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);
  return signedIn;
}

const DashboardIcon = ({ className = "size-[18px]" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </svg>
);

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const dropdownRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node)) setReportsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setReportsOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
  }, [menuOpen]);

  const t = useCopy(NAV_COPY);
  const signedIn = usePortalSession();
  const ui = useCopy({
    en: { home: "AFKO home", open: "Open menu", close: "Close menu", main: "Main", dashboard: "Dashboard", backToPortal: "Back to your portal dashboard" },
    fr: { home: "Accueil AFKO", open: "Ouvrir le menu", close: "Fermer le menu", main: "Principal", dashboard: "Tableau de bord", backToPortal: "Retour au tableau de bord du portail" },
  });
  const NAV_LINKS = navLinks(t);

  const closeAll = () => {
    setMenuOpen(false);
    setReportsOpen(false);
  };

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 px-4 pt-3 md:px-6">
        <OfflineBanner />
        <nav
          aria-label={ui.main}
          className={`frost mx-auto flex max-w-[1080px] items-center justify-between gap-4 rounded-full pl-3 pr-2 transition-[height,background-color] duration-300 ${
            scrolled ? "h-14 !bg-charcoal/85" : "h-16"
          }`}
        >
          <Link href="/" className="rounded-full pr-2 text-white" onClick={closeAll} aria-label={ui.home}>
            <Logo id="nav-logo" />
          </Link>

          <ul className="hidden items-center gap-0.5 lg:flex">
            {NAV_LINKS.map((link) =>
              "children" in link ? (
                <li key={link.label} ref={dropdownRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={reportsOpen}
                    aria-haspopup="true"
                    onClick={() => setReportsOpen((v) => !v)}
                    className="nav-link inline-flex items-center gap-1"
                  >
                    {link.label}
                    <svg viewBox="0 0 20 20" className={`size-4 transition-transform ${reportsOpen ? "rotate-180" : ""}`} fill="currentColor" aria-hidden="true">
                      <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
                    </svg>
                  </button>
                  {reportsOpen && (
                    <ul className="absolute left-0 top-full mt-3 w-56 rounded-2xl border border-mist/15 bg-charcoal p-1.5 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)]">
                      {link.children.map((child) => (
                        <li key={child.href}>
                          <a
                            href={child.href}
                            onClick={closeAll}
                            className="block rounded-xl px-4 py-3 text-[0.94rem] font-semibold text-white hover:bg-white/10"
                          >
                            {child.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ) : (
                <li key={link.label}>
                  <a href={link.href} className="nav-link">
                    {link.label}
                  </a>
                </li>
              ),
            )}
          </ul>

          <div className="flex items-center gap-1.5">
            <span className="hidden lg:inline-flex">
              <LanguageSwitch />
            </span>
            {signedIn && (
              <Link
                href="/portal"
                onClick={closeAll}
                title={ui.backToPortal}
                aria-label={ui.backToPortal}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-mint/60 bg-indigo px-3.5 text-[0.9rem] font-semibold text-mint shadow-[0_0_18px_-6px_rgb(160_255_159/0.8)] transition-colors hover:bg-mint hover:text-charcoal sm:px-4"
              >
                <DashboardIcon />
                <span>{ui.dashboard}</span>
              </Link>
            )}
            <a href={ROUTES.reportCase} className="btn btn-primary hidden !min-h-11 !px-5 sm:inline-flex">
              {t.reportCase}
            </a>
            <button
              type="button"
              className="grid size-12 place-items-center rounded-full text-white hover:bg-white/10 lg:hidden"
              aria-label={menuOpen ? ui.close : ui.open}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile full-screen panel (outside the header so position: fixed is not trapped by its blur) */}
      {menuOpen && (
        <div id="mobile-menu" className="fixed inset-0 z-40 overflow-y-auto bg-charcoal px-5 pb-10 pt-24 lg:hidden">
          {signedIn && (
            <Link href="/portal" onClick={closeAll} className="mb-5 flex items-center gap-3 rounded-2xl border border-mint/40 bg-indigo px-4 py-3.5 font-semibold text-mint">
              <DashboardIcon className="size-5" />
              {ui.backToPortal}
            </Link>
          )}
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) =>
              "children" in link ? (
                <li key={link.label}>
                  <p className="px-4 pb-1 pt-4 text-sm font-semibold text-mist">{link.label}</p>
                  <ul>
                    {link.children.map((child) => (
                      <li key={child.href}>
                        <a href={child.href} onClick={closeAll} className="mobile-link">
                          {child.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              ) : (
                <li key={link.label}>
                  <a href={link.href} onClick={closeAll} className="mobile-link">
                    {link.label}
                  </a>
                </li>
              ),
            )}
          </ul>
          <a href={ROUTES.reportCase} onClick={closeAll} className="btn btn-primary mt-6 w-full">
            {t.reportCase}
          </a>
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/12 px-4 pt-5">
            <span className="text-sm font-semibold text-mist">{t.language}</span>
            <LanguageSwitch full />
          </div>
        </div>
      )}
    </>
  );
}
