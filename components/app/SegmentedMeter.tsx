"use client";

interface SegmentedGradientBarProps {
  /** Normalized position 0..1 along the bar */
  valueNorm: number;
  segments?: number;
  leftLabel?: string;
  rightLabel?: string;
}

/**
 * 32-segment LED-style precision gauge matching aerospace/agritech HUD aesthetics.
 * Transitions smoothly across ARDY-AI's teal -> lime -> amber -> coral spectrum.
 */
export function SegmentedGradientBar({
  valueNorm,
  segments = 32,
  leftLabel,
  rightLabel,
}: SegmentedGradientBarProps) {
  const clamped = Math.max(0, Math.min(1, valueNorm));
  const activeIdx = Math.min(segments - 1, Math.round(clamped * (segments - 1)));

  const getSegmentColor = (ratio: number) => {
    if (ratio < 0.28) return "#2ea085";
    if (ratio < 0.56) return "#c3db5f";
    if (ratio < 0.8) return "#e2b254";
    return "#d95f3b";
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-[3px] h-5" role="img" aria-label={`Gauge at ${Math.round(clamped * 100)}%`}>
        {Array.from({ length: segments }).map((_, i) => {
          const ratio = i / (segments - 1);
          const isPointer = i === activeIdx;
          const isLit = i <= activeIdx;
          return (
            <span
              key={i}
              className="flex-1 rounded-[2px] transition-all duration-300"
              style={{
                height: isPointer ? "20px" : "13px",
                backgroundColor: getSegmentColor(ratio),
                opacity: isPointer ? 1 : isLit ? 0.88 : 0.22,
                boxShadow: isPointer ? "0 0 8px rgba(195,219,95,0.8)" : undefined,
              }}
            />
          );
        })}
      </div>
      {(leftLabel || rightLabel) && (
        <div className="flex items-center justify-between text-[10px] font-mono text-cream/55">
          <span>{leftLabel}</span>
          <span>{rightLabel}</span>
        </div>
      )}
    </div>
  );
}

interface SegmentedShareBarProps {
  /** 0..1 fraction of total */
  ratio: number;
  color: string;
  segments?: number;
}

export function SegmentedShareBar({
  ratio,
  color,
  segments = 28,
}: SegmentedShareBarProps) {
  const litCount = Math.max(1, Math.round(Math.max(0, Math.min(1, ratio)) * segments));

  return (
    <div className="flex items-center gap-[3px] h-3.5" aria-hidden="true">
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className="flex-1 h-full rounded-[2px] transition-all duration-300"
          style={{
            backgroundColor: i < litCount ? color : "rgba(255, 255, 255, 0.12)",
          }}
        />
      ))}
    </div>
  );
}

