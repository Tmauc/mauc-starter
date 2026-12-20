import { Effect, Layer } from "effect";
import { mergeMessageOverrides } from "../../i18n/translator";
import type { Locale, MessageDict } from "../../i18n/types";
import { SqlDriverTag } from "../db/driver";
import { getI18nOverridesMap } from "../db/i18nRepo";
import { resolveSqlDriver } from "../db/runtime";
import { normalizeSiteOrigin, readServerEnv } from "./env";

export interface PublicPageData {
  readonly locale: Locale;
  readonly messages: MessageDict;
  readonly siteUrl: string;
}

export async function loadPublicPageData(
  locals: App.Locals | undefined,
  locale: Locale,
  requestUrl?: URL,
): Promise<PublicPageData> {
  const env = readServerEnv(locals);
  let overrides = new Map<string, string>();
  try {
    const driver = await resolveSqlDriver(env);
    overrides = await Effect.runPromise(
      getI18nOverridesMap(locale).pipe(Effect.provide(Layer.succeed(SqlDriverTag, driver))),
    );
  } catch (err) {
    console.warn("Public i18n D1 lookup failed, falling back to static messages", err);
  }

  return {
    locale,
    messages: mergeMessageOverrides(locale, overrides),
    siteUrl: normalizeSiteOrigin(env.SITE_URL, requestUrl?.origin),
  };
}
