import { randomBytes } from "node:crypto";
const sessions = new Map(),
  pending = new Map();
const nonce = () => randomBytes(32).toString("hex");
const cookie = (key, value, age) =>
  key + "=" + value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + age;
const value = (req, key) =>
  req.headers.cookie
    ?.split("; ")
    .find((c) => c.startsWith(key + "="))
    ?.slice(key.length + 1);
export function githubUser(req) {
  const id = value(req, "dd_session"),
    s = sessions.get(id);
  return s && s.expires > Date.now() ? s.login : null;
}
export async function github(req, res, origin) {
  const u = new URL(req.url, origin);
  const redirect = (location, cookies = []) => {
    res.writeHead(303, {
      Location: location,
      "Set-Cookie": cookies,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    res.end();
  };
  if (u.pathname === "/auth/status") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        login: githubUser(req),
        configured: !!(
          process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
        ),
      }),
    );
    return;
  }
  if (
    u.pathname === "/auth/logout" &&
    req.method === "POST" &&
    req.headers.origin === origin
  ) {
    sessions.delete(value(req, "dd_session"));
    return redirect("/#landing", [cookie("dd_session", "", 0)]);
  }
  const client = process.env.GITHUB_CLIENT_ID,
    secret = process.env.GITHUB_CLIENT_SECRET;
  if (!client || !secret) return redirect("/#landing");
  for (const map of [sessions, pending])
    for (const [key, s] of map) if (s.expires <= Date.now()) map.delete(key);
  const callback = origin + "/auth/callback";
  if (u.pathname === "/auth/start") {
    const state = nonce();
    pending.set(state, { expires: Date.now() + 600000 });
    const params = new URLSearchParams({
      client_id: client,
      redirect_uri: callback,
      state,
    });
    return redirect("https://github.com/login/oauth/authorize?" + params, [
      cookie("dd_state", state, 600),
    ]);
  }
  const state = u.searchParams.get("state");
  if (
    u.pathname !== "/auth/callback" ||
    !state ||
    state !== value(req, "dd_state") ||
    !pending.delete(state)
  )
    return redirect("/#landing");
  try {
    const token = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: client,
        client_secret: secret,
        code: u.searchParams.get("code") || "",
        redirect_uri: callback,
      }),
    }).then((r) => r.json());
    if (!token.access_token) throw Error();
    const response = await fetch("https://api.github.com/user", {
      headers: { Authorization: "Bearer " + token.access_token },
    });
    if (!response.ok) throw Error();
    const user = await response.json(),
      id = nonce();
    sessions.set(id, { login: user.login, expires: Date.now() + 3600000 });
    return redirect("/#dashboard", [
      cookie("dd_session", id, 3600),
      cookie("dd_state", "", 0),
    ]);
  } catch {
    return redirect("/#landing");
  }
}
