import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isLocalDemo, meetingSecret } from "@/lib/supabase/meetings";

// Never accept a public LiveKit identity as a credential. Only the browser
// holds the random preimage; other rooms see unrelated identifiers.
export async function guestIdentity(roomId: string, create: boolean) {
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  const name = secure ? "__Host-meet-guest" : "meet-guest";
  const sign = (value: string) => createHmac("sha256", meetingSecret())
    .update(`guest:${value}`).digest("hex");
  const demo = isLocalDemo();
  const cookie = jar.get(name)?.value ?? "";
  let nonce = cookie.slice(0, 64);
  const valid = demo ? /^[a-f0-9]{64}$/.test(cookie)
    : /^[a-f0-9]{128}$/.test(cookie) &&
      timingSafeEqual(Buffer.from(cookie.slice(64)), Buffer.from(sign(nonce)));
  if (!valid) {
    if (!create) return null;
    nonce = randomBytes(32).toString("hex");
    jar.set(name, demo ? nonce : nonce + sign(nonce), {
      secure, httpOnly: true, sameSite: "lax", path: "/", maxAge: 86400 * 30,
    });
  }
  return "guest_" + createHash("sha256").update(`${roomId}:${nonce}`).digest("hex");
}
