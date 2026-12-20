import { Effect, Layer } from "effect";
import { SITE_CONFIG } from "../../config/site";
import { mergeMessageOverrides } from "../../i18n/translator";
import type { Locale, MessageDict } from "../../i18n/types";
import { SqlDriverTag } from "../db/driver";
import { getI18nOverridesMap } from "../db/i18nRepo";
import { resolveSqlDriver } from "../db/runtime";
import { readServerEnv } from "./env";

export interface PublicPageData {
  readonly locale: Locale;
  readonly messages: MessageDict;
  readonly siteUrl: string;
}

export async function loadPublicPageData(
  locals: App.Locals | undefined,
  locale: Locale,
): Promise<PublicPageData> {
  const env = readServerEnv(locals);
  const driver = await resolveSqlDriver(env);
  const layer = Layer.succeed(SqlDriverTag, driver);

  const overrides = await Effect.runPromise(
    getI18nOverridesMap(locale).pipe(
      Effect.provide(layer),
      Effect.catchAll(() => Effect.succeed(new Map<string, string>())),
    ),
  );

  return {
    locale,
    messages: mergeMessageOverrides(locale, overrides),
    siteUrl: env.SITE_URL ?? SITE_CONFIG.defaultSiteUrl,
  };
}
