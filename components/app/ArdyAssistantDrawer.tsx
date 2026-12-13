"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import {
  X,
  Send,
  Trash2,
  Database,
  Satellite,
  AlertTriangle,
  MessageSquare,
} from "lucide-react";
import type {
  ChatMessageRecord,
  ChatResponsePayload,
  FieldRecord,
  FieldTelemetryResponse,
  IotReadingRecord,
} from "@/types/telemetry";
import { useArdySession } from "@/components/auth/AuthSessionProvider";
import { ardyButtonClass } from "@/components/ui/ArdyUI";
import { ChatHistorySkeleton, ChatReplySkeleton } from "./ArdySkeleton";

interface ArdyAssistantDrawerProps {
  field: FieldRecord | null;
  telemetry: FieldTelemetryResponse | null;
  iotReadings?: IotReadingRecord[];
  lang: "en" | "ar";
  /** Optional Tailwind positioning classes for the floating trigger pill */
  triggerClassName?: string;
}

const SESSION_STORAGE_KEY = "ardy_chat_client_session_v1";
const WIDTH_STORAGE_KEY = "ardy_chat_drawer_width_v1";
const DEFAULT_DRAWER_WIDTH = 430;
const MIN_DRAWER_WIDTH = 340;
const MAX_DRAWER_WIDTH = 860;

function getOrCreateClientSession(): string {
  if (typeof window === "undefined") return "web";
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,40}$/.test(existing)) {
      return existing;
    }
    const created = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return "web";
  }
}

function clampDrawerWidth(px: number): number {
  const viewportCap =
    typeof window !== "undefined"
      ? Math.max(MIN_DRAWER_WIDTH, Math.floor(window.innerWidth * 0.94))
      : MAX_DRAWER_WIDTH;
  return Math.round(Math.max(MIN_DRAWER_WIDTH, Math.min(px, MAX_DRAWER_WIDTH, viewportCap)));
}

let cachedSupportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) return cachedSupportsDisplayTransition;
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = "none";
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return cachedSupportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
}

