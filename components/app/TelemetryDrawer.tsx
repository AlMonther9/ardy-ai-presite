"use client";

import { useId } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { Droplets, Sprout, Waves, Activity, Calendar, Cpu } from "lucide-react";
import type { FieldRecord, FieldTelemetryResponse, TimeSeriesPoint } from "@/types/telemetry";
import { RootSystemLineArt } from "../LineArt";

interface TelemetryDrawerProps {
  field: FieldRecord;
  telemetry: FieldTelemetryResponse;
  selectedPassDate: string | null;
  onSelectPassDate: (date: string | null) => void;
  lang: "en" | "ar";
}

export default function TelemetryDrawer({
  field,
  telemetry,
  selectedPassDate,
  onSelectPassDate,
  lang,
}: TelemetryDrawerProps) {
  const isAr = lang === "ar";
  const tableCaptionId = useId();

  const inspectedPass: TimeSeriesPoint | null = selectedPassDate
    ? telemetry.timeSeries.find((p) => p.date === selectedPassDate) ?? null
    : null;

  const displayedVsm = inspectedPass ? inspectedPass.vsm : telemetry.agronomy.vsm_m3m3;
  const displayedNdvi = inspectedPass ? inspectedPass.ndvi : telemetry.optical.ndvi;
  const displayedNdwi = inspectedPass ? inspectedPass.ndwi : telemetry.optical.ndwi;
  const displayedVv = inspectedPass ? inspectedPass.sigma0_vv : telemetry.radar.sigma0_vv_db;
  const displayedVh = inspectedPass ? inspectedPass.sigma0_vh : telemetry.radar.sigma0_vh_db;

  return (
    <div className="space-y-10 mt-8">
      {/* 1. Data Source & Physics Vector Ribbon */}
      <div className="rounded-[24px] bg-[#002428] text-cream border border-teal/30 p-5 sm:p-7 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-teal/25 pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[11px] font-bold uppercase ${
                telemetry.metadata.source === "gee_live"
                  ? "bg-lime text-pine"
                  : "bg-amber-400/20 text-amber-200 border border-amber-300/40"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              {telemetry.metadata.source === "gee_live"
                ? "COPERNICUS S1/S2 LIVE"
                : "FEED OFFLINE"}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal/25 border border-teal/40 font-mono text-[11px] text-lime font-semibold">
              <Cpu className="w-3.5 h-3.5" />
              {telemetry.metadata.modelSource === "ml_service"
                ? "ML Service Active"
                : "WCM Baseline (Pending ML)"}
            </span>
            {telemetry.metadata.cached && (
              <span className="px-2.5 py-1 rounded-full bg-white/10 font-mono text-[10px] text-cream/75">
                CACHED SNAPSHOT
              </span>
            )}
          </div>

          <div className="font-mono text-xs text-cream/75 flex flex-wrap items-center gap-4">
            <span>
              S1 Pass: <strong className="text-lime">{inspectedPass?.date ?? telemetry.metadata.s1PassDate}</strong>
            </span>
            <span>
              S2 Optical: <strong className="text-cream">{telemetry.metadata.s2PassDate}</strong> ({telemetry.optical.cloudCoverPct}% cloud)
            </span>
            {telemetry.metadata.era5Date && (
              <span>
                ERA5-Land: <strong className="text-cream">{telemetry.metadata.era5Date}</strong>
              </span>
            )}
            <span>
              Orbit: <strong className="text-cream">#{telemetry.metadata.orbitNumber}</strong>
            </span>
          </div>
        </div>

        {/* Electromagnetic & WCM Inversion Readout Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 font-mono text-xs">
          <div className="rounded-xl bg-[#001a1d] border border-teal/25 p-3">
            <span className="text-[10px] text-cream/55 uppercase block">σ⁰_VV Total</span>
            <strong className="text-base text-lime">{displayedVv} dB</strong>
          </div>
          <div className="rounded-xl bg-[#001a1d] border border-teal/25 p-3">
            <span className="text-[10px] text-cream/55 uppercase block">σ⁰_VH Cross</span>
            <strong className="text-base text-cream">{displayedVh} dB</strong>
          </div>
          <div className="rounded-xl bg-[#001a1d] border border-teal/25 p-3">
            <span className="text-[10px] text-cream/55 uppercase block">WCM σ⁰_soil</span>
            <strong className="text-base text-sage">{telemetry.radar.sigma0_soil_db} dB</strong>
          </div>
          <div className="rounded-xl bg-[#001a1d] border border-teal/25 p-3">
            <span className="text-[10px] text-cream/55 uppercase block">Canopy τ² / LAI</span>
            <strong className="text-base text-cream">
              {telemetry.radar.tauSquared} / {telemetry.optical.laiEstimated}
            </strong>
          </div>
          <div className="rounded-xl bg-[#001a1d] border border-teal/25 p-3">
            <span className="text-[10px] text-cream/55 uppercase block">Bulk ε* / R₀</span>
            <strong className="text-base text-lime">
              {telemetry.radar.permittivityReal} / {telemetry.radar.fresnelR0}
            </strong>
          </div>
          <div className="rounded-xl bg-[#001a1d] border border-teal/25 p-3">
            <span className="text-[10px] text-cream/55 uppercase block">Skin Depth δ / θᵢ</span>
            <strong className="text-base text-cream">
              {telemetry.radar.skinDepthCm} cm / {telemetry.radar.incidenceAngleDeg}°
            </strong>
          </div>
        </div>

        {telemetry.metadata.fallbackReason && (
          <p className="text-[11px] font-mono text-amber-200/80 border-t border-teal/20 pt-3">
            ℹ {telemetry.metadata.fallbackReason}
          </p>
        )}
      </div>

      {/* 2. Fluid Unboxed 3-Column Agronomy Telemetry Ribbon (ARDY Signature Pattern) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 pt-4 border-t border-teal/15">
        {/* 01 // Volumetric Soil Moisture */}
        <div className="space-y-4">
          <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider flex items-center gap-2">
            <Droplets className="w-4 h-4 text-teal" />
            01 // VOLUMETRIC MOISTURE (mᵥ)
          </span>
          <div className="text-5xl font-bold font-mono text-pine tracking-tight">
            {displayedVsm.toFixed(3)}{" "}
            <span className="text-base font-sans font-normal text-teal">m³/m³</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono text-pine/75">
              <span>Crop Stress Index</span>
              <strong
                className={
                  telemetry.agronomy.cropStressIndex > 55 ? "text-[#c95d3e]" : "text-teal"
                }
              >
                {telemetry.agronomy.cropStressIndex} / 100
              </strong>
            </div>
            <div className="w-full h-2 rounded-full bg-sage/40 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  telemetry.agronomy.cropStressIndex > 55 ? "bg-[#c95d3e]" : "bg-teal"
                }`}
                style={{ width: `${telemetry.agronomy.cropStressIndex}%` }}
              />
            </div>
          </div>
          <div className="pt-3 border-t border-teal/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-pine/75">
            <span>
              PWP: <strong>{telemetry.agronomy.pwpThreshold}</strong>
            </span>
            <span>
              Tension: <strong>{telemetry.agronomy.soilTensionKpa} kPa</strong>
            </span>
            <span>
              ERA5 Temp:{" "}
              <strong>
                {telemetry.agronomy.soilTempC !== null
                  ? `${telemetry.agronomy.soilTempC} °C`
                  : "N/A"}
              </strong>
            </span>
          </div>
          {telemetry.agronomy.mlAnalytics && (
            <div className="rounded-xl bg-pine/5 border border-teal/20 p-3 space-y-2 text-[11px] font-mono text-pine">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-teal uppercase">
                  {isAr ? "توقعات ML (٦ أيام)" : "ML 6-Day Forecast"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-pine text-lime font-bold text-[10px]">
                  {isAr
                    ? telemetry.agronomy.mlAnalytics.irrigationUrgencyAr
                    : telemetry.agronomy.mlAnalytics.irrigationUrgencyEn}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-pine/80">
                <span>
                  +6d: <strong>{telemetry.agronomy.mlAnalytics.forecast6dVsm.toFixed(3)}</strong> (
                  {telemetry.agronomy.mlAnalytics.forecast6dDelta >= 0 ? "+" : ""}
                  {telemetry.agronomy.mlAnalytics.forecast6dDelta.toFixed(3)})
                </span>
                <span>
                  P10–P90:{" "}
                  <strong>
                    {telemetry.agronomy.mlAnalytics.vsmP10.toFixed(2)}–
                    {telemetry.agronomy.mlAnalytics.vsmP90.toFixed(2)}
                  </strong>
                </span>
                <span>
                  Conf: <strong>{telemetry.agronomy.mlAnalytics.confidencePct}%</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 02 // Canopy Fusion (NDVI & NDWI) */}
        <div className="space-y-4">
          <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider flex items-center gap-2">
            <Sprout className="w-4 h-4 text-teal" />
            02 // CANOPY FUSION (NDVI &amp; NDWI)
          </span>
          <div className="flex items-baseline gap-4 flex-wrap">
            <div className="text-5xl font-bold font-mono text-pine tracking-tight">
              {displayedNdvi.toFixed(2)}
            </div>
            <span className="text-xs font-mono text-teal font-semibold uppercase">
              NDVI •{" "}
              {telemetry.agronomy.cropClassificationSource === "pending_ml"
                ? isAr
                  ? "تصنيف المحصول: بانتظار ML"
                  : "Crop ID: Pending ML"
                : telemetry.agronomy.predictedCrop}
            </span>
          </div>
          <p className="text-sm text-pine/75 leading-relaxed">
            {isAr
              ? `دمج Sentinel-2 مع نموذج سحابة الماء لعزل تشتت الأوراق (LAI = ${telemetry.optical.laiEstimated}) لتربة ${field.soilType}.`
              : `Sentinel-2 B8/B4 optical vigor fused with WCM attenuation (LAI = ${telemetry.optical.laiEstimated}, C = ${telemetry.metadata.wcmCoefficients.C} dB, D = ${telemetry.metadata.wcmCoefficients.D}).`}
          </p>
          <div className="pt-3 border-t border-teal/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-pine/75">
            <span>
              NDWI: <strong>{displayedNdwi.toFixed(2)}</strong>
              {telemetry.optical.ndre !== null && (
                <>
                  {" "}• NDRE: <strong>{telemetry.optical.ndre.toFixed(2)}</strong>
                </>
              )}
            </span>
            <span className="text-teal font-semibold">
              {telemetry.optical.landCover
                ? `SCL: ${telemetry.optical.landCover.vegetationPct}% Veg • ${telemetry.optical.landCover.bareSoilPct}% Bare`
                : "10m / 20m Grid"}
            </span>
          </div>
        </div>

        {/* 03 // Precision Replenishment Action */}
        <div className="space-y-4">
          <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider flex items-center gap-2">
            <Waves className="w-4 h-4 text-teal" />
            03 // REPLENISHMENT ACTION
          </span>
          <div className="flex items-center gap-4">
            <RootSystemLineArt className="w-11 h-11 text-teal shrink-0" />
            <div>
              <div className="text-3xl font-bold font-mono text-pine">
                {telemetry.agronomy.recommendedIrrigationMm > 0
                  ? `${telemetry.agronomy.recommendedIrrigationMm} mm`
                  : isAr
                  ? "تأجيل الري"
                  : "Hold Irrigation"}
              </div>
              <span className="text-xs font-mono text-teal">
                {telemetry.agronomy.recommendedIrrigationMm > 0
                  ? `≈ ${(telemetry.agronomy.recommendedIrrigationMm * 10 * telemetry.metadata.areaHectares).toFixed(0)} m³ total parcel volume`
                  : `Reserve +${Math.max(0, (telemetry.agronomy.vsm_m3m3 - telemetry.agronomy.pwpThreshold) * 250).toFixed(1)} mm above PWP`}
              </span>
            </div>
          </div>
          <p className="text-sm text-pine/80 leading-relaxed">
            {isAr ? telemetry.agronomy.advisoryAr : telemetry.agronomy.advisoryEn}
          </p>
        </div>
      </div>

      {/* 3. Multi-Temporal 90-Day Sentinel-1 / Sentinel-2 Chart */}
      <div className="rounded-[28px] bg-white/75 border border-teal/20 p-5 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-teal/15 pb-4">
          <div>
            <span className="font-mono text-[11px] text-teal font-bold uppercase tracking-widest block">
              MULTI-TEMPORAL COPERNICUS TIME-SERIES
            </span>
            <h3 className="text-xl font-bold text-pine font-sans mt-0.5">
              {isAr
                ? "تطور الرطوبة الحجمية (mᵥ) والغطاء النباتي (NDVI) والتشتت الراداري (σ⁰)"
                : "90-Day Soil Moisture (mᵥ), Canopy Vigor (NDVI) & SAR σ⁰_VV Trajectory"}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 text-pine">
              <span className="w-3 h-3 rounded-xs bg-teal inline-block" /> VSM mᵥ (m³/m³)
            </span>
            <span className="inline-flex items-center gap-1.5 text-pine">
              <span className="w-3 h-0.5 bg-[#7da822] inline-block" /> S2 NDVI
            </span>
            <span className="inline-flex items-center gap-1.5 text-pine">
              <span className="w-3 h-0.5 bg-[#00292d] border-b border-dashed inline-block" /> σ⁰_VV (dB)
            </span>
            {selectedPassDate && (
              <button
                type="button"
                onClick={() => onSelectPassDate(null)}
                className="px-2.5 py-1 rounded-lg bg-pine text-lime font-bold cursor-pointer"
              >
                Reset to Latest ({telemetry.metadata.s1PassDate})
              </button>
            )}
          </div>
        </div>

        <div className="w-full h-[300px] sm:h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={telemetry.timeSeries}
              margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
            >
              <defs>
                <linearGradient id="ardyVsmFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3c756f" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#3c756f" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0, 41, 45, 0.12)" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#00292d", fontFamily: "monospace" }}
                tickMargin={8}
              />
              <YAxis
                yAxisId="left"
                domain={[0, 0.9]}
                tick={{ fontSize: 11, fill: "#3c756f", fontFamily: "monospace" }}
                label={{
                  value: "mᵥ / NDVI",
                  angle: -90,
                  position: "insideLeft",
                  style: { fontSize: 11, fill: "#3c756f", fontFamily: "monospace" },
                }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[-22, -4]}
                tick={{ fontSize: 11, fill: "#00292d", fontFamily: "monospace" }}
                label={{
                  value: "σ⁰_VV (dB)",
                  angle: 90,
                  position: "insideRight",
                  style: { fontSize: 11, fill: "#00292d", fontFamily: "monospace" },
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#002428",
                  border: "1px solid rgba(195, 219, 95, 0.45)",
                  borderRadius: "14px",
                  color: "#f9f4ee",
                  fontSize: "12px",
                  fontFamily: "monospace",
                }}
                labelStyle={{ color: "#c3db5f", fontWeight: 700, marginBottom: "4px" }}
              />
              <ReferenceLine
                yAxisId="left"
                y={telemetry.agronomy.pwpThreshold}
                stroke="#c95d3e"
                strokeDasharray="4 4"
                label={{
                  value: `PWP ${telemetry.agronomy.pwpThreshold}`,
                  position: "insideTopRight",
                  fill: "#c95d3e",
                  fontSize: 10,
                  fontFamily: "monospace",
                }}
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="vsm"
                name="VSM mᵥ (m³/m³)"
                stroke="#3c756f"
                strokeWidth={2.5}
                fill="url(#ardyVsmFill)"
                activeDot={{ r: 5, fill: "#c3db5f", stroke: "#00292d", strokeWidth: 2 }}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="ndvi"
                name="S2 NDVI"
                stroke="#7da822"
                strokeWidth={2.2}
                dot={{ r: 3, fill: "#c3db5f", stroke: "#00292d" }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="sigma0_vv"
                name="SAR σ⁰_VV (dB)"
                stroke="#00292d"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={{ r: 3, fill: "#00292d" }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Accessible Responsive Sentinel Pass History Table (modern-web-guidance: responsive-table) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-teal" />
            <h3 id={tableCaptionId} className="text-base font-bold text-pine font-sans">
              {isAr
                ? "سجل ممرات Sentinel-1/2 (انقر على أي تاريخ لمعاينة بياناته)"
                : "Sentinel-1 & Sentinel-2 Pass Log (Click any pass to inspect)"}
            </h3>
          </div>
          <span className="font-mono text-xs text-pine/60">
            {telemetry.timeSeries.length} passes
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableCaptionId}
          className="ardy-table-wrapper border border-teal/20 bg-white/80 shadow-xs"
        >
          <table className="ardy-table text-left font-mono text-xs">
            <caption className="sr-only">
              Multi-temporal Sentinel-1 SAR and Sentinel-2 optical measurements for {field.nameEn}
            </caption>
            <thead className="bg-[#002428] text-cream">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold text-lime">
                  Pass Date
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  σ⁰_VV (dB)
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  σ⁰_VH (dB)
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  S2 NDVI
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  S2 NDWI
                </th>
                <th scope="col" className="px-4 py-3 font-semibold text-lime">
                  VSM mᵥ (m³/m³)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-teal/15">
              {[...telemetry.timeSeries].reverse().map((row) => {
                const isSelected =
                  selectedPassDate === row.date ||
                  (!selectedPassDate && row.date === telemetry.metadata.s1PassDate);
                return (
                  <tr
                    key={row.date}
                    onClick={() => onSelectPassDate(row.date)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-lime/20 text-pine font-bold"
                        : "hover:bg-sage/20 text-pine/85"
                    }`}
                  >
                    <th
                      scope="row"
                      className={`px-4 py-3 font-bold ${
                        isSelected ? "bg-[#e7f0c2] text-pine" : "bg-cream/95 text-pine"
                      }`}
                    >
                      {row.date}
                    </th>
                    <td
                      className="px-4 py-3"
                      style={{ ["--cell-label" as string]: '"σ⁰_VV (dB)"' }}
                    >
                      {row.sigma0_vv} dB
                    </td>
                    <td
                      className="px-4 py-3"
                      style={{ ["--cell-label" as string]: '"σ⁰_VH (dB)"' }}
                    >
                      {row.sigma0_vh} dB
                    </td>
                    <td
                      className="px-4 py-3"
                      style={{ ["--cell-label" as string]: '"S2 NDVI"' }}
                    >
                      {row.ndvi}
                    </td>
                    <td
                      className="px-4 py-3"
                      style={{ ["--cell-label" as string]: '"S2 NDWI"' }}
                    >
                      {row.ndwi}
                    </td>
                    <td
                      className="px-4 py-3 font-bold text-teal"
                      style={{ ["--cell-label" as string]: '"VSM mᵥ"' }}
                    >
                      {row.vsm.toFixed(3)} m³/m³
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

