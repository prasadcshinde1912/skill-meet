export const CALL_TYPE = "skillswapsprivate";
export const STREAM_ROLE = "skillswaps_participant";

// Every admission has a new provider ID. A token from another meeting or
// previous admission never inherits this admission's membership.
export function streamIdentity(id: string) {
  const m = /^([gu])([a-zA-Z0-9_-]+)_([a-f0-9]{16})$/.exec(id);
  if (!m) throw Error("Invalid member");
  const bytes = atob(m[2].replace(/-/g, "+").replace(/_/g, "/"));
  const hex = Array.from(bytes, (x) =>
    x.charCodeAt(0).toString(16).padStart(2, "0"),
  ).join("");
  if (m[1] === "g" && hex.length === 64) return "guest_" + hex;
  if (m[1] === "u" && hex.length === 32)
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/, "$1-$2-$3-$4-$5");
  throw Error("Invalid member");
}
