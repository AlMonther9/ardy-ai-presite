"use client";

import { useCallback, useEffect, useId, useState } from "react";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import {
  Radio,
  BatteryCharging,
  Sliders,
  Terminal,
  Clock,
  RefreshCw,
  Cpu,
  Copy,
  Check,
} from "lucide-react";
import type {
  CalibrationSummary,
  IotNodeRecord,
  IotReadingRecord,
  SoilType,
} from "@/types/telemetry";
import AppShell from "./AppShell";

const GATEWAY_CURL_SNIPPET = `curl -X POST https://ardy-ai.vercel.app/api/iot/ingest \\
  -H "Content-Type: application/json" \\
  -H "X-ARDY-Webhook-Secret: $IOT_WEBHOOK_SECRET" \\
  -d '{"nodeCode":"ARDY-QNA-01","fieldId":"qena-sector-11","vsmIot":0.285,"soilTempC":24.6,"ecSalinityDsM":0.9,"batteryPct":96}'`;

export default function IotCalibrationClient() {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const isAr = lang === "ar";
  const tableCaptionId = useId();

  const [soilFilter, setSoilFilter] = useState<SoilType | "all">("all");
  const [nodes, setNodes] = useState<IotNodeRecord[]>([]);
  const [readings, setReadings] = useState<IotReadingRecord[]>([]);
  const [calibration, setCalibration] = useState<CalibrationSummary | null>(null);
  const [storageMode, setStorageMode] = useState<string>("postgres_postgis");
  const [loading, setLoading] = useState(true);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const fetchIotData = useCallback(async (soil: SoilType | "all") => {
    setLoading(true);
    try {
      const query = soil === "all" ? "" : `?soilType=${soil}`;
      const res = await fetch(`/api/iot/ingest${query}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        nodes: IotNodeRecord[];
        readings: IotReadingRecord[];
        calibration: CalibrationSummary;
        storage: string;
      };
      setNodes(data.nodes);
      setReadings(data.readings);
      setCalibration(data.calibration);
      setStorageMode(data.storage);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchIotData(soilFilter);
  }, [soilFilter, fetchIotData]);

  const handleCopyCurl = () => {
    void navigator.clipboard?.writeText(GATEWAY_CURL_SNIPPET).then(() => {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    });
  };

  const visibleReadings =
    soilFilter === "all" ? readings : readings.filter((r) => r.soilType === soilFilter);

  const scatterData = visibleReadings
    .filter((r): r is IotReadingRecord & { matchedRadarVsm: number } => r.matchedRadarVsm !== null)
    .map((r) => ({
      x: r.vsmIot,
      y: r.matchedRadarVsm,
      nodeCode: r.nodeCode,
      date: r.recordedAt.slice(0, 10),
    }));

  const hasCalibrationStats = Boolean(
    calibration &&
      calibration.calibratedRmse !== null &&
      calibration.baselineRmse !== null &&
      calibration.rSquared !== null &&
      calibration.optimizedC !== null &&
      calibration.optimizedD !== null
  );

  return (
    <AppShell
      lang={lang}
      onToggleLang={() => setLang((p) => (p === "en" ? "ar" : "en"))}
    >
      <div className="space-y-8">
        {/* Header & Soil Filter */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-teal/15">
          <div className="max-w-3xl">
            <span className="font-mono text-xs text-teal font-bold uppercase tracking-widest block">
              IN-SITU GROUND-TRUTH TELEMETRY &amp; WCM DRIFT CALIBRATION
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold text-pine font-sans mt-1">
              {isAr
                ? "مراقبة مجسات إنترنت الأشياء ومعايرة ثوابت C و D"
                : "IoT Ground-Truth Monitor & argmin(C, D) Calibration"}
            </h1>
            <p className="text-sm text-pine/75 mt-2 leading-relaxed">
              {isAr
                ? "يربط هذا المسار قراءات مجسات FDR (٧٠ ميجاهرتز) الحقيقية فور وصولها مع ممرات Sentinel-1 لحساب خطأ الجذر التربيعي (RMSE) وضبط ثوابت التربة المصرية بدون أي بيانات وهمية."
                : "Pairs real LoRaWAN/NB-IoT FDR soil probe packets with live Sentinel-1 passes in Neon Postgres to solve argmin(C, D) || mᵥ_radar(C,D) - mᵥ_IoT ||². Zero synthetic or pre-seeded demo readings are shown."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All Basins" },
                { id: "toshka_sand", label: "Toshka Sand" },
                { id: "qena_loam", label: "Qena Loam" },
                { id: "delta_clay", label: "Delta Clay" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSoilFilter(opt.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  soilFilter === opt.id
                    ? "bg-pine text-lime shadow-xs"
                    : "bg-white/80 border border-teal/20 text-pine/75 hover:bg-sage/30"
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void fetchIotData(soilFilter)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal/25 bg-white/80 text-pine text-xs font-semibold hover:bg-pine hover:text-cream transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh ingested packets from Neon Postgres"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{isAr ? "تحديث" : "Refresh"}</span>
            </button>
          </div>
        </div>

        {/* Honest Awaiting Hardware Notice when 0 real packets have arrived */}
        {!loading && nodes.length === 0 && readings.length === 0 && (
          <div className="rounded-2xl bg-[#002428] text-cream border border-amber-300/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300 block">
                  AWAITING HARDWARE DEPLOYMENT • ZERO MOCK DATA ACTIVE
                </span>
                <p className="text-xs sm:text-sm text-cream/85 leading-relaxed">
                  {isAr
                    ? "لم يتم استقبال أي حزم فعلية من مجسات التربة الميدانية بعد. فور اتصال بوابة LoRaWAN/NB-IoT بواجهة POST /api/iot/ingest ستظهر القراءات ومعايرة RMSE و C/D تلقائياً."
                    : "No physical in-situ soil probes have reported to Neon Postgres yet. Once Yousef's LoRaWAN/NB-IoT gateway streams real FDR probe packets to POST /api/iot/ingest, RMSE, R², and optimized WCM (C, D) coefficients will compute automatically."}
                </p>
              </div>
            </div>
            <span className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/35 font-mono text-[11px] font-bold text-amber-200">
              0 PROBES ONLINE
            </span>
          </div>
        )}

        {/* Calibration Summary Metrics Strip */}
        {calibration && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl bg-[#002428] text-cream border border-teal/30 p-5">
              <span className="font-mono text-[10px] text-cream/60 uppercase block">
                Calibrated RMSE
              </span>
              <div className="text-3xl font-bold font-mono text-lime mt-1">
                {calibration.calibratedRmse !== null ? calibration.calibratedRmse.toFixed(3) : "—"}
              </div>
              <span className="text-[11px] font-mono text-cream/65 block mt-1">
                {calibration.baselineRmse !== null
                  ? `m³/m³ (Base: ${calibration.baselineRmse.toFixed(3)})`
                  : "Needs ≥ 2 S1/IoT pairs"}
              </span>
            </div>

            <div className="rounded-2xl bg-[#002428] text-cream border border-teal/30 p-5">
              <span className="font-mono text-[10px] text-cream/60 uppercase block">
                R² Correlation
              </span>
              <div className="text-3xl font-bold font-mono text-cream mt-1">
                {calibration.rSquared !== null ? calibration.rSquared.toFixed(3) : "—"}
              </div>
              <span className="text-[11px] font-mono text-sage block mt-1">
                {calibration.totalPairs} matched S1/IoT pairs
              </span>
            </div>

            <div className="rounded-2xl bg-white/85 border border-teal/20 p-5">
              <span className="font-mono text-[10px] text-teal uppercase font-bold block">
                WCM C (Roughness)
              </span>
              <div className="text-3xl font-bold font-mono text-pine mt-1">
                {calibration.optimizedC !== null ? `${calibration.optimizedC} dB` : `${calibration.baselineC} dB`}
              </div>
              <span className="text-[11px] font-mono text-pine/65 block mt-1">
                {calibration.driftDeltaC !== null
                  ? `Calibrated ΔC: ${calibration.driftDeltaC >= 0 ? "+" : ""}${calibration.driftDeltaC} dB`
                  : "Literature baseline (Pending IoT)"}
              </span>
            </div>

            <div className="rounded-2xl bg-white/85 border border-teal/20 p-5">
              <span className="font-mono text-[10px] text-teal uppercase font-bold block">
                WCM D (Sensitivity)
              </span>
              <div className="text-3xl font-bold font-mono text-pine mt-1">
                {calibration.optimizedD !== null ? calibration.optimizedD : calibration.baselineD}
              </div>
              <span className="text-[11px] font-mono text-pine/65 block mt-1">
                {calibration.driftDeltaD !== null
                  ? `Calibrated ΔD: ${calibration.driftDeltaD >= 0 ? "+" : ""}${calibration.driftDeltaD} dB/(m³/m³)`
                  : "Literature baseline (Pending IoT)"}
              </span>
            </div>

            <div className="rounded-2xl bg-white/85 border border-teal/20 p-5 col-span-2 lg:col-span-1">
              <span className="font-mono text-[10px] text-teal uppercase font-bold block">
                Active Telemetry Storage
              </span>
              <div className="text-lg font-bold font-mono text-pine mt-2">
                {storageMode === "postgres_postgis" ? "Neon PostGIS" : "Local Store"}
              </div>
              <span className="text-[11px] font-mono text-pine/65 block mt-1">
                {nodes.length} physical probes registered
              </span>
            </div>
          </div>
        )}

        {/* Main Grid: Scatter Calibration Plot + Real Hardware Gateway Integration Spec */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Scatter Plot: m_v_radar vs m_v_IoT */}
          <div className="lg:col-span-7 rounded-[28px] bg-white/80 border border-teal/20 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-teal/15 pb-3">
              <div>
                <span className="font-mono text-[10px] text-teal font-bold uppercase tracking-widest block">
                  VALIDATION SCATTER • 1:1 REGRESSION LINE
                </span>
                <h2 className="text-lg font-bold text-pine font-sans">
                  Sentinel-1 Radar mᵥ vs. In-Situ FDR IoT mᵥ
                </h2>
              </div>
              <Sliders className="w-4 h-4 text-teal" />
            </div>

            {scatterData.length > 0 ? (
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 12, right: 20, bottom: 20, left: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,41,45,0.12)" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="IoT Probe mᵥ"
                      domain={[0.05, 0.5]}
                      unit=" m³/m³"
                      tick={{ fontSize: 11, fill: "#00292d", fontFamily: "monospace" }}
                      label={{
                        value: "In-Situ IoT Ground Truth mᵥ (m³/m³)",
                        position: "bottom",
                        offset: 4,
                        style: { fontSize: 11, fill: "#3c756f", fontFamily: "monospace" },
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Radar WCM mᵥ"
                      domain={[0.05, 0.5]}
                      unit=" m³/m³"
                      tick={{ fontSize: 11, fill: "#00292d", fontFamily: "monospace" }}
                      label={{
                        value: "Radar WCM mᵥ",
                        angle: -90,
                        position: "insideLeft",
                        style: { fontSize: 11, fill: "#00292d", fontFamily: "monospace" },
                      }}
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      contentStyle={{
                        backgroundColor: "#002428",
                        border: "1px solid rgba(195,219,95,0.45)",
                        borderRadius: "12px",
                        color: "#f9f4ee",
                        fontSize: "12px",
                        fontFamily: "monospace",
                      }}
                    />
                    <ReferenceLine
                      segment={[
                        { x: 0.05, y: 0.05 },
                        { x: 0.5, y: 0.5 },
                      ]}
                      stroke="#3c756f"
                      strokeDasharray="5 5"
                    />
                    <Scatter
                      name="Matched S1/IoT Pair"
                      data={scatterData}
                      fill="#00292d"
                      stroke="#c3db5f"
                      strokeWidth={2}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="w-full h-[320px] rounded-2xl border border-dashed border-teal/30 bg-cream/60 flex flex-col items-center justify-center text-center p-6 space-y-3">
                <Radio className="w-8 h-8 text-teal/65" />
                <div className="space-y-1 max-w-md">
                  <p className="text-sm font-bold text-pine font-sans">
                    {isAr
                      ? "لا توجد أزواج مطابقة بين الرادار والمجسات بعد"
                      : "Awaiting Matched Sentinel-1 / IoT Ground-Truth Pairs"}
                  </p>
                  <p className="text-xs text-pine/65 leading-relaxed">
                    {isAr
                      ? "بمجرد وصول قياسات فعلية من مجسات التربة الميدانية وربطها مع مرئية Sentinel-1 للحقل، سيتم رسم مخطط التشتت (1:1) وحساب معاملات C و D المعايرة هنا تلقائياً."
                      : "Once physical soil moisture packets arrive via POST /api/iot/ingest for a field with a cached Sentinel-1 pass, matched (mᵥ_IoT, mᵥ_radar) validation points and OLS drift calibration will plot here automatically."}
                  </p>
                </div>
                <span className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-teal/10 text-teal font-semibold">
                  STATUS: PENDING HARDWARE PACKETS ({calibration?.totalPairs ?? 0} / 2 MIN)
                </span>
              </div>
            )}
          </div>

          {/* Hardware Gateway Integration Endpoint Spec (No Mock Simulator) */}
          <div className="lg:col-span-5 rounded-[28px] bg-[#002428] text-cream border border-teal/35 p-6 shadow-xl space-y-5">
            <div className="border-b border-teal/25 pb-3 flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] text-lime uppercase tracking-widest block">
                  PRODUCTION INGESTION CONTRACT // POST /api/iot/ingest
                </span>
                <h2 className="text-lg font-bold text-cream font-sans mt-0.5">
                  {isAr ? "تكامل بوابة مجسات LoRaWAN / NB-IoT" : "Hardware Gateway Ingestion Spec"}
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold shrink-0 ${
                  nodes.length > 0
                    ? "bg-lime/20 text-lime border border-lime/40"
                    : "bg-amber-400/15 text-amber-200 border border-amber-300/35"
                }`}
              >
                {nodes.length > 0 ? "LIVE STREAM" : "PENDING HW"}
              </span>
            </div>

            <div className="space-y-3 text-xs text-cream/80 leading-relaxed">
              <p>
                {isAr
                  ? "نقطة الاستقبال جاهزة على الخادم لاستقبال حزم JSON من بوابة LoRaWAN أو MQTT ومطابقتها تلقائياً مع أحدث لقطة Sentinel-1 في قاعدة بيانات Neon PostGIS."
                  : "The production webhook is live and backed by Neon Postgres. Each incoming probe packet is automatically paired against the target field's latest real Sentinel-1 snapshot (never fabricated) and stored for OLS C/D calibration."}
              </p>

              <div className="rounded-xl bg-[#001a1d] border border-teal/30 p-3.5 font-mono text-[11px] space-y-1.5">
                <div className="text-lime font-bold flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Required JSON Fields</span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-cream/75 text-[10px]">
                  <span>• nodeCode (string)</span>
                  <span>• fieldId (Neon field ID)</span>
                  <span>• vsmIot (0.02–0.65 m³/m³)</span>
                  <span>• soilTempC (°C)</span>
                  <span>• ecSalinityDsM (dS/m)</span>
                  <span>• batteryPct (optional %)</span>
                </div>
              </div>
            </div>

            {/* Copyable Gateway cURL Reference */}
            <div className="rounded-2xl bg-[#001518] border border-teal/30 p-3.5 font-mono text-[10px] text-cream/75 overflow-x-auto space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-lime font-bold">
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Gateway Webhook cURL (LoRaWAN / MQTT Bridge)</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCurl}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal/25 hover:bg-teal/45 text-cream text-[10px] cursor-pointer"
                >
                  {copiedCurl ? (
                    <>
                      <Check className="w-3 h-3 text-lime" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="leading-relaxed whitespace-pre-wrap">{GATEWAY_CURL_SNIPPET}</pre>
            </div>

            {hasCalibrationStats && calibration?.lastCalibratedAt && (
              <div className="text-[11px] font-mono text-lime/90 border-t border-teal/20 pt-3">
                Last real OLS solve: {calibration.lastCalibratedAt.slice(0, 19).replace("T", " ")} UTC
              </div>
            )}
          </div>
        </div>

        {/* Deployed Hardware Nodes Strip */}
        {nodes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {nodes.map((node) => (
              <div
                key={node.id}
                className="rounded-2xl bg-white/80 border border-teal/20 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-teal flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5" />
                      {node.nodeCode}
                    </span>
                    <h3 className="font-bold text-sm text-pine mt-0.5">{node.name}</h3>
                    <span className="text-xs text-pine/65">{node.fieldNameEn}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-lime/30 text-pine font-mono text-[10px] font-bold uppercase">
                    {node.status}
                  </span>
                </div>

                <div className="pt-2 border-t border-teal/15 flex items-center justify-between font-mono text-[11px] text-pine/70">
                  <span>{node.linkProtocol}</span>
                  <span className="inline-flex items-center gap-1 text-teal font-bold">
                    <BatteryCharging className="w-3.5 h-3.5" />
                    {node.batteryPct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white/75 border border-dashed border-teal/25 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Radio className="w-5 h-5 text-teal/60 shrink-0" />
              <div>
                <h3 className="font-bold text-sm text-pine">
                  {isAr ? "عُقد الاستشعار المسجلة (0)" : "Registered Physical Probe Nodes (0)"}
                </h3>
                <p className="text-xs text-pine/65">
                  {isAr
                    ? "سيتم تسجيل كل عقدة مجس تلقائياً في قاعدة البيانات عند إرسال أول حزمة فعلية."
                    : "Hardware nodes auto-register in Neon Postgres upon their first authenticated gateway packet."}
                </p>
              </div>
            </div>
            <span className="font-mono text-[11px] text-teal font-semibold shrink-0">
              PENDING DEPLOYMENT
            </span>
          </div>
        )}

        {/* Responsive Accessible Readings & Residuals Table */}
        <div className="space-y-3">
          <h2 id={tableCaptionId} className="text-lg font-bold text-pine font-sans">
            {isAr
              ? "سجل القياسات الميدانية ومقارنتها مع Sentinel-1"
              : "Ground-Truth Probe Telemetry & Radar Residual Log"}
          </h2>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableCaptionId}
            className="ardy-table-wrapper border border-teal/20 bg-white/85 shadow-xs"
          >
            <table className="ardy-table text-left font-mono text-xs">
              <caption className="sr-only">
                In-situ IoT soil moisture readings paired with Sentinel-1 radar moisture estimates
              </caption>
              <thead className="bg-[#002428] text-cream">
                <tr>
                  <th scope="col" className="px-4 py-3 text-lime">
                    Node / Timestamp
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Field Basin
                  </th>
                  <th scope="col" className="px-4 py-3">
                    IoT mᵥ
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Radar mᵥ
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Residual Δ
                  </th>
                  <th scope="col" className="px-4 py-3">
                    ε&apos; / Temp / EC
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-teal/15">
                {visibleReadings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-pine/60 font-sans text-xs">
                      {isAr
                        ? "لا توجد قراءات ميدانية مُستقبلة بعد — بانتظار اتصال بوابة المجسات."
                        : "No physical in-situ probe readings ingested yet — awaiting hardware gateway packets."}
                    </td>
                  </tr>
                ) : (
                  visibleReadings.map((r) => (
                    <tr key={r.id} className="hover:bg-sage/15 text-pine">
                      <th scope="row" className="px-4 py-3 bg-cream/95 font-bold">
                        <span className="text-teal block">{r.nodeCode}</span>
                        <span className="text-[10px] text-pine/60 font-normal">
                          {r.recordedAt.slice(0, 16).replace("T", " ")} UTC
                        </span>
                      </th>
                      <td
                        className="px-4 py-3 font-sans font-medium"
                        style={{ ["--cell-label" as string]: '"Field Basin"' }}
                      >
                        {r.fieldNameEn}
                      </td>
                      <td
                        className="px-4 py-3 font-bold"
                        style={{ ["--cell-label" as string]: '"IoT mᵥ"' }}
                      >
                        {r.vsmIot.toFixed(3)} m³/m³
                      </td>
                      <td
                        className="px-4 py-3 text-teal font-bold"
                        style={{ ["--cell-label" as string]: '"Radar mᵥ"' }}
                      >
                        {r.matchedRadarVsm !== null
                          ? `${r.matchedRadarVsm.toFixed(3)} m³/m³`
                          : "Pending S1 match"}
                      </td>
                      <td
                        className={`px-4 py-3 font-bold ${
                          r.residualM3M3 === null
                            ? "text-pine/50"
                            : Math.abs(r.residualM3M3) > 0.025
                            ? "text-[#c95d3e]"
                            : "text-teal"
                        }`}
                        style={{ ["--cell-label" as string]: '"Residual"' }}
                      >
                        {r.residualM3M3 !== null
                          ? `${r.residualM3M3 >= 0 ? "+" : ""}${r.residualM3M3.toFixed(3)}`
                          : "—"}
                      </td>
                      <td
                        className="px-4 py-3 text-pine/75"
                        style={{ ["--cell-label" as string]: '"ε / Temp / EC"' }}
                      >
                        ε&apos;={r.permittivityReal} • {r.soilTempC}°C • {r.ecSalinityDsM} dS/m
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
