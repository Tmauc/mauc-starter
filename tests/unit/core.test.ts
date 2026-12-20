import fs from "node:fs";
import path from "node:path";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { SITE_CONFIG } from "../../src/config/site";
import {
  detectPreferredLocale,
  LOCALE_COOKIE_NAME,
  parseAcceptLanguage,
} from "../../src/i18n/detect";
import { buildAlternateLinks, isKnownPublicPath, localizedPath } from "../../src/i18n/registry";
import { hashSourceText, mergeMessageOverrides, t } from "../../src/i18n/translator";
import { translateEntriesBatch } from "../../src/lib/ai/translator";
import { callWorkersAiRaw } from "../../src/lib/ai/workersAi";
import {
  constantTimeEqual,
  hashPasswordPbkdf2,
  signSessionToken,
  verifyPasswordPbkdf2,
  verifySessionToken,
} from "../../src/lib/auth/crypto";
import {
  applySecurityHeaders,
  PERMISSIONS_POLICY,
  PUBLIC_SECURITY_CSP,
} from "../../src/lib/security/headers";
import {
  hashDailyIdentifier,
  PayloadTooLargeError,
  readJsonWithLimit,
  verifySameOriginMutation,
} from "../../src/lib/security/requestGuard";
import { normalizeSiteOrigin, parseDailyCap } from "../../src/lib/server/env";

describe("Security primitives", () => {
  it("hashes and verifies PBKDF2-SHA256 passwords", async () => {
    const hash = await hashPasswordPbkdf2("correct-horse-battery-staple");
    expect(hash.startsWith("pbkdf2_sha256$100000$")).toBe(true);
    expect(await verifyPasswordPbkdf2("correct-horse-battery-staple", hash)).toBe(true);
    expect(await verifyPasswordPbkdf2("wrong-passphrase", hash)).toBe(false);
    expect(await verifyPasswordPbkdf2("anything", "malformed-hash")).toBe(false);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
  });

  it("signs and verifies HMAC-SHA256 admin session tokens with version binding", async () => {
    const secret = "test-session-secret-at-least-32-chars-long";
    const token = await signSessionToken(secret, "1", 3600);
    expect(await verifySessionToken(token, secret, "1")).toBe(true);
    expect(await verifySessionToken(token, secret, "2")).toBe(false);
    expect(await verifySessionToken(token, "wrong-secret", "1")).toBe(false);
    expect(await verifySessionToken(`${token}tampered`, secret, "1")).toBe(false);
  });

  it("enforces exact application/json media type, same-origin CSRF, and 413 byte limits", async () => {
    const goodReq = new Request("https://example.com/api/t", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Origin: "https://example.com",
        "Sec-Fetch-Site": "same-origin",
      },
      body: JSON.stringify({ ok: true }),
    });
    expect(verifySameOriginMutation(goodReq, "https://example.com").ok).toBe(true);
    expect(await readJsonWithLimit(goodReq, 128)).toEqual({ ok: true });

    const lookalikeType = new Request("https://example.com/api/t", {
      method: "POST",
      headers: { "Content-Type": "application/json-evil" },
      body: "{}",
    });
    expect(verifySameOriginMutation(lookalikeType, "https://example.com").ok).toBe(false);

    const crossSite = new Request("https://example.com/api/t", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
        "Sec-Fetch-Site": "cross-site",
      },
      body: "{}",
    });
    expect(verifySameOriginMutation(crossSite, "https://example.com").ok).toBe(false);

    const oversized = new Request("https://example.com/api/t", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(500) }),
    });
    await expect(readJsonWithLimit(oversized, 64)).rejects.toBeInstanceOf(PayloadTooLargeError);
  });

  it("keeps static public/_headers aligned with runtime security headers and rotates daily hashes", async () => {
    const staticHeaders = fs.readFileSync(path.resolve("public/_headers"), "utf8");
    expect(staticHeaders).toContain(`Content-Security-Policy: ${PUBLIC_SECURITY_CSP}`);
    expect(staticHeaders).toContain(`Permissions-Policy: ${PERMISSIONS_POLICY}`);

    const pubHeaders = new Headers();
    applySecurityHeaders(pubHeaders, { isApi: false, isAdmin: false, isHttps: true });
    expect(pubHeaders.get("Content-Security-Policy")).toBe(PUBLIC_SECURITY_CSP);
    expect(pubHeaders.get("Strict-Transport-Security")).toBe("max-age=63072000");

    const apiHeaders = new Headers();
    applySecurityHeaders(apiHeaders, { isApi: true, isAdmin: false, isHttps: false });
    expect(apiHeaders.get("Content-Security-Policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(apiHeaders.get("X-Robots-Tag")).toContain("noindex");

    const day1 = await hashDailyIdentifier("1.2.3.4", "pepper", "2026-12-20");
    const day2 = await hashDailyIdentifier("1.2.3.4", "pepper", "2026-12-21");
    expect(day1).not.toBe(day2);
  });

  it("validates SITE_URL origin with safe fallback order and fails closed on invalid daily AI caps", () => {
    expect(normalizeSiteOrigin("https://site.example/some/path?x=1")).toBe("https://site.example");
    expect(normalizeSiteOrigin(undefined, "https://fallback.example/page")).toBe(
      "https://fallback.example",
    );
    expect(normalizeSiteOrigin("javascript:alert(1)", "https://fallback.example")).toBe(
      "https://fallback.example",
    );
    expect(normalizeSiteOrigin("javascript:alert(1)", "ftp://invalid.example")).toBe(
      SITE_CONFIG.defaultSiteUrl,
    );
    expect(normalizeSiteOrigin("javascript:alert(1)")).toBe(SITE_CONFIG.defaultSiteUrl);
    expect(parseDailyCap(undefined)).toBe(200);
    expect(parseDailyCap("50")).toBe(50);
    expect(parseDailyCap("not-a-number")).toBe(0);
    expect(parseDailyCap("-5")).toBe(0);
  });
});

