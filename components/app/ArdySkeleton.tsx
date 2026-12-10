"use client";

/**
 * ARDY Graceful Skeleton Loading Design System
 * Surface-aware oklab shimmer placeholders replacing bare circular spinners across
 * Field Insights, Field Console, IoT Calibration, and the ARDY Assistant drawer.
 */

interface SkeletonBarProps {
  className?: string;
}

export function SkeletonBar({ className = "h-3 w-full" }: SkeletonBarProps) {
  return <div aria-hidden="true" className={`ardy-skel-bar ${className}`} />;
}

/** Smoked-glass alternating message bubble skeleton while Neon Postgres chat history loads */
export function ChatHistorySkeleton() {
  return (
    <div
      className="ardy-skeleton-dark space-y-3.5 py-2"
      aria-busy="true"
      aria-hidden="true"
    >
      <div className="flex justify-end">
        <div className="w-[64%] rounded-2xl rounded-ee-sm bg-white/[0.06] border border-white/[0.08] p-3 space-y-2">
          <SkeletonBar className="h-3 w-[92%] rounded-md" />
          <SkeletonBar className="h-3 w-[56%] rounded-md" />
        </div>
      </div>

      <div className="flex justify-start">
        <div className="w-[82%] rounded-2xl rounded-es-sm bg-white/[0.05] border border-white/[0.09] p-3.5 space-y-2">
          <SkeletonBar className="h-3 w-[96%] rounded-md" />
          <SkeletonBar className="h-3 w-[88%] rounded-md" />
          <SkeletonBar className="h-3 w-[64%] rounded-md" />
        </div>
      </div>

      <div className="flex justify-end">
        <div className="w-[52%] rounded-2xl rounded-ee-sm bg-white/[0.06] border border-white/[0.08] p-3">
          <SkeletonBar className="h-3 w-[84%] rounded-md" />
        </div>
      </div>
    </div>
  );
}

