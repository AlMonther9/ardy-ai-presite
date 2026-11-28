"use client";

import { useEffect, useId, useRef } from "react";
import { X, Satellite, Database, Cpu, Radio, CheckCircle2, AlertCircle } from "lucide-react";
import type { SystemStatusResponse } from "@/types/telemetry";

interface SystemConfigDialogProps {
  open: boolean;
  onClose: () => void;
  status: SystemStatusResponse | null;
  lang: "en" | "ar";
}

export default function SystemConfigDialog({
  open,
  onClose,
  status,
  lang,
}: SystemConfigDialogProps) {
  const isAr = lang === "ar";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for light-dismiss when closedBy is not supported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      return () => {
        dialog.removeEventListener("close", handleClose);
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="ardy-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="rounded-3xl ardy-glass-floating text-cream overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-white/[0.11] flex items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] text-lime uppercase tracking-widest block">
              ARDY-AI // SYSTEM PIPELINE DIAGNOSTICS
            </span>
            <h1 id={titleId} className="text-xl font-bold text-cream mt-0.5 font-sans">
              {isAr ? "حالة التكامل السحابي ومحرك GEE" : "Live Pipeline, GEE & Team Integration"}
            </h1>
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close system diagnostics"
              className="p-2 rounded-xl border border-white/15 bg-white/[0.06] text-cream/80 hover:text-lime hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>

        <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto ardy-glass-scroll text-xs font-sans">
          {/* 1. Google Earth Engine */}
          <div className="rounded-2xl ardy-glass-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-sm text-cream">
                <Satellite className="w-4 h-4 text-lime" />
                <span>Google Earth Engine (Sentinel-1 &amp; 2)</span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[11px] font-bold ${
                  status?.gee.configured
                    ? "bg-lime/20 text-lime border border-lime/40"
                    : "bg-amber-400/15 text-amber-300 border border-amber-300/35"
                }`}
              >
                {status?.gee.configured ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> GEE LIVE
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3.5 h-3.5" /> GEE UNCONFIGURED
                  </>
                )}
              </span>
            </div>
            <p className="text-cream/75 leading-relaxed">
              {status?.gee.configured
                ? `Authenticated via ${status.gee.serviceAccountEmail ?? "GCP Service Account"}. Serving live COPERNICUS/S1_GRD, S2_SR_HARMONIZED & ECMWF/ERA5_LAND/DAILY_AGGR telemetry and 10m XYZ raster tiles.`
                : "Set GEE_SERVICE_ACCOUNT_KEY (or GEE_SERVICE_ACCOUNT_KEY_PATH) in .env.local to stream real Sentinel-1/2 and ERA5-Land telemetry. Zero-mock mode is active — synthetic fallback is disabled."}
            </p>
          </div>

          {/* 2. Lakebase Postgres (Neon) + PostGIS */}
          <div className="rounded-2xl ardy-glass-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-sm text-cream">
                <Database className="w-4 h-4 text-lime" />
                <span>Lakebase Postgres (Neon) + PostGIS</span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[11px] font-bold ${
                  status?.database.connected
                    ? "bg-lime/20 text-lime border border-lime/40"
                    : "bg-teal/25 text-sage border border-teal/40"
                }`}
              >
                {status?.database.connected
                  ? `NEON ${status.database.branch?.toUpperCase() ?? "LIVE"}`
                  : "LOCAL STORE FALLBACK"}
              </span>
            </div>
            <p className="text-cream/75 leading-relaxed">
              {status?.database.connected
                ? `Connected to Neon Lakebase Postgres${status.database.branch ? ` (branch: ${status.database.branch})` : ""}${status.database.pooled ? " via PgBouncer pooled endpoint" : ""}${status.database.postgisVersion ? ` • PostGIS ${status.database.postgisVersion}` : ""}. Drawn polygons are persisted with SRID 4326 spatial geometry alongside satellite snapshot caching.`
                : "Run `neon deploy` and `npm run db:push` to activate Neon Lakebase Postgres + PostGIS spatial persistence. Drawn fields are currently stored locally."}
            </p>
          </div>

          {/* 3. Pluggable AI/ML Adapter */}
          <div className="rounded-2xl ardy-glass-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-sm text-cream">
                <Cpu className="w-4 h-4 text-lime" />
                <span>AI/ML Soil Inversion Adapter (/api/inference/soil)</span>
              </div>
              <span className="px-2.5 py-1 rounded-full font-mono text-[11px] font-bold bg-lime/15 text-lime border border-lime/35">
                {status?.inference.mode === "ml_service"
                  ? "ML_SERVICE ACTIVE"
                  : "WCM BASELINE (PENDING ML)"}
              </span>
            </div>
            <p className="text-cream/75 leading-relaxed">
              Ready for Hasan, Hamed &amp; Mostafa: flip{" "}
              <code className="text-lime font-mono">MODEL_MODE=&quot;ml_service&quot;</code> and set{" "}
              <code className="text-lime font-mono">ML_SERVICE_URL</code> to route live GEE feature
              vectors directly to FastAPI with zero frontend changes.
            </p>
          </div>

          {/* 4. In-Situ IoT Webhook */}
          <div className="rounded-2xl ardy-glass-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-sm text-cream">
                <Radio className="w-4 h-4 text-lime" />
                <span>In-Situ IoT Webhook (POST /api/iot/ingest)</span>
              </div>
              <span className="px-2.5 py-1 rounded-full font-mono text-[11px] font-bold bg-teal/25 text-sage border border-teal/40">
                {status?.iot.webhookAuthEnabled ? "TLS + SECRET LOCKED" : "OPEN DEV WEBHOOK"}
              </span>
            </div>
            <p className="text-cream/75 leading-relaxed">
              Ready for Yousef&apos;s LoRaWAN/NB-IoT gateway &amp; Mohammed Samir&apos;s security
              layer: send JSON telemetry with{" "}
              <code className="text-lime font-mono">nodeCode</code>,{" "}
              <code className="text-lime font-mono">vsmIot</code>,{" "}
              <code className="text-lime font-mono">soilTempC</code>, and{" "}
              <code className="text-lime font-mono">ecSalinityDsM</code>.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-white/[0.11] bg-black/25 flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-cream/55">
            See <code className="text-lime">GEE_AND_DB_SETUP.md</code> for full setup steps
          </span>
          <form method="dialog">
            <button
              type="submit"
              autoFocus
              className="px-4 py-2 rounded-xl bg-lime text-pine font-bold text-xs uppercase tracking-wide hover:bg-cream transition-colors cursor-pointer"
            >
              {isAr ? "إغلاق" : "Done"}
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}

