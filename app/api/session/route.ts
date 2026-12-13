import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession, isNeonAuthConfigured } from "@/lib/auth/server";
import { readGuestDemoChatQuota } from "@/lib/auth/rate-limit";

/**
 * Lightweight ARDY Session & Entitlements Endpoint.
 * Returns sanitized identity, Superadmin flag, active plan quotas, and guest demo chat quota
 * without colliding with Neon Auth's `/api/auth/[...path]` proxy.
 */
export async function GET(req: NextRequest) {
  await connection();
  const session = await getServerSession();
  const guestDemoChat = session.isAuthenticated
    ? null
    : readGuestDemoChatQuota(req);

  return NextResponse.json({
    authConfigured: isNeonAuthConfigured(),
    isAuthenticated: session.isAuthenticated,
    isSuperAdmin: session.isSuperAdmin,
    user: session.user,
    entitlements: session.entitlements,
    guestDemoChat,
  });
}

