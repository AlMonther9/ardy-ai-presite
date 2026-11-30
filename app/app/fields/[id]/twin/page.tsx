import { Suspense } from "react";
import type { Metadata } from "next";
import FieldTwinClient from "@/components/app/FieldTwinClient";

export const metadata: Metadata = {
  title: "Live Field Insights | أرضي ARDY",
  description:
    "Single-viewport Copernicus Sentinel-1 SAR & Sentinel-2 optical agronomy cockpit with live orbital rasters, crop stress index, and in-situ telemetry.",
};

export default function FieldTwinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#00181b] text-lime flex items-center justify-center font-mono text-xs">
          Loading ARDY Live Field Insights Cockpit...
        </div>
      }
    >
      <FieldTwinClient />
    </Suspense>
  );
}
