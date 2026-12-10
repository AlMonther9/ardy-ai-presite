import { Suspense } from "react";
import type { Metadata } from "next";
import FieldTwinClient from "@/components/app/FieldTwinClient";
import { MapCanvasSkeleton } from "@/components/app/ArdySkeleton";

export const metadata: Metadata = {
  title: "Live Field Insights | أرضي ARDY",
  description:
    "Single-viewport Copernicus Sentinel-1 SAR & Sentinel-2 optical agronomy intelligence cockpit with live spatial telemetry.",
};

export default function FieldInsightsPage() {
  return (
    <Suspense
      fallback={
        <MapCanvasSkeleton
          className="min-h-screen w-full"
          label="Preparing ARDY Live Field Insights Cockpit..."
        />
      }
    >
      <FieldTwinClient />
    </Suspense>
  );
}

