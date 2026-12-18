# MAGIZH SMART CHIT — UI/UX Pro Max Design System Master Specification

**Version:** 1.0.0 (Phase 1 Baseline)  
**Brand Identity:** MAGIZH SMART CHIT — *Premium Emerald Fintech*  
**Domain:** `magizhgroups.in/chit`  
**Core Values:** Trust · Transparency · Financial Clarity · Professionalism · Simplicity · Security

---

## 1. Color System & Semantic Tokens

All UI components MUST reference CSS variables (`var(--...)`) or mapped Tailwind tokens. Raw hex codes inside feature components are forbidden.

| Token Name | CSS Variable | Hex | Contrast / Usage Rule |
|---|---|---|---|
| **Emerald Primary** | `--color-emerald` | `#0F6B4F` | Primary actions, active sidebar indicator, trust badges, links (WCAG AA on white: 6.36:1) |
| **Emerald Hover** | `--color-emerald-dark` | `#0B553F` | Button hover / focus ring anchor |
| **Emerald Tint** | `--color-emerald-soft` | `#E7F3EE` | Subtle active pills, verified highlights, selected rows |
| **Deep Forest** | `--color-forest` | `#103D32` | Premium headers, Member & Admin sidebars, footer, hero surface (WCAG AAA with white: 12.1:1) |
| **Forest Elevated** | `--color-forest-light` | `#175244` | Hover state inside dark forest sidebars |
| **Dark Orange CTA** | `--color-cta` | `#C65B2A` | Primary conversion CTAs (*Activate Plan*, *Pay Now*) (WCAG AA on white with bold text; white text contrast 4.58:1) |
| **Dark Orange Hover** | `--color-cta-dark` | `#A94B20` | Hover state for primary conversion CTAs |
| **Warm Cream Canvas** | `--color-cream` | `#F7F4EA` | Global page background — calm, authoritative financial paper tone |
| **Pure White Surface** | `--color-surface` | `#FFFFFF` | Cards, forms, data tables, modals |
| **Subtle Border** | `--color-border` | `#E3DFD3` | Warm hairline borders (`1px solid`) replacing heavy drop shadows |
| **Primary Ink** | `--color-ink` | `#10241E` | Headings and primary financial values |
| **Neutral Grey** | `--color-muted` | `#64748B` | Secondary labels, timestamps, captions |
| **Champagne Gold** | `--color-gold` | `#C9A45C` | Select premium badges, subtle divider accents, featured plan highlights (decorative / dark ink only) |
| **Champagne Soft** | `--color-gold-soft` | `#FBF5E6` | Premium callout banner background |
| **Success (Approved)** | `--color-success` | `#15803D` | Approved payments, active plans (surface `#DCFCE7`) |
| **Warning (Pending)** | `--color-warning` | `#B45309` | Pending approval / pending verification (surface `#FEF3C7`) |
| **Danger (Rejected / Due)** | `--color-danger` | `#B91C1C` | Rejected payments, overdue alerts, destructive confirmations (surface `#FEE2E2`) |

### Visual Restraint Rules
- **No unnecessary gradients** — rely on crisp solid Emerald / Deep Forest / Warm Cream / White surfaces.
- **No heavy drop shadows** — use warm hairline borders (`1px solid #E3DFD3`) and subtle elevation (`0 1px 2px rgba(16, 61, 50, 0.06)`).
- **Never combine pending, approved, and paid figures** into a single balance card. Always show distinct labeled cards/rows (e.g., Original Installment, Commission Deduction, Net Amount Due).

---

## 2. Typography & Numeric Financial Formatting

