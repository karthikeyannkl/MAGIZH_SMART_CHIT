---
name: magizh-design-system
description: UI/UX Pro Max design system rules and Emerald Fintech tokens for MAGIZH SMART CHIT. Read before creating or styling any Public, Member, or Admin UI screen.
---

# MAGIZH SMART CHIT Design System Skill

Always follow [docs/design-system/MASTER.md](../../docs/design-system/MASTER.md):

1. Use CSS custom properties from `client/src/styles/tokens.css` (`--color-emerald`, `--color-forest`, `--color-cta`, `--color-cream`, `--color-surface`, `--color-gold`).
2. Enforce `tabular-nums` and `formatINRFromPaise()` on all rupee amounts.
3. Never combine Pending, Approved, and Paid amounts into one balance.
4. Always show Original Installment, Commission Deduction, and Net Amount Due separately.
5. Member Portal and Admin Portal MUST use a single slide-out sidebar ONLY — never add bottom navigation bars or duplicate tabs.
6. Test every screen at `360px`, `375px`, `390px`, `414px`, `430px`, `768px`, `1280px`, and `1440px` with zero horizontal overflow.
7. Respect `<MotionConfig reducedMotion="user">` in all Framer Motion animations.
