import type { Metadata } from "next";
import FieldConsoleClient from "@/components/app/FieldConsoleClient";

export const metadata: Metadata = {
  title: "Field Console | أرضي ARDY-AI",
  description:
    "Interactive Sentinel-1 SAR & Sentinel-2 optical geospatial console powered by Google Earth Engine and Water Cloud Model soil moisture inversion.",
};

export default function AppConsolePage() {
  return <FieldConsoleClient />;
}

