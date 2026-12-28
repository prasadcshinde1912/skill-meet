// Opt-in integration test against a dedicated Stream staging application.
import { StreamClient } from "@stream-io/node-sdk";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const key = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const c = new StreamClient(key, process.env.STREAM_API_SECRET, {
  timeout: 15000,
});
const id = "probe-" + randomUUID();
const call = c.video.call("skillswapsprivate", id);
const user_id = "probe-" + randomUUID();
const admin = "service-" + randomUUID();
let created = false;
try {
  await c.upsertUsers([
    { id: user_id, role: "skillswaps_participant" },
    { id: admin, role: "skillswaps_participant" },
  ]);
  const r = await call.create({ data: { created_by_id: admin } });
  created = r.created;
  assert.ok(created);
  console.log("private probe created", r.call.settings.limits.max_participants);
  const token = c.generateUserToken({ user_id, validity_in_seconds: 60 });
  const attempt = async (method, path, body) => {
    const response = await fetch(
      "https://video.stream-io-api.com/api/v2/video/call/skillswapsprivate/" +
        id +
        path +
        "?api_key=" +
        encodeURIComponent(key),
      {
        method,
        redirect: "error",
        headers: {
          authorization: token,
          "stream-auth-type": "jwt",
          "content-type": "application/json",
        },
        body: body && JSON.stringify(body),
      },
    );
    const result = await response.json();
    console.log(
      method,
      path || "read",
      response.status,
      typeof result.code === "number" ? result.code : "",
    );
    return response.status;
  };
  assert.equal(
    await attempt("POST", "/join", { create: false, location: "US" }),
    403,
  );
  assert.equal(
    await attempt("POST", "/members", {
      update_members: [{ user_id, role: "call_member" }],
    }),
    403,
  );
  await call.updateCallMembers({
    update_members: [{ user_id, role: "call_member" }],
  });
  assert.equal(await attempt("GET", ""), 200);
  assert.equal(
    await attempt("POST", "/members", {
      update_members: [{ user_id, role: "admin" }],
    }),
    403,
  );
  await call.blockUser({ user_id });
  await call.updateCallMembers({ remove_members: [user_id] });
  assert.equal(
    await attempt("POST", "/join", { create: false, location: "US" }),
    403,
  );
  console.log("Access checks passed");
} catch (e) {
  console.log(
    "Probe failed",
    e.name,
    e.metadata?.responseCode,
    e.code,
    e.cause?.code,
  );
  process.exitCode = 1;
} finally {
  if (created)
    await call.delete().catch(() => console.log("Probe cleanup failed"));
}