/** Graceful assistant thinking bubble skeleton while ARDY AI generates a reply */
export function ChatReplySkeleton({ label }: { label: string }) {
  return (
    <div className="flex justify-start ardy-skeleton-dark" aria-busy="true">
      <div className="w-[82%] max-w-[330px] rounded-2xl rounded-es-sm bg-white/[0.06] border border-white/[0.11] px-3.5 py-3 space-y-2.5">
        <span className="text-[10.5px] text-lime/85 font-medium block">
          {label}
        </span>
        <div className="space-y-2" aria-hidden="true">
          <SkeletonBar className="h-2.5 w-[96%] rounded-full" />
          <SkeletonBar className="h-2.5 w-[84%] rounded-full" />
          <SkeletonBar className="h-2.5 w-[58%] rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** Field Inspector left smoked-glass panel skeleton (matches exact stress + 2x2 grid + outlook layout) */
export function FieldInspectorSkeleton({ label }: { label: string }) {
  return (
    <div className="ardy-skeleton-dark p-4 space-y-3.5" aria-busy="true">
      <div className="space-y-2" aria-hidden="true">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBar className="h-3 w-28 rounded-md" />
          <SkeletonBar className="h-3 w-24 rounded-md" />
        </div>
        <SkeletonBar className="h-2 w-full rounded-full" />
        <SkeletonBar className="h-2.5 w-[92%] rounded-md" />
        <SkeletonBar className="h-2.5 w-[74%] rounded-md" />
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/[0.10]" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-2.5 space-y-2"
          >
            <SkeletonBar className="h-2.5 w-16 rounded-md" />
            <SkeletonBar className="h-4 w-12 rounded-md" />
            <SkeletonBar className="h-2.5 w-20 rounded-md" />
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3 space-y-2" aria-hidden="true">
        <SkeletonBar className="h-3 w-40 rounded-md" />
        <SkeletonBar className="h-2.5 w-48 rounded-md" />
      </div>

      <p className="text-[11px] text-cream/60 text-center pt-0.5">{label}</p>
    </div>
  );
}

/** Field list skeleton usable in both light (/app) and smoked-glass dark (/app/insights) surfaces */
export function FieldListSkeleton({
  tone = "light",
  count = 4,
}: {
  tone?: "light" | "dark";
  count?: number;
}) {
  const isDark = tone === "dark";
  return (
    <div
      className={`${isDark ? "ardy-skeleton-dark" : "ardy-skeleton-light"} space-y-2`}
      aria-busy="true"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`rounded-2xl p-3 border space-y-2 ${
            isDark
              ? "bg-white/[0.04] border-white/[0.08]"
              : "bg-cream/65 border-teal/15"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <SkeletonBar className="h-3.5 w-36 rounded-md" />
            <SkeletonBar className="h-3 w-14 rounded-md" />
          </div>
          <SkeletonBar className="h-2.5 w-44 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/** Telemetry HUD + chart skeleton for /app Field Console while GEE analyzes a polygon */
export function TelemetryPanelSkeleton({ label }: { label: string }) {
  return (
    <div
      className="ardy-skeleton-light rounded-[24px] bg-white/75 border border-teal/15 p-5 space-y-4"
      aria-busy="true"
    >
      <div className="flex items-center justify-between gap-3" aria-hidden="true">
        <div className="space-y-1.5">
          <SkeletonBar className="h-4 w-44 rounded-md" />
          <SkeletonBar className="h-2.5 w-60 rounded-md" />
        </div>
        <SkeletonBar className="h-6 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl bg-cream/80 border border-teal/15 p-3.5 space-y-2">
            <SkeletonBar className="h-2.5 w-16 rounded-md" />
            <SkeletonBar className="h-6 w-20 rounded-md" />
            <SkeletonBar className="h-2.5 w-24 rounded-md" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-cream/60 border border-teal/10 p-4 space-y-2" aria-hidden="true">
        <SkeletonBar className="h-3 w-36 rounded-md" />
        <SkeletonBar className="h-28 w-full rounded-xl" />
      </div>
      <p className="text-xs font-mono text-pine/60 text-center">{label}</p>
    </div>
  );
}

/** IoT calibration metrics skeleton while Postgres probe data loads */
export function IotDashboardSkeleton() {
  return (
    <div className="ardy-skeleton-light space-y-4" aria-busy="true" aria-hidden="true">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-2xl bg-white/80 border border-teal/15 p-5 space-y-2.5">
            <SkeletonBar className="h-2.5 w-20 rounded-md" />
            <SkeletonBar className="h-7 w-24 rounded-md" />
            <SkeletonBar className="h-2.5 w-28 rounded-md" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white/80 border border-teal/15 p-5 space-y-3">
        <SkeletonBar className="h-4 w-48 rounded-md" />
        <SkeletonBar className="h-32 w-full rounded-xl" />
      </div>
    </div>
  );
}

/** Full-bleed dark map canvas skeleton while MapLibre GL boots */
export function MapCanvasSkeleton({
  className = "w-full h-full",
  label = "Preparing Copernicus satellite canvas...",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={`ardy-skeleton-dark ${className} bg-[#081416] flex flex-col items-center justify-center p-6 gap-4`}
      aria-busy="true"
    >
      <div className="w-full max-w-sm rounded-2xl ardy-glass-card p-5 space-y-3" aria-hidden="true">
        <div className="flex items-center justify-between">
          <SkeletonBar className="h-3 w-32 rounded-md" />
          <SkeletonBar className="h-3 w-16 rounded-full" />
        </div>
        <SkeletonBar className="h-28 w-full rounded-xl" />
        <div className="grid grid-cols-3 gap-2">
          <SkeletonBar className="h-6 rounded-lg" />
          <SkeletonBar className="h-6 rounded-lg" />
          <SkeletonBar className="h-6 rounded-lg" />
        </div>
      </div>
      <span className="font-mono text-[11px] text-cream/65">{label}</span>
    </div>
  );
}

