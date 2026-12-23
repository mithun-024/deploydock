import { github } from "./github.js";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initial, mutate, advance, repo, commit } from "./model.js";
const root = fileURLToPath(new URL("../", import.meta.url)),
  dist = path.join(root, "app/dist");
const dir =
    process.env.DEPLOYDOCK_DEMO_DIR || path.join(root, ".local/console"),
  file = path.join(dir, "demo.json");
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const port = Number(process.env.PORT || 4173),
  origin = "http://127.0.0.1:" + port;
const load = () =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : initial();
const save = (s) => {
  fs.writeFileSync(file + ".tmp", JSON.stringify(s), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
};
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
    if (req.url.startsWith("/auth/")) return await github(req, res, origin);
    if (req.url === "/api/events" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      });
      let last = "";
      const tick = () => {
        try {
          const s = load(),
            before = JSON.stringify(s);
          advance(s);
          if (before !== JSON.stringify(s)) save(s);
          const payload = JSON.stringify({
            ...s,
            repo,
            commit,
            id: null,
            mode: "local",
          });
          if (payload !== last) {
            res.write("data: " + payload + "\n\n");
            last = payload;
          }
        } catch {
          res.end();
        }
      };
      tick();
      const timer = setInterval(tick, 600);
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
      const s = load(),
        before = JSON.stringify(s);
      advance(s);
      const id = a ? mutate(s, a) : null;
      if (before !== JSON.stringify(s)) save(s);
      return json(200, { ...s, id, repo, commit, mode: "local" });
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
  console.log("DeployDock local demo " + origin),
);
