/**
 * Centralized ARDY Entitlements & Quota Engine.
 *
 * All resource guardrails (max private fields, max polygon area, manual GEE refresh
 * cooldown, daily live scans, AI chat limits, and demo-field management rights) route
 * through `getUserEntitlements()`.
 *
 * Future SaaS Upgrade Hook:
 * When subscriptions (Free / Pro Farmer / Agribusiness / Enterprise) launch, resolve
 * `UserSubscription` from Neon Postgres inside this module — zero API route rewrites.
 */

export type PlanTier =
  | "GUEST"
  | "FREE"
  | "PRO_FARMER"
  | "AGRIBUSINESS"
  | "ENTERPRISE"
  | "SUPERADMIN";

export interface UserEntitlements {
  planTier: PlanTier;
  maxFields: number;
  maxAreaHectares: number;
  forceRefreshCooldownMinutes: number;
  dailyLiveScans: number;
  dailyAiMessages: number;
  guestDemoChatLimit: number;
  canCreateFields: boolean;
  canManageDemoFields: boolean;
  canForceRefresh: boolean;
  canPersistChat: boolean;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export const GUEST_DEMO_CHAT_LIMIT = 3;

export function getUserEntitlements(
  user: { id: string } | null,
  isSuperAdmin: boolean
): UserEntitlements {
  if (!user) {
    return {
      planTier: "GUEST",
      maxFields: 0,
      maxAreaHectares: 0,
      forceRefreshCooldownMinutes: 9999,
      dailyLiveScans: 0,
      dailyAiMessages: GUEST_DEMO_CHAT_LIMIT,
      guestDemoChatLimit: GUEST_DEMO_CHAT_LIMIT,
      canCreateFields: false,
      canManageDemoFields: false,
      canForceRefresh: false,
      canPersistChat: false,
    };
  }

  if (isSuperAdmin) {
    return {
      planTier: "SUPERADMIN",
      maxFields: 9999,
      maxAreaHectares: 250000,
      forceRefreshCooldownMinutes: 0,
      dailyLiveScans: 9999,
      dailyAiMessages: 9999,
      guestDemoChatLimit: GUEST_DEMO_CHAT_LIMIT,
      canCreateFields: true,
      canManageDemoFields: true,
      canForceRefresh: true,
      canPersistChat: true,
    };
  }

  return {
    planTier: "FREE",
    maxFields: parsePositiveInt(process.env.MAX_FIELDS_PER_USER, 10),
    maxAreaHectares: parsePositiveInt(process.env.MAX_FIELD_AREA_HA, 5000),
    forceRefreshCooldownMinutes: parsePositiveInt(process.env.FORCE_REFRESH_COOLDOWN_MIN, 10),
    dailyLiveScans: parsePositiveInt(process.env.DAILY_LIVE_SCANS_PER_USER, 25),
    dailyAiMessages: parsePositiveInt(process.env.DAILY_AI_MESSAGES_PER_USER, 50),
    guestDemoChatLimit: GUEST_DEMO_CHAT_LIMIT,
    canCreateFields: true,
    canManageDemoFields: false,
    canForceRefresh: true,
    canPersistChat: true,
  };
}

