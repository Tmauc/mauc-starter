import { bindings, defineConfig } from "cf/config";

// Replace with the ID returned by `cf d1 create` for your database.
const D1_DATABASE_ID = "00000000-0000-0000-0000-000000000000";

export default defineConfig((ctx) => ({
  worker: {
    // Keep in sync with SITE_CONFIG.id (checked by tests/unit/rebrand.test.ts).
    name: "mauc-starter",
    compatibilityDate: "2025-09-01",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
    env: {
      // Workers AI has no local simulator: keep it out of `astro dev` so local
      // development needs no Cloudflare credentials. /admin hides AI translation without it.
      ...(ctx.mode === "development" ? {} : { AI: bindings.ai() }),
      DB: bindings.d1({ name: "mauc-starter-db", id: D1_DATABASE_ID }),
      WORKERS_AI_MODEL: bindings.text("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
      ADMIN_SESSION_VERSION: bindings.text("1"),
      DAILY_AI_TRANSLATION_CAP: bindings.text("200"),
      // Values live outside this file: `.dev.vars` (or `.env` and the process environment
      // when there is no `.dev.vars`) in development, `cf workers secrets update` in production.
      ADMIN_PASSWORD_HASH: bindings.secret(),
      ADMIN_SESSION_SECRET: bindings.secret(),
      RATE_LIMIT_SECRET: bindings.secret(),
    },
  },
}));
