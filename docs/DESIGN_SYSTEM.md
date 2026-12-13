# ARDY (أرضي) Official Design System

> **Source of Truth for Developers & AI Agents:** Every page, component, form, button, tab, and overlay in `ardy-ai` MUST use these 5 brand colors and the shared primitives in `components/ui/ArdyUI.tsx`.
> **Brand Identity:** Rooted strictly in ARDY's 5-color Brand Board (`public/brand-board.png`) — **airy, light-first Cream & Sage surfaces** paired with **crisp Deep Pine & Leaf Lime interactive controls**.

---

## 1. The 5 Official Brand Colors (Strict Palette)

Do **not** invent extra greens, tans, wheat golds, or browns. Every surface derives strictly from these **5 brand colors**, pure white (`#ffffff`), and one semantic red (`#b44335`):

| Token | Hex | Role |
| --- | --- | --- |
| **Cream** (`cream`) | `#f9f4ee` | Primary page canvas, warm paper backgrounds, light text on Deep Pine |
| **White** (`white`) | `#ffffff` | Crisp elevated cards, forms, and input surfaces on Cream |
| **Sage** (`sage`) | `#c2d6c8` | Soft fills (`bg-sage/20`–`bg-sage/35`), borders (`border-sage/75`), gentle highlights & dividers |
| **Nile Teal** (`teal`) | `#3c756f` | Hover state for Deep Pine primary buttons, secondary interactive accent, links, icons, focus rings |
| **Deep Pine** (`pine`) | `#00292d` | Primary dark ink, light-page primary buttons, selected tabs, selected field items — **avoid large dark-pine card slabs on light pages** |
| **Leaf Lime** (`lime`) | `#c3db5f` | Dark-surface primary buttons (flat, zero neon glow), active icon on Pine tabs, selected `30d/60d/90d` & map layer tabs, selected field subtext on Pine, and satellite data legends |
| **Semantic Danger** (`danger`) | `#b44335` | Validation errors and destructive delete confirmation buttons only |

---

## 2. Unified Button System (`components/ui/ArdyUI.tsx`)

Always use `ArdyButton`, `ArdyButtonLink`, or `ardyButtonClass({ variant, tone, size })` instead of ad-hoc button classes:

| Variant | Light Surface (`tone="light"`) | Dark / Map Surface (`tone="dark"`) | Usage |
| --- | --- | --- | --- |
| **Primary** | `bg-pine text-cream hover:bg-teal` *(pure Cream text & icon)* | `bg-lime text-pine hover:bg-cream` *(flat, zero glow)* | Main CTAs (`Sign in`, `Create account`, `Save field`, `+ Draw New Field`, `Launch Field Console`, `Send`) |
| **Secondary** | `bg-white text-pine border border-pine/20 hover:bg-sage/30 hover:border-teal` | `bg-white/10 text-cream border border-white/15 hover:bg-white/18` | Supporting actions (`Refresh pass`, `JSON`, `Cancel`, `Continue with Google`, `Partner with us`) |
| **Ghost** | `text-pine/75 hover:text-pine hover:bg-sage/25` | `text-cream/75 hover:text-cream hover:bg-white/10` | `عربي / EN`, `Home`, close `×`, dismiss, icon actions |
| **Destructive** | `bg-danger text-cream hover:bg-danger/90` | `bg-danger text-cream hover:bg-danger/90` | Delete confirmations only |

---

## 3. Selected Tabs, Segmented Controls & Active List Items

| Control | Inactive | Selected / Active |
| --- | --- | --- |
| **Workspace Nav Tabs** (`AppShell` light) | `text-pine/75 hover:bg-sage/25` | `bg-pine text-cream` with **`text-lime` icon** |
| **Workspace Nav Tabs** (`AppShell` dark full-bleed map) | `text-cream/75 hover:bg-white/10` | `bg-white/16 text-cream border border-white/18` with **`text-lime` icon** |
| **Segmented Controls** (`30d / 60d / 90d`) | `text-pine/70 hover:bg-sage/25` | `bg-pine text-lime font-semibold` |
| **Map Layer Tabs** (over satellite imagery) | `text-cream/80 hover:bg-white/10` | `bg-lime text-pine font-semibold` *(flat, zero glow)* |
| **Selected Field Item** (`/app` left rail) | `bg-white text-pine border-sage/75 hover:border-teal/50` | `bg-pine text-cream border-pine` with **`text-lime`** crop/area subtext |
| **Selected Field Item** (`/app/insights` dark glass) | `bg-white/[0.04] border-white/[0.08] text-cream/85` | `bg-white/[0.15] border-lime/65 text-cream` with solid `w-1 h-3.5 bg-lime` bar *(no glowing dots)* |

---

## 4. Calm Light-First Surfaces & Zero-AI-Slop Rules

1. **No Harsh Dark Card Slabs on Light Pages:** On `/`, `/app`, `/app/iot`, `/auth/*`, and `/account`, cards stay **White (`#ffffff`)** or **soft Sage/Cream (`bg-sage/20`, `bg-cream`)** with `border-sage/75` and Deep Pine ink. Reserve dark smoked-glass surfaces strictly for full-bleed satellite maps (`/app/insights`, map overlays, `ArdyAssistantDrawer`) and the panoramic Hero photo.
2. **Pages Over Popups:** Authentication lives on calm editorial pages (`/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password`, `/auth/reset-password`) with ARDY's Nile Valley illustration (`public/ardy-auth-visual.jpg`) — never dark popup modals.
3. **Restrained Geometry:** `rounded-lg` (`8px`) for buttons, tabs, and inputs; `rounded-xl` (`12px`) to `rounded-2xl` (`16px`) for cards and dialogs; `1px` Sage hairlines.
4. **Honest Typography:** `Inter` (EN) + `Cairo` (AR RTL); `font-mono` strictly for real telemetry values (`m³/m³`, `dB`, `kPa`, `ha`, coordinates).
5. **Graceful Skeleton Loading:** Use `ArdySkeleton` shimmer placeholders everywhere instead of circular spinners.

### Strictly Forbidden ("Zero AI Slop")
- **No decorative pill/badge clutter:** Do not scatter `LIVE`, `AI`, `DEMO`, `ADMIN`, `BETA`, `PRO`, `EDIT`, or `COPERNICUS S1/S2` pills across headers or cards.
- **No pulsing or glowing dots:** Never use `animate-pulse`, `animate-ping`, or neon `box-shadow` glow dots (`shadow-[0_0_...]`).
- **No sci-fi `//` uppercase headers:** Use plain, natural Arabic and English titles (*My fields*, *Soil moisture*, *New field*).
- **No cliché AI icons:** No sparkle stars, robot heads, or glowing orbs.
