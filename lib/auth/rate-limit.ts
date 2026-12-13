import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { GUEST_DEMO_CHAT_LIMIT } from "./quotas";

/**
 * Lightweight sliding-window IP rate limiter + HMAC-signed HttpOnly cookie tracker
 * for Public Demo Mode resource protection (GEE scans & 3-turn guest AI chat).
 */

interface WindowBucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  ardyRateLimitBuckets?: Map<string, WindowBucket>;
};

const buckets =
  globalForRateLimit.ardyRateLimitBuckets ??
  (globalForRateLimit.ardyRateLimitBuckets = new Map<string, WindowBucket>());

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function checkSlidingWindowRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  // Periodic lightweight cleanup to keep memory bounded in long-running Node processes
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) {
      if (b.timestamps.length === 0 || b.timestamps[b.timestamps.length - 1] < cutoff) {
        buckets.delete(k);
      }
    }
  }

  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// HMAC-Signed Guest Demo Chat Quota Cookie (3 Ephemeral Questions, 0 DB Writes)
// ─────────────────────────────────────────────────────────────────────────────
export const GUEST_CHAT_COOKIE_NAME = "ardy_demo_chat_v1";
const GUEST_CHAT_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

function getHmacSecret(): string {
  return (
    process.env.NEON_AUTH_COOKIE_SECRET?.trim() ||
    process.env.ML_SERVICE_API_KEY?.trim() ||
    "ardy-dev-fallback-demo-chat-hmac-key"
  );
}

function signPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getHmacSecret())
    .update(payload)
    .digest("base64url");
}

function verifySignature(payload: string, sig: string): boolean {
  const expected = signPayload(payload);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface GuestDemoChatQuotaState {
  used: number;
  limit: number;
  remaining: number;
}

export function readGuestDemoChatQuota(req: NextRequest): GuestDemoChatQuotaState {
  const limit = GUEST_DEMO_CHAT_LIMIT;
  const raw = req.cookies.get(GUEST_CHAT_COOKIE_NAME)?.value;
  if (!raw) {
    return { used: 0, limit, remaining: limit };
  }

  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx <= 0) {
    return { used: 0, limit, remaining: limit };
  }

  const payload = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!verifySignature(payload, sig)) {
    // Tampered cookie -> treat conservatively or reset cleanly
    return { used: 0, limit, remaining: limit };
  }

  const [countStr, issuedAtStr] = payload.split(":");
  const count = Number.parseInt(countStr ?? "", 10);
  const issuedAt = Number.parseInt(issuedAtStr ?? "", 10);

  if (!Number.isFinite(count) || count < 0 || !Number.isFinite(issuedAt)) {
    return { used: 0, limit, remaining: limit };
  }

  // Expire naturally after 7 days even if browser retains cookie
  if (Date.now() - issuedAt > GUEST_CHAT_COOKIE_MAX_AGE_SEC * 1000) {
    return { used: 0, limit, remaining: limit };
  }

  const clampedUsed = Math.min(limit, count);
  return {
    used: clampedUsed,
    limit,
    remaining: Math.max(0, limit - clampedUsed),
  };
}

export function writeGuestDemoChatQuotaCookie(res: NextResponse, usedCount: number): void {
  const clamped = Math.max(0, Math.min(GUEST_DEMO_CHAT_LIMIT, usedCount));
  const payload = `${clamped}:${Date.now()}`;
  const sig = signPayload(payload);
  res.cookies.set({
    name: GUEST_CHAT_COOKIE_NAME,
    value: `${payload}.${sig}`,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_CHAT_COOKIE_MAX_AGE_SEC,
  });
}

