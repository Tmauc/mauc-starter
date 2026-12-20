import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { detectPreferredLocale, parseAcceptLanguage } from "../../src/i18n/detect";
import { buildAlternateLinks, localizedPath } from "../../src/i18n/registry";
import { hashSourceText, mergeMessageOverrides, t } from "../../src/i18n/translator";
import { callWorkersAiRaw } from "../../src/lib/ai/workersAi";
import { translateEntriesBatch } from "../../src/lib/ai/translator";
import {
  constantTimeEqual,
  hashPasswordPbkdf2,
  signSessionToken,
  verifyPasswordPbkdf2,
  verifySessionToken,
} from "../../src/lib/auth/crypto";
import { applySecurityHeaders } from "../../src/lib/security/headers";
import { scrubPii } from "../../src/lib/security/piiScrubber";
import {
  hashDailyIdentifier,
  readJsonWithLimit,
  verifySameOriginMutation,
} from "../../src/lib/security/requestGuard";

describe("Security primitives", () => {
  it("hashes and verifies PBKDF2-SHA256 passwords in constant time", async () => {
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

  it("enforces same-origin JSON mutations and strict byte limits", async () => {
    const goodReq = new Request("https://example.com/api/t", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://example.com",
        "Sec-Fetch-Site": "same-origin",
      },
      body: JSON.stringify({ ok: true }),
    });
    expect(verifySameOriginMutation(goodReq, "https://example.com").ok).toBe(true);
    expect(await readJsonWithLimit(goodReq, 128)).toEqual({ ok: true });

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
    await expect(readJsonWithLimit(oversized, 64)).rejects.toThrow(/exceeds byte limit/);
  });

  it("applies strict CSP/HSTS headers, scrubs PII, and rotates daily hashes", async () => {
    const pubHeaders = new Headers();
    applySecurityHeaders(pubHeaders, { isApi: false, isAdmin: false, isHttps: true });
    expect(pubHeaders.get("Content-Security-Policy")).toContain("object-src 'none'");
    expect(pubHeaders.get("Content-Security-Policy")).not.toContain("huggingface");
    expect(pubHeaders.get("Strict-Transport-Security")).toContain("max-age=63072000");

    const apiHeaders = new Headers();
    applySecurityHeaders(apiHeaders, { isApi: true, isAdmin: false, isHttps: false });
    expect(apiHeaders.get("Content-Security-Policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(apiHeaders.get("X-Robots-Tag")).toContain("noindex");

    const scrubbed = scrubPii(
      "Email me at test@example.com from 192.168.1.42 with Bearer abcdef1234567890",
    );
    expect(scrubbed).not.toContain("test@example.com");
    expect(scrubbed).not.toContain("192.168.1.42");
    expect(scrubbed).not.toContain("abcdef1234567890");

    const day1 = await hashDailyIdentifier("1.2.3.4", "pepper", "2026-12-20");
    const day2 = await hashDailyIdentifier("1.2.3.4", "pepper", "2026-12-21");
    expect(day1).not.toBe(day2);
  });
});

describe("i18n & optional Workers AI translator", () => {
  it("negotiates locale with crawler bypass, cookie priority, and Accept-Language ranking", () => {
    expect(parseAcceptLanguage("de-DE,fr-FR;q=0.9,en;q=0.5")).toBe("fr");
    expect(
      detectPreferredLocale({
        cookieHeader: "mauc_starter_locale=fr",
        acceptLanguage: "en-US",
        userAgent: "Mozilla/5.0",
      }),
    ).toBe("fr");
    expect(
      detectPreferredLocale({
        cookieHeader: "mauc_starter_locale=fr",
        acceptLanguage: "fr-FR",
        userAgent: "Googlebot/2.1",
      }),
    ).toBe("en");
    expect(localizedPath("fr", "privacy")).toBe("/fr/privacy");
    expect(buildAlternateLinks("https://example.com", "")).toHaveLength(3);
  });

  it("merges D1 overrides, interpolates params, and hashes source strings deterministically", () => {
    const merged = mergeMessageOverrides("en", new Map([["hero.title", "Custom headline"]]));
    expect(t(merged, "hero.title")).toBe("Custom headline");
    expect(t(merged, "legal.publisherBody", { authorName: "Alice", contactEmail: "a@b.com" })).toBe(
      "Published by Alice. Contact: a@b.com.",
    );
    expect(hashSourceText("hello")).toBe(hashSourceText("hello"));
    expect(hashSourceText("hello")).not.toBe(hashSourceText("world"));
  });

  it("translates via Workers AI binding using json_schema and rejects unsafe HTML output", async () => {
    let capturedSchema: unknown = null;
    const binding = {
      run: (_model: string, inputs: Record<string, unknown>) => {
        capturedSchema = inputs.response_format;
        return Promise.resolve({
          response: JSON.stringify({ "hero.title": "Titre traduit proprement" }),
        });
      },
    };
    const res = await Effect.runPromise(
      translateEntriesBatch({ "hero.title": "Clean translated title" }, "en", "fr", {
        binding,
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      }),
    );
    expect(res.translated["hero.title"]).toBe("Titre traduit proprement");
    expect(capturedSchema).toMatchObject({ type: "json_schema" });

    const xssBinding = {
      run: () => Promise.resolve({ response: JSON.stringify({ k: "<script>alert(1)</script>" }) }),
    };
    const bad = await Effect.runPromise(
      Effect.either(
        translateEntriesBatch({ k: "Safe text" }, "en", "fr", { binding: xssBinding, model: "m" }),
      ),
    );
    expect(bad._tag).toBe("Left");

    const raw = await Effect.runPromise(
      callWorkersAiRaw({ binding, model: "m" }, "sys", "usr", { timeoutMs: 2000 }),
    );
    expect(raw).toContain("Titre traduit proprement");
  });
});
