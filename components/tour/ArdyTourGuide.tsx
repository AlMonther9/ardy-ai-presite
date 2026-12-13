"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Compass, X } from "lucide-react";
import { ArdyButton } from "@/components/ui/ArdyUI";
import {
  BASICS_TOUR_STEPS,
  TOUR_RESTART_EVENT,
  getStepIndex,
  getTourStepById,
  readPersistedTourState,
  writePersistedTourState,
  type TourRouteScope,
  type TourStepId,
} from "@/lib/tour/steps";

interface ArdyTourGuideProps {
  route: TourRouteScope;
  lang: "en" | "ar";
}

function supportsNativePopover(el: HTMLElement): boolean {
  return (
    typeof HTMLElement !== "undefined" &&
    Object.hasOwn(HTMLElement.prototype, "popover") &&
    typeof el.showPopover === "function"
  );
}

export default function ArdyTourGuide({ route, lang }: ArdyTourGuideProps) {
  const isAr = lang === "ar";
  const router = useRouter();
  const titleId = useId();
  const descId = useId();

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const anchoredTargetRef = useRef<HTMLElement | null>(null);
  // Only shift programmatic focus when user explicitly initiates a step transition
  // (modern-web-guidance: persistent-app-tours — never hijack focus on page load).
  const userTriggeredStepRef = useRef(false);

  const [activeStepId, setActiveStepId] = useState<TourStepId | null>(null);
  const activeStep = activeStepId ? getTourStepById(activeStepId) ?? null : null;

  const hideOverlay = useCallback(() => {
    const el = popoverRef.current;
    if (!el) return;
    if (supportsNativePopover(el)) {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
      } catch {
        // Ignore if already hidden
      }
    }
    el.removeAttribute("data-fallback-open");
  }, []);

  const clearAnchor = useCallback(() => {
    const prev = anchoredTargetRef.current;
    if (prev) {
      prev.style.removeProperty("anchor-name");
      prev.removeAttribute("data-tour-active");
      anchoredTargetRef.current = null;
    }
  }, []);

  const dismissTour = useCallback(
    (status: "dismissed" | "completed" = "dismissed", restoreFocus = false) => {
      const targetToFocus = restoreFocus ? anchoredTargetRef.current : null;
      const lastId = activeStepId ?? (route === "console" ? "console-field-insights" : "home-live-feed");
      writePersistedTourState({ status, currentStepId: lastId });
      clearAnchor();
      hideOverlay();
      setActiveStepId(null);
      if (targetToFocus && typeof targetToFocus.focus === "function") {
        targetToFocus.focus();
      }
    },
    [activeStepId, clearAnchor, hideOverlay, route]
  );

  const advanceStep = useCallback(
    (fromDirectTargetClick = false) => {
      if (!activeStep) return;

      // Optional in-page smooth scroll (e.g., Step 1 -> #monitor Live Feed)
      if (!fromDirectTargetClick && activeStep.scrollToSelector) {
        const section = document.querySelector<HTMLElement>(activeStep.scrollToSelector);
        if (section) {
          const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          section.scrollIntoView({
            behavior: prefersReduced ? "auto" : "smooth",
            block: "start",
          });
        }
      }

      if (activeStep.nextStepId) {
        const nextStep = getTourStepById(activeStep.nextStepId);
        writePersistedTourState({
          status: "active",
          currentStepId: activeStep.nextStepId,
        });

        if (activeStep.navigateTo && !fromDirectTargetClick) {
          clearAnchor();
          hideOverlay();
          setActiveStepId(null);
          router.push(activeStep.navigateTo);
          return;
        }

        if (nextStep && nextStep.route === route) {
          userTriggeredStepRef.current = true;
          setActiveStepId(nextStep.id);
          return;
        }

        // Navigating to another route via direct click on the real target
        clearAnchor();
        hideOverlay();
        setActiveStepId(null);
        return;
      }

      // Final step completed
      writePersistedTourState({
        status: "completed",
        currentStepId: activeStep.id,
      });
      clearAnchor();
      hideOverlay();
      setActiveStepId(null);

      if (activeStep.navigateTo && !fromDirectTargetClick) {
        router.push(activeStep.navigateTo);
      }
    },
    [activeStep, clearAnchor, hideOverlay, route, router]
  );

  const goBackStep = useCallback(() => {
    if (!activeStep?.prevStepId) return;
    userTriggeredStepRef.current = true;
    writePersistedTourState({
      status: "active",
      currentStepId: activeStep.prevStepId,
    });
    setActiveStepId(activeStep.prevStepId);
  }, [activeStep]);

  // Initial check (gentle delay so page layout & hydration settle first, without hijacking focus)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readPersistedTourState();

      if (!saved) {
        const initialId: TourStepId =
          route === "console" ? "console-field-insights" : "home-live-feed";
        writePersistedTourState({ status: "active", currentStepId: initialId });
        userTriggeredStepRef.current = false;
        setActiveStepId(initialId);
        return;
      }

      if (saved.status !== "active") return;

      const savedStep = getTourStepById(saved.currentStepId);
      if (savedStep && savedStep.route === route) {
        userTriggeredStepRef.current = false;
        setActiveStepId(savedStep.id);
        return;
      }

      // If user clicked Launch Field Console directly from Step 2, seamlessly continue at Step 3
      if (route === "console" && saved.currentStepId === "home-launch-console") {
        writePersistedTourState({
          status: "active",
          currentStepId: "console-field-insights",
        });
        userTriggeredStepRef.current = false;
        setActiveStepId("console-field-insights");
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [route]);

  // Listen for explicit "Guide / Replay Tour" button events
  useEffect(() => {
    const onRestart = (e: Event) => {
      const requested = (e as CustomEvent<TourStepId | undefined>).detail;
      const targetId: TourStepId =
        requested && getTourStepById(requested)?.route === route
          ? requested
          : route === "console"
          ? "console-field-insights"
          : "home-live-feed";
      writePersistedTourState({ status: "active", currentStepId: targetId });
      userTriggeredStepRef.current = true;
      setActiveStepId(targetId);
    };

    window.addEventListener(TOUR_RESTART_EVENT, onRestart);
    return () => window.removeEventListener(TOUR_RESTART_EVENT, onRestart);
  }, [route]);

  // Tether manual popover to target anchor, highlight target, and listen for real target click / Esc
  useEffect(() => {
    const popoverEl = popoverRef.current;
    if (!popoverEl || !activeStep) {
      clearAnchor();
      hideOverlay();
      return;
    }

    const syncAnchor = () => {
      clearAnchor();
      const target = document.querySelector<HTMLElement>(
        `[data-tour-target="${activeStep.targetId}"]`
      );
      if (target) {
        const rect = target.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          target.style.setProperty("anchor-name", "--ardy-tour-target");
          target.setAttribute("data-tour-active", "true");
          anchoredTargetRef.current = target;
          popoverEl.setAttribute("data-anchored", "true");
          return target;
        }
      }
      popoverEl.setAttribute("data-anchored", "false");
      return null;
    };

    const activeTarget = syncAnchor();

    if (supportsNativePopover(popoverEl)) {
      try {
        if (!popoverEl.matches(":popover-open")) {
          popoverEl.showPopover();
        }
      } catch {
        popoverEl.setAttribute("data-fallback-open", "true");
      }
    } else {
      popoverEl.setAttribute("data-fallback-open", "true");
    }

    if (userTriggeredStepRef.current) {
      userTriggeredStepRef.current = false;
      window.requestAnimationFrame(() => {
        primaryBtnRef.current?.focus();
      });
    }

    const handleDirectTargetClick = () => {
      advanceStep(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissTour("dismissed", true);
      }
    };

    const handleResize = () => {
      syncAnchor();
    };

    activeTarget?.addEventListener("click", handleDirectTargetClick);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      activeTarget?.removeEventListener("click", handleDirectTargetClick);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      clearAnchor();
    };
  }, [activeStep, advanceStep, clearAnchor, dismissTour, hideOverlay]);

  const stepIndex = activeStep ? getStepIndex(activeStep.id) : 0;
  const totalSteps = BASICS_TOUR_STEPS.length;

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      dir={isAr ? "rtl" : "ltr"}
      {...({ popover: "manual" } as Record<string, string>)}
      className="ardy-tour-popover"
    >
      {activeStep && (
        <div className="rounded-xl bg-white text-pine border border-sage/85 border-t-4 border-t-pine shadow-lg p-4 sm:p-5 space-y-3.5">
          {/* Header & Step Label */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-4 h-4 text-teal shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-teal tracking-wide">
                {isAr ? activeStep.eyebrowAr : activeStep.eyebrowEn}
              </span>
            </div>
            <button
              type="button"
              onClick={() => dismissTour("dismissed", true)}
              aria-label={isAr ? "إغلاق الجولة التعريفية" : "Close guided tour"}
              className="p-1 -m-1 rounded-md text-pine/55 hover:text-pine hover:bg-sage/25 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Static Thin Step Progress Hairlines (Zero Pulsing/Slop) */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {BASICS_TOUR_STEPS.map((step, idx) => (
              <span
                key={step.id}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  idx <= stepIndex ? "bg-pine" : "bg-sage/60"
                }`}
              />
            ))}
          </div>

          {/* Self-Contained Context (Readable Independently for Screen Readers) */}
          <div className="space-y-1.5">
            <h2 id={titleId} className="text-sm sm:text-base font-bold text-pine leading-snug">
              {isAr ? activeStep.titleAr : activeStep.titleEn}
            </h2>
            <p id={descId} className="text-xs text-pine/80 leading-relaxed">
              {isAr ? activeStep.bodyAr : activeStep.bodyEn}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1">
              {activeStep.prevStepId ? (
                <ArdyButton variant="ghost" size="sm" onClick={goBackStep}>
                  {isAr ? "السابق" : "Back"}
                </ArdyButton>
              ) : (
                <ArdyButton
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    dismissTour(
                      stepIndex === totalSteps - 1 ? "completed" : "dismissed",
                      true
                    )
                  }
                >
                  {activeStep.secondaryCtaEn
                    ? isAr
                      ? activeStep.secondaryCtaAr
                      : activeStep.secondaryCtaEn
                    : isAr
                    ? "تخطي"
                    : "Skip"}
                </ArdyButton>
              )}
            </div>

            <ArdyButton
              ref={primaryBtnRef}
              variant="primary"
              size="sm"
              onClick={() => advanceStep(false)}
            >
              <span>{isAr ? activeStep.primaryCtaAr : activeStep.primaryCtaEn}</span>
              {isAr ? (
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </ArdyButton>
          </div>
        </div>
      )}
    </div>
  );
}

