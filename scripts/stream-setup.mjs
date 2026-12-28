// Explicit staging setup only. Never update existing grants or app-wide settings.
import { StreamClient } from "@stream-io/node-sdk";
const key = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const secret = process.env.STREAM_API_SECRET;
if (!key || !secret) throw Error("Missing Stream configuration");
const client = new StreamClient(key, secret, { timeout: 15000 });
const role = "skillswaps_participant";
const name = "skillswapsprivate";
try {
  const { app } = await client.getApp();
  if (
    app.disable_auth_checks !== false ||
    app.disable_permissions_checks !== false
  )
    throw Error();
  const { roles } = await client.listRoles();
  if (!roles.some((r) => r.name === role))
    await client.createRole({ name: role });
  const { call_types } = await client.video.listCallTypes();
  if (!call_types[name])
    await client.video.createCallType({
      name,
      grants: {
        user: [],
        guest: [],
        anonymous: [],
        [role]: [],
        call_member: [
          "join-call",
          "read-call",
          "send-audio",
          "send-video",
          "screenshare",
          "send-event",
        ],
      },
      settings: {
        limits: { max_participants: 25, max_participants_exclude_owner: false },
        audio: {
          default_device: "speaker",
          mic_default_on: false,
          access_request_enabled: false,
        },
        video: {
          target_resolution: { width: 1280, height: 720, bitrate: 1500000 },
          enabled: true,
          camera_default_on: false,
          access_request_enabled: false,
        },
        screensharing: { enabled: true, access_request_enabled: false },
      },
    });
  const { grants, settings } = await client.video.getCallType({ name });
  console.log("Participant cap", settings.limits.max_participants);
  for (const r of ["user", "guest", "anonymous", role, "call_member"])
    console.log(r, grants[r] ?? []);
} catch (e) {
  console.error(
    "Stream setup stopped",
    e.name,
    e.cause?.code,
    e.metadata?.responseCode,
    e.code,
  );
  process.exitCode = 1;
}
