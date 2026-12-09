import { NextRequest, NextResponse, connection } from "next/server";
import type { ChatRequestPayload } from "@/types/telemetry";
import {
  clearChatMessages,
  getChatMessages,
  getFieldIotReadings,
  saveChatExchange,
} from "@/lib/repository";

/**
 * Resolves the unified ARDY ML & AI chat endpoint on the server.
 * Priority:
 *  1. CHAT_SERVICE_URL (explicit override, e.g. http://127.0.0.1:8000/chat)
 *  2. Derived from ML_SERVICE_URL origin (e.g. https://ml.ardy.app/predict/soil-moisture -> https://ml.ardy.app/chat)
 */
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

  if (!conversationId || conversationId.length > 100) {
    return NextResponse.json(
      { error: "conversationId query parameter (1-100 chars) is required.", configured },
      { status: 400 }
    );
  }

  const { messages, storage } = await getChatMessages(conversationId, 30);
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
    const body = (await req.json()) as Partial<ChatRequestPayload>;
    const conversationId = typeof body.conversationId === "string" ? body.conversationId.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!conversationId || conversationId.length > 100) {
      return NextResponse.json(
        {
          error: "Valid conversationId (1-100 chars) is required.",
          errorAr: "معرّف المحادثة غير صالح.",
        },
        { status: 400 }
      );
    }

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
          error: "ARDY AI service URL is not configured on the server yet.",
          errorAr: "خدمة المساعد الذكي غير مرتبطة بالخادم حالياً. أضف ML_SERVICE_URL أو CHAT_SERVICE_URL.",
        },
        { status: 503 }
      );
    }

    // 1. Load durable Neon Postgres conversation history
    const { messages: savedHistory } = await getChatMessages(conversationId, 20);
    const historyPayload = savedHistory.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // 2. Attach real in-situ IoT sensor readings from Neon Postgres if field has any
    let iotReadings = Array.isArray(body.iotReadings) ? body.iotReadings : undefined;
    if ((!iotReadings || iotReadings.length === 0) && body.fieldId) {
      const dbReadings = await getFieldIotReadings(body.fieldId, 5);
      if (dbReadings.length > 0) {
        iotReadings = dbReadings;
      }
    }

    // 3. Strip heavy map tile URLs before forwarding telemetry to Python AI service
    let cleanTelemetry: Record<string, unknown> | undefined;
    if (body.telemetry && typeof body.telemetry === "object") {
      const { metadata, radar, optical, agronomy, timeSeries } = body.telemetry;
      cleanTelemetry = { metadata, radar, optical, agronomy, timeSeries };
    }

    const upstreamPayload = {
      conversation_id: conversationId,
      message,
      field_id: body.fieldId ?? body.field?.id ?? null,
      field: body.field ?? null,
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
      const upstreamErr = (await upstreamRes.json().catch(() => ({}))) as { detail?: string };
      const isMissingGroq =
        upstreamRes.status === 500 &&
        typeof upstreamErr.detail === "string" &&
        upstreamErr.detail.toLowerCase().includes("groq");
      return NextResponse.json(
        {
          code: isMissingGroq ? "GROQ_KEY_MISSING" : "CHAT_UPSTREAM_ERROR",
          error: isMissingGroq
            ? "GROQ_API_KEY is not configured on the ML/AI service."
            : "ARDY AI could not process your question right now.",
          errorAr: isMissingGroq
            ? "مفتاح GROQ_API_KEY غير مُضاف بعد في إعدادات خدمة الذكاء الاصطناعي."
            : "تعذّر معالجة سؤالك حالياً، يرجى المحاولة مرة أخرى بعد لحظات.",
        },
        { status: upstreamRes.status === 401 ? 502 : upstreamRes.status >= 500 ? 502 : upstreamRes.status }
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
    const saved = await saveChatExchange({
      conversationId,
      fieldId: body.fieldId ?? body.field?.id ?? null,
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
    console.error("[POST /api/chat] Error:", err);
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
  const conversationId = req.nextUrl.searchParams.get("conversationId")?.trim();
  if (!conversationId || conversationId.length > 100) {
    return NextResponse.json(
      { error: "conversationId query parameter is required." },
      { status: 400 }
    );
  }

  const { storage } = await clearChatMessages(conversationId);
  return NextResponse.json({
    status: "success",
    conversationId,
    cleared: true,
    storage,
  });
}

