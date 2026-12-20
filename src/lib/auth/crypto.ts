const encoder = new TextEncoder();
const decoder = new TextDecoder();

const PBKDF2_ITERATIONS = 100_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const padded =
      value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function derivePbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(derived)}`;
}

export async function verifyPasswordPbkdf2(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  const fallbackSalt = new Uint8Array(16);
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") {
    await derivePbkdf2(password, fallbackSalt, PBKDF2_ITERATIONS);
    return false;
  }
  const iters = Number(parts[1]);
  const salt = fromBase64Url(parts[2] ?? "");
  const expected = fromBase64Url(parts[3] ?? "");
  if (
    !salt ||
    !expected ||
    !Number.isInteger(iters) ||
    iters < 10_000 ||
    iters > PBKDF2_ITERATIONS
  ) {
    await derivePbkdf2(password, fallbackSalt, PBKDF2_ITERATIONS);
    return false;
  }
  const derived = await derivePbkdf2(password, salt, iters);
  return constantTimeEqual(derived, expected);
}

interface SessionPayload {
  readonly sub: "admin";
  readonly iat: number;
  readonly exp: number;
  readonly v: string;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSessionToken(
  secret: string,
  version: string,
  ttlSeconds = 28_800,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { sub: "admin", iat: now, exp: now + ttlSeconds, v: version };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
  return `${body}.${toBase64Url(sig)}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
  expectedVersion: string,
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [body = "", sigB64 = ""] = parts;
  const sig = fromBase64Url(sigB64);
  if (!sig) return false;
  const key = await importHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    "HMAC",
    key,
    sig as BufferSource,
    encoder.encode(body),
  );
  if (!validSig) return false;
  const rawBytes = fromBase64Url(body);
  if (!rawBytes) return false;
  try {
    const parsed = JSON.parse(decoder.decode(rawBytes)) as Partial<SessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    return (
      parsed.sub === "admin" &&
      parsed.v === expectedVersion &&
      typeof parsed.exp === "number" &&
      typeof parsed.iat === "number" &&
      parsed.exp > now &&
      parsed.iat <= now + 30
    );
  } catch {
    return false;
  }
}
