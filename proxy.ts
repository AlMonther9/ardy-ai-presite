import { auth } from "@/lib/auth/server";

/**
 * Next.js 16 Edge Proxy powered by Neon Auth.
 *
 * Public Demo Mode routes (`/`, `/app/*`) and public/hybrid API routes stay reachable
 * while every API route independently enforces strict server-side session & ownership checks.
 * Account/admin routes (e.g. `/account`, future `/admin`) are automatically protected here.
 */
export default auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [
    "/",
    "/app",
    "/api/session",
    "/api/fields",
    "/api/gee",
    "/api/chat",
    "/api/iot",
    "/api/inference",
    "/api/system",
  ],
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml|webmanifest|css|js|map)$).*)",
  ],
};

