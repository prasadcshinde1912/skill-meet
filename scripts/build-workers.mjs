// OpenNext bundles .env.local (including server credentials) into next-env.mjs.
// Build from an allowlist so secrets only enter workerd as runtime bindings.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

mkdirSync(".wrangler", { recursive: true });
const dir = mkdtempSync(".wrangler/build-");
try {
  for (const entry of [
    "src",
    "public",
    "next.config.ts",
    "open-next.config.ts",
    "wrangler.jsonc",
    "package.json",
    "package-lock.json",
    "postcss.config.mjs",
    "tsconfig.json",
    "node_modules",
  ]) {
    cpSync(entry, join(dir, entry), {
      recursive: true,
      verbatimSymlinks: true,
    });
  }
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(STREAM_|LIVEKIT_|SUPABASE_|MEET_|DAILY_|VERCEL|CLOUDFLARE_)/.test(key))
      delete env[key];
  }
  if (process.argv.includes("--smoke")) {
    Object.assign(env, {
      NEXT_PUBLIC_STREAM_API_KEY: "stream-test-only",
      NEXT_PUBLIC_SITE_URL: "https://meet.invalid",
      NEXT_PUBLIC_SUPABASE_URL: "https://db.invalid",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_" + "0".repeat(20),
    });
  }
  execFileSync("node_modules/.bin/opennextjs-cloudflare", ["build"], {
    cwd: dir,
    stdio: "inherit",
    env,
  });
  rmSync(".open-next", { recursive: true, force: true });
  renameSync(join(dir, ".open-next"), ".open-next");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
