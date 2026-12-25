import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The server's base URL, used only on the Next.js server (PRD §15.2).
// Checked inside `rewrites()`, which `next dev`, `next build`, `next start`
// and `next typegen` (in `typecheck`) all run; CI sets a dummy value.
function apiUrl(): string {
  const value = process.env.API_URL;
  if (!value) {
    throw new Error(
      "API_URL is missing. Set it in client/.env.local (see client/.env.example), e.g. API_URL=http://localhost:4000",
    );
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`API_URL is not a valid URL: "${value}"`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`API_URL must use http or https: "${value}"`);
  }
  return url.origin;
}

const nextConfig: NextConfig = {
  // Renders only what changed, without `useMemo` and `memo` by hand.
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Uploaded photos, through the rewrite below. Vercel Blob's host joins with
  // its storage driver.
  images: {
    localPatterns: [{ pathname: "/api/v1/uploads/**" }],
    // Product photos are transparent cut-outs; the default 75 visibly softens them.
    qualities: [90],
  },
  // PRD §6. No other site may frame these pages (clickjacking on checkout,
  // wallet, withdrawals). Voice search (PRD §4.18) is the only microphone user.
  // shortcut: no script-src yet (Next's inline scripts need nonces), add one
  // with nonces in `proxy.ts` once Telegram, Pusher and the map are listed.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Permissions-Policy", value: "microphone=(self)" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ],
      },
    ];
  },
  // The browser only ever calls same-origin /api/*; Next forwards it to the
  // server, so auth cookies stay first-party (PRD §1.2).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl()}/api/:path*` }];
  },
};

// Reads i18n/request.ts (next-intl).
export default createNextIntlPlugin()(nextConfig);