export default function ArdyAssistantDrawer({
  field,
  telemetry,
  iotReadings,
  lang,
  triggerClassName = "fixed bottom-5 right-5 z-30",
}: ArdyAssistantDrawerProps) {
  const isAr = lang === "ar";
  const dialogId = useId();
  const titleId = useId();
  const inputId = useId();
  const confirmTitleId = useId();
  const confirmDescId = useId();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { session, setGuestDemoChat, getSignInHref } = useArdySession();
  const isAuthenticated = session.isAuthenticated;
  const authUserId = session.user?.id ?? null;
  const guestQuota = session.guestDemoChat ?? { used: 0, limit: 3, remaining: 3 };
  const guestChatExhausted = !isAuthenticated && guestQuota.remaining <= 0;

  const [isOpen, setIsOpen] = useState(false);
  const [clientSession, setClientSession] = useState<string>("web");
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<
    "neon_postgres" | "local_fallback" | "ephemeral_demo" | null
  >(null);
  const [serviceConfigured, setServiceConfigured] = useState<boolean>(true);
  const [liveStatus, setLiveStatus] = useState<string>("");

  // Draggable drawer width state (persisted in localStorage)
  const [drawerWidth, setDrawerWidth] = useState<number>(DEFAULT_DRAWER_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const dragStartRef = useRef<{ startX: number; startWidth: number } | null>(null);

  // Fast word-by-word typewriter state for newly arrived assistant replies
  const [typingState, setTypingState] = useState<{
    messageId: string;
    tokens: string[];
    visibleCount: number;
  } | null>(null);

  useEffect(() => {
    setClientSession(getOrCreateClientSession());
    try {
      const savedWidth = Number(window.localStorage.getItem(WIDTH_STORAGE_KEY));
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_DRAWER_WIDTH) {
        setDrawerWidth(clampDrawerWidth(savedWidth));
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Keep drawer width clamped on viewport resize
  useEffect(() => {
    const onResize = () => setDrawerWidth((w) => clampDrawerWidth(w));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Signed-in users get a deterministic per-field conversation ID (isolated server-side by ownerId)
  // so chats sync cleanly across desktop and mobile devices. Guests stay strictly ephemeral.
  const conversationId = useMemo(() => {
    const fieldKey = (field?.id || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    if (isAuthenticated && authUserId) {
      return `ardy-field-${fieldKey}`.slice(0, 100);
    }
    return `demo-${clientSession}-${fieldKey}`.slice(0, 100);
  }, [isAuthenticated, authUserId, clientSession, field?.id]);

  // Word-by-word fast reveal timer
  useEffect(() => {
    if (!typingState) return;
    if (typingState.visibleCount >= typingState.tokens.length) {
      setTypingState(null);
      return;
    }

    const total = typingState.tokens.length;
    // Fast natural cadence: ~1.3s to ~2.2s even for longer answers
    const step = total > 85 ? 3 : total > 40 ? 2 : 1;
    const intervalMs = 26;

    const timer = window.setTimeout(() => {
      setTypingState((prev) =>
        prev
          ? {
              ...prev,
              visibleCount: Math.min(prev.tokens.length, prev.visibleCount + step),
            }
          : null
      );
    }, intervalMs);

    return () => window.clearTimeout(timer);
  }, [typingState]);

  // Load durable Neon Postgres history for signed-in users, or sync demo quota for guests
  const fetchHistory = useCallback(async (convId: string) => {
    setLoadingHistory(true);
    setErrorMsg(null);
    setTypingState(null);
    setLiveStatus(isAr ? "جاري تحميل المحادثة..." : "Loading conversation...");
    try {
      const res = await fetch(`/api/chat?conversationId=${encodeURIComponent(convId)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          messages?: ChatMessageRecord[];
          storage?: "neon_postgres" | "local_fallback" | "ephemeral_demo";
          configured?: boolean;
          guestDemoChat?: { used: number; limit: number; remaining: number };
        };
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        if (data.storage) setStorageMode(data.storage);
        if (typeof data.configured === "boolean") setServiceConfigured(data.configured);
        if (data.guestDemoChat) setGuestDemoChat(data.guestDemoChat);
      }
    } catch {
      // Keep UI functional even if history load fails transiently
    } finally {
      setLoadingHistory(false);
      setLiveStatus("");
    }
  }, [isAr, setGuestDemoChat]);

  useEffect(() => {
    if (isOpen && clientSession) {
      void fetchHistory(conversationId);
    }
  }, [isOpen, conversationId, authUserId, clientSession, fetchHistory]);

  // Smooth auto-scroll to newest message & during typewriter reveal
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({
        behavior: typingState ? "auto" : "smooth",
        block: "end",
      });
    }
  }, [messages, sending, isOpen, typingState?.visibleCount]);

  const openDrawer = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.removeAttribute("data-closing");
    if (!dialog.open) {
      dialog.showModal();
    }
    setIsOpen(true);
  }, []);

  const closeDrawer = useCallback(async () => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) {
      setIsOpen(false);
      return;
    }

    if (!supportsTopLayerExit()) {
      dialog.setAttribute("data-closing", "");
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 380)),
        ]);
      }
      if (!dialog.hasAttribute("data-closing")) return;
      dialog.removeAttribute("data-closing");
    }

    if (dialog.open) {
      dialog.close();
    }
    setIsOpen(false);
  }, []);

  // Intercept native Escape cancel on the main drawer so exit animation runs cleanly
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (e: Event) => {
      if (e.cancelable) {
        e.preventDefault();
        void closeDrawer();
      }
    };
    const onNativeClose = () => setIsOpen(false);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onNativeClose);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("close", onNativeClose);
    };
  }, [closeDrawer]);

  const executeClearConversation = useCallback(async () => {
    if (sending) return;
    setErrorMsg(null);
    setTypingState(null);
    setMessages([]);
    try {
      await fetch(`/api/chat?conversationId=${encodeURIComponent(conversationId)}`, {
        method: "DELETE",
      });
    } catch {
      // Ignore transient delete errors
    }
  }, [sending, conversationId]);

  // Native confirmation <dialog> close handler (modern-web-guidance: dialog)
  useEffect(() => {
    const confirmDialog = confirmDialogRef.current;
    if (!confirmDialog) return;
    const onClose = () => {
      const choice = confirmDialog.returnValue;
      confirmDialog.returnValue = "";
      if (choice === "confirm") {
        void executeClearConversation();
      }
    };
    confirmDialog.addEventListener("close", onClose);
    return () => confirmDialog.removeEventListener("close", onClose);
  }, [executeClearConversation]);

  const requestClearConfirmation = () => {
    if (sending || messages.length === 0) return;
    const confirmDialog = confirmDialogRef.current;
    if (confirmDialog && !confirmDialog.open) {
      confirmDialog.returnValue = "";
      confirmDialog.showModal();
    }
  };

  // Pointer-capture left-edge drag resizing
  const handleResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { startX: e.clientX, startWidth: drawerWidth };
    setIsResizing(true);
  };

  const handleResizePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    // Drawer is anchored to the right viewport edge: dragging left increases width
    const delta = dragStartRef.current.startX - e.clientX;
    setDrawerWidth(clampDrawerWidth(dragStartRef.current.startWidth + delta));
  };

  const handleResizePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const finalWidth = clampDrawerWidth(
      dragStartRef.current.startWidth + (dragStartRef.current.startX - e.clientX)
    );
    dragStartRef.current = null;
    setIsResizing(false);
    setDrawerWidth(finalWidth);
    try {
      window.localStorage.setItem(WIDTH_STORAGE_KEY, String(finalWidth));
    } catch {
      // Ignore storage access errors
    }
  };

  const handleResizeKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      const next = clampDrawerWidth(drawerWidth + 32);
      setDrawerWidth(next);
      try {
        window.localStorage.setItem(WIDTH_STORAGE_KEY, String(next));
      } catch {}
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = clampDrawerWidth(drawerWidth - 32);
      setDrawerWidth(next);
      try {
        window.localStorage.setItem(WIDTH_STORAGE_KEY, String(next));
      } catch {}
    } else if (e.key === "Home") {
      e.preventDefault();
      setDrawerWidth(DEFAULT_DRAWER_WIDTH);
    }
  };

  const sendQuestion = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || sending) return;

      setErrorMsg(null);
      setTypingState(null);
      setInput("");
      setSending(true);
      setLiveStatus(isAr ? "مساعد أرضي يحلل بيانات الحقل..." : "ARDY is reviewing field readings...");

      const optimisticId = `tmp-u-${Date.now()}`;
      const optimisticUser: ChatMessageRecord = {
        id: optimisticId,
        conversationId,
        fieldId: field?.id ?? null,
        role: "user",
        content: text,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);

      try {
        const fieldSummary = field
          ? {
              id: field.id,
              slug: field.slug,
              nameEn: field.nameEn,
              nameAr: field.nameAr,
              region: field.region,
              soilType: field.soilType,
              cropType: field.cropType,
              areaHectares: field.areaHectares,
              areaFeddans: field.areaFeddans,
              centroid: field.centroid,
              isPreset: field.isPreset,
            }
          : undefined;

        const cleanTelemetry = telemetry
          ? {
              metadata: telemetry.metadata,
              radar: telemetry.radar,
              optical: telemetry.optical,
              agronomy: telemetry.agronomy,
              timeSeries: telemetry.timeSeries,
            }
          : undefined;

        const ephemeralHistory = !isAuthenticated
          ? messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))
          : undefined;

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId,
            message: text,
            fieldId: field?.id,
            field: fieldSummary,
            telemetry: cleanTelemetry,
            iotReadings: iotReadings && iotReadings.length > 0 ? iotReadings : undefined,
            ephemeralHistory,
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as Partial<ChatResponsePayload> & {
          code?: string;
          error?: string;
          errorAr?: string;
        };

        if (payload.guestDemoChat) {
          setGuestDemoChat(payload.guestDemoChat);
        }

        if (!res.ok || !payload.answer) {
          setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
          setInput(text);
          setErrorMsg(
            isAr
              ? payload.errorAr || payload.error || "تعذّر الوصول للمساعد الذكي حالياً."
              : payload.error || "Unable to reach ARDY right now."
          );
          return;
        }

        if (payload.storage) setStorageMode(payload.storage);
        setServiceConfigured(true);

        const newMsgId = `cm-a-${Date.now()}`;
        const assistantMsg: ChatMessageRecord = {
          id: newMsgId,
          conversationId,
          fieldId: field?.id ?? null,
          role: "assistant",
          content: payload.answer,
          model: payload.model,
          createdAt: payload.createdAt || new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);

        // Trigger fast word-by-word reveal unless the user prefers reduced motion
        const prefersReducedMotion =
          typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (!prefersReducedMotion) {
          const tokens = payload.answer.match(/\S+\s*/g) ?? [payload.answer];
          if (tokens.length > 1) {
            setTypingState({
              messageId: newMsgId,
              tokens,
              visibleCount: Math.min(2, tokens.length),
            });
          }
        }
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setInput(text);
        setErrorMsg(
          isAr
            ? "فشل الاتصال بالخادم، تأكد من الاتصال بالإنترنت وحاول مرة أخرى."
            : "Network error while contacting ARDY. Please try again."
        );
      } finally {
        setSending(false);
        setLiveStatus("");
        textareaRef.current?.focus();
      }
    },
    [
      sending,
      conversationId,
      field,
      telemetry,
      iotReadings,
      isAr,
      isAuthenticated,
      messages,
      setGuestDemoChat,
    ]
  );

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  // IME-safe Enter-to-submit (modern-web-guidance: ime-safe-enter-submit)
  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      formRef.current?.requestSubmit();
    }
  };

  const quickPrompts = useMemo(() => {
    if (isAr) {
      return [
        "هل الأرض محتاجة ري النهاردة وبكام مليمتر؟",
        "إيه توقعات الرطوبة خلال الـ ٦ أيام الجاية؟",
        "اشرحلي حالة الزرع ونسبة الثقة ببساطة",
      ];
    }
    return [
      "Should I irrigate today and how much?",
      "What is the 6-day moisture outlook?",
      "Explain crop health & confidence simply",
    ];
  }, [isAr]);

  const contextSummaryChip = useMemo(() => {
    if (!field) {
      return isAr ? "وضع عام — اختر حقلاً لتحليله" : "General mode — select a field";
    }
    const name = isAr ? field.nameAr : field.nameEn;
    if (!telemetry) {
      return `${name} • ${isAr ? "بانتظار قراءة القمر" : "awaiting scan"}`;
    }
    const vsmPct = Math.round(telemetry.agronomy.vsm_m3m3 * 100);
    const mm = telemetry.agronomy.recommendedIrrigationMm;
    const conf = telemetry.agronomy.mlAnalytics?.confidencePct;
    if (isAr) {
      return `${name} • رطوبة ${vsmPct}٪${mm > 0 ? ` • ري ~${mm} مم` : ""}${conf ? ` • ثقة ${conf}٪` : ""}`;
    }
    return `${name} • ${vsmPct}% VSM${mm > 0 ? ` • ~${mm} mm` : ""}${conf ? ` • ${conf}% conf` : ""}`;
  }, [field, telemetry, isAr]);

  return (
    <>
      {/* Persistent status announcer outside skeleton containers (modern-web-guidance: skeleton) */}
      <p role="status" className="sr-only">
        {liveStatus}
      </p>

      {/* Floating Smoked-Glass Trigger Pill — clean, quiet ARDY brand tone */}
      <button
        type="button"
        onClick={openDrawer}
        aria-expanded={isOpen}
        aria-controls={dialogId}
        className={`${triggerClassName} inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl ardy-glass-pill border border-white/[0.16] hover:border-lime/55 text-cream hover:text-lime transition-colors cursor-pointer`}
      >
        <MessageSquare className="w-3.5 h-3.5 text-lime" />
        <span className="text-xs font-semibold">
          {isAr ? "اسأل أرضي" : "Ask ARDY"}
        </span>
      </button>

      {/* Top-Layer Native <dialog> Resizable Slide-Over Assistant Drawer */}
      <dialog
        ref={dialogRef}
        id={dialogId}
        dir={isAr ? "rtl" : "ltr"}
        aria-labelledby={titleId}
        onClick={(e) => {
          if (isResizing) return;
          if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
            void closeDrawer();
          }
        }}
        className="ardy-chat-drawer"
      >
        <div
          className={`w-full h-full flex ${isAr ? "justify-start" : "justify-end"} p-2.5 sm:p-3.5`}
        >
          <div
            ref={sheetRef}
            style={{ width: `min(${drawerWidth}px, 94vw)` }}
            className={`ardy-chat-sheet relative h-full rounded-[24px] ardy-glass-floating text-cream flex flex-col overflow-hidden border border-white/[0.16] ${
              isResizing ? "select-none !transition-none" : ""
            }`}
          >
            {/* Tactile Left-Edge Drag Resize Handle (mouse, touch, and keyboard) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={isAr ? "اسحب لتغيير عرض نافذة المحادثة" : "Drag to resize assistant drawer"}
              aria-valuemin={MIN_DRAWER_WIDTH}
              aria-valuemax={MAX_DRAWER_WIDTH}
              aria-valuenow={drawerWidth}
              tabIndex={0}
              title={
                isAr
                  ? "اسحب لتوسيع المحادثة (نقر مزدوج لإعادة الضبط)"
                  : "Drag to resize drawer (double-click to reset)"
              }
              onPointerDown={handleResizePointerDown}
              onPointerMove={handleResizePointerMove}
              onPointerUp={handleResizePointerEnd}
              onPointerCancel={handleResizePointerEnd}
              onDoubleClick={() => {
                setDrawerWidth(DEFAULT_DRAWER_WIDTH);
                try {
                  window.localStorage.setItem(WIDTH_STORAGE_KEY, String(DEFAULT_DRAWER_WIDTH));
                } catch {}
              }}
              onKeyDown={handleResizeKeyDown}
              className="hidden sm:flex group absolute top-0 bottom-0 left-0 w-3 z-30 cursor-ew-resize items-center justify-center touch-none focus:outline-none"
            >
              <span
                className={`w-1 rounded-full transition-all ${
                  isResizing
                    ? "h-16 bg-lime"
                    : "h-10 bg-white/15 group-hover:h-14 group-hover:bg-lime/80 group-focus-visible:bg-lime"
                }`}
              />
            </div>

            {/* Pinned Header */}
            <header className="shrink-0 px-4 py-3.5 border-b border-white/[0.11] flex items-center justify-between gap-2 bg-black/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/[0.14] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4 text-lime" />
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="text-sm font-bold text-cream">
                    {isAr ? "مساعد أرضي" : "ARDY Assistant"}
                  </h2>
                  <div className="flex items-center gap-1.5 text-[10.5px] text-cream/65 mt-0.5">
                    <Database className="w-3 h-3 text-lime/80 shrink-0" />
                    <span className="truncate">
                      {!isAuthenticated
                        ? isAr
                          ? `وضع تجريبي • متبقي ${guestQuota.remaining} من ${guestQuota.limit} أسئلة مجانية`
                          : `Demo mode • ${guestQuota.remaining}/${guestQuota.limit} free questions left`
                        : storageMode === "neon_postgres"
                        ? isAr
                          ? "محادثة خاصة • محفوظة بحسابك"
                          : "Private • Synced to your account"
                        : isAr
                        ? "شرح مباشر لبيانات القمر الصناعي"
                        : "Grounded in live satellite telemetry"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={requestClearConfirmation}
                    disabled={sending}
                    title={isAr ? "حذف المحادثة" : "Delete conversation"}
                    aria-label={isAr ? "حذف المحادثة" : "Delete conversation"}
                    className="p-2 rounded-xl text-cream/65 hover:text-red-300 hover:bg-red-500/10 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  autoFocus
                  onClick={() => void closeDrawer()}
                  aria-label={isAr ? "إغلاق المساعد" : "Close assistant drawer"}
                  className="p-2 rounded-xl text-cream/75 hover:text-cream hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Live Field Context Strip */}
            <div className="shrink-0 px-4 py-2 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0 text-cream/85">
                <Satellite className="w-3.5 h-3.5 text-lime shrink-0" />
                <span className="truncate font-medium">{contextSummaryChip}</span>
              </div>
              {iotReadings && iotReadings.length > 0 && (
                <span className="shrink-0 font-mono text-[10px] text-cream/70">
                  {iotReadings.length} {isAr ? "مجس" : "IoT"}
                </span>
              )}
            </div>

            {/* Scrollable Messages Area */}
            <div className="flex-1 min-h-0 overflow-y-auto ardy-glass-scroll px-4 py-4 space-y-3">
              {!serviceConfigured && (
                <div className="rounded-xl bg-white/[0.06] border border-white/[0.14] p-3.5 text-[11.5px] text-cream/85 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {isAr
                      ? "مساعد أرضي غير متاح مؤقتاً حالياً أثناء تجهيز خدمة الذكاء الاصطناعي السحابية. يمكنك الاستمرار في استكشاف قراءات القمر الصناعي وتوصيات الري على الخريطة."
                      : "ARDY Assistant is temporarily offline while our AI engine finishes cloud deployment. You can still inspect live satellite moisture readings and irrigation guidance across all fields."}
                  </p>
                </div>
              )}

              {loadingHistory ? (
                <ChatHistorySkeleton />
              ) : messages.length === 0 ? (
                <div className="space-y-4 pt-2">
                  <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-lime text-xs font-bold">
                      <MessageSquare className="w-4 h-4" />
                      <span>
                        {isAr
                          ? "أهلاً بك! أنا مساعد أرضي الزراعي"
                          : "Hi! I am ARDY Field Assistant"}
                      </span>
                    </div>
                    <p className="text-xs text-cream/80 leading-relaxed">
                      {isAr
                        ? "بقرأ نفس قراءات الرادار والغطاء النباتي وتوقعات الـ ٦ أيام اللي قدامك على الشاشة، وبجاوبك بالمصري البسيط بدون أرقام عشوائية."
                        : "I read the exact Sentinel-1 radar, optical canopy, and 6-day forecast currently on your screen — ask me in Arabic or English."}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-semibold text-cream/55 px-1">
                      {isAr ? "جرّب تسألني:" : "Quick questions:"}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {quickPrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sending || !serviceConfigured}
                          onClick={() => void sendQuestion(prompt)}
                          className="text-start px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-lime/15 border border-white/[0.11] hover:border-lime/45 text-xs text-cream/90 hover:text-cream transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const isTyping = !isUser && typingState?.messageId === msg.id;
                  const displayedContent = isTyping
                    ? typingState.tokens.slice(0, typingState.visibleCount).join("")
                    : msg.content;

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        dir="auto"
                        onClick={() => {
                          if (isTyping) setTypingState(null);
                        }}
                        title={
                          isTyping
                            ? isAr
                              ? "اضغط لإظهار الرد كاملاً فوراً"
                              : "Click to show full reply immediately"
                            : undefined
                        }
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-wrap break-words ${
                          isUser
                            ? "bg-lime text-pine font-medium rounded-ee-sm shadow-md"
                            : "bg-white/[0.08] border border-white/[0.12] text-cream rounded-es-sm"
                        } ${isTyping ? "cursor-pointer" : ""}`}
                      >
                        {displayedContent}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <ChatReplySkeleton
                  label={
                    isAr
                      ? "أرضي يراجع قراءات الحقل..."
                      : "Reviewing live field telemetry..."
                  }
                />
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-500/15 border border-red-400/35 px-3 py-2.5 text-[11.5px] text-red-100 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* IME-Safe Auto-Growing Composer (or Friendly Link to /auth/sign-in when Guest 3-Turn Limit Reached) */}
            {guestChatExhausted ? (
              <div className="shrink-0 p-3.5 border-t border-white/[0.11] bg-black/25 space-y-2.5">
                <p className="text-xs text-cream/85 leading-relaxed">
                  {isAr
                    ? "لقد استخدمت الأسئلة التجريبية الثلاثة المجانية. سجّل الدخول مجاناً لمواصلة المحادثة وحفظ سجل حقولك."
                    : "You've used all 3 free demo questions. Sign in free to continue chatting and keep private history per field."}
                </p>
                <Link
                  href={getSignInHref("sign-in")}
                  className={ardyButtonClass({
                    variant: "primary",
                    tone: "dark",
                    size: "md",
                    fullWidth: true,
                  })}
                >
                  {isAr ? "تسجيل الدخول للمتابعة" : "Sign in to continue"}
                </Link>
              </div>
            ) : (
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              className="shrink-0 p-3 border-t border-white/[0.11] bg-black/25"
            >
              <label htmlFor={inputId} className="sr-only">
                {isAr ? "اكتب سؤالك عن الحقل" : "Ask a question about this field"}
              </label>
              <div className="flex items-end gap-2 rounded-2xl bg-white/[0.07] border border-white/[0.14] focus-within:border-lime/65 px-3 py-2 transition-colors">
                <textarea
                  ref={textareaRef}
                  id={inputId}
                  dir="auto"
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  disabled={sending || !serviceConfigured}
                  maxLength={4000}
                  placeholder={
                    !serviceConfigured
                      ? isAr
                        ? "المساعد الذكي سيتاح قريباً..."
                        : "ARDY Assistant will be available shortly..."
                      : isAr
                      ? "اسأل عن الرطوبة، الري، أو حالة الزرع..."
                      : "Ask about moisture, irrigation, or crop status..."
                  }
                  className="ardy-chat-textarea bg-transparent text-xs text-cream placeholder:text-cream/45 focus:outline-none leading-relaxed disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={sending || !serviceConfigured || !input.trim()}
                  aria-label={isAr ? "إرسال السؤال" : "Send message"}
                  className="shrink-0 w-9 h-9 rounded-lg bg-lime hover:bg-cream disabled:opacity-40 disabled:cursor-not-allowed text-pine flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-cream/50 mt-1.5 px-1 flex items-center justify-between gap-2">
                <span>
                  {isAr
                    ? "تقديرات فضائية وذكاء اصطناعي قد تحتمل الخطأ — يُنصح بالتحقق الميداني قبل قرارات الري"
                    : "Satellite & AI estimates may vary — verify in-field before irrigating"}
                </span>
                <span className="font-mono hidden sm:inline shrink-0">Enter ↵</span>
              </p>
            </form>
            )}
          </div>
        </div>
      </dialog>

      {/* Native Modal Confirmation Dialog for Deleting Chat (modern-web-guidance: dialog) */}
      <dialog
        ref={confirmDialogRef}
        dir={isAr ? "rtl" : "ltr"}
        aria-labelledby={confirmTitleId}
        aria-describedby={confirmDescId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) => {
          const dialog = confirmDialogRef.current;
          if (!dialog || e.target !== dialog) return;
          const r = dialog.getBoundingClientRect();
          const outside =
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom;
          if (outside) dialog.close("cancel");
        }}
        className="ardy-confirm-dialog"
      >
        <div className="rounded-xl bg-white border border-sage p-5 space-y-4 text-pine shadow-xl">
          <div className="space-y-1.5">
            <h1 id={confirmTitleId} className="text-base font-semibold text-pine">
              {isAr ? "حذف هذه المحادثة؟" : "Delete this conversation?"}
            </h1>
            <p id={confirmDescId} className="text-xs text-pine/70 leading-relaxed">
              {isAr
                ? "سيتم مسح سجل رسائل هذا الحقل نهائياً ولا يمكن التراجع عن ذلك."
                : "This will permanently clear this field's chat history and cannot be undone."}
            </p>
          </div>

          <form method="dialog" className="flex items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              value="cancel"
              autoFocus
              className={ardyButtonClass({ variant: "secondary", tone: "light", size: "sm" })}
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              value="confirm"
              className={ardyButtonClass({ variant: "destructive", tone: "light", size: "sm" })}
            >
              {isAr ? "حذف" : "Delete"}
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
