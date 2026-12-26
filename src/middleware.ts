import type { APIContext } from "astro";
import { defineMiddleware } from "astro:middleware";
import { detectPreferredLocale, LOCALE_COOKIE_NAME, readCookieValue } from "./i18n/detect";
import { DEFAULT_LOCALE, homePath, isLocale, localizedPath } from "./i18n/registry";
import type { SiteSubPath } from "./i18n/types";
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

function buildSafeSameOriginUrl(origin: string, rawPath: string, search: string): URL {
  const normalizedPath = `/${rawPath.replace(/^[/\\]+/, "")}`;
  const target = new URL(origin);
  target.pathname = normalizedPath;
  target.search = search;
  return target;
}

function extractSubPath(pathname: string): SiteSubPath {
  if (pathname.endsWith("/legal")) return "legal";
  if (pathname.endsWith("/privacy")) return "privacy";
  return "";
}

function maybeHandleLocaleSwitch(url: URL, isHttps: boolean): Response | null {
  const requested = url.searchParams.get("lang");
  if (!isLocale(requested)) return null;
  const subPath = extractSubPath(url.pathname);
  const clean = new URL(url.origin);
  clean.pathname = localizedPath(requested, subPath);
  const attrs = [
    `${LOCALE_COOKIE_NAME}=${requested}`,
    "Path=/",
    "Max-Age=31536000",
    "SameSite=Lax",
  ];
  if (isHttps) attrs.push("Secure");
  return new Response(null, {
    status: 302,
    headers: { Location: clean.toString(), "Set-Cookie": attrs.join("; ") },
  });
}

function maybeRedirectLocale(request: Request, url: URL, isHttps: boolean): Response | null {
  if (request.method === "GET") {
    const switched = maybeHandleLocaleSwitch(url, isHttps);
    if (switched) return switched;
  }
  if (url.pathname === "/en" || url.pathname.startsWith("/en/")) {
    const rest = url.pathname.slice(3) || "/";
    const target = buildSafeSameOriginUrl(url.origin, rest, url.search);
    return Response.redirect(target, 301);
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

  const target = buildSafeSameOriginUrl(url.origin, homePath(preferred), url.search);
  return new Response(null, {
    status: 302,
    headers: { Location: target.toString(), Vary: "Accept-Language, Cookie" },
  });
}

const isAdminRoute = (path: string) =>
  path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/admin/");

async function checkAdminGate(
  { request, url, routePattern }: APIContext,
  flags: SecFlags,
): Promise<Response | null> {
  if (!flags.isAdmin || PUBLIC_ADMIN_PATHS.has(routePattern)) return null;
  const authed = await isAdminAuthenticated(request, readServerEnv(), flags.isHttps);
  if (authed) return null;
  if (flags.isApi) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.redirect(buildSafeSameOriginUrl(url.origin, "/admin/login", ""), 302);
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url } = context;
  const flags: SecFlags = {
    isHttps: url.protocol === "https:",
    isApi: url.pathname.startsWith("/api/"),
    // The address alone is not enough: Astro also serves /admin at /admin.html.
    isAdmin: isAdminRoute(url.pathname) || isAdminRoute(context.routePattern),
  };

  const localeRedirect = maybeRedirectLocale(request, url, flags.isHttps);
  if (localeRedirect) return finalizeResponse(localeRedirect, flags);

  if (flags.isApi && MUTATING_METHODS.has(request.method)) {
    const csrf = verifySameOriginMutation(request, url.origin);
    if (!csrf.ok) {
      return finalizeResponse(Response.json({ error: csrf.error }, { status: csrf.status }), flags);
    }
  }

  const adminDeny = await checkAdminGate(context, flags);
  if (adminDeny) return finalizeResponse(adminDeny, flags);

  try {
    const response = await next();
    const secured = finalizeResponse(response, flags);
    if (url.pathname === "/") secured.headers.append("Vary", "Accept-Language, Cookie");
    return secured;
  } catch (err) {
    console.error("Unhandled request error", err);
    const fallback = flags.isApi
      ? Response.json({ error: "Internal server error" }, { status: 500 })
      : new Response("Internal Server Error", { status: 500 });
    return finalizeResponse(fallback, flags);
  }
});
