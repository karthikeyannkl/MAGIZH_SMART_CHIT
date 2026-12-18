# MAGIZH SMART CHIT

Independent, mobile-first Chit Management Platform, Member Portal, and Admin Portal for **MAGIZH SMART CHIT** (`magizhgroups.in/chit`).

> **Strict Separation Notice:** This repository is completely independent from Magizh Shopping / B5. It uses its own database, authentication, financial ledgers, and deployment pipeline.

## Workspace Layout

- `client/` — React 18 + TypeScript + Vite 6 (`base: '/chit/'`) + Tailwind CSS + Framer Motion
- `server/` — Node.js 20 + TypeScript + Express 5 + Prisma ORM + PostgreSQL 16
- `shared/` — Shared TypeScript domain contracts, Zod schemas, and exact integer-paise money utilities
- `docs/design-system/` — UI/UX Pro Max brand tokens, typography, spacing, and component rules
- `docs/architecture/` — Confirmed & open business rules, ADRs, and API specs
- `docs/references/` — Optional visual/workflow HTML reference prototypes
- `tests/` — Unit, API integration, security, and E2E test suites

## Quick Start (Development)

```bash
npm install
npm run dev:client   # Vite frontend on http://localhost:5173/chit/
npm run dev:server   # Express API on http://localhost:4001/chit/api/v1
npm test             # Run Vitest suite
npm run build        # Typecheck & build all workspaces
```
