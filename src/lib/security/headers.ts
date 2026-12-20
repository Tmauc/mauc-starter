import { SITE_CONFIG } from "../../config/site";

const PUBLIC_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

const API_CSP = "default-src 'none'; frame-ancestors 'none'";

export const PERMISSIONS_POLICY =
  "microphone=(), camera=(), geolocation=(), payment=(), usb=(), bluetooth=(), accelerometer=(), gyroscope=(), magnetometer=(), interest-cohort=()";

export const PUBLIC_SECURITY_CSP = PUBLIC_CSP;

export function applySecurityHeaders(
  headers: Headers,
  options: { readonly isApi: boolean; readonly isAdmin: boolean; readonly isHttps: boolean },
): void {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  if (options.isHttps) {
    const hsts = SITE_CONFIG.hstsIncludeSubdomains
      ? "max-age=63072000; includeSubDomains; preload"
      : "max-age=63072000";
    headers.set("Strict-Transport-Security", hsts);
  }
  headers.set("Content-Security-Policy", options.isApi ? API_CSP : PUBLIC_CSP);
  if (options.isApi || options.isAdmin) {
    headers.set("Cache-Control", "no-store, private");
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
}
