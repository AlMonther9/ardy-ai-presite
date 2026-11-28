import type { Metadata } from "next";
import IotCalibrationClient from "@/components/app/IotCalibrationClient";

export const metadata: Metadata = {
  title: "IoT Calibration Monitor | أرضي ARDY-AI",
  description:
    "In-situ FDR 70MHz LoRaWAN ground-truth monitoring and real-time Water Cloud Model C/D calibration.",
};

export default function IotCalibrationPage() {
  return <IotCalibrationClient />;
}

