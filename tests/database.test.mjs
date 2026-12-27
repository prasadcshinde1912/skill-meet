import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

// Never use an existing cluster, network listener, PG* settings or .psqlrc.
const options = { encoding: "utf8", env: { PATH: process.env.PATH, LC_ALL: "C" } };
function pgBin() {
  if (process.env.TEST_PG_BIN) return process.env.TEST_PG_BIN;
  try {
    return execFileSync("pg_config", ["--bindir"], options).trim();
  } catch {
    return "";
  }
}
const bin = pgBin();
const host = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";

test("isolated migration, grants and concurrency", async t => {
  if ((!bin || !existsSync(join(bin, "initdb"))) && !process.env.REQUIRE_TEST_PG && !process.env.TEST_PG_BIN) {
    return t.skip("Set TEST_PG_BIN to the local PostgreSQL server bin directory; CI must run npm run test:db.");
  }
  const dir = mkdtempSync(join(tmpdir(), "meet-pg-"));
  const data = join(dir, "data");
  const ctl = (...args) => execFileSync(join(bin, "pg_ctl"), ["-D", data, ...args], options);
  const args = ["-XqAt", "-v", "ON_ERROR_STOP=1", "-h", dir, "-U", "postgres", "postgres"];
  const sql = input => execFileSync("psql", args, { ...options, input }).trim();
  let running = false;
  t.after(() => {
    if (running) ctl("stop", "-m", "fast");
    rmSync(dir, { force: true, recursive: true });
  });
  execFileSync(join(bin, "initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8"], options);
  ctl("-l", join(dir, "log"), "-o", `-F -k ${dir} -c listen_addresses='' -c jit=off`, "start");
  running = true;
  sql(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema extensions;
    create extension pgcrypto schema extensions;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${host}'), ('${other}');
    create function auth.uid() returns uuid language sql as
      $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
    grant usage on schema auth to authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  const dirSQL = "supabase/migrations";
  const files = readdirSync(dirSQL).filter(x => x.endsWith(".sql")).sort();
  const migrate = file => sql(readFileSync(join(dirSQL, file), "utf8"));
  files.slice(0, 4).forEach(migrate);
  const privileges = `select has_column_privilege('authenticated','meeting_waiting_requests',c,'UPDATE')
    from unnest(array['status','room_name','requester_id','secret_hash']) c`;
  assert.equal(sql(privileges), "t\nt\nt\nt");
  assert.equal(sql("select has_function_privilege('anon','request_meeting_access(text,text)','EXECUTE')"), "t");
  files.slice(4).forEach(migrate);
  assert.equal(sql("select has_table_privilege('authenticated','meeting_waiting_requests','UPDATE')"), "f");

  const parallel = async queries => Promise.all(queries.map(async query =>
    (await promisify(execFile)("psql", [...args, "-c", `set role service_role; ${query}`], options)).stdout.trim()));
  const asServer = query => sql(`set role service_role; ${query}`);
  const room = "11111111-1111-4111-8111-111111111111";
  const second = "22222222-2222-4222-8222-222222222222";
  const open = "33333333-3333-4333-8333-333333333333";
  const guest = i => "guest_" + i.toString(16).padStart(64, "0");
  const hash = "a".repeat(64);
  const joinQuery = (identity, { id = room, actor = null, name = "Sam", request, digest = hash, sid = id, connected = "{}" } = {}) =>
    `select public.meet_join('${id}','${sid}',${actor ? `'${actor}'` : "null"},'${identity}','${name}',
      ${request ? `'${request}'` : "null"},'${digest}','${connected}')`;
  const joinRoom = (...args) => JSON.parse(asServer(joinQuery(...args)));
  const decide = (request, owner = host, id = room, approve = true) =>
    `select public.meet_decide('${id}','${owner}','${request}',${approve},'{}')`;
  const status = (request, identity, actor = null, digest = hash) =>
    asServer(`select public.meet_status('${room}',${actor ? `'${actor}'` : "null"},'${identity}','${request}','${digest}')->>'status'`);
  asServer(`insert into meetings(id,room_name,owner_id,title,invite_code,livekit_sid,waiting_room_enabled,access_mode) values
    ('${room}','first','${host}','One','ABCDEF','${room}',true,'open'),
    ('${second}','second','${host}','Two','ABCDGH','${second}',true,'authenticated'),
    ('${open}','third','${other}','Three','ABCXYZ','${open}',false,'open');`);

  await t.test("browser roles cannot write policy, list requests, or invoke privileged functions", () => {
    for (const role of ["anon", "authenticated"]) {
      assert.equal(sql(`select count(*) from pg_proc where pronamespace='public'::regnamespace
        and (proname like 'meet_%' or proname like '%meeting%')
        and has_function_privilege('${role}',oid,'execute')`), "0");
      for (const table of ["meetings", "meeting_participants", "meeting_waiting_requests", "meeting_rate_limits"]) {
        const read = role === "authenticated" && table === "meetings" ? "" : ",SELECT";
        assert.equal(sql(`select has_table_privilege('${role}','${table}','INSERT,UPDATE,DELETE,TRUNCATE${read}')`), "f");
      }
    }
    assert.equal(sql(`set role authenticated; set request.jwt.claim.sub='${host}'; select count(id) from meetings`), "2");
    assert.equal(sql("select has_column_privilege('authenticated','meetings','livekit_sid','SELECT')"), "f");
  });
  await t.test("rate limit increments atomically and resets on database time", async () => {
    const query = `select public.meet_limit('${hash}',3)`;
    const values = await parallel(Array(10).fill(query));
    assert.equal(values.filter(n => n === "0").length, 3);
    assert.equal(values.filter(n => +n > 0).length, 7);
    sql("update meeting_rate_limits set resets=now()");
    assert.equal(asServer(query), "0");
  });
  await t.test("binding, host-only transitions, lock and single-use concurrent redemption", async () => {
    const identity = guest(1);
    const { requestId } = joinRoom(identity);
    assert.equal(status(requestId, identity), "pending");
    assert.equal(status(requestId, guest(2)), "");
    assert.equal(status(requestId, identity, null, "b".repeat(64)), "");
    assert.equal(asServer(decide(requestId, other)), "denied");
    assert.equal(asServer(decide(requestId, host, second)), "denied");
    assert.equal(asServer(decide(requestId)), "ok");
    assert.equal(asServer(decide(requestId, host, room, false)), "denied");
    assert.equal(status(requestId, identity), "admitted");
    const creds = { request: requestId };
    for (const change of [{ name: "Pat" }, { digest: "b".repeat(64) }, { id: open }, { sid: open }, { actor: other }]) {
      assert.equal(joinRoom(identity, { ...creds, ...change }).status, "denied");
    }
    assert.equal(joinRoom(guest(2), creds).status, "denied");
    sql(`update meetings set is_locked=true where id='${room}'`);
    assert.equal(joinRoom(identity, creds).status, "locked");
    assert.equal(joinRoom(host, { actor: host }).status, "joined");
    sql(`update meetings set is_locked=false where id='${room}'`);
    const results = await parallel(Array(8).fill(joinQuery(identity, creds)));
    assert.equal(results.filter(r => JSON.parse(r).status === "joined").length, 1);
    assert.equal(status(requestId, identity), "cancelled");
  });
  await t.test("auth-only meeting, requester ID, denial, pending and approval deadlines", () => {
    assert.equal(joinRoom(guest(2), { id: second }).status, "denied");
    const { requestId } = joinRoom(other, { actor: other });
    assert.equal(status(requestId, other), "");
    assert.equal(status(requestId, other, other), "pending");
    assert.equal(asServer(decide(requestId, host, room, false)), "ok");
    assert.equal(joinRoom(other, { actor: other, request: requestId }).status, "rejected");
    for (const approve of [false, true]) {
      const { requestId: request } = joinRoom(guest(2));
      if (approve) assert.equal(asServer(decide(request)), "ok");
      sql(`update meeting_waiting_requests set expires_at=now() where id='${request}'`);
      assert.equal(asServer(decide(request)), "denied");
      assert.equal(status(request, guest(2)), "expired");
      assert.equal(joinRoom(guest(2), { request }).status, "expired");
      assert.equal(asServer(`select count(*) from meet_waiters('${room}','${host}')`), "0");
    }
  });
  await t.test("concurrent queue and admission limits, with a reserved host slot", async () => {
    for (let i = 10; i < 59; i++) assert.equal(joinRoom(guest(i)).status, "pending");
    const queue = await parallel([60,61,62,63].map(n => joinQuery(guest(n))));
    assert.equal(queue.filter(r => JSON.parse(r).status === "pending").length, 1);
    const waiters = asServer(`select id from meet_waiters('${room}','${host}')`).split("\n");
    assert.equal(waiters.length, 50);
    assert.equal(asServer(`select count(*) from meet_waiters('${room}','${other}')`), "0");
    // First guest already redeemed earlier, so 23 other seats are available.
    const decisions = await parallel(waiters.slice(0, 28).map(id => decide(id)));
    assert.equal(decisions.filter(r => r === "ok").length, 23);
    assert.equal(decisions.filter(r => r === "full").length, 5);
  });
  await t.test("active sessions and concurrent direct token reservations count once", async () => {
    const connected = `{${Array.from({length:23}, (_, i) => guest(i)).join(",")}}`;
    const result = await parallel([70,71,72].map(i => joinQuery(guest(i), { id: open, connected })));
    assert.equal(result.filter(r => JSON.parse(r).status === "joined").length, 1);
    assert.equal(joinRoom(guest(1), { id: open, connected }).status, "joined");
  });
  await t.test("mute lease, owner check, stale operation, unmute and persistent removal", () => {
    const identity = guest(1);
    const change = (action, op = room, actor = other) =>
      asServer(`select meet_moderate('${open}','${actor}','${identity}','${action}','${op}')`);
    const confirm = muted => asServer(`select meet_confirm('${open}','${open}','${identity}',${muted})`);
    assert.equal(confirm(false), "t");
    sql(`update meetings set is_locked=true where id='${open}'`);
    assert.equal(confirm(false), "f");
    sql(`update meetings set is_locked=false where id='${open}'`);
    assert.equal(change("mute", room, host), "f");
    assert.equal(change("mute"), "t");
    assert.equal(change("unmute", second), "f");
    assert.equal(joinRoom(identity, { id: open }).status, "busy");
    assert.equal(change("allow", second), "f");
    assert.equal(change("finish"), "t");
    assert.equal(confirm(false), "f");
    assert.equal(confirm(true), "t");
    assert.equal(joinRoom(identity, { id: open }).muted, true);
    assert.equal(change("unmute", second), "t");
    assert.equal(change("allow", second), "t");
    assert.equal(joinRoom(identity, { id: open }).muted, false);
    assert.equal(change("remove"), "t");
    assert.equal(change("finish"), "t");
    assert.equal(joinRoom(identity, { id: open }).status, "removed");
    assert.equal(confirm(false), "f");
  });
});
