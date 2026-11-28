import { Suspense } from "react";
import type { Metadata } from "next";
import FieldTwinClient from "@/components/app/FieldTwinClient";

export const metadata: Metadata = {
  title: "Live Field Insights | أرضي ARDY-AI",
  description:
    "Single-viewport Sentinel-1 SAR & Sentinel-2 optical intelligence cockpit powered by Google Earth Engine and Neon PostGIS.",
};

export default function FieldInsightsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#00181b] text-lime flex items-center justify-center font-mono text-xs">
          Loading ARDY-AI Live Field Insights Cockpit...
        </div>
      }
    >
      <FieldTwinClient />
    </Suspense>
  );
}

