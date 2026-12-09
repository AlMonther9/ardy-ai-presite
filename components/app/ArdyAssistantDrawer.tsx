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
} from "react";
import {
  Sparkles,
  X,
  Send,
  Trash2,
  Loader2,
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

interface ArdyAssistantDrawerProps {
  field: FieldRecord | null;
  telemetry: FieldTelemetryResponse | null;
  iotReadings?: IotReadingRecord[];
  lang: "en" | "ar";
  /** Optional Tailwind positioning classes for the floating trigger pill */
  triggerClassName?: string;
}

const SESSION_STORAGE_KEY = "ardy_chat_client_session_v1";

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

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [clientSession, setClientSession] = useState<string>("web");
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<"neon_postgres" | "local_fallback" | null>(null);
  const [serviceConfigured, setServiceConfigured] = useState<boolean>(true);

  useEffect(() => {
    setClientSession(getOrCreateClientSession());
  }, []);

  const conversationId = useMemo(() => {
    const fieldKey = (field?.id || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    return `ardy-${clientSession}-${fieldKey}`.slice(0, 100);
  }, [clientSession, field?.id]);

  // Load durable Neon Postgres history whenever drawer opens or active field changes
  const fetchHistory = useCallback(async (convId: string) => {
    setLoadingHistory(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/chat?conversationId=${encodeURIComponent(convId)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          messages?: ChatMessageRecord[];
          storage?: "neon_postgres" | "local_fallback";
          configured?: boolean;
        };
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        if (data.storage) setStorageMode(data.storage);
        if (typeof data.configured === "boolean") setServiceConfigured(data.configured);
      }
    } catch {
      // Keep UI functional even if history load fails transiently
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && clientSession) {
      void fetchHistory(conversationId);
    }
  }, [isOpen, conversationId, clientSession, fetchHistory]);

  // Smooth auto-scroll to newest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, sending, isOpen]);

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

  // Intercept native Escape cancel so exit animation runs cleanly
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

  const sendQuestion = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || sending) return;

      setErrorMsg(null);
      setInput("");
      setSending(true);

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
        // Send exact telemetry currently shown on screen (no extra GEE re-query)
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
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as Partial<ChatResponsePayload> & {
          error?: string;
          errorAr?: string;
        };

        if (!res.ok || !payload.answer) {
          setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
          setInput(text);
          setErrorMsg(
            isAr
              ? payload.errorAr || payload.error || "تعذّر الوصول للمساعد الذكي حالياً."
              : payload.error || "Unable to reach ARDY AI right now."
          );
          return;
        }

        if (payload.storage) setStorageMode(payload.storage);
        setServiceConfigured(true);

        const assistantMsg: ChatMessageRecord = {
          id: `cm-a-${Date.now()}`,
          conversationId,
          fieldId: field?.id ?? null,
          role: "assistant",
          content: payload.answer,
          model: payload.model,
          createdAt: payload.createdAt || new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setInput(text);
        setErrorMsg(
          isAr
            ? "فشل الاتصال بالخادم، تأكد من الاتصال بالإنترنت وحاول مرة أخرى."
            : "Network error while contacting ARDY AI. Please try again."
        );
      } finally {
        setSending(false);
        textareaRef.current?.focus();
      }
    },
    [sending, conversationId, field, telemetry, iotReadings, isAr]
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

  const handleClear = async () => {
    if (sending) return;
    setErrorMsg(null);
    setMessages([]);
    try {
      await fetch(`/api/chat?conversationId=${encodeURIComponent(conversationId)}`, {
        method: "DELETE",
      });
    } catch {
      // Ignore transient delete errors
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
      {/* Floating Smoked-Glass Trigger Pill */}
      <button
        type="button"
        onClick={openDrawer}
        aria-expanded={isOpen}
        aria-controls={dialogId}
        className={`${triggerClassName} group inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full ardy-glass-floating border border-lime/40 hover:border-lime text-cream shadow-2xl transition-all hover:-translate-y-0.5 cursor-pointer`}
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-lime opacity-65" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-lime" />
        </span>
        <Sparkles className="w-4 h-4 text-lime group-hover:scale-110 transition-transform" />
        <span className="text-xs font-bold tracking-wide">
          {isAr ? "اسأل أرضي AI" : "Ask ARDY AI"}
        </span>
      </button>

      {/* Top-Layer Native <dialog> Slide-Over Assistant Drawer */}
      <dialog
        ref={dialogRef}
        id={dialogId}
        dir={isAr ? "rtl" : "ltr"}
        aria-labelledby={titleId}
        onClick={(e) => {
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
            className="ardy-chat-sheet w-full max-w-[430px] h-full rounded-[24px] ardy-glass-floating text-cream flex flex-col overflow-hidden border border-white/[0.16]"
          >
            {/* Pinned Header */}
            <header className="shrink-0 px-4 py-3.5 border-b border-white/[0.11] flex items-center justify-between gap-2 bg-black/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-lime/15 border border-lime/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-lime" />
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="text-sm font-bold text-cream flex items-center gap-1.5">
                    <span>{isAr ? "مساعد أرضي الذكي" : "ARDY AI Assistant"}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-lime/15 border border-lime/35 text-lime font-mono text-[9.5px] font-bold">
                      LIVE
                    </span>
                  </h2>
                  <div className="flex items-center gap-1.5 text-[10.5px] text-cream/65 mt-0.5">
                    <Database className="w-3 h-3 text-lime/80 shrink-0" />
                    <span className="truncate">
                      {storageMode === "neon_postgres"
                        ? isAr
                          ? "محادثة محفوظة في Neon DB"
                          : "History synced to Neon Postgres"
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
                    onClick={handleClear}
                    disabled={sending}
                    title={isAr ? "محادثة جديدة" : "Clear conversation"}
                    aria-label={isAr ? "مسح المحادثة" : "Clear conversation"}
                    className="p-2 rounded-xl text-cream/65 hover:text-cream hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer"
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
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-200 font-mono text-[9.5px] font-bold">
                  {iotReadings.length} IoT
                </span>
              )}
            </div>

            {/* Scrollable Messages Area */}
            <div className="flex-1 min-h-0 overflow-y-auto ardy-glass-scroll px-4 py-4 space-y-3">
              {!serviceConfigured && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 p-3 text-[11.5px] text-amber-100 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {isAr
                      ? "خدمة المساعد الذكي غير متصلة بعد في إعدادات الخادم (ML_SERVICE_URL / CHAT_SERVICE_URL)."
                      : "ARDY AI service URL is not configured on this server yet (set ML_SERVICE_URL or CHAT_SERVICE_URL)."}
                  </p>
                </div>
              )}

              {loadingHistory ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-cream/65">
                  <Loader2 className="w-5 h-5 animate-spin text-lime" />
                  <span>{isAr ? "جاري استرجاع المحادثة..." : "Loading conversation history..."}</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="space-y-4 pt-2">
                  <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-lime text-xs font-bold">
                      <MessageSquare className="w-4 h-4" />
                      <span>
                        {isAr
                          ? "أهلاً بك! أنا مساعد أرضي الزراعي"
                          : "Hi! I am ARDY AI Field Engineer"}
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
                          disabled={sending}
                          onClick={() => void sendQuestion(prompt)}
                          className="text-start px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-lime/15 border border-white/[0.11] hover:border-lime/45 text-xs text-cream/90 hover:text-cream transition-colors cursor-pointer disabled:opacity-45"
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
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        dir="auto"
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-wrap break-words ${
                          isUser
                            ? "bg-lime text-pine font-medium rounded-ee-sm shadow-md"
                            : "bg-white/[0.08] border border-white/[0.12] text-cream rounded-es-sm"
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-es-sm bg-white/[0.07] border border-white/[0.12] px-3.5 py-2.5 text-xs text-lime">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isAr ? "أرضي بيراجع بيانات الحقل..." : "Reviewing live field telemetry..."}</span>
                  </div>
                </div>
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

            {/* IME-Safe Auto-Growing Composer */}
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
                  disabled={sending}
                  maxLength={4000}
                  placeholder={
                    isAr
                      ? "اسأل عن الرطوبة، الري، أو حالة الزرع..."
                      : "Ask about moisture, irrigation, or crop status..."
                  }
                  className="ardy-chat-textarea bg-transparent text-xs text-cream placeholder:text-cream/45 focus:outline-none leading-relaxed"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label={isAr ? "إرسال السؤال" : "Send message"}
                  className="shrink-0 w-9 h-9 rounded-xl bg-lime hover:bg-lime/90 disabled:opacity-40 disabled:cursor-not-allowed text-pine flex items-center justify-center transition-colors cursor-pointer"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[10px] text-cream/45 mt-1.5 px-1 flex items-center justify-between">
                <span>
                  {isAr
                    ? "تقديرات فضائية ونماذج ذكاء اصطناعي — ليست تشخيصاً لأمراض"
                    : "Satellite & ML estimates — not a disease diagnosis"}
                </span>
                <span className="font-mono hidden sm:inline">Enter ↵</span>
              </p>
            </form>
          </div>
        </div>
      </dialog>
    </>
  );
}

