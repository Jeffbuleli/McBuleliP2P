import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { CANONICAL_PRODUCTION_ORIGIN } from "@/lib/app-url";
import { corsHeaders, resolveAllowedCorsOrigin } from "@/lib/cors";
import {
  applySecurityHeaders,
  isPiSandboxLocalDevHost,
} from "@/lib/security-headers";

function requestHostname(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded || request.headers.get("host") || "";
  return host.split(":")[0].toLowerCase();
}
import {
  middlewareApiRateLimit,
  shouldMiddlewareThrottleApi,
} from "@/lib/middleware-api-rate-limit";

const CANONICAL_HOST = new URL(CANONICAL_PRODUCTION_ORIGIN).hostname;

/** Legacy hosts → single PWA origin (avoids duplicate home-screen apps). */
const LEGACY_HOSTS = new Set([
  "mcbuleli.online",
  "www.mcbuleli.online",
  "mcbuleli.org",
  "www.mcbuleli.org",
  "www.mcbuleli.com",
]);

export function middleware(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase() ?? "";
  const rawPathname = request.nextUrl.pathname;

  if (
    process.env.NODE_ENV !== "production" &&
    isPiSandboxLocalDevHost(host) &&
    request.method === "OPTIONS" &&
    request.headers.get("access-control-request-private-network") === "true"
  ) {
    const preflight = new NextResponse(null, { status: 204 });
    const origin = request.headers.get("origin");
    if (origin) {
      preflight.headers.set("Access-Control-Allow-Origin", origin);
      preflight.headers.set(
        "Access-Control-Allow-Methods",
        "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
      );
      const reqHeaders = request.headers.get("access-control-request-headers");
      if (reqHeaders) {
        preflight.headers.set("Access-Control-Allow-Headers", reqHeaders);
      }
      preflight.headers.set("Vary", "Origin");
    }
    preflight.headers.set("Access-Control-Allow-Private-Network", "true");
    applySecurityHeaders(preflight.headers, host);
    return preflight;
  }

  // Related Origin Requests: browsers fetch this on the RP ID host (mcbuleli.org).
  // Must not redirect to .com or passkey reuse across domains breaks.
  if (
    rawPathname === "/.well-known/webauthn" ||
    rawPathname === "/.well-known/webauthn/" ||
    rawPathname === "/.well-known/pi.toml"
  ) {
    const passthrough = NextResponse.next();
    applySecurityHeaders(passthrough.headers, requestHostname(request));
    return passthrough;
  }

  if (LEGACY_HOSTS.has(host)) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.host = CANONICAL_HOST;
    return NextResponse.redirect(url, 308);
  }

  let pathname = rawPathname;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    pathname = rawPathname;
  }

  // Short profile links: /@ceo, /%40ceo, /u/ceo → /community/u/ceo
  const atHandle =
    pathname.match(/^\/@([a-z][a-z0-9_]{2,31})$/i) ||
    rawPathname.match(/^\/%40([a-z][a-z0-9_]{2,31})$/i) ||
    pathname.match(/^\/u\/([a-z][a-z0-9_]{2,31})$/i);
  if (atHandle) {
    const url = request.nextUrl.clone();
    url.pathname = `/community/u/${atHandle[1].toLowerCase()}`;
    const rewritten = NextResponse.rewrite(url);
    applySecurityHeaders(rewritten.headers, requestHostname(request));
    return rewritten;
  }

  const isApi = pathname.startsWith("/api/");

  if (
    isApi &&
    shouldMiddlewareThrottleApi(pathname, request.method)
  ) {
    const ip =
      request.headers.get("cf-connecting-ip")?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ||
      "unknown";
    const retryAfter = middlewareApiRateLimit(pathname, ip);
    if (retryAfter !== null) {
      const limited = NextResponse.json(
        { message: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfter) },
        },
      );
      applySecurityHeaders(limited.headers, requestHostname(request));
      return limited;
    }
  }

  const allowedOrigin = isApi
    ? resolveAllowedCorsOrigin(request.headers.get("origin"))
    : null;

  if (isApi && request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    applySecurityHeaders(preflight.headers, requestHostname(request));
    for (const [key, value] of Object.entries(corsHeaders(allowedOrigin))) {
      preflight.headers.set(key, value);
    }
    return preflight;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(
    "x-pathname",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  applySecurityHeaders(response.headers, requestHostname(request));

  if (isApi && allowedOrigin) {
    for (const [key, value] of Object.entries(corsHeaders(allowedOrigin))) {
      response.headers.set(key, value);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|brand/|sw.js|manifest.webmanifest|assets/).*)",
  ],
};
