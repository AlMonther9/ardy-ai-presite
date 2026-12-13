/**
 * Superadmin resolution for ARDY (أرضي).
 *
 * A user is a Superadmin if EITHER:
 *  1. Their Neon Auth `neon_auth.user.role` is `"admin"`, OR
 *  2. Their verified/session email matches an entry in server env `SUPERADMIN_EMAILS`
 *     (comma-separated, case-insensitive).
 *
 * Never trust client-supplied role flags; always call this server-side.
 */

export interface AdminCheckUser {
  email?: string | null;
  role?: string | null;
}

export function getConfiguredSuperAdminEmails(): Set<string> {
  const raw = process.env.SUPERADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isSuperAdminUser(user?: AdminCheckUser | null): boolean {
  if (!user) return false;

  const role = user.role?.trim().toLowerCase();
  if (role === "admin" || role === "superadmin") {
    return true;
  }

  const email = user.email?.trim().toLowerCase();
  if (!email) return false;

  const allowlist = getConfiguredSuperAdminEmails();
  return allowlist.has(email);
}

