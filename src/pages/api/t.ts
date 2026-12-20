import type { APIRoute } from "astro";
import { Effect, Layer, Schema } from "effect";
import { isLocale } from "../../i18n/registry";
import { recordPageView } from "../../lib/db/analyticsRepo";
import { SqlDriverTag } from "../../lib/db/driver";
import { checkSlidingRateLimit } from "../../lib/db/rateLimitRepo";
import { resolveSqlDriver } from "../../lib/db/runtime";
import {
  extractTrustedIp,
  hashDailyIdentifier,
  readJsonWithLimit,
} from "../../lib/security/requestGuard";
import { readServerEnv } from "../../lib/server/env";

const BeaconSchema = Schema.Struct({
  path: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(120)),
  locale: Schema.String.pipe(Schema.minLength(2), Schema.maxLength(8)),
  referrer: Schema.optional(Schema.String.pipe(Schema.maxLength(240))),
  deviceType: Schema.Literal("mobile", "tablet", "desktop"),
});

function extractHost(rawUrl: string | undefined): string {
  if (!rawUrl) return "";
  try {
    return new URL(rawUrl).hostname.slice(0, 80);
  } catch {
    return "";
  }
}

export const POST: APIRoute = async ({ request, locals, clientAddress }) => {
  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 1024);
  } catch {
    return new Response(null, { status: 204 });
  }
  const decoded = Effect.runSync(
    Effect.either(Schema.decodeUnknown(BeaconSchema)(raw, { onExcessProperty: "error" })),
  );
  if (decoded._tag === "Left") {
    return new Response(null, { status: 204 });
  }

  const env = readServerEnv(locals);
  const driver = await resolveSqlDriver(env);
  const layer = Layer.succeed(SqlDriverTag, driver);

  const rawIp = extractTrustedIp(request, clientAddress, import.meta.env.DEV);
  const ua = request.headers.get("user-agent") ?? "";
  const visitorHash = await hashDailyIdentifier(
    `${rawIp}:${ua.slice(0, 64)}`,
    env.RATE_LIMIT_SECRET ?? "",
  );

  const rl = await Effect.runPromise(
    checkSlidingRateLimit({
      bucket: "analytics",
      ipHash: visitorHash,
      windowMs: 60_000,
      maxHits: 60,
    }).pipe(Effect.provide(layer)),
  );
  if (!rl.allowed) return new Response(null, { status: 204 });

  const body = decoded.right;
  await Effect.runPromise(
    recordPageView({
      path: body.path.startsWith("/") ? body.path : "/",
      locale: isLocale(body.locale) ? body.locale : "en",
      referrerHost: extractHost(body.referrer),
      deviceType: body.deviceType,
      visitorHash,
    }).pipe(Effect.provide(layer)),
  );

  return new Response(null, { status: 204 });
};
