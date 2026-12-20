import { defineMiddleware } from "astro:middleware";
import { detectPreferredLocale, LOCALE_COOKIE_NAME, readCookieValue } from "./i18n/detect";
import { DEFAULT_LOCALE, homePath } from "./i18n/registry";
import { isAdminAuthenticated } from "./lib/auth/adminAuth";
import { applySecurityHeaders } from "./lib/security/headers";
import { verifySameOriginMutation } from "./lib/security/requestGuard";
import { readServerEnv } from "./lib/server/env";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const PUBLIC_ADMIN_PATHS = new Set(["/admin/login", "/api/admin/login", "/api/admin/logout"]);

interface SecFlags {
  readonly isApi: boolean;
  readonly isAdmin: boolean;
  readonly isHttps: boolean;
}

function finalizeResponse(response: Response, flags: SecFlags): Response {
  const cloned = new Response(response.body, response);
  applySecurityHeaders(cloned.headers, flags);
  return cloned;
}

function maybeRedirectLocale(request: Request, url: URL): Response | null {
  if (url.pathname === "/en" || url.pathname.startsWith("/en/")) {
    const rest = url.pathname.slice(3) || "/";
    return Response.redirect(new URL(`${rest}${url.search}`, url.origin), 301);
  }
  if (url.pathname !== "/" || request.method !== "GET") return null;

  const cookieHeader = request.headers.get("cookie");
  const explicitCookie = readCookieValue(cookieHeader, LOCALE_COOKIE_NAME);
  const preferred = detectPreferredLocale({
    cookieHeader,
    acceptLanguage: request.headers.get("accept-language"),
    userAgent: request.headers.get("user-agent"),
  });
  if (preferred === DEFAULT_LOCALE || explicitCookie === DEFAULT_LOCALE) return null;

  const target = new URL(`${homePath(preferred)}${url.search}`, url.origin);
  return new Response(null, {
    status: 302,
    headers: { Location: target.toString(), Vary: "Accept-Language, Cookie" },
  });
}

async function checkAdminGate(
  request: Request,
  url: URL,
  locals: App.Locals,
  flags: SecFlags,
): Promise<Response | null> {
  if (!flags.isAdmin || PUBLIC_ADMIN_PATHS.has(url.pathname)) return null;
  const authed = await isAdminAuthenticated(request, readServerEnv(locals), flags.isHttps);
  if (authed) return null;
  if (flags.isApi) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.redirect(new URL("/admin/login", url.origin), 302);
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url, locals } = context;
  const flags: SecFlags = {
    isHttps: url.protocol === "https:",
    isApi: url.pathname.startsWith("/api/"),
    isAdmin: url.pathname.startsWith("/admin") || url.pathname.startsWith("/api/admin/"),
  };

  const localeRedirect = maybeRedirectLocale(request, url);
  if (localeRedirect) return finalizeResponse(localeRedirect, flags);

  if (flags.isApi && MUTATING_METHODS.has(request.method)) {
    const csrf = verifySameOriginMutation(request, url.origin);
    if (!csrf.ok) {
      return finalizeResponse(Response.json({ error: csrf.error }, { status: csrf.status }), flags);
    }
  }

  const adminDeny = await checkAdminGate(request, url, locals, flags);
  if (adminDeny) return finalizeResponse(adminDeny, flags);

  const response = await next();
  const secured = finalizeResponse(response, flags);
  if (url.pathname === "/") secured.headers.append("Vary", "Accept-Language, Cookie");
  return secured;
});
