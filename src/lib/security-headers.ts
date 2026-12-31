/**
 * Central security response headers (middleware + next.config backup).
 * CSP domains must match legitimate third-party embeds (Turnstile, Didit KYC, Jitsi, Pi, R2).
 */
import { mediaPublicOrigins } from "./media-url-config";

/** Hostnames served as Pi Browser / PiNet frontends (iframe from *.pinet.com). */
export const PI_BROWSER_APP_HOSTS = new Set([
  "mcbuleli.com",
  "pi-test2.mcbuleli.com",
  "pi-test.mcbuleli.com",
]);

export function isPiBrowserAppHost(hostname: string): boolean {
  return PI_BROWSER_APP_HOSTS.has(hostname.split(":")[0].toLowerCase());
}

/** `npm run dev` on loopback — loaded inside https://sandbox.minepi.com iframe (Staging only). */
export function isPiSandboxLocalDevHost(hostname: string): boolean {
  if (process.env.NODE_ENV === "production") return false;
  const h = hostname.split(":")[0].toLowerCase();
  return h === "localhost" || h === "127.0.0.1";
}

/** PiNet / Pi Sandbox may iframe this origin (no X-Frame-Options DENY; CSP frame-ancestors). */
export function allowsPiIframeEmbed(hostname: string): boolean {
  return isPiBrowserAppHost(hostname) || isPiSandboxLocalDevHost(hostname);
}

export function buildContentSecurityPolicy(opts?: {
  piBrowserApp?: boolean;
}): string {
  const piBrowserApp = opts?.piBrowserApp === true;
  const mediaOrigins = mediaPublicOrigins();
  const imgSources = [
    "'self'",
    "data:",
    "blob:",
    // Hackathon gallery + community objects on R2 public buckets (*.r2.dev)
    "https://*.r2.dev",
    "https://img.youtube.com",
    "https://i.ytimg.com",
    "https://images.unsplash.com",
    "https://plus.unsplash.com",
    "https://images.pexels.com",
    "https://picsum.photos",
    "https://fastly.picsum.photos",
    ...mediaOrigins,
  ];
  const mediaSources = ["'self'", "blob:", ...mediaOrigins];
  /** React / Turbopack need eval() in development for callstack reconstruction. Never in prod. */
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(process.env.NODE_ENV !== "production" ? ["'unsafe-eval'"] : []),
    ...(piBrowserApp ? ["https://sdk.minepi.com"] : []),
    "https://challenges.cloudflare.com",
    "https://www.youtube.com",
    "https://www.tiktok.com",
    "https://platform.twitter.com",
    "https://www.instagram.com",
  ].join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSources.join(" ")}`,
    `media-src ${mediaSources.join(" ")}`,
    "font-src 'self' data:",
    [
      "connect-src 'self'",
      "wss://live.mcbuleli.org",
      "https://api.minepi.com",
      "https://sandbox.minepi.com",
      ...(piBrowserApp ? ["https://socialchain.app"] : []),
      "https://challenges.cloudflare.com",
      "https://verification.didit.me",
      "https://verify.didit.me",
      ...mediaOrigins,
    ].join(" "),
    [
      "frame-src 'self'",
      "https://challenges.cloudflare.com",
      "https://verification.didit.me",
      "https://verify.didit.me",
      "https://live.mcbuleli.org",
      "https://www.youtube.com",
      "https://youtube.com",
      "https://www.youtube-nocookie.com",
      "https://www.tiktok.com",
      "https://platform.twitter.com",
      "https://www.facebook.com",
      "https://facebook.com",
      "https://www.instagram.com",
      "https://instagram.com",
      "https://t.me",
      "https://telegram.org",
    ].join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(piBrowserApp
      ? [
          "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com",
        ]
      : []),
  ].join("; ");
}

export function securityResponseHeaders(hostname?: string): Record<string, string> {
  const piBrowserApp = hostname ? allowsPiIframeEmbed(hostname) : false;
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildContentSecurityPolicy({ piBrowserApp }),
    "Strict-Transport-Security":
      "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      'camera=(self "https://verification.didit.me" "https://verify.didit.me" "https://live.mcbuleli.org"), microphone=(self "https://verification.didit.me" "https://verify.didit.me" "https://live.mcbuleli.org"), geolocation=(), payment=(self)',
  };

  if (piBrowserApp) {
    // Pi Browser loads frontend_url inside PiNet — X-Frame-Options DENY → ERR_BLOCKED_BY_RESPONSE.
    if (hostname && isPiSandboxLocalDevHost(hostname)) {
      // Chrome Private Network Access: https://sandbox.minepi.com → http://localhost iframe.
      headers["Access-Control-Allow-Private-Network"] = "true";
    }
  } else {
    headers["X-Frame-Options"] = "DENY";
    headers["Cross-Origin-Opener-Policy"] = "same-origin";
    headers["Cross-Origin-Resource-Policy"] = "same-origin";
  }

  return headers;
}

export function applySecurityHeaders(
  response: Headers,
  hostname?: string,
): void {
  for (const [key, value] of Object.entries(securityResponseHeaders(hostname))) {
    response.set(key, value);
  }
}
