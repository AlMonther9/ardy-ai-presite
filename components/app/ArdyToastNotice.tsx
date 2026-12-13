"use client";

import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import { X, ArrowRight, Lock } from "lucide-react";
import { ardyButtonClass } from "@/components/ui/ArdyUI";

interface ArdyToastNoticeProps {
  message: string | null;
  /** Incrementing key so repeated clicks on a gated button re-announce & give crisp feedback */
  noticeKey: number;
  actionHref?: string;
  actionLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  onDismiss: () => void;
  lang: "en" | "ar";
}

/**
 * Calm, unmistakable top-layer notification bar built on `popover="manual"`
 * with ARIA live-region / `ariaNotify()` announcement and warm alabaster styling
 * (modern-web-guidance: persistent-toast-notifications).
 */
export default function ArdyToastNotice({
  message,
  noticeKey,
  actionHref,
  actionLabel,
  secondaryHref,
  secondaryLabel,
  onDismiss,
  lang,
}: ArdyToastNoticeProps) {
  const isAr = lang === "ar";
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;

    if (message) {
      if (document.activeElement instanceof HTMLElement && !el.contains(document.activeElement)) {
        lastTriggerRef.current = document.activeElement;
      }
      if ("showPopover" in el) {
        try {
          if (!el.matches(":popover-open")) {
            el.showPopover();
          }
        } catch {
          // Graceful fallback when Popover API is unavailable
        }
      }

      // Announce via modern ariaNotify() when supported — must be invoked on `document` receiver
      const doc = document as Document & {
        ariaNotify?: (text: string, opts?: { priority?: string }) => void;
      };
      if (typeof doc.ariaNotify === "function") {
        const suffix = actionHref ? (isAr ? " — إجراءات متاحة." : " Actions available.") : "";
        try {
          doc.ariaNotify(`${message}${suffix}`, { priority: "high" });
        } catch {
          // Pre-mounted aria-live region below still announces cleanly
        }
      }
    } else if ("hidePopover" in el) {
      try {
        if (el.matches(":popover-open")) {
          el.hidePopover();
        }
      } catch {
        // Ignore if already hidden
      }
    }
  }, [message, noticeKey, actionHref, isAr]);

  const handleClose = () => {
    const el = popoverRef.current;
    const hadFocus = el ? el.contains(document.activeElement) : false;
    onDismiss();
    if (hadFocus && lastTriggerRef.current?.isConnected) {
      lastTriggerRef.current.focus();
    }
  };

  return (
    <div role="region" aria-label={isAr ? "الإشعارات" : "Notifications"}>
      {/* Persistent pre-mounted live region fallback for browsers without ariaNotify() */}
      <p className="sr-only">{isAr ? "تنبيهات النظام" : "System announcements"}</p>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {message ? `${message}${actionHref ? (isAr ? " — سجّل الدخول للمتابعة." : " — Sign in available.") : ""}` : ""}
      </div>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="manual"
        dir={isAr ? "rtl" : "ltr"}
        data-visible={message ? "true" : "false"}
        className="ardy-toast-popover"
      >
        {message && (
          <div
            key={noticeKey}
            className="ardy-toast-card w-full rounded-xl bg-white border border-sage border-s-4 border-s-pine text-pine px-4 py-3.5 shadow-[0_12px_32px_rgba(0,41,45,0.12)] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Lock className="w-4 h-4 text-pine shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs sm:text-[13px] font-medium text-pine leading-relaxed">
                {message}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {actionHref && actionLabel && (
                <Link
                  href={actionHref}
                  className={ardyButtonClass({ variant: "primary", tone: "light", size: "sm" })}
                >
                  <span>{actionLabel}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
                </Link>
              )}

              {secondaryHref && secondaryLabel && (
                <Link
                  href={secondaryHref}
                  className={ardyButtonClass({ variant: "ghost", tone: "light", size: "sm" })}
                >
                  {secondaryLabel}
                </Link>
              )}

              <button
                type="button"
                popoverTarget={popoverId}
                popoverTargetAction="hide"
                onClick={handleClose}
                aria-label={isAr ? "إغلاق الإشعار" : "Dismiss notification"}
                className="p-1.5 rounded-lg text-pine/60 hover:text-pine hover:bg-sage/25 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

