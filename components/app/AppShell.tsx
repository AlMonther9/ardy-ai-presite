"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Map,
  Radar,
  Radio,
  ArrowLeft,
  Settings2,
  Satellite,
  Database,
} from "lucide-react";
import type { SystemStatusResponse } from "@/types/telemetry";
import SystemConfigDialog from "./SystemConfigDialog";

interface AppShellProps {
  lang: "en" | "ar";
  onToggleLang: () => void;
  activeFieldId?: string;
  fullBleed?: boolean;
  children: React.ReactNode;
}

export default function AppShell({
  lang,
  onToggleLang,
  activeFieldId = "toshka-sector-4",
  fullBleed = false,
  children,
}: AppShellProps) {
  const isAr = lang === "ar";
  const pathname = usePathname();
  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/system/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SystemStatusResponse | null) => {
        if (active && data) setStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
      className={`min-h-screen flex flex-col selection:bg-lime selection:text-pine font-sans relative ${
        fullBleed ? "bg-[#0a0e0d] text-cream" : "bg-cream text-pine"
      }`}
    >
      {/* Subtle ARDY Technical Contour Grid (Standard Light Pages) */}
      {!fullBleed && (
        <div
          className="fixed inset-0 opacity-[0.03] pointer-events-none z-0"
          style={{
            backgroundImage:
              "radial-gradient(#00292d 1px, transparent 1px), linear-gradient(to right, #00292d 1px, transparent 1px), linear-gradient(to bottom, #00292d 1px, transparent 1px)",
            backgroundSize: "28px 28px, 56px 56px, 56px 56px",
          }}
        />
      )}

      {/* Top Workspace Bar: Frosted Smoked Glass over Full-Bleed Map / Frosted Light Glass on Standard Views */}
      <header
        className={
          fullBleed
            ? "fixed top-0 inset-x-0 z-40 w-full ardy-glass-header text-cream"
            : "sticky top-0 z-40 w-full bg-cream/80 backdrop-blur-xl border-b border-pine/10"
        }
      >
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Workspace Label */}
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className={`inline-flex items-center shrink-0 transition-opacity hover:opacity-90 ${
                fullBleed ? "rounded-xl bg-cream/95 px-2.5 py-1 shadow-sm" : ""
              }`}
              aria-label="ARDY-AI Home"
            >
              <Image
                src="/ardy-logo.png"
                alt="أرضي ARDY-AI"
                width={130}
                height={52}
                priority
                className={fullBleed ? "h-6 sm:h-7 w-auto object-contain" : "h-8 sm:h-9 w-auto object-contain"}
              />
            </Link>
            <span
              className={`hidden md:inline-block h-4 w-px ${
                fullBleed ? "bg-white/15" : "bg-teal/20"
              }`}
            />
            <span
              className={`hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider ${
                fullBleed ? "text-cream/75" : "text-teal"
              }`}
            >
              GEOSPATIAL OPS CONSOLE
            </span>
          </div>

          {/* Primary Workspace Route Navigation */}
          <nav
            aria-label="Workspace views"
            className={`flex items-center gap-1 rounded-xl p-1 overflow-x-auto max-w-full ${
              fullBleed
                ? "bg-white/[0.06] border border-white/[0.11] backdrop-blur-md"
                : "bg-pine/[0.05] border border-pine/10"
            }`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    fullBleed
                      ? item.active
                        ? "bg-white/[0.16] text-cream border border-white/[0.18] shadow-xs"
                        : "text-cream/75 hover:text-cream hover:bg-white/[0.08]"
                      : item.active
                      ? "bg-pine text-cream shadow-xs"
                      : "text-pine/75 hover:text-pine hover:bg-sage/30"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      item.active ? "text-lime" : fullBleed ? "text-cream/65" : "text-teal"
                    }`}
                  />
                  <span>{isAr ? item.labelAr : item.labelEn}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Live Pipeline Status + Lang + Back */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-mono transition-colors cursor-pointer ${
                fullBleed
                  ? "bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.13] text-cream"
                  : "bg-[#111615]/85 hover:bg-[#111615] border border-white/15 text-cream backdrop-blur-md"
              }`}
              title="Inspect GEE, PostGIS & AI/ML Adapter Status"
            >
              <Satellite
                className={`w-3.5 h-3.5 ${status?.gee.configured ? "text-lime" : "text-amber-300"}`}
              />
              <span className="hidden sm:inline font-bold">
                {status?.gee.configured ? "GEE LIVE" : "GEE OFF"}
              </span>
              <span className="hidden lg:inline text-white/25">|</span>
              <Database
                className={`hidden lg:inline w-3.5 h-3.5 ${
                  status?.database.connected ? "text-lime" : "text-sage"
                }`}
              />
              <span className="hidden lg:inline text-cream/80">
                {status?.database.connected
                  ? `NEON ${status.database.branch?.toUpperCase() ?? "PG"}`
                  : "LOCAL"}
              </span>
              <Settings2 className="w-3.5 h-3.5 text-cream/60" />
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              className={`inline-flex items-center justify-center px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                fullBleed
                  ? "bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.13] text-cream"
                  : "border border-teal/25 bg-sage/20 text-teal hover:bg-sage/40"
              }`}
            >
              <span className={isAr ? "font-sans" : "font-cairo"}>
                {lang === "en" ? "عربي" : "EN"}
              </span>
            </button>

            <Link
              href="/"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                fullBleed
                  ? "bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.13] text-cream/85 hover:text-cream"
                  : "border border-teal/25 text-pine/80 hover:bg-pine hover:text-cream"
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isAr ? "الموقع التعريفي" : "Showcase"}</span>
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

      <SystemConfigDialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        status={status}
        lang={lang}
      />
    </div>
  );
}

