import type { NextConfig } from "next";
import { isPublicKey } from "./src/lib/supabase/config";

// NEXT_PUBLIC values are embedded at compile time, even if a runtime config
// check would later refuse the key.
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
if (publicKey && !isPublicKey(publicKey)) {
  throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY must be a public Supabase key.");
}

/**
 * Baseline security headers. A strict Content-Security-Policy is intentionally
 * not included yet because LiveKit Cloud, Next.js and inline hydration scripts
 * need a reviewed policy. See README "Security limitations".
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), display-capture=(self), fullscreen=(self)",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  /**
   * Development-only. Next.js blocks dev assets and the HMR WebSocket from
   * origins other than the hostname it was started with, which leaves pages
   * rendered but not hydrated when a phone opens the dev server over the LAN.
   * Allow private-network addresses (and mDNS names) so local devices can use
   * the app. This option has no effect in production.
   */
  allowedDevOrigins: [
    "10.*.*.*",
    "172.*.*.*",
    "192.168.*.*",
    "*.local",
  ],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
