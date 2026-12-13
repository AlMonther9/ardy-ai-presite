export type TourTrackId = "basics";

export type TourRouteScope = "home" | "console";

export type TourStepId =
  | "home-live-feed"
  | "home-launch-console"
  | "console-field-insights";

export interface TourStepDefinition {
  id: TourStepId;
  track: TourTrackId;
  route: TourRouteScope;
  /** Matches `[data-tour-target="<targetId>"]` on the page */
  targetId: string;
  /** Optional anchor hash to scroll smoothly into view when advancing */
  scrollToSelector?: string;
  /** Optional Next.js route to navigate to when clicking the primary action */
  navigateTo?: string;
  /** Next step ID if advancing stays in the tour; null completes the tour */
  nextStepId: TourStepId | null;
  /** Previous step ID on the same route (if any) */
  prevStepId: TourStepId | null;
  eyebrowEn: string;
  eyebrowAr: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  primaryCtaEn: string;
  primaryCtaAr: string;
  secondaryCtaEn?: string;
  secondaryCtaAr?: string;
}

export const TOUR_STORAGE_KEY = "ardy_onboarding_tour_v1";
export const TOUR_RESTART_EVENT = "ardy:tour-restart";

export interface PersistedTourState {
  status: "active" | "completed" | "dismissed";
  currentStepId: TourStepId;
}

/**
 * Extensible Guided Tour Registry.
 * Phase 1 ("basics") introduces first-time visitors to the core 3-step journey:
 *   1. Live Feed on `/`
 *   2. Launch Field Console (`/` -> `/app`)
 *   3. Field Insights (`/app` -> `/app/insights`)
 *
 * Future phases can register per-section / per-element tracks without rewriting
 * the popover engine.
 */
export const BASICS_TOUR_STEPS: readonly TourStepDefinition[] = [
  {
    id: "home-live-feed",
    track: "basics",
    route: "home",
    targetId: "nav-live-feed",
    scrollToSelector: "#monitor",
    nextStepId: "home-launch-console",
    prevStepId: null,
    eyebrowEn: "Step 1 of 3 · Live Feed",
    eyebrowAr: "الخطوة ١ من ٣ · المرصد المباشر",
    titleEn: "Start with live satellite observations",
    titleAr: "ابدأ بالمرصد الفضائي المباشر",
    bodyEn:
      "Live Feed streams real Sentinel-1 radar and Sentinel-2 crop imagery for Egyptian pilot farms right on this page. Switch basins and moisture layers to preview how ARDY reads soil water.",
    bodyAr:
      "يعرض «المرصد الحي» قراءات حقيقية من أقمار Sentinel-1 و Sentinel-2 لحقول مصر التجريبية مباشرة هنا — بدّل بين الأحواض وطبقات الرطوبة لمعاينة كيفية عمل المنصة.",
    primaryCtaEn: "View Live Feed",
    primaryCtaAr: "شاهد المرصد الحي",
  },
  {
    id: "home-launch-console",
    track: "basics",
    route: "home",
    targetId: "nav-launch-console",
    navigateTo: "/app",
    nextStepId: "console-field-insights",
    prevStepId: "home-live-feed",
    eyebrowEn: "Step 2 of 3 · Field Console",
    eyebrowAr: "الخطوة ٢ من ٣ · لوحة الحقول",
    titleEn: "Open the full Field Console",
    titleAr: "افتح منصة الحقول الكاملة",
    bodyEn:
      "Click Launch Field Console anytime to inspect full 90-day moisture charts, radar pass logs, and interactive drawing tools for mapping your own farmland.",
    bodyAr:
      "اضغط على «تشغيل المنصة الحية» لاستعراض الرسوم البيانية وسجل تمريرات القمر الصناعي الكامل، أو لرسم حدود أرضك ومتابعتها.",
    primaryCtaEn: "Open Field Console",
    primaryCtaAr: "افتح لوحة الحقول",
  },
  {
    id: "console-field-insights",
    track: "basics",
    route: "console",
    targetId: "app-nav-insights",
    navigateTo: "/app/insights",
    nextStepId: null,
    prevStepId: null,
    eyebrowEn: "Step 3 of 3 · Field Insights",
    eyebrowAr: "الخطوة ٣ من ٣ · تحليلات الحقل",
    titleEn: "Switch to friendly Field Insights",
    titleAr: "انتقل إلى تحليلات الحقل المبسّطة",
    bodyEn:
      "Field Console gives you full engineering telemetry and map editing. Click Field Insights for a calm, plain-language summary of soil moisture, crop stress, irrigation timing, and the ARDY Assistant.",
    bodyAr:
      "توفر لوحة الحقول التفاصيل الفنية الكاملة وأدوات الرسم، بينما يمنحك تبويب «تحليلات الحقل» قراءة مبسّطة وواضحة لرطوبة التربة وموعد الري ومساعد أرضي الذكي.",
    primaryCtaEn: "Open Field Insights",
    primaryCtaAr: "افتح تحليلات الحقل",
    secondaryCtaEn: "Stay in Console",
    secondaryCtaAr: "البقاء هنا",
  },
] as const;

export function getTourStepById(id: TourStepId): TourStepDefinition | undefined {
  return BASICS_TOUR_STEPS.find((s) => s.id === id);
}

export function getStepIndex(id: TourStepId): number {
  return Math.max(
    0,
    BASICS_TOUR_STEPS.findIndex((s) => s.id === id)
  );
}

export function readPersistedTourState(): PersistedTourState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTourState>;
    if (
      (parsed.status === "active" ||
        parsed.status === "completed" ||
        parsed.status === "dismissed") &&
      typeof parsed.currentStepId === "string" &&
      getTourStepById(parsed.currentStepId as TourStepId)
    ) {
      return {
        status: parsed.status,
        currentStepId: parsed.currentStepId as TourStepId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writePersistedTourState(state: PersistedTourState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function restartArdyTour(startStepId: TourStepId = "home-live-feed"): void {
  if (typeof window === "undefined") return;
  writePersistedTourState({ status: "active", currentStepId: startStepId });
  window.dispatchEvent(
    new CustomEvent<TourStepId>(TOUR_RESTART_EVENT, { detail: startStepId })
  );
}

