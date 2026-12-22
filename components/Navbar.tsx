"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { getCachedSiteContent } from "./Footer";

const defaultNavLinks = [
  { label: "Digital Art & Illustrations", href: "/digital-art" },
  { label: "Traditional Art & Crafts", href: "/traditional-art" },
  { label: "Graphic Design", href: "/graphic-design" },
  { label: "Animation & Motion Graphics", href: "/animation" },
  { label: "About me", href: "#about-me" },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [navLinks, setNavLinks] = useState(defaultNavLinks);
  const [isSticky, setIsSticky] = useState(false);
  const [stickyVisible, setStickyVisible] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const lastScrollYRef = useRef(0);
  const pathname = usePathname();
  const router = useRouter();
  const prefetchedRef = useRef<Set<string>>(new Set());

  const isDark = Boolean(pathname && pathname !== "/" && !pathname.startsWith("/admin"));

  useEffect(() => {
    getCachedSiteContent().then((content) => {
      if (!content?.categories?.length) return;
      const titleByHref = new Map(content.categories.map((c) => [c.href, c.title]));
      setNavLinks(
        defaultNavLinks.map((link) => ({
          ...link,
          label: titleByHref.get(link.href) || link.label,
        }))
      );
    });
  }, []);

  // Measure navbar height so subpage sticky header sits cleanly underneath it
  useEffect(() => {
    if (!isDark) {
      document.documentElement.style.setProperty("--subpage-nav-height", "0px");
      return;
    }
    const el = navRef.current;
    if (!el) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--subpage-nav-height",
        `${Math.round(el.offsetHeight)}px`
      );
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isDark, menuOpen]);

  // Show navbar on scroll-up for subpages (without changing top-of-page layout)
  useEffect(() => {
    if (!isDark) {
      setIsSticky(false);
      setStickyVisible(false);
      return;
    }

    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      if (currentY <= 180) {
        setIsSticky(false);
        setStickyVisible(false);
        window.dispatchEvent(
          new CustomEvent("subpageHeaderVisibility", { detail: { visible: false } })
        );
      } else if (menuOpen) {
        setIsSticky(true);
        setStickyVisible(true);
        window.dispatchEvent(
          new CustomEvent("subpageHeaderVisibility", { detail: { visible: true } })
        );
      } else if (delta < -10) {
        setIsSticky(true);
        setStickyVisible(true);
        window.dispatchEvent(
          new CustomEvent("subpageHeaderVisibility", { detail: { visible: true } })
        );
      } else if (delta > 10) {
        setIsSticky(true);
        setStickyVisible(false);
        window.dispatchEvent(
          new CustomEvent("subpageHeaderVisibility", { detail: { visible: false } })
        );
      }

      if (Math.abs(delta) > 10 || currentY <= 180) {
        lastScrollYRef.current = currentY;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isDark, menuOpen]);

  // Reset sticky state on route change
  useEffect(() => {
    setIsSticky(false);
    setStickyVisible(false);
    setMenuOpen(false);
    lastScrollYRef.current = typeof window !== "undefined" ? window.scrollY : 0;
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("subpageHeaderVisibility", { detail: { visible: false } })
      );
    }
  }, [pathname]);

  if (pathname?.startsWith('/admin')) return null;

  const prefetchOnHover = (href: string) => {
    if (href.startsWith('#') || prefetchedRef.current.has(href)) return;
    prefetchedRef.current.add(href);
    router.prefetch(href);
  };

  return (
    <nav
      ref={navRef}
      className={`navbar ${isDark ? "dark-nav" : ""} ${
        isDark && isSticky ? "dark-nav-sticky" : ""
      } ${isDark && isSticky && !stickyVisible ? "dark-nav-hidden" : ""}`}
    >
      <div className="navbar-inner">
        {/* Logo */}
        <Link href="/" prefetch={process.env.NODE_ENV === "production" ? undefined : false} onMouseEnter={() => prefetchOnHover("/")} className="logo-container">
          <span className="site-logo">Naya Al-Khoury</span>
        </Link>

        {/* Desktop links */}
        <ul className="nav-links">
          {navLinks.map((link) => (
            <li key={link.href}>
              <Link 
                href={link.href} 
                prefetch={process.env.NODE_ENV === "production" ? undefined : false}
                onMouseEnter={() => prefetchOnHover(link.href)}
                className={`nav-link ${isDark ? "!text-white hover:!text-[#48ABBF]" : ""}`}
                onClick={(e) => {
                  if (link.href.startsWith("#")) {
                    e.preventDefault();
                    window.dispatchEvent(new Event('skipHero'));
                    setTimeout(() => {
                      const el = document.querySelector(link.href);
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }, 50);
                  }
                }}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Hamburger button — mobile only */}
        <button
          className="hamburger"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span
            className={`hamburger-line ${
              menuOpen ? "rotate-45 translate-y-[7px]" : ""
            }`}
          />
          <span
            className={`hamburger-line ${menuOpen ? "opacity-0" : ""}`}
          />
          <span
            className={`hamburger-line ${
              menuOpen ? "-rotate-45 -translate-y-[7px]" : ""
            }`}
          />
        </button>
      </div>

      {/* Mobile dropdown */}
      {menuOpen && (
        <ul className="mobile-menu">
          {navLinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                prefetch={process.env.NODE_ENV === "production" ? undefined : false}
                className="mobile-nav-link"
                onClick={(e) => {
                  if (link.href.startsWith("#")) {
                    e.preventDefault();
                    window.dispatchEvent(new Event('skipHero'));
                    setTimeout(() => {
                      const el = document.querySelector(link.href);
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }, 50);
                  }
                  setMenuOpen(false);
                }}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
