import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Security headers on every response. No full Content-Security-Policy (Next's inline scripts would need nonces, which
// require dynamic rendering of every page): only the directives that are safe without them.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" }, // no framing of the admin or the invitations (clickjacking)
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "Referrer-Policy", value: "same-origin" }, // invitation and waiter URLs contain their secret token: never send them to other sites
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" }, // camera: door scanner
  { key: "Strict-Transport-Security", value: "max-age=63072000" }, // HTTPS only (ignored on http://localhost)
  { key: "X-Robots-Tag", value: "noindex, nofollow" }, // private site: never in search engines
];

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: false,
  partialPrefetching: false,
  poweredByHeader: false,
  // The couple's photos are private (lib/photos.ts): Next's shared optimizer (/_next/image) is replaced by a loader that
  // asks our own photo routes for the size it needs, after their access check.
  images: { loader: "custom", loaderFile: "./lib/image-loader.ts" },
  // photos/ is not public: ship it with the functions that read it.
  outputFileTracingIncludes: {
    "/api/photo/*": ["./photos/**/*"],
    "/api/og": ["./photos/**/*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");
export default withNextIntl(nextConfig);