describe("i18n & Workers AI translator contract", () => {
  it("negotiates locale, checks known public routes, and builds alternate links", () => {
    expect(parseAcceptLanguage("de-DE,fr-FR;q=0.9,en;q=0.5")).toBe("fr");
    expect(
      detectPreferredLocale({
        cookieHeader: `${LOCALE_COOKIE_NAME}=fr`,
        acceptLanguage: "en-US",
        userAgent: "Mozilla/5.0",
      }),
    ).toBe("fr");
    expect(
      detectPreferredLocale({
        cookieHeader: `${LOCALE_COOKIE_NAME}=fr`,
        acceptLanguage: "fr-FR",
        userAgent: "Googlebot/2.1",
      }),
    ).toBe("en");
    expect(localizedPath("fr", "privacy")).toBe("/fr/privacy");
    expect(isKnownPublicPath("/fr/privacy")).toBe(true);
    expect(isKnownPublicPath("/arbitrary?email=a@b.com")).toBe(false);
    expect(buildAlternateLinks("https://example.com", "")).toHaveLength(3);
  });

  it("merges overrides, interpolates params, and hashes source strings deterministically", () => {
    const merged = mergeMessageOverrides("en", new Map([["hero.title", "Custom headline"]]));
    expect(t(merged, "hero.title")).toBe("Custom headline");
    expect(t(merged, "legal.publisherBody", { authorName: "Alice", contactEmail: "a@b.com" })).toBe(
      "Published by Alice. Contact: a@b.com.",
    );
    expect(hashSourceText("hello")).toBe(hashSourceText("hello"));
    expect(hashSourceText("hello")).not.toBe(hashSourceText("world"));
  });

  it("enforces known keys, placeholder preservation, and HTML rejection in Workers AI translator", async () => {
    let capturedSchema: unknown = null;
    const binding = {
      run: (_model: string, inputs: Record<string, unknown>) => {
        capturedSchema = inputs.response_format;
        return Promise.resolve({
          response: JSON.stringify({
            "legal.publisherBody": "Édité par {authorName}. Contact : {contactEmail}.",
          }),
        });
      },
    };
    const res = await Effect.runPromise(
      translateEntriesBatch(
        { "legal.publisherBody": "Published by {authorName}. Contact: {contactEmail}." },
        "en",
        "fr",
        { binding, model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" },
      ),
    );
    expect(res.translated["legal.publisherBody"]).toContain("{authorName}");
    expect(capturedSchema).toMatchObject({ type: "json_schema" });

    // Reject dropped placeholders
    const droppedPlaceholder = {
      run: () =>
        Promise.resolve({
          response: JSON.stringify({ "legal.publisherBody": "Édité par quelqu'un sans variable." }),
        }),
    };
    const badPlaceholder = await Effect.runPromise(
      Effect.result(
        translateEntriesBatch(
          { "legal.publisherBody": "Published by {authorName}. Contact: {contactEmail}." },
          "en",
          "fr",
          { binding: droppedPlaceholder, model: "m" },
        ),
      ),
    );
    expect(badPlaceholder._tag).toBe("Failure");

    // Reject unknown keys and HTML output
    const unknownKey = await Effect.runPromise(
      Effect.result(
        translateEntriesBatch({ "unknown.fake": "Hello" }, "en", "fr", { binding, model: "m" }),
      ),
    );
    expect(unknownKey._tag).toBe("Failure");

    const htmlBinding = {
      run: () => Promise.resolve({ response: JSON.stringify({ "hero.title": "<b>Unsafe</b>" }) }),
    };
    const badHtml = await Effect.runPromise(
      Effect.result(
        translateEntriesBatch({ "hero.title": "Safe title" }, "en", "fr", {
          binding: htmlBinding,
          model: "m",
        }),
      ),
    );
    expect(badHtml._tag).toBe("Failure");

    const raw = await Effect.runPromise(
      callWorkersAiRaw({ binding, model: "m" }, "sys", "usr", { timeoutMs: 2000 }),
    );
    expect(raw).toContain("{authorName}");
  });
});
