import type { NextConfig } from "next";
import { mediaPublicHostnames } from "./src/lib/media-url-config";
import { securityResponseHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Required by ops/vps/Dockerfile (standalone Node server)
  output: "standalone",
  // Shared VPS 1.6 GiB: Docker build sets NEXT_BUILD_SKIP_TYPECHECK=1 (OOM on tsc). CI/local keep full check.
  typescript: {
    ignoreBuildErrors: process.env.NEXT_BUILD_SKIP_TYPECHECK === "1",
  },
  poweredByHeader: false,
  serverExternalPackages: [
    "ccxt",
    "technicalindicators",
    "postgres",
    "pi-backend",
    "stellar-sdk",
    "axios",
  ],
  images: {
    remotePatterns: [
      ...mediaPublicHostnames().map((hostname) => ({
        protocol: "https" as const,
        hostname,
      })),
      { protocol: "https", hostname: "*.r2.dev" },
      {
        protocol: "https",
        hostname: "pub-1c80c0f78d1d4fb2bbf1179753cdb92c.r2.dev",
      },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "plus.unsplash.com" },
      { protocol: "https", hostname: "images.pexels.com" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
    ],
  },
  async headers() {
    const entries = Object.entries(securityResponseHeaders()).filter(
      ([key]) =>
        key !== "X-Frame-Options" &&
        key !== "Content-Security-Policy" &&
        key !== "Cross-Origin-Opener-Policy" &&
        key !== "Cross-Origin-Resource-Policy",
    );
    const piTokenIconHeaders = [
      { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
      { key: "Access-Control-Allow-Origin", value: "*" },
      { key: "Cache-Control", value: "public, max-age=86400" },
    ];
    return [
      {
        source: "/brand/logo-mark-256.png",
        headers: piTokenIconHeaders,
      },
      {
        source: "/:path*",
        headers: entries.map(([key, value]) => ({ key, value })),
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/@:handle",
        destination: "/community/u/:handle",
      },
      {
        source: "/%40:handle",
        destination: "/community/u/:handle",
      },
      {
        source: "/u/:handle",
        destination: "/community/u/:handle",
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/hackathon/ticket/:code",
        destination: "/hackathon/pass/:code",
        permanent: true,
      },
      {
        source: "/hackathon/galery",
        destination: "/hackathon/gallery",
        permanent: true,
      },
      {
        source: "/app/deposit/:id",
        destination: "/app/wallet/deposit/:id",
        permanent: true,
      },
      {
        source: "/app/deposit",
        destination: "/app/wallet/deposit",
        permanent: true,
      },
      {
        source: "/app/withdraw",
        destination: "/app/wallet/withdraw",
        permanent: true,
      },
      {
        source: "/app/wallet/fiat",
        destination: "/app/wallet",
        permanent: true,
      },
      {
        source: "/app/wallet/groups",
        destination: "/app/eavec-handoff?next=%2Fapp%2Fwallet%2Fgroups",
        permanent: false,
      },
      {
        source: "/app/wallet/groups/:path*",
        destination: "/app/eavec-handoff?next=%2Fapp%2Fwallet%2Fgroups%2F:path*",
        permanent: false,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "mcbuleli.online" }],
        destination: "https://mcbuleli.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.mcbuleli.online" }],
        destination: "https://mcbuleli.com/:path*",
        permanent: true,
      },
      // mcbuleli.org / www.mcbuleli.org → .com is handled by nginx (+ middleware),
      // except /.well-known/webauthn which must stay on the RP ID host for passkeys.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.mcbuleli.com" }],
        destination: "https://mcbuleli.com/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
