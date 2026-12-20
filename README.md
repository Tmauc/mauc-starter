# mauc-starter

Production-ready Astro 5 + React 19 + Effect-TS + Cloudflare Workers/D1 edge starter template with strict engineering guardrails built in.

## What is included

| Layer                   | Implementation                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Edge SSR                | Astro 5 (`output: "server"`), React 19 islands, Tailwind CSS v4, `@astrojs/cloudflare`, View Transitions                                                     |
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
   - Update `name` and `d1_databases` (`database_name`, `database_id`) in `wrangler.jsonc` and add your custom domain `routes` (setting `SITE_URL` in `vars` is optional and only needed to override `SITE_CONFIG.defaultSiteUrl` per environment).
   - Regenerate per-locale OpenGraph PNGs:

```bash
pnpm run og:generate
```

3. Set up local admin credentials (Wrangler reads `.dev.vars` without `$` variable expansion):

```bash
cp .dev.vars.example .dev.vars
pnpm run admin:hash
```

Paste the generated `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, and `ADMIN_SESSION_VERSION=1` into `.dev.vars`.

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
wrangler d1 create <your-db-name>
# Put the returned database_id into wrangler.jsonc
wrangler d1 migrations apply <your-db-name> --remote
wrangler secret put ADMIN_PASSWORD_HASH
wrangler secret put ADMIN_SESSION_SECRET
wrangler secret put RATE_LIMIT_SECRET
pnpm run build && wrangler deploy
```

Note: The Cloudflare Workers AI binding (`env.AI`) is optional. When present, `/admin` unlocks one-click and batch i18n translation. Remove the `"ai"` block in `wrangler.jsonc` if you do not need it.
