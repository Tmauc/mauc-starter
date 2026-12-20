# Engineering Rules (mauc-starter)

Every contributor and coding agent working in this repository MUST follow these non-negotiable standards. Most of them are enforced statically by ESLint, TypeScript, Knip, Vitest, and Playwright.

## 1. Architecture & Code Discipline

- **English only in code**: all identifiers, comments, commit messages, and documentation must be in English. User-facing copy lives in `src/i18n/locales/*.json` (and D1 overrides via `/admin`).
- **Functional, small, modular files**: keep files <= 140 non-blank/non-comment lines in `src/**` and cyclomatic complexity <= 14. Extract helpers early instead of growing monolithic components.
- **Zero `useEffect` / `useLayoutEffect` in `src/components/**`**: banned by ESLint. Use React 19 ref cleanup callbacks, `useSyncExternalStore`, event handlers, or pure DOM controllers.
- **Strict TypeScript**: zero `any`, zero double type assertions (`as unknown as`). Validate untrusted inputs at boundaries with Effect `Schema` (`{ onExcessProperty: "error" }`).
- **Zero dead code**: `pnpm run deadcode` (Knip) must report 0 unused files, exports, or dependencies.
- **No hardcoded brand/domain duplication**: put site identity and defaults in `src/config/site.ts`.

## 2. Testing Policy (Zero-Mock)

- **Zero mocks**: `vi.mock`, `vi.doMock`, `vi.stubGlobal`, and `vi.stubEnv` are banned by ESLint.
- Use real `:memory:` SQLite (`createNodeSqliteDriver(":memory:")`), real Effect `Layer`s, real loopback `node:http` servers, Testing Library (`happy-dom`), and real Playwright browsers.
- Every public route must pass `@axe-core/playwright` WCAG 2.2 AA audits with **0 violations** across desktop (`1440x900`), mobile (`390x844`), and ultrawide (`2560x1440`).

## 3. Security, Privacy & Supply-Chain

- **Secrets**: never commit `.env` or `.dev.vars`. Use `.dev.vars` locally (Wrangler parses `.dev.vars` without `$` variable expansion, keeping PBKDF2 hashes intact) and Wrangler secrets in production.
- **Headers & CSRF**: all routes pass through `src/middleware.ts` (`CSP`, `HSTS`, `X-Frame-Options`, same-origin CSRF on mutating `/api/*`).
- **No PII storage**: analytics are first-party and cookieless with a daily salted hash (`RATE_LIMIT_SECRET`).
- **Supply-chain (Niwa K001–K004)**: keep `.nvmrc` pinned, GitHub Actions pinned to full SHA-40 commits, and `pnpm-workspace.yaml` install scripts restricted.

## 4. Copywriting & Delivery Workflow

- **Human copy**: never use em-dashes, en-dashes, or semicolons in user-facing copy.
- **Local first**: always run `pnpm run check:ci` and `pnpm run build` (plus `pnpm run test:e2e` for UI/route changes) locally before pushing or deploying. Never deploy to production without explicit confirmation.
