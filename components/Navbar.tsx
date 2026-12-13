"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X, Satellite, ArrowUpRight, LogIn, User } from "lucide-react";
import { useArdySession } from "@/components/auth/AuthSessionProvider";
import { ardyButtonClass } from "@/components/ui/ArdyUI";
import { ArdyTreeArchLineArt } from "./LineArt";

interface NavbarProps {
  lang: "en" | "ar";
  onToggleLang: () => void;
}

export default function Navbar({ lang, onToggleLang }: NavbarProps) {
  const isAr = lang === "ar";
  const { session } = useArdySession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const stickyRef = useRef<HTMLElement>(null);
  const drawerId = useId();

  // State-aware sticky observer fallback (for Firefox / Safari & drawer theming)
  useEffect(() => {
    const el = stickyRef.current;
    if (!el || typeof window === "undefined") return;

    const supportsScrollState =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("container-type: scroll-state");

    if (supportsScrollState) {
      const onScroll = () => setIsStuck(window.scrollY > 12);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsStuck(entry.intersectionRatio < 1);
      },
      { threshold: [1], rootMargin: "-1px 0px 0px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Close mobile menu on Escape or tap outside the navbar
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (stickyRef.current && !stickyRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [mobileMenuOpen]);

  const navLinks = [
    // { href: "#physics-3d", en: "3D Radar", ar: "الرادار ثلاثي الأبعاد" },
    { href: "#monitor", en: "Live Feed", ar: "المرصد الحي" },
    { href: "#research-lab", en: "Dielectric Lab", ar: "مختبر العزل" },
    { href: "#equations", en: "WCM", ar: "المعادلات" },
    { href: "#impact", en: "Impact", ar: "الأثر" },
    { href: "#team", en: "Team", ar: "الفريق" },
  ];

  return (
    <header
      ref={stickyRef}
      className={`ardy-nav-sticky ${isStuck ? "is-stuck" : ""}`}
    >
      <div className="ardy-nav-shell transition-[padding] duration-300">
        <div className="ardy-nav-bar overflow-hidden">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-10 py-2.5 flex items-center justify-between gap-3">
            {/* Seamless Transparent Brand Logo (Cross-fades Pine -> Cream on Dark Glass) */}
            <a
              href="#hero"
              onClick={() => setMobileMenuOpen(false)}
              className="relative inline-flex items-center shrink-0 h-8 sm:h-9 w-[66px] sm:w-[74px]"
              aria-label="ARDY Home"
            >
              <Image
                src="/ardy-logo-pine.png"
                alt="أرضي ARDY"
                width={148}
                height={72}
                priority
                className="ardy-nav-logo-pine absolute inset-0 w-full h-full object-contain"
              />
              <Image
                src="/ardy-logo-cream.png"
                alt=""
                aria-hidden="true"
                width={148}
                height={72}
                priority
                className="ardy-nav-logo-cream absolute inset-0 w-full h-full object-contain"
              />
            </a>

            {/* Center Editorial Section Links (Desktop) */}
            <nav
              aria-label="Landing page sections"
              className="hidden xl:flex items-center gap-6 2xl:gap-8 text-xs font-medium shrink-0"
            >
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  data-tour-target={link.href === "#monitor" ? "nav-live-feed" : undefined}
                  className="ardy-nav-link py-1 whitespace-nowrap"
                >
                  {isAr ? link.ar : link.en}
                </a>
              ))}
            </nav>

            {/* Primary Conversion Actions (Always Visible While Scrolling!) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleLang}
                className="ardy-nav-lang inline-flex items-center justify-center px-2.5 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                aria-label="Toggle language"
              >
                <span className={isAr ? "font-sans" : "font-cairo"}>
                  {lang === "en" ? "عربي" : "EN"}
                </span>
              </button>

              {/* Goal 1: Partner with us */}
              <a
                href="#partner"
                className="ardy-nav-partner hidden md:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArdyTreeArchLineArt
                  className={`w-3.5 h-3.5 ${isStuck ? "text-lime" : "text-teal"}`}
                />
                <span>{isAr ? "تواصل معنا" : "Partner with us"}</span>
              </a>

              {/* Account / Sign In Link */}
              {session.isAuthenticated ? (
                <Link
                  href="/account"
                  className="ardy-nav-lang hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>{isAr ? "حسابي" : "Account"}</span>
                </Link>
              ) : (
                <Link
                  href="/auth/sign-in"
                  className="ardy-nav-lang hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{isAr ? "دخول" : "Sign in"}</span>
                </Link>
              )}

              {/* Goal 2: Launch Field Console (Primary CTA — Pine on light, flat Lime on dark glass) */}
              <Link
                href="/app"
                data-tour-target="nav-launch-console"
                className={ardyButtonClass({
                  variant: "primary",
                  tone: isStuck ? "dark" : "light",
                  size: "sm",
                })}
              >
                <Satellite className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {isAr ? "تشغيل المنصة الحية" : "Launch Field Console"}
                </span>
                <span className="sm:hidden">
                  {isAr ? "المنصة" : "Console"}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              </Link>

              {/* Mobile / Tablet Smooth Menu Toggle */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="xl:hidden ardy-nav-menu-btn inline-flex items-center justify-center w-9 h-9 rounded-xl transition-all cursor-pointer"
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                aria-controls={drawerId}
              >
                <span
                  className={`inline-flex transition-transform duration-300 ${
                    mobileMenuOpen ? "rotate-90" : "rotate-0"
                  }`}
                >
                  {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </span>
              </button>
            </div>
          </div>

          {/* Smooth Expanding Mobile / Tablet Navigation Drawer */}
          <div
            id={drawerId}
            aria-hidden={!mobileMenuOpen}
            inert={!mobileMenuOpen}
            className={`xl:hidden ardy-mobile-drawer ${mobileMenuOpen ? "is-open" : ""}`}
          >
            <div
              className={`ardy-mobile-drawer-inner border-t px-4 sm:px-6 py-4 space-y-3.5 ${
                isStuck
                  ? "border-white/[0.12] bg-[#0e1312]/90 text-cream"
                  : "border-teal/15 bg-cream/95 text-pine"
              }`}
            >
              <nav
                aria-label="Mobile sections"
                className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-medium"
              >
                {navLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`min-h-[44px] flex items-center px-3.5 rounded-xl transition-colors ${
                      isStuck
                        ? "bg-white/[0.06] hover:bg-white/[0.14] text-cream"
                        : "bg-sage/20 hover:bg-sage/40 text-pine"
                    }`}
                  >
                    {isAr ? link.ar : link.en}
                  </a>
                ))}
              </nav>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <Link
                  href="/app"
                  onClick={() => setMobileMenuOpen(false)}
                  className={ardyButtonClass({
                    variant: "primary",
                    tone: isStuck ? "dark" : "light",
                    size: "lg",
                    fullWidth: true,
                  })}
                >
                  <Satellite className="w-4 h-4" />
                  <span>{isAr ? "تشغيل منصة الحقول الحية" : "Launch Field Console"}</span>
                </Link>

                <a
                  href="#partner"
                  onClick={() => setMobileMenuOpen(false)}
                  className={ardyButtonClass({
                    variant: "secondary",
                    tone: isStuck ? "dark" : "light",
                    size: "lg",
                    fullWidth: true,
                  })}
                >
                  <ArdyTreeArchLineArt
                    className={`w-4 h-4 ${isStuck ? "text-lime" : "text-teal"}`}
                  />
                  <span>{isAr ? "تواصل معنا للشراكة" : "Partner with us"}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
