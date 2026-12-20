# mauc-starter

Production-ready Astro 7 + React 19 + Effect-TS + Cloudflare Workers/D1 edge starter template with strict engineering guardrails built in.

## What is included

| Layer                   | Implementation                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Edge SSR                | Astro 7 (`output: "server"`), React 19 islands, Tailwind CSS v4, `@astrojs/cloudflare`, View Transitions                                                     |
| Data & Effects          | Effect-TS (`Effect`, `Layer`, `Schema`), Cloudflare D1 in prod, native `node:sqlite` locally and `:memory:` in tests                                         |
| Security & GDPR         | Strict CSP/HSTS headers, same-origin CSRF, sliding rate limits, PBKDF2-SHA256 + HMAC-SHA256 admin auth, Cloudflare Access support, cookieless analytics      |
| Bilingual i18n & SEO    | `en` (default) + `fr` (extensible in `src/i18n/registry.ts`), auto locale detection, `hreflang`, canonicals, JSON-LD, XML sitemap, Sharp OG image generator  |
| Admin Studio (`/admin`) | 2-column D1 i18n editor with namespace and stale filters, optional Cloudflare Workers AI batch translation (`env.AI`), 30-day cookieless analytics dashboard |
| Code Governance         | ESLint 9 (`strictTypeChecked`, zero `useEffect` in `src/components/**`, `max-lines: 140`, `complexity: 14`, zero `any`/double casts), Knip, Prettier         |
| Zero-Mock Testing       | Vitest (`:memory:` SQLite, real Effect layers, Testing Library) + Playwright multi-viewport WCAG 2.2 AA (`@axe-core/playwright`, 0 violations)               |
| Supply-Chain (Niwa)     | Node 26.x `.nvmrc`, restricted pnpm install scripts, SHA-40 pinned GitHub Actions, Dependabot cooldown, `gitleaks` config                                    |

## Quick start for a new site

1. Clone or click **Use this template**, then install dependencies:

```bash
pnpm install
```

2. Customize branding and Cloudflare configuration:
   - Edit `src/config/site.ts` (single source of truth for `id`, `name`, `defaultSiteUrl`, `authorName`, `contactEmail`, and `cookiePrefix`, automatically consumed by `astro.config.mjs`, `src/pages/robots.txt.ts`, `src/pages/sitemap.xml.ts`, i18n titles, cookies, and `scripts/generate-og.mjs`).
   - Update `name` in `package.json`.
   - Update the Worker `name`, the D1 database `name` (both kept in sync with `SITE_CONFIG.id`, checked by `tests/unit/rebrand.test.ts`) and `D1_DATABASE_ID` in `cloudflare.config.ts`. Setting a `SITE_URL` text binding is optional and only needed to override `SITE_CONFIG.defaultSiteUrl` per environment.
   - Regenerate per-locale OpenGraph PNGs:

```bash
pnpm run og:generate
```

3. Set up local admin credentials (the Cloudflare Vite plugin reads `.dev.vars` without `$` variable expansion):

```bash
cp .dev.vars.example .dev.vars
pnpm run admin:hash
```

Paste the generated `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET` into `.dev.vars`, and set `RATE_LIMIT_SECRET`. Only the secrets declared with `bindings.secret()` in `cloudflare.config.ts` are read from `.dev.vars`. Other values, such as `ADMIN_SESSION_VERSION`, are text bindings set in `cloudflare.config.ts`. Keep the secrets in `.dev.vars` rather than `.env`: `.env` files go through `$` expansion, which corrupts PBKDF2 hashes.

4. Start local development:

```bash
pnpm run dev
```

## Verification commands

```bash
pnpm run check:ci    # eslint, astro check, tsc, knip, prettier, vitest
pnpm run build       # Cloudflare Workers SSR production build
pnpm run test:e2e    # Playwright desktop/mobile/ultrawide + WCAG 2.2 AA axe
pnpm run check:full  # Full CI + build + E2E suite
```

## Deploying to Cloudflare Workers

```bash
pnpm exec cf d1 create <your-db-name>
# Put the returned database ID into D1_DATABASE_ID in cloudflare.config.ts
pnpm exec cf d1 migrations apply <your-database-id> --dir db/migrations
pnpm exec cf workers secrets update ADMIN_PASSWORD_HASH --worker <your-worker-name>
pnpm exec cf workers secrets update ADMIN_SESSION_SECRET --worker <your-worker-name>
pnpm exec cf workers secrets update RATE_LIMIT_SECRET --worker <your-worker-name>
pnpm run build && pnpm exec cf deploy
```

Note: The Cloudflare Workers AI binding (`env.AI`) is optional. When present, `/admin` unlocks one-click and batch i18n translation. Workers AI has no local simulator, so `cloudflare.config.ts` only declares it outside `astro dev`. Remove the `AI` binding there if you do not need it.
