"use client";

import Link from "next/link";
import { Compass } from "lucide-react";
import { restartArdyTour } from "@/lib/tour/steps";
import {
  SatelliteRadarBeamLineArt,
  WaterCloudModelLineArt,
  IoTProbeLineArt,
  ArdyTreeArchLineArt,
} from "./LineArt";

interface FooterProps {
  lang: "en" | "ar";
}

export default function Footer({ lang }: FooterProps) {
  const isAr = lang === "ar";

  return (
    <footer className="relative z-10 w-full border-t border-teal/15 bg-cream/70 backdrop-blur-xs font-sans">
      <div className="max-w-[1600px] mx-auto px-6 sm:px-12 lg:px-16 py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 text-xs sm:text-sm">
        {/* Col 1 */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <SatelliteRadarBeamLineArt className="w-5 h-5 text-teal" />
            <h4 className="font-bold text-teal font-sans uppercase tracking-wider text-xs">
              {isAr ? "التقنية الفضائية" : "Satellite & Radar Engine"}
            </h4>
          </div>
          <p className="text-pine/75 leading-relaxed text-xs">
            Sentinel-1 C-Band SAR (f₀ = 5.405 GHz)
            <br />
            Sentinel-2 L2A (SCL Cloud Mask + NDRE)
            <br />
            ECMWF ERA5-Land Soil Thermal (0–7 cm)
            <br />
            10m × 10m Spatial Resolution Matrix
          </p>
        </div>

        {/* Col 2 */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <WaterCloudModelLineArt className="w-5 h-5 text-teal" />
            <h4 className="font-bold text-teal font-sans uppercase tracking-wider text-xs">
              {isAr ? "القدرات التحليلية" : "Agronomy Diagnostics"}
            </h4>
          </div>
          <p className="text-pine/75 leading-relaxed text-xs">
            Volumetric Soil Moisture (mᵥ, 0–5 cm depth)
            <br />
            WCM Decoupling + Pluggable ML Adapter
            <br />
            NDVI, Red-Edge NDRE &amp; NDWI Water Stress
            <br />
            Live Field Console &amp; Insights Cockpit
          </p>
        </div>

        {/* Col 3 */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <ArdyTreeArchLineArt className="w-5 h-5 text-teal" />
            <h4 className="font-bold text-teal font-sans uppercase tracking-wider text-xs">
              {isAr ? "الجهة الأكاديمية" : "Academic Entity"}
            </h4>
          </div>
          <p className="text-pine/75 leading-relaxed text-xs">
            Al-Azhar University, Faculty of Engineering
            <br />
            Dept. of Electrical Communications & Electronics
            <br />
            Supervised by Prof. Dr. Mohamed NourElDin Sha&apos;ban
            <br />
            Graduation Project Class of 2026
          </p>
        </div>

        {/* Col 4 */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <IoTProbeLineArt className="w-5 h-5 text-teal" />
            <h4 className="font-bold text-teal font-sans uppercase tracking-wider text-xs">
              {isAr ? "المعايرة الميدانية" : "In-Situ Ground Truth"}
            </h4>
          </div>
          <p className="text-pine/75 leading-relaxed text-xs">
            Custom ECE Dielectric Soil PCB Nodes
            <br />
            FDR 70MHz 3-Tine Stainless Probes
            <br />
            LoRaWAN 868.1 MHz & Cellular Telemetry
            <br />
            Direct Orbital Radar Calibration
          </p>
        </div>
      </div>

      {/* Bottom Legal, Workspace Links & Credit */}
      <div className="max-w-[1600px] mx-auto px-6 sm:px-12 lg:px-16 pb-10 border-t border-teal/15 pt-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 text-xs text-pine/65">
        {/* Left: Brand & Coordinates */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-sans font-semibold text-teal whitespace-nowrap">
            {isAr
              ? "أرضي (ARDY) — الزراعة الدقيقة بالرادار"
              : "ARDY — Microwave Precision Agriculture"}
          </span>
          <span className="hidden sm:inline text-pine/25">•</span>
          <span className="font-mono text-[11px] text-pine/55 whitespace-nowrap">
            26.15° N, 32.72° E (Qena, Egypt)
          </span>
        </div>

        {/* Center: Live Workspace Routes */}
        <nav
          aria-label="Live application routes"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px]"
        >
          <Link
            href="/app"
            className="font-semibold text-teal hover:text-pine transition-colors whitespace-nowrap"
          >
            {isAr ? "لوحة الحقول" : "Field Console"}
          </Link>
          <Link
            href="/app/insights"
            className="font-semibold text-teal hover:text-pine transition-colors whitespace-nowrap"
          >
            {isAr ? "تحليلات الحقل" : "Insights Cockpit"}
          </Link>
          <Link
            href="/app/iot"
            className="font-semibold text-teal hover:text-pine transition-colors whitespace-nowrap"
          >
            {isAr ? "معايرة المجسات" : "IoT Calibration"}
          </Link>
          <button
            type="button"
            onClick={() => restartArdyTour("home-live-feed")}
            className="inline-flex items-center gap-1 font-semibold text-pine/75 hover:text-teal transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-teal" />
            <span>{isAr ? "جولة سريعة" : "Quick Tour"}</span>
          </button>
        </nav>

        {/* Right: Copyright & Studio Credit */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] lg:justify-end">
          <span className="whitespace-nowrap">
            © 2026 ARDY • Al-Azhar ECE
          </span>
          <span className="text-pine/25">|</span>
          <span className="whitespace-nowrap">
            {isAr ? "تصميم " : "Designed by "}
            <a
              href="https://almonther.studio/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-sans font-semibold text-pine hover:text-teal underline decoration-teal/40 underline-offset-4 transition-colors"
            >
              almonther.studio ↗
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
