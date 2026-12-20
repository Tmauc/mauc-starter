import { SITE_CONFIG } from "../../config/site";
import { readCookieValue } from "../../i18n/detect";
import { verifySessionToken } from "./crypto";

export interface AdminAuthEnv {
  readonly ADMIN_PASSWORD_HASH?: string;
  readonly ADMIN_SESSION_SECRET?: string;
  readonly ADMIN_SESSION_VERSION?: string;
  readonly CF_ACCESS_TEAM_DOMAIN?: string;
  readonly CF_ACCESS_AUD?: string;
}

function adminCookieName(isHttps: boolean): string {
  return isHttps ? `__Host-${SITE_CONFIG.cookiePrefix}_admin` : `${SITE_CONFIG.cookiePrefix}_admin`;
}

export function buildAdminSetCookie(token: string, isHttps: boolean, maxAge = 28_800): string {
  const name = adminCookieName(isHttps);
  const attrs = [`${name}=${token}`, "HttpOnly", "SameSite=Strict", "Path=/", `Max-Age=${maxAge}`];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

export function buildAdminClearCookie(isHttps: boolean): string {
  return buildAdminSetCookie("", isHttps, 0);
}

interface CfJwk {
  readonly kid?: string;
  readonly kty: string;
  readonly n?: string;
  readonly e?: string;
  readonly alg?: string;
}

interface AccessPayload {
  readonly aud?: string | readonly string[];
  readonly iss?: string;
  readonly exp?: number;
  readonly nbf?: number;
}

let cachedJwks: { readonly fetchedAt: number; readonly keys: readonly CfJwk[] } | null = null;

function decodeB64UrlBytes(input: string): Uint8Array | null {
  try {
    const padded =
      input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

async function fetchCfAccessKeys(
  teamDomain: string,
  forceRefresh = false,
): Promise<readonly CfJwk[]> {
  if (!forceRefresh && cachedJwks && Date.now() - cachedJwks.fetchedAt < 300_000) {
    return cachedJwks.keys;
  }
  const cleanHost = teamDomain.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const res = await fetch(`https://${cleanHost}/cdn-cgi/access/certs`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { readonly keys?: readonly CfJwk[] };
  const keys: readonly CfJwk[] = Array.isArray(data.keys) ? data.keys : [];
  cachedJwks = { fetchedAt: Date.now(), keys };
  return keys;
}

function isValidAccessPayload(
  payload: AccessPayload,
  teamDomain: string,
  expectedAud: string,
): boolean {
  const now = Math.floor(Date.now() / 1000);
  const cleanHost = teamDomain.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const validExp = typeof payload.exp === "number" && payload.exp > now;
  const validNbf = payload.nbf === undefined || payload.nbf <= now + 30;
  return (
    audList.includes(expectedAud) && payload.iss === `https://${cleanHost}` && validExp && validNbf
  );
}

async function verifyCloudflareAccessJwt(
  jwt: string,
  teamDomain: string,
  expectedAud: string,
): Promise<boolean> {
  const parts = jwt.split(".");
  if (parts.length !== 3) return false;
  const [headB64 = "", bodyB64 = "", sigB64 = ""] = parts;
  const headBytes = decodeB64UrlBytes(headB64);
  const bodyBytes = decodeB64UrlBytes(bodyB64);
  const sigBytes = decodeB64UrlBytes(sigB64);
  if (!headBytes || !bodyBytes || !sigBytes) return false;
  try {
    const header = JSON.parse(new TextDecoder().decode(headBytes)) as { readonly kid?: string };
    const payload = JSON.parse(new TextDecoder().decode(bodyBytes)) as AccessPayload;
    if (!isValidAccessPayload(payload, teamDomain, expectedAud)) return false;
    const keys = await fetchCfAccessKeys(teamDomain);
    const matching =
      keys.find((k) => k.kid === header.kid) ??
      (await fetchCfAccessKeys(teamDomain, true)).find((k) => k.kid === header.kid);
    if (!matching) return false;
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      matching as JsonWebKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      sigBytes as BufferSource,
      new TextEncoder().encode(`${headB64}.${bodyB64}`),
    );
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(
  request: Request,
  env: AdminAuthEnv,
  isHttps: boolean,
): Promise<boolean> {
  if (env.CF_ACCESS_TEAM_DOMAIN && env.CF_ACCESS_AUD) {
    const cfJwt = request.headers.get("cf-access-jwt-assertion");
    if (
      cfJwt &&
      (await verifyCloudflareAccessJwt(cfJwt, env.CF_ACCESS_TEAM_DOMAIN, env.CF_ACCESS_AUD))
    ) {
      return true;
    }
  }
  if (!env.ADMIN_SESSION_SECRET) return false;
  const token = readCookieValue(request.headers.get("cookie"), adminCookieName(isHttps));
  if (!token) return false;
  return verifySessionToken(token, env.ADMIN_SESSION_SECRET, env.ADMIN_SESSION_VERSION ?? "1");
}
