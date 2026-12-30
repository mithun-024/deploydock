import { githubPushHandler, pushJournal } from "./github-push.js";
import { github, githubUser } from "./github.js";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initial, mutate, advance, repo, commit } from "./model.js";
const cloud = process.env.DEPLOYDOCK_MODE === "aws";
if (
  cloud &&
  (process.env.AWS_PROFILE !== "deploydock" ||
    ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"].some(
      (key) => process.env[key],
    ))
) {
  throw Error(
    "AWS mode requires AWS_PROFILE=deploydock with no ambient AWS keys.",
  );
}
const root = fileURLToPath(new URL("../", import.meta.url)),
  dist = path.join(root, "app/dist");
const secret = process.env.DEPLOYDOCK_WEBHOOK_SECRET;
const journalDir = path.join(root, ".local/github-push");
const journal =
  cloud && (secret || fs.existsSync(journalDir))
    ? pushJournal(
        journalDir,
        secret ? process.env.DEPLOYDOCK_APPROVED_PUSH_SHAS || "" : "",
      )
    : null;
const awsSnapshot = cloud
  ? (await import("./aws-workspace.js")).createAwsWorkspace(undefined, journal)
  : null;
const webhook =
  secret &&
  journal &&
  githubPushHandler({ secret, journal, deploy: awsSnapshot.push });
const dir =
    process.env.DEPLOYDOCK_DEMO_DIR || path.join(root, ".local/console"),
  file = path.join(dir, "demo.json");
if (!cloud) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const port = Number(process.env.PORT || 4173),
  origin = "http://127.0.0.1:" + port;
const load = () =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : initial();
const save = (s) => {
  fs.writeFileSync(file + ".tmp", JSON.stringify(s), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
};
async function snapshot(action) {
  if (awsSnapshot) return awsSnapshot(action);
  const s = load(),
    before = JSON.stringify(s);
  advance(s);
  const id = action ? mutate(s, action) : null;
  if (before !== JSON.stringify(s)) save(s);
  return { ...s, id, repo, commit, mode: "local" };
}
const server = http.createServer(async (req, res) => {
  const json = (status, data) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  try {
    if (req.headers.host !== "127.0.0.1:" + port)
      return json(403, { error: "Use the loopback address." });
    if (req.url === "/api/github/webhook") {
      if (!webhook) return json(404, { error: "Webhook unavailable." });
      return await webhook(req, json);
    }
    if (req.url.startsWith("/auth/")) return await github(req, res, origin);
    if (req.url === "/api/events" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      });
      let last = "";
      let pending = false;
      const tick = async () => {
        if (pending || res.destroyed) return;
        pending = true;
        try {
          const payload = JSON.stringify(await snapshot());
          if (payload !== last) {
            res.write("data: " + payload + "\n\n");
            last = payload;
          }
        } catch {
          res.end();
        } finally {
          pending = false;
        }
      };
      tick();
      const timer = setInterval(tick, cloud ? 1500 : 600);
      req.once("close", () => clearInterval(timer));
      return;
    }
    if (req.url === "/api/workspace") {
      let a;
      if (req.method === "POST") {
        if (
          req.headers.origin !== origin ||
          req.headers["content-type"] !== "application/json"
        )
          return json(403, { error: "Invalid request origin." });
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 8192)
            return json(413, { error: "Request too large." });
        }
        a = JSON.parse(body);
      } else if (req.method !== "GET")
        return json(405, { error: "Unsupported method." });
      if (
        cloud &&
        a &&
        process.env.GITHUB_CLIENT_ID &&
        process.env.GITHUB_CLIENT_SECRET &&
        githubUser(req) !== repo.split("/")[0]
      )
        return json(403, {
          error:
            "Sign in with the repository owner account from the launch page.",
        });
      return json(200, await snapshot(a));
    }
    const u = new URL(req.url, origin),
      f = path.resolve(
        dist,
        "." +
          (u.pathname === "/" ? "/index.html" : decodeURIComponent(u.pathname)),
      );
    if (
      !f.startsWith(dist + "/") ||
      !fs.existsSync(f) ||
      !fs.statSync(f).isFile()
    )
      return json(404, { error: "Missing file." });
    res.setHeader(
      "Content-Type",
      {
        ".js": "text/javascript",
        ".html": "text/html",
        ".css": "text/css",
        ".svg": "image/svg+xml",
      }[path.extname(f)] || "application/octet-stream",
    );
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    json(400, { error: e.message });
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    "DeployDock " + (cloud ? "AWS workspace " : "local demo ") + origin,
  ),
);
