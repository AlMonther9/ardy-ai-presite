"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import AuthFormCard, { type AuthFormMode } from "./AuthFormCard";

interface AuthPageShellProps {
  mode: AuthFormMode;
  redirectTo?: string;
  resetToken?: string;
}

export default function AuthPageShell({
  mode,
  redirectTo = "/app",
  resetToken,
}: AuthPageShellProps) {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const isAr = lang === "ar";

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="min-h-screen w-full flex flex-col font-sans bg-cream text-pine relative"
    >
      {/* Subtle Topographic Hairline Background on Cream Canvas */}
      <div
        aria-hidden="true"
        className="fixed inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(to right, #3c756f 1px, transparent 1px), linear-gradient(to bottom, #3c756f 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* Airy Light Top Bar (Cream + Sage Hairline) */}
      <header className="relative z-10 w-full bg-cream/90 backdrop-blur-md border-b border-sage/65">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center shrink-0 hover:opacity-85 transition-opacity"
            aria-label="ARDY Home"
          >
            <Image
              src="/ardy-logo-pine.png"
              alt="أرضي ARDY"
              width={132}
              height={64}
              priority
              className="h-8 w-auto object-contain"
            />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-xs font-medium text-pine/75"
          >
            <Link href="/" className="hover:text-teal transition-colors">
              {isAr ? "الرئيسية" : "Home"}
            </Link>
            <Link href="/app" className="hover:text-teal transition-colors">
              {isAr ? "لوحة الحقول" : "Field Console"}
            </Link>
            <Link href="/app/insights" className="hover:text-teal transition-colors">
              {isAr ? "تحليلات الحقل" : "Field Insights"}
            </Link>
          </nav>

          <div className="flex items-center gap-4 text-xs">
            <Link
              href="/app"
              className="text-teal hover:text-pine font-medium transition-colors hidden sm:inline"
            >
              {isAr ? "تصفح الحقول التجريبية" : "Explore Demo"}
            </Link>
            <button
              type="button"
              onClick={() => setLang((p) => (p === "en" ? "ar" : "en"))}
              className="px-2.5 py-1.5 rounded-lg border border-sage bg-white text-pine/85 hover:border-teal hover:text-teal font-medium transition-colors cursor-pointer"
            >
              <span className={isAr ? "font-sans" : "font-cairo"}>
                {lang === "en" ? "عربي" : "EN"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Original ARDY 2-Column Light Editorial Layout */}
      <main className="relative z-10 flex-1 w-full max-w-[1140px] mx-auto px-5 sm:px-8 py-10 lg:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Form Side: Crisp White Sheet on Cream Canvas */}
          <div className="lg:col-span-6 flex justify-center lg:justify-start">
            <div className="w-full max-w-[440px] rounded-2xl bg-white border border-sage/80 px-7 sm:px-9 py-8 sm:py-9 shadow-[0_12px_36px_rgba(0,41,45,0.05)]">
              <AuthFormCard
                mode={mode}
                lang={lang}
                redirectTo={redirectTo}
                resetToken={resetToken}
              />
            </div>
          </div>

          {/* Editorial Artwork Side: Bespoke Generated ARDY Nile Farmland Visual */}
          <div className="hidden lg:block lg:col-span-6">
            <figure className="rounded-2xl bg-white border border-sage/75 p-3 shadow-[0_12px_36px_rgba(0,41,45,0.05)] space-y-3">
              <div className="relative w-full aspect-[4/4.3] rounded-xl overflow-hidden bg-sage/25">
                <Image
                  src="/ardy-auth-visual.jpg"
                  alt={
                    isAr
                      ? "رسم توضيحي هادئ للأراضي الزراعية في وادي النيل مع خطوط قياس رطوبة التربة"
                      : "Sunlit editorial illustration of Nile Valley irrigated farmland with quiet soil moisture contour lines"
                  }
                  fill
                  sizes="(min-width: 1024px) 480px, 100vw"
                  priority
                  className="object-cover"
                />
              </div>
              <figcaption className="px-2 pb-1 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-pine">
                    {isAr
                      ? "استشعار أعمق لتربتك، وقرارات ري أوضح"
                      : "Clearer root-zone moisture, calmer irrigation decisions"}
                  </p>
                  <p className="text-xs text-pine/65 leading-relaxed">
                    {isAr
                      ? "حقولك الخاصة، قراءات الأقمار الصناعية، ومساعد أرضي الزراعي في مساحة واحدة هادئة."
                      : "Your private fields, Copernicus satellite passes, and agronomy assistant in one calm workspace."}
                  </p>
                </div>
              </figcaption>
            </figure>
          </div>
        </div>
      </main>
    </div>
  );
}
