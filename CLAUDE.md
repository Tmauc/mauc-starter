# CLAUDE.md

Read and follow [AGENTS.md](./AGENTS.md) before making any changes in this repository.

## Quick Verification Loop

```bash
pnpm run check:ci    # eslint, astro check, tsc, knip, prettier, vitest
pnpm run build       # Cloudflare Workers SSR build
pnpm run test:e2e    # Playwright multi-viewport + WCAG 2.2 AA axe audit
```

## Key Files

- Site identity & defaults: `src/config/site.ts`
- Edge middleware (i18n, CSRF, admin auth, security headers): `src/middleware.ts`
- Effect-TS DB drivers (D1 + `node:sqlite`): `src/lib/db/driver.ts`, `src/lib/db/runtime.ts`
- Admin Studio (i18n editor + cookieless analytics): `src/pages/admin/index.astro`, `src/components/admin/`
- Optional Workers AI translator: `src/lib/ai/workersAi.ts`, `src/lib/ai/translator.ts`
