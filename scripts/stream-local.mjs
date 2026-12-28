// Loopback only. Fake app login and disposable Postgres, real Stream service.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { cluster } from "../tests/cluster.mjs";
import { fixtures } from "../tests/providers.mjs";
if (!process.env.NEXT_PUBLIC_STREAM_API_KEY || !process.env.STREAM_API_SECRET)
  throw Error("Stream is not configured");
const cleanup = [];
const db = cluster({ after: (fn) => cleanup.push(fn) });
const stop = () => {
  for (const fn of cleanup.splice(0).reverse()) fn();
};
process.once("exit", stop);
db.files.forEach(db.migrate);
const secret = "sb_secret_" + randomBytes(32).toString("hex");
const { providers, account } = fixtures({ SUPABASE_SECRET_KEY: secret });
const handle = providers(db.sql, {});
const origin = "http://localhost:3102";
const server = createServer(async (req, res) => {
  try {
    if (
      !["localhost:3103", "127.0.0.1:3103"].includes(req.headers.host) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      throw Error();
    if (req.url === "/host" && req.method === "GET") {
      res.writeHead(302, {
        "Set-Cookie":
          account.replace("sb-db-", "sb-127-") +
          "; HttpOnly; SameSite=Lax; Path=/",
        Location: origin + "/?host=1",
        "Cache-Control": "no-store",
      });
      return res.end();
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const response = await handle(
      new Request("https://db.invalid" + req.url, {
        headers: req.headers,
        method: req.method,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }),
    );
    res.writeHead(response.status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(403);
    res.end();
  }
});
server.listen(3103, "127.0.0.1", () => {
  const next = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3102",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_SITE_URL: origin,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3103",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_" + "0".repeat(32),
        SUPABASE_SECRET_KEY: secret,
        LIVEKIT_URL: "",
        LIVEKIT_API_KEY: "",
        LIVEKIT_API_SECRET: "",
        DAILY_API_KEY: "",
        MEET_VIDEO_PROVIDER: "stream",
        MEET_LOCAL_DEMO: "false",
      },
    },
  );
  next.on("exit", () => server.close());
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => next.kill("SIGTERM"));
});
