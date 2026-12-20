import type { APIRoute } from "astro";
import { Effect, Layer, Schema } from "effect";
import { buildAdminSetCookie } from "../../../lib/auth/adminAuth";
import { signSessionToken, verifyPasswordPbkdf2 } from "../../../lib/auth/crypto";
import { SqlDriverTag } from "../../../lib/db/driver";
import { checkSlidingRateLimit } from "../../../lib/db/rateLimitRepo";
import { resolveSqlDriver } from "../../../lib/db/runtime";
import {
  extractTrustedIp,
  hashDailyIdentifier,
  readJsonWithLimit,
} from "../../../lib/security/requestGuard";
import { readServerEnv } from "../../../lib/server/env";

const LoginSchema = Schema.Struct({
  password: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(160)),
});

export const POST: APIRoute = async ({ request, locals, url, clientAddress }) => {
  const env = readServerEnv(locals);
  if (!env.ADMIN_PASSWORD_HASH || !env.ADMIN_SESSION_SECRET) {
    return Response.json({ error: "Service unavailable" }, { status: 503 });
  }

  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 1024);
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const decoded = Effect.runSync(
    Effect.either(Schema.decodeUnknown(LoginSchema)(raw, { onExcessProperty: "error" })),
  );
  if (decoded._tag === "Left") {
    return Response.json({ error: "Invalid credentials format" }, { status: 400 });
  }

  const driver = await resolveSqlDriver(env);
  const layer = Layer.succeed(SqlDriverTag, driver);
  const rawIp = extractTrustedIp(request, clientAddress, import.meta.env.DEV);
  const ipHash = await hashDailyIdentifier(rawIp, env.RATE_LIMIT_SECRET ?? "");

  const rl = await Effect.runPromise(
    checkSlidingRateLimit({
      bucket: "admin_login",
      ipHash,
      windowMs: 900_000,
      maxHits: 5,
    }).pipe(Effect.provide(layer)),
  );
  if (!rl.allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later.", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const valid = await verifyPasswordPbkdf2(decoded.right.password, env.ADMIN_PASSWORD_HASH);
  if (!valid) {
    return Response.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const token = await signSessionToken(env.ADMIN_SESSION_SECRET, env.ADMIN_SESSION_VERSION ?? "1");
  const isHttps = url.protocol === "https:";
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { "Set-Cookie": buildAdminSetCookie(token, isHttps) },
    },
  );
};
