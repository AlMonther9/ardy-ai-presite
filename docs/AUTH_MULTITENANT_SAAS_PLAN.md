# ARDY (أرضي) — Authentication, Multi-Tenant Isolation, Public Demo Sandbox & SaaS Roadmap

> **Status:** Implemented & E2E Verified (Phases 1–4 Complete; Ready for Vercel Env Sync & Deploy)
> **Target Repository:** `ardy-ai` (`Ardy-Project/platform`)
> **Identity & Database Stack:** Neon Auth (Managed Better Auth) + Neon Lakebase Postgres (PostGIS + Prisma)

---

## 1. Executive Summary & Goals

This plan upgrades ARDY from an open shared workspace to a **production-ready multi-tenant platform** powered by **Neon Auth (Managed Better Auth)** while preserving an instant, zero-friction **Public Demo Mode** and giving the **Superadmin** full UI control over pre-loaded demo fields:

1. **Private User Workspaces (Strict Isolation):** Logged-in users own their private fields, satellite analyses, IoT nodes, and cross-device AI chat history in Neon Postgres. User A can **never** list, query, analyze, chat against, or delete User B's fields or conversations.
2. **Instant Public Demo / Quick-Try Mode:** Unauthenticated visitors can open `/app`, `/app/insights`, and `/app/iot` immediately to explore curated pre-loaded Demo Pilot Fields without signing up.
3. **Zero Resource / Quota Abuse by Guests:** Guests cannot create/delete fields, cannot submit arbitrary polygons to Google Earth Engine (GEE), cannot trigger `forceRefresh` live re-queries, and are capped to **3 ephemeral AI demo questions** (zero Neon DB writes).
4. **Superadmin UI Control Over Demo Fields (Included Now):** You can sign in as Superadmin and **add, edit, promote, demote, or delete pre-loaded Public Demo Fields directly from the map UI** whenever you want to switch to new regions/locations — no code edits or SQL required.
5. **SaaS-Ready Entitlements Architecture (Future-Proofed):** All quota checks route through a centralized `getUserEntitlements(user)` helper so adding a full `/admin` dashboard and paid SaaS subscriptions (Free / Pro Farmer / Enterprise) later is a clean drop-in extension without rewriting API routes.

---

## 2. Locked-In Product Decisions

