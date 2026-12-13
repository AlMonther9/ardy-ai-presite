"use client";

import { createAuthClient } from "@neon/auth/next";

// Managed Neon Auth Next.js browser client talks to /api/auth/* same-origin proxy (zero arguments)
export const authClient = createAuthClient();

/**
 * Prevents open-redirect vulnerabilities on `?redirectTo=` after sign-in / sign-up.
 * Only permits same-origin relative paths starting with a single `/`.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/app"
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "https://ardy.local");
    if (parsed.origin !== "https://ardy.local") {
      return fallback;
    }
    const cleanPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (cleanPath.startsWith("//") || cleanPath.startsWith("/auth/")) {
      return fallback;
    }
    return cleanPath;
  } catch {
    return fallback;
  }
}

