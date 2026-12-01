import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// On Render, default the public address to the service's own URL (set at build and run time),
// so email links, OAuth redirects and secure cookies work before a custom domain is added.
if (!process.env.NEXT_PUBLIC_SITE_URL && process.env.RENDER_EXTERNAL_URL) {
  process.env.NEXT_PUBLIC_SITE_URL = process.env.RENDER_EXTERNAL_URL;
}
const turnstile = "https://challenges.cloudflare.com";

/**
 * Content Security Policy. Pages are statically prerendered, so nonce-based CSP isn't
 * possible without making every page dynamic; Next's inline bootstrap scripts therefore
 * need 'unsafe-inline'. Everything else is locked down: no plugins, no framing, no
 * foreign scripts except Cloudflare Turnstile, and network access only to this origin.
 * The app never renders user-supplied HTML, which is what 'unsafe-inline' would expose.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${turnstile}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://lh3.googleusercontent.com",
  "font-src 'self' data:",
  `connect-src 'self' ${turnstile}${isDev ? " ws:" : ""}`,
  `frame-src ${turnstile}`,
  "object-src 'none'",
  "base-uri 'self'",
  // Google sign-in redirects to accounts.google.com; browsers apply form-action to redirects.
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/** The service worker must never be served stale, or users would be stuck on an old version. */
const serviceWorkerHeaders = [
  { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
  { key: "Content-Type", value: "application/javascript; charset=utf-8" },
];

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Two years, all subdomains; eligible for the browser preload list once served over HTTPS.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  // Render's 512 MB instance can run out of memory when Next prerenders many pages in
  // parallel. One worker is slower but keeps the production build within that limit.
  experimental: {
    cpus: 1,
    // Do not load every route module at boot on small hosting instances.
    preloadEntriesOnStart: false,
  },
  // Keep Next's incremental cache on disk instead of reserving 50 MB of RAM.
  cacheMaxMemorySize: 0,
  // `npm run deploy:package` builds a self-contained server (server.js + traced node_modules)
  // for Node hosting panels; regular builds stay as-is so `next start` keeps working.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const, outputFileTracingRoot: process.cwd() } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Native/WASM database drivers and mail transport stay as plain Node requires.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "nodemailer", "qrcode"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Admin and auth responses must never be cached by browsers or CDNs.
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/mfa", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/sw.js", headers: serviceWorkerHeaders },
    ];
  },
};

export default nextConfig;