- **Primary Font Family:** `Inter`, system-ui, `-apple-system`, sans-serif.
- **Fallback / Display Alternative:** `DM Sans` (optional accent).
- **Mandatory Financial Rule:** Every rupee amount, installment number, UTR, commission rate, and table column MUST apply `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) and Indian comma grouping (`₹6,600`, `₹1,25,000`).

| Style | Mobile Size | Desktop Size | Weight | Line Height | Usage |
|---|---|---|---|---|---|
| Display Hero | `1.875rem` (30px) | `2.75rem` (44px) | `700` | `1.15` | Public Hero H1 |
| Page Title | `1.375rem` (22px) | `1.75rem` (28px) | `700` | `1.25` | Section & Portal H1 |
| Section Heading | `1.125rem` (18px) | `1.25rem` (20px) | `600` | `1.3` | Card group titles |
| KPI Figure | `1.375rem` (22px) | `1.625rem` (26px) | `700` | `1.15` | Financial totals (`tabular-nums`) |
| Body | `0.9375rem` (15px) | `0.9375rem` (15px) | `400` | `1.55` | Readable prose & terms |
| Caption / Label | `0.75rem` (12px) | `0.8125rem` (13px) | `500` | `1.4` | Table headers, metadata, badges |

---

## 3. Spacing, Radius & Responsive Grid System

- **Base Unit:** `4px` (`0.25rem`). Card padding: `16px` mobile (`p-4`), `24px` desktop (`sm:p-6`).
- **Border Radius:**
  - Inputs & Buttons: `10px` (`rounded-[10px]`)
  - Standard Cards & Tables: `16px` (`rounded-2xl`)
  - Modals & Drawers: `20px` (`rounded-[20px]`)
  - Status Pills: `9999px` (`rounded-full`)
- **Touch Targets:** Minimum `44px × 44px` on all interactive mobile buttons, menu triggers, and checkboxes.
- **Mandatory Verification Widths:** `360px`, `375px`, `390px`, `414px`, `430px`, `768px` (Tablet), `1280px` (Laptop), `1440px` (Desktop).
- **Zero Horizontal Overflow:** `overflow-x-hidden` on outer shell + responsive stacked card views for dense financial tables on narrow screens (`< 768px`).

---

## 4. Portal Navigation Architecture Rules

1. **Public Website (`/chit/*`):** Single sticky top bar (`Home`, `Available Chit Plans`, `How It Works`, `Benefits`, `Terms & Conditions`, `Contact`, `Member Login`) + clean mobile drawer.
2. **Member Portal (`/chit/member/*`):** **Slide-out Emerald/Forest Sidebar ONLY** (11 exact items). **Zero** bottom navigation bar, **zero** duplicate sub-menu strip, **single** active section rendered at a time.
3. **Admin Portal (`/chit/admin/*`):** **Slide-out Deep Forest Sidebar ONLY** (14 exact items). **Zero** bottom navigation bar, **zero** duplicate tabs, **single** active section rendered at a time.

---

## 5. Motion & Accessibility Standards (`motion/react`)

- Global `<MotionConfig reducedMotion="user">` wraps the entire application.
- Animate only GPU-friendly properties (`opacity`, `transform`).
- Durations:
  - Button tap / hover micro-feedback: `120ms`
  - Modal / Drawer open & close: `220ms` ease-out (`[0.22, 1, 0.36, 1]`)
  - Page / section entrance: `200ms` fade + `8px` vertical glide
- Keyboard accessibility: Visible `2px solid #0F6B4F` focus rings (`focus-visible`), `Escape` closes modals & slide-out sidebars, semantic landmarks (`<header>`, `<nav>`, `<main>`).

---

## 6. Approved Component Inventory (Adapted 21st.dev Primitives)

| Component | File | Design Contract |
|---|---|---|
| `Button` | `client/src/components/ui/Button.tsx` | Variants: `primary` (Emerald), `cta` (Dark Orange), `forest`, `secondary` (Outline), `ghost`, `danger`. Sizes: `sm`, `md`, `lg` (`>=44px` touch friendly). |
| `Card` | `client/src/components/ui/Card.tsx` | Pure white surface, warm hairline border, optional `header`, `footer`, and champagne-accented `featured` variant. |
| `StatCard` | `client/src/components/ui/StatCard.tsx` | Compact financial KPI card with label, `tabular-nums` value, semantic tone badge, and helper caption. |
| `StatusBadge` | `client/src/components/ui/StatusBadge.tsx` | Standardized statuses: `APPROVED`, `ACTIVE`, `PENDING`, `REJECTED`, `DRAFT`, `PUBLISHED`, `CLOSED`. |
| `CurrencyDisplay` | `client/src/components/shared/CurrencyDisplay.tsx` | Formats exact integer paise into Indian Rupee format (`₹6,600` or `₹6,600.00`) with `tabular-nums`. |
| `DataTable` | `client/src/components/ui/DataTable.tsx` | Desktop clean table + automatic mobile card-stack rendering so zero columns are clipped at `360px`. |
| `Modal` & `ConfirmDialog` | `client/src/components/ui/Modal.tsx` | Framer Motion animated modal with backdrop blur, focus trap/Escape handling, and confirmation actions. |
| `SlideSidebar` | `client/src/components/layout/SlideSidebar.tsx` | Single slide-out Emerald/Forest sidebar for Member and Admin portals; supports mobile drawer + desktop persistent rail. |
| `Input` / `FormField` | `client/src/components/ui/Input.tsx` | Accessible label, hint, inline validation error, and mobile-friendly height (`44px`). |
| `Alert` | `client/src/components/ui/Alert.tsx` | Trustworthy informational, pending, warning, and error banners. |
