// Run the dry-run artifact in workerd. No external requests or existing DB.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { TokenVerifier } from "livekit-server-sdk";
import { cluster } from "./cluster.mjs";

const origin = "https://meet.invalid";
const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const random = () => randomBytes(32).toString("hex");
const bindings = {
  ...config.vars,
  MEET_VIDEO_PROVIDER: "livekit",
  STREAM_API_SECRET: random(),
  SUPABASE_SECRET_KEY: "sb_secret_" + random(),
  LIVEKIT_URL: "wss://media.invalid",
  LIVEKIT_API_KEY: random(),
  LIVEKIT_API_SECRET: random(),
};
import { fixtures } from "./providers.mjs";
const { account, providers } = fixtures(bindings);
for (const provider of ["livekit", "stream"])
  test(
    provider +
      " Workers proxy, room lifecycle, admission, signed token and PostgreSQL limits",
    async (t) => {
      const { sql, migrate, files } = cluster(t);
      files.forEach(migrate);
      const live = {};
      const mf = new Miniflare(
        convertV4MiniflareOptions({
          modules: true,
          scriptPath: ".wrangler/bundle/worker.js",
          bindings: { ...bindings, MEET_VIDEO_PROVIDER: provider },
          compatibilityDate: config.compatibility_date,
          compatibilityFlags: config.compatibility_flags,
          outboundService: providers(sql, live),
          cf: false,
        }),
      );
      t.after(() => mf.dispose());
      async function request(path, status, data, cookie = "") {
        const response = await mf.dispatchFetch(origin + path, {
          redirect: "manual",
          headers: {
            cookie,
            origin,
            "cf-connecting-ip": "192.0.2.4",
            "content-type": "application/json",
          },
          ...(data && { method: "POST", body: JSON.stringify(data) }),
        });
        const text = await response.text();
        for (const secret of [
          bindings.LIVEKIT_API_SECRET,
          bindings.SUPABASE_SECRET_KEY,
          bindings.STREAM_API_SECRET,
        ]) {
          assert.ok(!text.includes(secret));
        }
        assert.equal(
          response.status,
          status,
          path + " returned " + response.status,
        );
        if (path.startsWith("/api/"))
          assert.match(response.headers.get("cache-control"), /no-store/);
        return {
          headers: response.headers,
          text,
          body: text.startsWith("{") ? JSON.parse(text) : null,
        };
      }
      const redirect = await request("/account", 307);
      assert.equal(
        new URL(redirect.headers.get("location"), origin).href,
        origin + "/login?next=%2Faccount",
      );
      assert.equal(
        new URL(
          (await request("/login", 307, null, account)).headers.get("location"),
          origin,
        ).href,
        origin + "/account",
      );
      const callback = await request(
        "/auth/callback?next=//other.invalid",
        307,
      );
      assert.equal(
        new URL(callback.headers.get("location"), origin).searchParams.get(
          "next",
        ),
        "/account",
      );
      const verified = await request(
        "/auth/callback?type=email&token_hash=local-test&next=/",
        307,
      );
      assert.equal(
        new URL(verified.headers.get("location"), origin).href,
        origin + "/",
      );
      assert.ok(
        verified.headers.get("set-cookie")?.includes("sb-db-auth-token="),
      );
      const create = {
        title: "Workshop",
        hostName: "Host",
        accessMode: "open",
        waitingRoomEnabled: true,
      };
      await request("/api/rooms", 401, create);
      const { roomName, inviteCode } = (
        await request("/api/rooms", 201, create, account)
      ).body;
      const resolve = "/api/meetings/resolve";
      assert.equal(
        (await request(resolve, 200, { inviteCode })).body.roomName,
        roomName,
      );
      const page = await request("/meeting/" + roomName, 200);
      assert.ok(page.text.includes("Workshop"));
      const join = { roomName, participantName: "Guest" };
      const waiting = await request("/api/token", 202, join);
      const guest = waiting.headers.get("set-cookie").split(";")[0];
      assert.match(guest, /^__Host-meet-guest=/);
      const { requestId, requestSecret } = waiting.body;
      const poll = { roomName, requestId, requestSecret };
      await request("/api/waiting/status", 404, poll);
      assert.equal(
        (await request("/api/waiting/status", 200, poll, guest)).body.status,
        "pending",
      );
      const mod = "/api/meetings/" + roomName + "/moderation";
      const admit = { action: "admit", requestId };
      await request(mod, 401, admit, guest);
      assert.equal(
        (await request(mod, 200, null, account)).body.waitingRequests[0].id,
        requestId,
      );
      await request(mod, 200, admit, account);
      assert.equal(
        (await request("/api/waiting/status", 200, poll, guest)).body.status,
        "admitted",
      );
      const redeem = {
        ...join,
        waitingRequestId: requestId,
        waitingRequestSecret: requestSecret,
      };
      const token = (await request("/api/token", 200, redeem, guest)).body
        .token;
      if (provider === "stream") {
        const claims = JSON.parse(
          Buffer.from(token.split(".")[1], "base64url"),
        );
        assert.equal(claims.exp - claims.iat, 60);
        assert.equal(claims.user_id, live.member);
        assert.equal(claims.call_cids, undefined);
        assert.equal(claims.role, undefined);
        await request("/api/token", 403, redeem, guest);
        await request(mod, 200, { action: "lock" }, account);
        await request("/api/token", 423, join, guest);
        return;
      }
      const claims = await new TokenVerifier(
        bindings.LIVEKIT_API_KEY,
        bindings.LIVEKIT_API_SECRET,
      ).verify(token);
      assert.equal(claims.video.room, roomName);
      assert.equal(claims.exp - claims.nbf, 60);
      assert.match(claims.sub, /^guest_/);
      assert.ok(!claims.video.roomAdmin);
      await request("/api/token", 403, redeem, guest);
      await request(mod, 200, { action: "lock" }, account);
      await request("/api/token", 423, join, guest);
      await request(mod, 200, { action: "unlock" }, account);
      live.participant = { identity: claims.sub, name: "Guest" };
      await request(
        mod,
        200,
        { action: "mute-participant", identity: claims.sub },
        account,
      );
      assert.equal(
        live.participant.attributes["ssm.microphoneModeration"],
        "muted",
      );
      assert.equal(sql("select muted from meeting_participants"), "t");
      await request(
        mod,
        200,
        { action: "request-unmute", identity: claims.sub },
        account,
      );
      assert.equal(sql("select muted from meeting_participants"), "f");
      await request(
        mod,
        200,
        { action: "remove", identity: claims.sub },
        account,
      );
      assert.equal(live.participant, null);
      await request("/api/token", 403, join, guest);
      for (let i = 1; i < 30; i++) await request(resolve, 200, { inviteCode });
      assert.ok(
        (await request(resolve, 429, { inviteCode })).headers.get(
          "retry-after",
        ),
      );
    },
  );
