import { SITE_CONFIG } from "../../config/site";

const encoder = new TextEncoder();

class PayloadTooLargeError extends Error {
  readonly status = 413;
  constructor() {
    super("Request payload exceeds byte limit");
  }
}

class InvalidJsonError extends Error {
  readonly status = 400;
  constructor() {
    super("Invalid JSON request body");
  }
}

export async function readJsonWithLimit(request: Request, maxBytes: number): Promise<unknown> {
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const parsedLen = Number(declared);
    if (!Number.isFinite(parsedLen) || parsedLen > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }
  const reader = request.body?.getReader();
  if (!reader) {
    throw new InvalidJsonError();
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(merged)) as unknown;
  } catch {
    throw new InvalidJsonError();
  }
}

export function verifySameOriginMutation(
  request: Request,
  expectedOrigin: string,
): { readonly ok: true } | { readonly ok: false; readonly status: number; readonly error: string } {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return { ok: false, status: 415, error: "Expected application/json content type" };
  }
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return { ok: false, status: 403, error: "Cross-site request blocked" };
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== expectedOrigin) {
    return { ok: false, status: 403, error: "Origin mismatch" };
  }
  return { ok: true };
}

export function extractTrustedIp(
  request: Request,
  clientAddress: string | undefined,
  isDev: boolean,
): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  if (isDev && clientAddress) return clientAddress;
  return "0.0.0.0";
}

export async function hashDailyIdentifier(
  rawValue: string,
  secret: string,
  dayIso?: string,
): Promise<string> {
  const day = dayIso ?? new Date().toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret || `${SITE_CONFIG.id}-default-daily-pepper`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(`${day}:${rawValue}`));
  return Array.from(new Uint8Array(sig).slice(0, 12))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
