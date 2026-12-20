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
    platformProxy: {
      enabled: true,
      remoteBindings: false,
    },
    imageService: "compile",
  }),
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
