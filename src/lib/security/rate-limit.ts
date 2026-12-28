import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { isLocalDemo, meetingSecret, meetingStore } from "@/lib/supabase/meetings";

const limits = {
  rooms: 8, token: 30, resolve: 30, page: 90, waiting: 180,
  hostRead: 240, hostWrite: 60,
};
export type LimitScope = keyof typeof limits;

// Enable the custom header only behind an origin-isolated proxy which
// overwrites it. Never pick the first address from a forwarded chain.
export function clientNetwork(headers: Headers): string {
  const ip = process.env.VERCEL === "1"
    ? headers.get("x-vercel-forwarded-for")
    : process.env.MEET_CLOUDFLARE === "true" ? headers.get("cf-connecting-ip")
    : process.env.MEET_TRUST_PROXY === "true" ? headers.get("x-real-ip") : null;
  if (ip && !ip.includes("%")) {
    if (isIP(ip) === 4) return ip;
    if (isIP(ip) === 6) {
      const normalized = new URL(`http://[${ip}]`).hostname.slice(1, -1);
      const [left, right] = normalized.split("::");
      const start = left ? left.split(":") : [];
      const end = right ? right.split(":") : [];
      const words = [...start, ...Array(8 - start.length - end.length).fill("0"), ...end];
      if (words.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
        return words.slice(6).flatMap(w => [parseInt(w, 16) >> 8, parseInt(w, 16) & 255]).join(".");
      }
      return words.slice(0, 4).join(":"); // /64
    }
  }
  if (process.env.NODE_ENV === "production") throw new Error("Trusted network unavailable");
  return "local";
}

// Zero means allowed; null means enforcement unavailable (deny).
export async function checkRateLimit(headers: Headers, scope: LimitScope): Promise<number | null> {
  if (isLocalDemo()) return 0;
  try {
    const bucket = createHmac("sha256", meetingSecret())
      .update(`rate:${scope}:${clientNetwork(headers)}`).digest("hex");
    const { data, error } = await meetingStore().rpc("meet_limit", {
      p_bucket: bucket, p_limit: limits[scope],
    });
    return !error && Number.isSafeInteger(data) && data >= 0 ? data : null;
  } catch {
    return null;
  }
}