1. **Login methods:** **Email/Password + Google OAuth** via Neon Auth (shared Google credentials work immediately in dev; plug in ARDY's own Google Cloud OAuth Client ID/Secret for production on `https://ardy-proj.vercel.app`).
2. **Guest AI Chat policy:** **3 ephemeral demo questions** per guest on preset demo fields only (HMAC-signed `HttpOnly` cookie + per-IP rate limit, **zero Neon DB writes**).
3. **Demo fields after sign-in:** Collapsible **"Demo Pilot Fields"** section below **"My Fields"** (read-only for standard users, excluded from personal total hectares/feddans).
4. **Existing non-preset Neon DB data:** **Clean/delete** legacy non-preset test fields (`F2`, `test3`, etc.) and pre-auth chat rows so Neon Postgres starts spotless with the curated Demo Pilot Fields.
5. **Pre-loaded Demo Field Editing:** **Superadmin account** can create, edit, promote/demote, and delete public demo fields directly from the Field Console UI.

---

## 3. System Architecture Overview

```mermaid
flowchart TD
    Visitor["Visitor / Farmer / Superadmin"] --> Mode{"Has Valid Neon Auth Session?"}

    Mode -- "No (Public Demo Mode)" --> DemoUI["AppShell: Demo Mode Badge + Sign In"]
    Mode -- "Yes (Standard User)" --> UserUI["AppShell: User Menu + My Fields + Collapsible Demo Fields"]
    Mode -- "Yes (Superadmin)" --> AdminUI["AppShell: Superadmin Badge + Full Demo CRUD in Console"]

    DemoUI --> DemoAPI["API Routes (session == null)"]
    DemoAPI --> DemoRules["Read-Only isPreset=true Fields\nShared 90m Single-Flight GEE Cache\nNo Create/Delete/ForceRefresh\n3 Ephemeral AI Demo Turns (0 DB Writes)"]

    UserUI --> UserAPI["API Routes (session.user.id)"]
    UserAPI --> UserRules["Own Private Fields (ownerId = user.id) + Read-Only Demo Presets\nPrivate Cross-Device Neon Chat (ownerId = user.id)\nEntitlement Quotas (Fields, Area, Cooldown, Daily Caps)"]

    AdminUI --> AdminAPI["API Routes (isSuperAdmin = true)"]
    AdminAPI --> AdminRules["Create / Edit / Promote / Delete Public Demo Fields\nQuota Bypass + Instant Demo Snapshot Pre-Warm\n(Future: /admin Users & SaaS Billing Console)"]

    DemoRules --> NeonDB[("Neon Lakebase Postgres\npublic.* + neon_auth.*")]
    UserRules --> NeonDB
    AdminRules --> NeonDB
```

---

## 4. Identity Stack — Neon Auth (Managed Better Auth)

ARDY already runs on Neon Lakebase Postgres with `@neon/config/v1` configured in [`neon.ts`](../neon.ts). Enabling Managed Better Auth keeps identity unified with Postgres:

- **Zero extra database or auth vendor:** Users, sessions, OAuth accounts, and verification tokens live inside Neon's managed `neon_auth` schema and branch automatically with database branches.
- **Minimal package footprint:** Install only `@neon/auth` (no shadcn/TanStack Query/generic English-only Better Auth UI bloat). We build bespoke **ARDY smoked-glass bilingual EN/AR auth views** directly on `@neon/auth/next`, matching our brand identity and skeleton loaders.
- **Auth Providers:**
  - **Email & Password** (including forgot/reset password via Neon's managed email delivery).
  - **Google OAuth** via `signIn.social({ provider: "google" })`.

### Core Auth Files & Configuration
| File / Config | Purpose |
| --- | --- |
| [`neon.ts`](../neon.ts) | Flip `auth: false` → `auth: true`, run `neon deploy` & `neon env pull`. Register `http://localhost:3000` and `https://ardy-proj.vercel.app` as trusted domains. |
| `.env.local` & Vercel Env | `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` (pulled from Neon), `NEON_AUTH_COOKIE_SECRET` (32+ byte random secret), `SUPERADMIN_EMAILS` (comma-separated admin emails). |
| `lib/auth/server.ts` | Server `createNeonAuth(...)` + `getServerSession()` returning `{ session, user, isAuthenticated, isSuperAdmin }` safely. |
| `lib/auth/admin.ts` | Centralized `isSuperAdmin(user)` check (`user.role === "admin"` OR `user.email` in `SUPERADMIN_EMAILS`). |
| `lib/auth/quotas.ts` | Centralized `getUserEntitlements(user)` returning `{ planTier, maxFields, maxAreaHectares, forceRefreshCooldownMin, dailyLiveScans, dailyAiMessages, canManageDemoFields }` — ready for future SaaS plans. |
| `lib/auth/client.ts` | Browser `createAuthClient()` from `@neon/auth/next` (same-origin proxy, zero arguments). |
| `app/api/auth/[...path]/route.ts` | Exports `{ GET, POST, PUT, DELETE, PATCH } = auth.handler()`. |
| `proxy.ts` (Next.js 16) | Uses `auth.middleware({ loginUrl: "/auth/sign-in", publicRoutes: ["/", "/app", "/api/fields", "/api/gee", "/api/chat", "/api/iot", "/api/system"] })` so `/account` (and future `/admin`) stay protected at the edge while `/app/*` stays open for Public Demo Mode. Every API route independently verifies auth server-side. |

---

## 5. Database Schema & Spotless Cleanup (`prisma/schema.prisma`)

Neon Auth stores users in `neon_auth.user` (string UUID `id`). In our Prisma `public` schema, we store `ownerId String?` as an indexed column referencing `session.user.id` (avoiding cross-schema Prisma migration conflicts).

### Schema Additions
1. **`Field` model** ([`prisma/schema.prisma`](../prisma/schema.prisma)):
   - Add `ownerId String?` (`null` for shared public `isPreset = true` demo fields; `user.id` for private user fields).
   - Add `demoSortOrder Int @default(0)` (so Superadmin can control display ordering of pre-loaded demo fields now and in the future `/admin` panel).
   - Add indexes: `@@index([ownerId])`, `@@index([ownerId, isPreset])`, `@@index([ownerId, createdAt])`.
2. **`ChatMessage` model**:
   - Add `ownerId String?` (required for all persisted user messages; guests never write rows to Neon).
   - Add indexes: `@@index([ownerId, conversationId, createdAt])`, `@@index([ownerId, fieldId, createdAt])`.
3. **`SatelliteSnapshot`, `IotNode`, `IotReading`:**
   - Automatically inherit tenant ownership via `fieldId -> Field.ownerId`.
4. **No Silent Re-Seeding After Superadmin Deletion:**
   - Remove automatic re-insertion of hardcoded `PRESET_FIELDS` inside `listFields()` when existing presets are deleted by Superadmin. Keep `npm run db:seed` as an explicit bootstrap command so when you swap demo locations from the UI, deleted presets stay deleted.
5. **Fail-Closed Production Fallback (`lib/repository.ts`):**
   - Scope local fallback queries by `ownerId` as well, and disable shared `/tmp` JSON fallback reads/writes when `NODE_ENV === "production"` so multi-user data can never mix across requests.

### Spotless One-Time Legacy Cleanup
- Keep the curated `isPreset = true` pilot basins (`ownerId = null`) as the initial Public Demo Fields (which you can then edit/replace anytime via Superadmin UI).
- Run a clean one-time reset script (`scripts/cleanup-legacy-test-data.ts`) to delete all pre-auth non-preset test fields (`isPreset = false, ownerId = null`, e.g., `F2`, `test3`, and their cascading snapshots) plus all pre-auth `ChatMessage` rows (`ownerId = null`).

---

## 6. Multi-Tenant API Security & Resource-Protection Matrix

Every API route verifies identity server-side via `getServerSession()` — never trusting client-supplied `userId`, `isPreset`, or `conversationId`.

| Route | Guest (Public Demo) | Signed-In User | Superadmin | Cost / Abuse Guardrails |
| --- | --- | --- | --- | --- |
| **`GET /api/fields`** | Returns **only** `isPreset = true` demo fields. | Returns own private fields (`ownerId = user.id`) + `isPreset = true` demo fields (tagged `isOwned` / `isPreset`). | Same + `canEdit: true` on demo fields. | Zero cross-tenant field leakage. |
| **`POST /api/fields`** | **`401 Unauthorized`** (opens inline Sign-In `<dialog>`). | Creates private field (`ownerId = user.id, isPreset = false`). | May optionally set `isPreset: true` (stores `ownerId = null`) to publish a new **Public Demo Field** directly from the map! | Standard users capped at `maxFields` (default `10`) & `maxAreaHectares` (`5,000 ha`). Superadmin bypasses limits. |
| **`GET /api/fields/[id]`** | Allowed **only** if `isPreset = true`; else `404`. | Allowed if `ownerId = user.id` OR `isPreset = true`; else `404`. | Allowed on own & all demo fields. | Returns `404` (never `403`) to prevent ID enumeration. |
| **`PATCH /api/fields/[id]`** *(New)* | **`401 Unauthorized`**. | May edit metadata (`nameEn`, `nameAr`, `region`, `cropType`, `soilType`) on own private fields only. Cannot change `isPreset`. | Full edit access on demo fields & own fields, including **Promote to Public Demo** (`isPreset: true, ownerId: null`), **Demote to Private**, and updating polygon geometry / `demoSortOrder`! | Lets you update or replace pre-loaded demo locations anytime from the UI. |
| **`DELETE /api/fields/[id]`** | **`401 Unauthorized`**. | Atomic delete of own private fields only (`ownerId = user.id, isPreset = false`). | Can delete own fields **and** any `isPreset = true` Public Demo Field. | Standard users can never delete demo fields or other users' fields. |
| **`POST /api/gee/analyze`** | Allowed **only** for `isPreset = true` `fieldId`s. Rejects raw polygons (`401`) and blocks `forceRefresh` (`403`). | Allowed for own `fieldId`, `isPreset = true` fields, or ad-hoc draw preview. | Full access + no cooldown/daily cap (instant pre-warm when publishing new demo fields). | **1.** Global **single-flight deduplication** on preset refreshes (≤ 1 GEE call per preset per 90m across all guests).<br>**2.** Stale-cache fallback for guests if GEE fails.<br>**3.** **10-min cooldown** on manual `forceRefresh` per field.<br>**4.** Daily live-scan cap (`25/day`) + guest IP rate limit. |
| **`GET / POST / DELETE /api/chat`** | Up to **3 ephemeral demo turns** on `isPreset = true` fields only (HMAC-signed `HttpOnly` cookie + IP cap, **0 DB writes**). | Strictly scoped by `ownerId = user.id` + validated `fieldId`. Deterministic cross-device key (`u:{userId}:f:{fieldId}`). | Same + bypasses daily message cap. | Daily cap (`50 msgs/day`) for standard users. Closes the auth TODO in `ml-service/chatbot_ardy_ai/docs/INTEGRATION_CONTRACT.md`. |
| **`GET /api/iot/ingest`** | Nodes/readings for `isPreset = true` fields only. | Nodes/readings for `field.ownerId = user.id` + optional demo toggle. | Same + demo fields. | Tenant-scoped calibration metrics. |
| **`POST /api/iot/ingest`** | Gateway secret (`X-ARDY-Webhook-Secret`). | Same + strict `fieldId` check (removes silent fallback to `fields[0]`). | Same. | Prevents stray gateway packets from writing to wrong tenant. |
| **`POST /api/inference/soil`** | **`401 Unauthorized`**. | Authenticated session OR internal API key. | Allowed. | Blocks external scraping of ML service. |
| **`GET /api/system/status`** | Public minimal health status (unchanged). | Same. | Same. | Zero vendor/secret disclosure. |

---

## 7. UI / UX Design Plan (ARDY Design System Compliant)

All UI additions follow ARDY's established smoked-glass pine/cream/lime visual language, **zero generic AI slop** (no pulsing dots, no sparkles), full **EN/AR RTL** support, and **ARDY Skeleton Loaders** (`ArdySkeleton`) instead of circular spinners:

1. **Workspace Header ([`AppShell.tsx`](../components/app/AppShell.tsx)):**
   - **Guest:** Compact smoked-glass `Demo Mode` / `وضع تجريبي` pill + clean `Sign in` / `تسجيل الدخول` button.
   - **Signed-in User:** User avatar/initials button opening a minimal dropdown (`Name`, `Email`, `My Fields (N/10)`, `Sign out`).
   - **Superadmin:** Subtle `Admin` / `مدير المنصة` indicator inside the account dropdown (and quick badge when managing demo fields).
2. **Separated Field Lists ([`FieldConsoleClient.tsx`](../components/app/FieldConsoleClient.tsx) & [`FieldTwinClient.tsx`](../components/app/FieldTwinClient.tsx)):**
   - **Guest:** Views curated **Demo Pilot Fields** (`Shared Demo Fields — Sign in to map your own farm`). Clicking `+ Draw New Field` or `Refresh Live Scan` opens the inline Auth Gate `<dialog>`.
   - **Signed-In User:**
     - **"My Fields"** section on top — personal hectares/feddans KPIs count **only** private fields.
     - **"Demo Pilot Fields"** collapsible section below — read-only reference basins (`Demo` / `تجريبي` badge, no delete button).
     - Clean onboarding prompt when a new user has 0 private fields.
   - **Superadmin Controls (Directly in Field Console & Save Dialog):**
     - Inside `SaveFieldDialog.tsx`: Toggle **"Publish as Public Demo Field"** (`نشر كحقل تجريبي عام`) so you can fly to any location on the map, draw a polygon, and publish it instantly for all visitors!
     - On each field card in `FieldConsoleClient.tsx`: Superadmin sees inline actions to **Edit metadata** (name EN/AR, crop, soil, region), **Promote to Demo / Move to Private**, and **Delete** (with native `<dialog>` confirmation) — even on pre-loaded demo fields!
3. **Bespoke Auth Pages & Inline `<dialog>` Auth Gate:**
   - Routes: `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password`, `/auth/reset-password` with safe `?redirectTo=` validation (prevents open redirects), Email/Password + Google OAuth button, proper `autocomplete` hints, bilingual error handling, and skeleton pending states.
   - Native top-layer `<dialog>` **Quick Sign-In Modal** inside `/app` so guests never lose map context when signing in.
4. **AI Assistant Drawer ([`ArdyAssistantDrawer.tsx`](../components/app/ArdyAssistantDrawer.tsx)):**
   - **Signed-in users:** `Private · Synced to your account` / `محادثة خاصة · محفوظة بحسابك`, cross-device Neon Postgres history per field.
   - **Demo guests:** Up to **3 ephemeral demo turns** on preset fields (`3 demo questions left` / `متبقي ٣ أسئلة تجريبية`), 0 DB writes, then clean Sign-In CTA opening the Auth Gate `<dialog>`.

---

## 8. Phased Implementation Roadmap (Current Auth & Demo Phase)

| Phase | Scope | Key Verification |
| --- | --- | --- |
| **Phase 1: Neon Auth Provisioning** | Enable `auth: true` in `neon.ts`, deploy Neon config, pull env vars, configure Google OAuth & trusted domains, install `@neon/auth`, create `lib/auth/server.ts`, `lib/auth/admin.ts`, `lib/auth/quotas.ts`, `lib/auth/client.ts`, `/api/auth/[...path]/route.ts`, `proxy.ts`. | Sign-up, Email & Google sign-in, reload persistence, sign-out, invalid password error, reset-password route work locally. |
| **Phase 2: Multi-Tenant DB & Cleanup** | Add `ownerId` & `demoSortOrder` + indexes to `prisma/schema.prisma`, run `prisma db push`, run `scripts/cleanup-legacy-test-data.ts`, update `lib/repository.ts` with tenant scoping, superadmin demo CRUD, no silent re-seeding, and production fail-closed guard. | `tsc --noEmit`; Neon contains spotless demo presets only; repository functions enforce `ownerId` / `isPreset`. |
| **Phase 3: API Security & Cost Protection** | Harden all API route handlers (`fields`, `fields/[id]` incl. `PATCH`, `gee/analyze` single-flight + caps, `chat` owner isolation + 3-turn signed-cookie guest mode, `iot/ingest`, `inference/soil`). | Automated API matrix test: Guest gets `401/403` on writes/raw polygons/`forceRefresh` & stops after 3 guest chat turns; User B gets `404` on User A's field & cannot read/delete User A's chat; Superadmin can create/edit/delete demo fields. |
| **Phase 4: ARDY Auth, Demo & Superadmin UX** | Build `/auth/*` pages, inline `<dialog>` Auth Gate, `AppShell` account/demo controls, separated `My Fields` vs collapsible `Demo Pilot Fields`, Superadmin demo publish/edit/promote/delete controls, and scoped `ArdyAssistantDrawer`. | Headless browser QA in EN & AR (RTL) across Guest, Standard User, and Superadmin flows; 0 console errors; 0 circular spinners. |
| **Phase 5: Deploy & Production Hardening** | Update `ml-service/chatbot_ardy_ai/docs/INTEGRATION_CONTRACT.md`, set Vercel env vars (`NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `SUPERADMIN_EMAILS`, quota envs), add production Google OAuth credentials in Neon Console, push & smoke-test live `https://ardy-proj.vercel.app`. | Live E2E check on production URL with 2 standard accounts + Superadmin + incognito guest session. |

---

## 9. Future Roadmap — SaaS Admin Dashboard & Subscription Engine (Next Major Phase)

> **Scope Note:** Deferred intentionally until after Auth & Multi-Tenancy is live and battle-tested. Documented here so today's schema and `lib/auth/quotas.ts` plug seamlessly into it with zero refactor.

### 9.1 Dedicated `/admin` Control Plane (Superadmin Only)
Protected at both `proxy.ts` and server-component/API layers via `isSuperAdmin(user)`:

1. **User Directory & Lifecycle Management (Neon Auth Admin APIs + SQL over `neon_auth.user`):**
   - Paginated, searchable user list with signup date, auth provider (Email / Google), active plan tier, field count, total monitored hectares/feddans, and last active timestamp.
   - Actions: promote/demote role (`user` ↔ `admin`), suspend/unsuspend abusive accounts, grant/override plan tiers manually (ideal for pilot farms, university supervisors, and demo judges).
2. **Public Demo Showcase Manager:**
   - Dedicated management view to reorder pre-loaded demo fields (`demoSortOrder`), designate the default landing demo parcel, toggle draft vs. published visibility, and run one-click **"Pre-Warm All Demo Snapshots"**.
   - Optional background cron job (Vercel Cron or Neon Function Trigger every ~80 minutes) to keep demo GEE tile tokens warm automatically so public visitors never wait on Earth Engine.
3. **Platform Usage, Quota & Cost Observability:**
   - Live metrics for GEE queries/day, ML service inference volume & latency, Groq chat messages/day (split by Demo Guests vs. Free Users vs. Paid Users), and Neon Postgres storage growth.
   - Per-user anomaly alerts when an account approaches quota limits.

### 9.2 SaaS Subscriptions, Plans & Billing Engine
Because Phase 1–4 centralizes all limits inside `lib/auth/quotas.ts` (`getUserEntitlements(user)`), enabling SaaS monetization requires only adding billing tables + webhooks and switching `getUserEntitlements(user)` to read the user's active plan:

#### Proposed Tier Matrix (Configurable in DB)
| Capability | **Free (Starter)** | **Pro Farmer** | **Agribusiness / Enterprise** |
| --- | --- | --- | --- |
| Private Fields | Up to `3` fields | Up to `25` fields | Unlimited (custom SLA) |
| Total Monitored Area | Up to `100 ha` | Up to `2,500 ha` | Unlimited |
| Live GEE Scans / Day | `5 / day` | `50 / day` | High-priority / scheduled daily |
| Manual Refresh Cooldown | `30 min` | `5 min` | Immediate |
| ARDY AI Agronomist Chat | `15 msgs / day` | `200 msgs / day` | Unlimited + team history |
| In-Situ IoT Probes & Custom WCM Calibration | Read-only preview | Up to `10` probes | Unlimited probes + LoRaWAN API keys |
| Team / Multi-User Farms | Single owner | Single owner | Multi-seat **Organizations** (Neon Auth Org plugin) |
| Exports & Alerts | Web view only | PDF Irrigation Reports & WhatsApp/Email alerts | API access + custom webhooks |

#### Future Prisma Models (Ready to Add Later)
- **`UserSubscription`:** `id`, `userId` (`@unique`), `planTier` (`FREE` | `PRO_FARMER` | `AGRIBUSINESS` | `ENTERPRISE`), `status` (`active` | `trialing` | `past_due` | `canceled` | `manual_override`), `billingProvider` (`stripe` | `paymob` | `manual`), `providerCustomerId`, `providerSubscriptionId`, `currentPeriodEnd`, `customQuotasJson` (optional per-customer overrides), `updatedAt`.
- **`UsageLedger`:** `id`, `userId`, `eventType` (`gee_live_scan` | `ai_chat_turn` | `iot_packet`), `fieldId?`, `units`, `createdAt` — enables accurate monthly metering, admin cost dashboards, and future usage-based overages.

#### Payment Rail Strategy (Egypt + Global)
- **Paymob / Fawry** for Egyptian EGP cards, Meeza, and mobile wallets (Vodafone Cash / InstaPay).
- **Stripe** for international USD/EUR cards and automated subscription management.
- **Manual Admin Overrides** inside `/admin` so ARDY can onboard pilot farms, research collaborators, and government/university accounts without requiring a credit card.

