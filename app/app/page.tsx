import type { Metadata } from "next";
import FieldConsoleClient from "@/components/app/FieldConsoleClient";

export const metadata: Metadata = {
  title: "Field Console | أرضي ARDY",
  description:
    "Interactive Copernicus Sentinel-1 SAR & Sentinel-2 optical geospatial console with Water Cloud Model soil moisture inversion.",
};

export default function AppConsolePage() {
  return <FieldConsoleClient />;
}

