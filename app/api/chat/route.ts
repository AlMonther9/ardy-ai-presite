import { NextRequest, NextResponse, connection } from "next/server";
import type { ChatRequestPayload } from "@/types/telemetry";
import { getServerSession } from "@/lib/auth/server";
import {
  checkSlidingWindowRateLimit,
  getClientIp,
  readGuestDemoChatQuota,
  writeGuestDemoChatQuotaCookie,
} from "@/lib/auth/rate-limit";
import {
  clearChatMessages,
  countUserDailyChatMessages,
  getChatMessages,
  getFieldById,
  getFieldIotReadings,
  saveChatExchange,
} from "@/lib/repository";

function resolveChatServiceUrl(): string | null {
  const explicit = process.env.CHAT_SERVICE_URL?.trim();
  if (explicit) return explicit;

  const mlUrl = process.env.ML_SERVICE_URL?.trim();
  if (mlUrl) {
    try {
      const parsed = new URL(mlUrl);
      parsed.pathname = "/chat";
      parsed.search = "";
      return parsed.toString();
    } catch {
      return null;
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  await connection();
  const conversationId = req.nextUrl.searchParams.get("conversationId")?.trim();
  const configured = Boolean(resolveChatServiceUrl());
  const session = await getServerSession();

  // Signed-out guests run strictly in ephemeral demo mode (zero Neon DB reads)
  if (!session.isAuthenticated || !session.user) {
    const guestDemoChat = readGuestDemoChatQuota(req);
    return NextResponse.json({
      conversationId: conversationId || "demo-ephemeral",
      messages: [],
      storage: "ephemeral_demo",
      configured,
      guestDemoChat,
    });
  }

  if (!conversationId || conversationId.length > 120) {
    return NextResponse.json(
      { error: "conversationId query parameter (1-120 chars) is required.", configured },
      { status: 400 }
    );
  }

  const { messages, storage } = await getChatMessages(
    conversationId,
    session.user.id,
    30
  );
  return NextResponse.json({
    conversationId,
    messages,
    storage,
    configured,
  });
}

export async function POST(req: NextRequest) {
  await connection();
  try {
    const session = await getServerSession();
    const scope = {
      userId: session.user?.id ?? null,
      isSuperAdmin: session.isSuperAdmin,
    };

    const body = (await req.json()) as Partial<ChatRequestPayload> & {
      ephemeralHistory?: Array<{ role?: string; content?: string }>;
    };

    const conversationId =
      typeof body.conversationId === "string" ? body.conversationId.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message || message.length > 4000) {
      return NextResponse.json(
        {
          error: "Message must be between 1 and 4000 characters.",
          errorAr: "يرجى كتابة سؤال بين ١ و ٤٠٠٠ حرف.",
        },
        { status: 400 }
      );
    }

    const chatUrl = resolveChatServiceUrl();
    if (!chatUrl) {
      return NextResponse.json(
        {
          code: "CHAT_NOT_CONFIGURED",
          error:
            "ARDY Assistant is temporarily offline while our AI engine finishes cloud deployment.",
          errorAr:
            "مساعد أرضي غير متاح مؤقتاً حالياً أثناء تجهيز خدمة الذكاء الاصطناعي السحابية.",
        },
        { status: 503 }
      );
    }

    // Validate field access strictly so neither guests nor other tenants can inject private fieldIds
    const requestedFieldId = (body.fieldId ?? body.field?.id ?? "").trim();
    const authorizedField = requestedFieldId
      ? await getFieldById(requestedFieldId, scope)
      : null;

    if (requestedFieldId && !authorizedField) {
      return NextResponse.json(
        {
          error: "Requested field is not accessible.",
          errorAr: "الحقل المطلوب غير متاح لهذا الحساب.",
        },
        { status: 404 }
      );
    }

    let historyPayload: Array<{ role: string; content: string }> = [];
    let nextGuestUsedCount: number | null = null;

    if (!session.isAuthenticated || !session.user) {
      // ── GUEST PUBLIC DEMO PATH: 3 Ephemeral Turns on Preset Demo Fields Only (0 DB Writes) ──
      if (!authorizedField || !authorizedField.isPreset) {
        return NextResponse.json(
          {
            code: "AUTH_REQUIRED",
            error: "Sign in to ask ARDY AI about custom fields. Demo chat is available on pre-loaded Demo Pilot Fields.",
            errorAr: "سجّل الدخول لسؤال المساعد عن الحقول الخاصة. المحادثة التجريبية متاحة للحقول التجريبية الجاهزة.",
          },
          { status: 401 }
        );
      }

      const guestQuota = readGuestDemoChatQuota(req);
      const ip = getClientIp(req);
      const ipGuard = checkSlidingWindowRateLimit(
        `chat_guest_ip:${ip}`,
        6,
        24 * 60 * 60 * 1000
      );

      if (guestQuota.remaining <= 0 || !ipGuard.allowed) {
        return NextResponse.json(
          {
            code: "DEMO_CHAT_LIMIT_REACHED",
            error: "You have used all 3 free demo questions. Sign in for free to keep chatting and save private history per field.",
            errorAr: "لقد استهلكت الأسئلة التجريبية الثلاثة المجانية. سجّل الدخول مجاناً لمواصلة المحادثة وحفظ سجل حقولك الخاص.",
            guestDemoChat: {
              used: guestQuota.limit,
              limit: guestQuota.limit,
              remaining: 0,
            },
          },
          { status: 403 }
        );
      }

      // Accept bounded, sanitized ephemeral turns from client state (never persisted to Neon)
      if (Array.isArray(body.ephemeralHistory)) {
        historyPayload = body.ephemeralHistory
          .slice(-6)
          .filter(
            (m) =>
              (m?.role === "user" || m?.role === "assistant") &&
              typeof m?.content === "string" &&
              m.content.trim().length > 0
          )
          .map((m) => ({
            role: m.role as string,
            content: (m.content as string).trim().slice(0, 1500),
          }));
      }

      nextGuestUsedCount = guestQuota.used + 1;
    } else {
      // ── AUTHENTICATED USER PATH: Strictly Owner-Scoped Persistent Neon History ──
      if (!conversationId || conversationId.length > 120) {
        return NextResponse.json(
          {
            error: "Valid conversationId (1-120 chars) is required.",
            errorAr: "معرّف المحادثة غير صالح.",
          },
          { status: 400 }
        );
      }

      if (!session.isSuperAdmin) {
        const dailyCount = await countUserDailyChatMessages(session.user.id);
        if (dailyCount >= session.entitlements.dailyAiMessages) {
          return NextResponse.json(
            {
              code: "QUOTA_DAILY_CHAT",
              error: `Daily AI assistant limit reached (${session.entitlements.dailyAiMessages} messages/day).`,
              errorAr: `تم بلوغ الحد اليومي للمساعد الذكي (${session.entitlements.dailyAiMessages} رسالة/يوم).`,
            },
            { status: 429 }
          );
        }
      }

      const { messages: savedHistory } = await getChatMessages(
        conversationId,
        session.user.id,
        20
      );
      historyPayload = savedHistory.map((m) => ({
        role: m.role,
        content: m.content,
      }));
    }

    // Attach real in-situ IoT sensor readings strictly for authorized fields
    let iotReadings = Array.isArray(body.iotReadings) ? body.iotReadings : undefined;
    if ((!iotReadings || iotReadings.length === 0) && authorizedField) {
      const dbReadings = await getFieldIotReadings(authorizedField.id, 5, scope);
      if (dbReadings.length > 0) {
        iotReadings = dbReadings;
      }
    }

    // Strip heavy map tile URLs before forwarding telemetry to Python AI service
    let cleanTelemetry: Record<string, unknown> | undefined;
    if (body.telemetry && typeof body.telemetry === "object") {
      const { metadata, radar, optical, agronomy, timeSeries } = body.telemetry;
      cleanTelemetry = { metadata, radar, optical, agronomy, timeSeries };
    }

    const upstreamPayload = {
      conversation_id: session.user
        ? `u:${session.user.id}:${conversationId}`
        : "demo-ephemeral",
      message,
      field_id: authorizedField?.id ?? null,
      field: authorizedField
        ? {
            id: authorizedField.id,
            slug: authorizedField.slug,
            nameEn: authorizedField.nameEn,
            nameAr: authorizedField.nameAr,
            region: authorizedField.region,
            soilType: authorizedField.soilType,
            cropType: authorizedField.cropType,
            areaHectares: authorizedField.areaHectares,
            areaFeddans: authorizedField.areaFeddans,
            centroid: authorizedField.centroid,
            isPreset: authorizedField.isPreset,
          }
        : body.field ?? null,
      telemetry: cleanTelemetry ?? null,
      iotReadings: iotReadings?.map((r) => ({
        nodeCode: r.nodeCode,
        recordedAt: r.recordedAt,
        vsmIot: r.vsmIot,
        soilTempC: r.soilTempC,
        ecSalinityDsM: r.ecSalinityDsM,
        batteryPct: r.batteryPct,
        residualM3M3: r.residualM3M3,
      })),
      history: historyPayload,
      skip_memory_write: true,
    };

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const apiKey = process.env.ML_SERVICE_API_KEY?.trim();
    if (apiKey) {
      headers["X-API-Key"] = apiKey;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(chatUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(upstreamPayload),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeout);
      const isAbort = err instanceof Error && err.name === "AbortError";
      return NextResponse.json(
        {
          code: isAbort ? "CHAT_TIMEOUT" : "CHAT_UNREACHABLE",
          error: isAbort
            ? "ARDY AI took too long to respond. Please try again."
            : "Could not reach the ARDY AI backend service.",
          errorAr: isAbort
            ? "استغرق المساعد الذكي وقتاً أطول من المعتاد. حاول مرة أخرى."
            : "تعذّر الاتصال بخدمة المساعد الذكي حالياً. تأكد من تشغيل خدمة الذكاء الاصطناعي.",
        },
        { status: 502 }
      );
    }
    clearTimeout(timeout);

    if (!upstreamRes.ok) {
      const upstreamErr = (await upstreamRes.json().catch(() => ({}))) as {
        detail?: string;
      };
      const isMissingGroq =
        upstreamRes.status === 500 &&
        typeof upstreamErr.detail === "string" &&
        upstreamErr.detail.toLowerCase().includes("groq");
      return NextResponse.json(
        {
          code: isMissingGroq ? "AI_MODEL_UNAVAILABLE" : "CHAT_UPSTREAM_ERROR",
          error: isMissingGroq
            ? "ARDY Assistant is temporarily unavailable. Please try again shortly."
            : "ARDY AI could not process your question right now.",
          errorAr: isMissingGroq
            ? "مساعد أرضي غير متاح مؤقتاً في الوقت الحالي، يرجى المحاولة لاحقاً."
            : "تعذّر معالجة سؤالك حالياً، يرجى المحاولة مرة أخرى بعد لحظات.",
        },
        {
          status:
            upstreamRes.status === 401
              ? 502
              : upstreamRes.status >= 500
              ? 502
              : upstreamRes.status,
        }
      );
    }

    const data = (await upstreamRes.json()) as {
      status?: string;
      model?: string;
      conversation_id?: string;
      answer?: string;
    };

    if (!data.answer || !data.answer.trim()) {
      return NextResponse.json(
        {
          error: "ARDY AI returned an empty response.",
          errorAr: "أعاد المساعد الذكي رداً فارغاً، حاول إعادة صياغة السؤال.",
        },
        { status: 502 }
      );
    }

    const modelName = data.model || "ardy-ai";

    // Guest response: zero Neon DB writes + increment HMAC-signed quota cookie
    if (!session.isAuthenticated || !session.user) {
      const used = nextGuestUsedCount ?? 1;
      const limit = session.entitlements.guestDemoChatLimit;
      const remaining = Math.max(0, limit - used);
      const res = NextResponse.json({
        status: "success",
        model: modelName,
        conversationId: "demo-ephemeral",
        answer: data.answer.trim(),
        storage: "ephemeral_demo" as const,
        createdAt: new Date().toISOString(),
        guestDemoChat: { used, limit, remaining },
      });
      writeGuestDemoChatQuotaCookie(res, used);
      return res;
    }

    // Authenticated response: persist strictly under session.user.id
    const saved = await saveChatExchange({
      ownerId: session.user.id,
      conversationId,
      fieldId: authorizedField?.id ?? null,
      userMessage: message,
      assistantMessage: data.answer.trim(),
      model: modelName,
    });

    return NextResponse.json({
      status: "success",
      model: modelName,
      conversationId,
      answer: data.answer.trim(),
      storage: saved.storage,
      createdAt: saved.createdAt,
    });
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string };
    console.error("[POST /api/chat] Error details:", {
      name: e?.name,
      code: e?.code,
      message: e?.message?.slice(0, 500),
    });
    return NextResponse.json(
      {
        error: "Unexpected chat proxy error.",
        errorAr: "حدث خطأ غير متوقع أثناء إرسال الرسالة.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  await connection();
  const session = await getServerSession();
  const conversationId = req.nextUrl.searchParams.get("conversationId")?.trim();

  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json({
      status: "success",
      conversationId: conversationId || "demo-ephemeral",
      cleared: true,
      storage: "ephemeral_demo",
    });
  }

  if (!conversationId || conversationId.length > 120) {
    return NextResponse.json(
      { error: "conversationId query parameter is required." },
      { status: 400 }
    );
  }

  const { storage } = await clearChatMessages(conversationId, session.user.id);
  return NextResponse.json({
    status: "success",
    conversationId,
    cleared: true,
    storage,
  });
}
