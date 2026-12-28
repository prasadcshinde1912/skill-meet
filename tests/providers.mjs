import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Response } from "miniflare";
import { host } from "./cluster.mjs";
const random = () => randomBytes(32).toString("hex");
export function fixtures(bindings) {
  const user = {
    id: host,
    email: "host@example.invalid",
    email_confirmed_at: new Date().toISOString(),
  };
  const session = {
    user,
    access_token: random(),
    refresh_token: random(),
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  };
  const account =
    "sb-db-auth-token=base64-" +
    Buffer.from(JSON.stringify(session)).toString("base64url");

  // Small PostgREST and Twirp test doubles. RPCs run the actual migrations as service_role.
  function providers(sql, live) {
    let room;
    const value = (x) => {
      if (Array.isArray(x))
        return "array[" + x.map(value).join(",") + "]::text[]";
      if (x == null) return "NULL";
      if (typeof x !== "string") return JSON.stringify(x);
      return "'" + x.replaceAll("'", "''") + "'";
    };
    const run = (query) => sql("set role service_role; " + query);
    return async (request) => {
      const { hostname, pathname, searchParams } = new URL(request.url);
      const body = await request.text();
      const data = body ? JSON.parse(body) : {};
      const json = (item) => Response.json(item);
      if (hostname === "db.invalid") {
        if (
          pathname === "/auth/v1/verify" &&
          data.token_hash === "local-test"
        ) {
          return json({ ...session, token_type: "bearer", expires_in: 3600 });
        }
        if (pathname === "/auth/v1/settings")
          return json({ disable_signup: false });
        if (pathname === "/auth/v1/user") {
          return request.headers.get("authorization") ===
            "Bearer " + session.access_token
            ? json(user)
            : new Response(null, { status: 401 });
        }
        assert.ok(
          request.headers.get("apikey") === bindings.SUPABASE_SECRET_KEY,
        );
        if (pathname === "/rest/v1/meeting_participants") {
          const meeting = searchParams.get("meeting_id")?.slice(3);
          const identity = searchParams.get("identity")?.slice(3);
          return json(
            JSON.parse(
              run(
                "select row_to_json(p) from meeting_participants p where meeting_id=" +
                  value(meeting) +
                  " and identity=" +
                  value(identity),
              ),
            ),
          );
        }
        if (pathname === "/rest/v1/meetings") {
          if (request.method === "POST") {
            const keys = [
              "id",
              "room_name",
              "title",
              "owner_id",
              "access_mode",
              "waiting_room_enabled",
              "invite_code",
            ];
            run(
              `insert into meetings (${keys}) values (${keys.map((key) => value(data[key]))})`,
            );
            return new Response(null, { status: 201 });
          }
          const filters = [...searchParams]
            .filter(([key]) => key !== "select")
            .map(([key, filter]) => {
              assert.match(key, /^[a-z_]+$/);
              if (filter === "not.is.null") return key + " is not null";
              if (filter === "is.null") return key + " is null";
              assert.ok(filter.startsWith("eq."));
              return key + "=" + value(filter.slice(3));
            });
          const where = filters.join(" and ");
          if (request.method === "PATCH") {
            const key = "is_locked" in data ? "is_locked" : "livekit_sid";
            return json({
              id: run(
                `update meetings set ${key}=${value(data[key])} where ${where} returning id`,
              ),
            });
          }
          const rows = JSON.parse(
            run(
              `select coalesce(json_agg(m),'[]') from meetings m where ${where}`,
            ),
          );
          return json(
            request.headers.get("accept")?.includes("object")
              ? (rows[0] ?? null)
              : rows,
          );
        }
        if (pathname.startsWith("/rest/v1/rpc/")) {
          const fn = pathname.split("/").pop();
          assert.match(
            fn,
            /^meet_(limit|join|confirm|status|decide|waiters|moderate)$/,
          );
          const args = Object.entries(data).map(([key, arg]) => {
            assert.match(key, /^p_[a-z_]+$/);
            return key + "=>" + value(arg);
          });
          const call = `public.${fn}(${args})`;
          const out = run(
            fn === "meet_waiters"
              ? `select json_agg(w) from ${call} w`
              : `select to_json(${call})`,
          );
          return json(
            out ? JSON.parse(out) : fn === "meet_waiters" ? [] : null,
          );
        }
      }
      if (
        hostname === "video.stream-io-api.com" ||
        hostname === "chat.stream-io-api.com"
      ) {
        assert.ok(request.headers.get("authorization"));
        if (pathname === "/api/v2/app")
          return json({
            app: {
              disable_permissions_checks: false,
              disable_auth_checks: false,
            },
          });
        if (pathname.endsWith("/calltypes/skillswapsprivate"))
          return json({
            grants: {
              call_member: [
                "join-call",
                "read-call",
                "send-video",
                "send-audio",
                "send-event",
                "screenshare",
              ],
            },
          });
        if (pathname.endsWith("/users")) return json({ users: data.users });
        if (pathname.endsWith("/members")) {
          assert.equal(data.update_members[0].role, "call_member");
          live.member = data.update_members[0].user_id;
          return json({ members: [] });
        }
        if (pathname.includes("/call/skillswapsprivate/")) {
          if (data.data)
            room = {
              cid: "skillswapsprivate:" + pathname.split("/").pop(),
              created_at: new Date().toISOString(),
              created_by: data.data.created_by,
              custom: data.data.custom,
              settings: data.data.settings_override,
            };
          return json({ created: true, call: room, members: [] });
        }
      }
      if (hostname === "media.invalid") {
        assert.ok(request.headers.get("authorization")?.startsWith("Bearer "));
        if (pathname.endsWith("/CreateRoom")) {
          assert.equal(data.maxParticipants, 25);
          room = { ...data, sid: "RM_local" };
          return json(room);
        }
        if (pathname.endsWith("/ListRooms"))
          return json({ rooms: room ? [room] : [] });
        if (pathname.endsWith("/ListParticipants"))
          return json({
            participants: live.participant ? [live.participant] : [],
          });
        if (pathname.endsWith("/GetParticipant")) return json(live.participant);
        if (pathname.endsWith("/UpdateParticipant")) {
          live.participant = {
            ...live.participant,
            attributes: data.attributes,
            permission: data.permission,
          };
          return json(live.participant);
        }
        if (pathname.endsWith("/SendData")) return json({});
        if (pathname.endsWith("/RemoveParticipant")) {
          live.participant = null;
          return json({});
        }
      }
      throw new Error("Unexpected outbound request to " + hostname + pathname);
    };
  }

  return { account, providers };
}
