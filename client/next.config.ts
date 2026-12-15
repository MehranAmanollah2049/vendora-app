import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The server's base URL, used only on the Next.js server (PRD §15.2).
// Checked inside `rewrites()` so it is required by `next dev`, `next build`
// and `next start`, but not by tools that only read the config (typegen).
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
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser only ever calls same-origin /api/*; Next forwards it to the
  // server, so auth cookies stay first-party (PRD §1.2).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl()}/api/:path*` }];
  },
};

// Reads i18n/request.ts (next-intl).
export default createNextIntlPlugin()(nextConfig);
