import { createNeonAuth } from "@neon/auth/next/server";
import { isSuperAdminUser } from "./admin";
import { getUserEntitlements, type UserEntitlements } from "./quotas";

export interface ArdyAuthUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  role: string | null;
  emailVerified: boolean;
}

export interface ArdyServerSession {
  user: ArdyAuthUser | null;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  entitlements: UserEntitlements;
}

export function isNeonAuthConfigured(): boolean {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  return Boolean(baseUrl && cookieSecret && cookieSecret.length >= 32);
}

// Provide a syntactically valid build-time fallback only when env vars aren't loaded
// (e.g., static build inspection); runtime calls check `isNeonAuthConfigured()`.
const resolvedBaseUrl =
  process.env.NEON_AUTH_BASE_URL?.trim() || "https://unconfigured.neonauth.invalid/neondb/auth";
const resolvedCookieSecret =
  process.env.NEON_AUTH_COOKIE_SECRET?.trim() ||
  "ardy-build-time-placeholder-secret-min-32-chars!!";

export const auth = createNeonAuth({
  baseUrl: resolvedBaseUrl,
  cookies: {
    secret: resolvedCookieSecret,
  },
});

export async function getServerSession(): Promise<ArdyServerSession> {
  if (!isNeonAuthConfigured()) {
    return {
      user: null,
      isAuthenticated: false,
      isSuperAdmin: false,
      entitlements: getUserEntitlements(null, false),
    };
  }

  try {
    const { data: session } = await auth.getSession();
    const rawUser = session?.user as
      | {
          id?: string;
          email?: string;
          name?: string | null;
          image?: string | null;
          role?: string | null;
          emailVerified?: boolean;
        }
      | undefined;

    if (!rawUser?.id || !rawUser.email) {
      return {
        user: null,
        isAuthenticated: false,
        isSuperAdmin: false,
        entitlements: getUserEntitlements(null, false),
      };
    }

    const user: ArdyAuthUser = {
      id: rawUser.id,
      email: rawUser.email,
      name: rawUser.name ?? null,
      image: rawUser.image ?? null,
      role: rawUser.role ?? null,
      emailVerified: Boolean(rawUser.emailVerified),
    };

    const isSuperAdmin = isSuperAdminUser(user);
    return {
      user,
      isAuthenticated: true,
      isSuperAdmin,
      entitlements: getUserEntitlements(user, isSuperAdmin),
    };
  } catch (err) {
    console.warn("[ARDY Auth] Failed to resolve server session:", err);
    return {
      user: null,
      isAuthenticated: false,
      isSuperAdmin: false,
      entitlements: getUserEntitlements(null, false),
    };
  }
}

