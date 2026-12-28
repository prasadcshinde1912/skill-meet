import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Never use an existing cluster, network listener, PG* settings or .psqlrc.
const options = {
  encoding: "utf8",
  env: { PATH: process.env.PATH, LC_ALL: "C" },
};
function pgBin() {
  if (process.env.TEST_PG_BIN) return process.env.TEST_PG_BIN;
  try {
    return execFileSync("pg_config", ["--bindir"], options).trim();
  } catch {
    return "";
  }
}
export const bin = pgBin();
export const host = "00000000-0000-4000-8000-000000000001";
export const other = "00000000-0000-4000-8000-000000000002";

export function cluster(t) {
  if (!bin) throw new Error("PostgreSQL server binaries are required");
  const dir = mkdtempSync(join(tmpdir(), "meet-pg-"));
  const data = join(dir, "data");
  const ctl = (...args) =>
    execFileSync(join(bin, "pg_ctl"), ["-D", data, ...args], options);
  const args = [
    "-XqAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-h",
    dir,
    "-U",
    "postgres",
    "postgres",
  ];
  const sql = (input) =>
    execFileSync("psql", args, { ...options, input }).trim();
  let running = false;
  t.after(() => {
    if (running) ctl("stop", "-m", "fast");
    rmSync(dir, { force: true, recursive: true });
  });
  execFileSync(
    join(bin, "initdb"),
    ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8"],
    options,
  );
  ctl(
    "-l",
    join(dir, "log"),
    "-o",
    `-F -k ${dir} -c listen_addresses='' -c jit=off`,
    "start",
  );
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
  const files = readdirSync(dirSQL)
    .filter((x) => x.endsWith(".sql"))
    .sort();
  const migrate = (file) => sql(readFileSync(join(dirSQL, file), "utf8"));
  return { files, migrate, sql, args, options };
}
