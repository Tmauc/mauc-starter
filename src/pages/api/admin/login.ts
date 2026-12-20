import type { APIRoute } from "astro";
import { Effect, Schema } from "effect";
import { buildAdminSetCookie } from "../../../lib/auth/adminAuth";
import { signSessionToken, verifyPasswordPbkdf2 } from "../../../lib/auth/crypto";
import { checkSlidingRateLimit } from "../../../lib/db/rateLimitRepo";
import { runDb } from "../../../lib/db/runtime";
import {
  extractTrustedIp,
  hashDailyIdentifier,
  PayloadTooLargeError,
  readJsonWithLimit,
} from "../../../lib/security/requestGuard";
import { readServerEnv } from "../../../lib/server/env";

const LoginSchema = Schema.Struct({
  password: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(160)),
});

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const env = readServerEnv();
  if (!env.ADMIN_PASSWORD_HASH || !env.ADMIN_SESSION_SECRET || !env.RATE_LIMIT_SECRET) {
    return Response.json({ error: "Service unavailable" }, { status: 503 });
  }

  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 1024);
  } catch (err) {
    const status = err instanceof PayloadTooLargeError ? 413 : 400;
    return Response.json(
      { error: status === 413 ? "Payload too large" : "Invalid request" },
      { status },
    );
  }

  const decoded = Effect.runSync(
    Effect.result(Schema.decodeUnknownEffect(LoginSchema)(raw, { onExcessProperty: "error" })),
  );
  if (decoded._tag === "Failure") {
    return Response.json({ error: "Invalid credentials format" }, { status: 400 });
  }

  const rawIp = extractTrustedIp(request, clientAddress, import.meta.env.DEV);
  const ipHash = await hashDailyIdentifier(rawIp, env.RATE_LIMIT_SECRET);

  const rl = await runDb(
    checkSlidingRateLimit({
      bucket: "admin_login",
      ipHash,
      windowMs: 900_000,
      maxHits: 5,
    }),
  );
  if (!rl.allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later.", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const valid = await verifyPasswordPbkdf2(decoded.success.password, env.ADMIN_PASSWORD_HASH);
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
