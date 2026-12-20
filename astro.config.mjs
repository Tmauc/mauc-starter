import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import cloudflare from "@astrojs/cloudflare";
import tailwindcss from "@tailwindcss/vite";
import { SITE_CONFIG } from "./src/config/site.ts";
import { LOCALES } from "./src/i18n/types.ts";

export default defineConfig({
  site: SITE_CONFIG.defaultSiteUrl,
  output: "server",
  adapter: cloudflare({
    imageService: "compile",
  }),
  // The template never uses Astro.session. Without this, @astrojs/cloudflare enables a
  // Cloudflare KV session driver and a SESSION KV namespace gets provisioned at deploy.
  session: false,
  integrations: [react()],
  devToolbar: {
    enabled: false,
  },
  i18n: {
    defaultLocale: "en",
    locales: [...LOCALES],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
