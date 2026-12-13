"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Map, Radar, Radio, ArrowLeft, LogOut, User, ChevronDown, Compass } from "lucide-react";
import { useArdySession } from "@/components/auth/AuthSessionProvider";
import { ardyButtonClass, ardyTabClass } from "@/components/ui/ArdyUI";
import ArdyTourGuide from "@/components/tour/ArdyTourGuide";
import { restartArdyTour } from "@/lib/tour/steps";
import { SkeletonBar } from "./ArdySkeleton";

interface AppShellProps {
  lang: "en" | "ar";
  onToggleLang: () => void;
  activeFieldId?: string;
  fullBleed?: boolean;
  children: React.ReactNode;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function AppShell({
  lang,
  onToggleLang,
  activeFieldId = "qena-sector-11",
  fullBleed = false,
  children,
}: AppShellProps) {
  const isAr = lang === "ar";
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading: authLoading, signOut, getSignInHref } = useArdySession();

  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setMenuOpen(false);
    await signOut();
    setSigningOut(false);
    router.refresh();
  };

  const navItems = [
    {
      href: "/app",
      labelEn: "Field Console",
      labelAr: "لوحة الحقول",
      icon: Map,
      active: pathname === "/app",
    },
    {
      href: `/app/fields/${activeFieldId}/twin`,
      labelEn: "Field Insights",
      labelAr: "تحليلات الحقل",
      icon: Radar,
      active: pathname.includes("/twin") || pathname === "/app/insights",
    },
    {
      href: "/app/iot",
      labelEn: "IoT Calibration",
      labelAr: "معايرة المجسات",
      icon: Radio,
      active: pathname === "/app/iot",
    },
  ];

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`min-h-screen flex flex-col selection:bg-sage selection:text-pine font-sans relative ${
        fullBleed ? "bg-[#0a0e0d] text-cream" : "bg-cream text-pine"
      }`}
    >
      {!fullBleed && (
        <div
          className="fixed inset-0 opacity-[0.025] pointer-events-none z-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, #3c756f 1px, transparent 1px), linear-gradient(to bottom, #3c756f 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      )}

      {/* Calm Light Header (Cream + White + Sage + Nile Teal) / Smoked Glass over Full-Bleed Map */}
      <header
        className={
          fullBleed
            ? "fixed top-0 inset-x-0 z-40 w-full ardy-glass-header text-cream"
            : "sticky top-0 z-40 w-full bg-cream/92 backdrop-blur-md border-b border-sage/65"
        }
      >
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center shrink-0 transition-opacity hover:opacity-85"
            aria-label="ARDY Home"
          >
            <Image
              src={fullBleed ? "/ardy-logo-cream.png" : "/ardy-logo-pine.png"}
              alt="أرضي ARDY"
              width={148}
              height={72}
              priority
              className={
                fullBleed
                  ? "h-7 sm:h-8 w-auto object-contain"
                  : "h-8 sm:h-9 w-auto object-contain"
              }
            />
          </Link>

          {/* Navigation — Deep Pine Active Tab with Leaf Lime Icon */}
          <nav
            aria-label="Workspace views"
            className={`flex items-center gap-1 rounded-lg p-1 overflow-x-auto max-w-full ${
              fullBleed
                ? "bg-white/[0.06] border border-white/[0.11]"
                : "bg-white border border-sage/75"
            }`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isInsightsTab = item.labelEn === "Field Insights";
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-tour-target={isInsightsTab ? "app-nav-insights" : undefined}
                  aria-current={item.active ? "page" : undefined}
                  className={ardyTabClass({
                    active: item.active,
                    tone: fullBleed ? "dark" : "light",
                  })}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      item.active
                        ? "text-lime"
                        : fullBleed
                        ? "text-cream/65"
                        : "text-teal"
                    }`}
                  />
                  <span>{isAr ? item.labelAr : item.labelEn}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Clean Account / Sign In + Language + Home */}
          <div className="flex items-center gap-2.5">
            {authLoading ? (
              <div
                className={fullBleed ? "ardy-skeleton-dark" : "ardy-skeleton-light"}
                aria-hidden="true"
              >
                <SkeletonBar className="w-20 h-8 rounded-lg" />
              </div>
            ) : session.isAuthenticated && session.user ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-controls={menuId}
                  className={`inline-flex items-center gap-2 ps-1.5 pe-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    fullBleed
                      ? "bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-cream"
                      : "bg-white hover:bg-sage/20 border border-sage text-pine"
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold ${
                      fullBleed ? "bg-lime text-pine" : "bg-pine text-cream"
                    }`}
                  >
                    {getInitials(session.user.name, session.user.email)}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {session.user.name || session.user.email.split("@")[0]}
                  </span>
                  <ChevronDown className="w-3 h-3 opacity-65" />
                </button>

                {menuOpen && (
                  <div
                    id={menuId}
                    className={`absolute ${
                      isAr ? "left-0" : "right-0"
                    } mt-2 w-56 rounded-xl p-1.5 shadow-lg z-50 space-y-0.5 ${
                      fullBleed
                        ? "bg-pine/95 border border-white/15 text-cream backdrop-blur-md"
                        : "bg-white border border-sage text-pine"
                    }`}
                  >
                    <div
                      className={`px-3 py-2 border-b space-y-0.5 ${
                        fullBleed ? "border-white/10" : "border-sage/60"
                      }`}
                    >
                      <span className="text-xs font-semibold block truncate">
                        {session.user.name || session.user.email.split("@")[0]}
                      </span>
                      <span
                        className={`text-[11px] block truncate ${
                          fullBleed ? "text-cream/65" : "text-pine/60"
                        }`}
                      >
                        {session.user.email}
                      </span>
                      {session.isSuperAdmin && (
                        <span
                          className={`text-[10.5px] block pt-0.5 ${
                            fullBleed ? "text-sage" : "text-teal"
                          }`}
                        >
                          {isAr ? "مدير المنصة" : "Platform administrator"}
                        </span>
                      )}
                    </div>

                    <Link
                      href="/account"
                      onClick={() => setMenuOpen(false)}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-colors ${
                        fullBleed
                          ? "text-cream/90 hover:bg-white/10"
                          : "text-pine/85 hover:bg-sage/25"
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>{isAr ? "الحساب" : "Account"}</span>
                    </Link>

                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={() => void handleSignOut()}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                        fullBleed
                          ? "text-[#f2b8b1] hover:bg-white/10"
                          : "text-danger hover:bg-danger/8"
                      }`}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isAr ? "تسجيل الخروج" : "Sign out"}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href={getSignInHref("sign-in")}
                className={ardyButtonClass({
                  variant: "primary",
                  tone: fullBleed ? "dark" : "light",
                  size: "sm",
                })}
              >
                {isAr ? "تسجيل الدخول" : "Sign in"}
              </Link>
            )}

            {pathname === "/app" && (
              <button
                type="button"
                onClick={() => restartArdyTour("console-field-insights")}
                title={isAr ? "عرض الجولة التعريفية" : "Show quick guide"}
                aria-label={isAr ? "عرض الجولة التعريفية" : "Show quick guide"}
                className={`hidden md:inline-flex ${ardyButtonClass({
                  variant: "ghost",
                  tone: fullBleed ? "dark" : "light",
                  size: "sm",
                })}`}
              >
                <Compass className="w-3.5 h-3.5 text-teal" />
                <span>{isAr ? "جولة" : "Guide"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleLang}
              className={ardyButtonClass({
                variant: fullBleed ? "ghost" : "secondary",
                tone: fullBleed ? "dark" : "light",
                size: "sm",
              })}
            >
              <span className={isAr ? "font-sans" : "font-cairo"}>
                {lang === "en" ? "عربي" : "EN"}
              </span>
            </button>

            <Link
              href="/"
              className={`hidden sm:inline-flex ${ardyButtonClass({
                variant: "ghost",
                tone: fullBleed ? "dark" : "light",
                size: "sm",
              })}`}
            >
              <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
              <span>{isAr ? "الرئيسية" : "Home"}</span>
            </Link>
          </div>
        </div>
      </header>

      <main
        className={
          fullBleed
            ? "relative z-10 flex-1 w-full"
            : "relative z-10 flex-1 w-full max-w-[1720px] mx-auto px-4 sm:px-8 py-6"
        }
      >
        {children}
      </main>

      {pathname === "/app" && <ArdyTourGuide route="console" lang={lang} />}
    </div>
  );
}
