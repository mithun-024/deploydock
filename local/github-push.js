import { createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { repo } from "./model.js";

const shaPattern = /^[a-f0-9]{40}$/;
const owner = repo.split("/")[0];

export function pushJournal(dir, revisions) {
  const approved = new Set(revisions.trim().split(/\s+/).filter(Boolean));
  if (![...approved].every((sha) => shaPattern.test(sha)))
    throw Error(
      "DEPLOYDOCK_APPROVED_PUSH_SHAS must contain full lowercase commit SHAs.",
    );
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = (sha) => path.join(dir, sha + ".json");
  const read = (sha) => {
    if (!shaPattern.test(sha)) return null;
    try {
      return JSON.parse(fs.readFileSync(file(sha), "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  };
  return {
    approved: (sha) => approved.has(sha),
    read,
    claim(run) {
      try {
        fs.writeFileSync(file(run.commit), JSON.stringify(run), {
          flag: "wx",
          mode: 0o600,
          flush: true,
        });
        return true;
      } catch (error) {
        if (error.code === "EEXIST") return false;
        throw error;
      }
    },
    finish(run) {
      const target = file(run.commit);
      fs.writeFileSync(target + ".tmp", JSON.stringify(run), {
        mode: 0o600,
        flush: true,
      });
      fs.renameSync(target + ".tmp", target);
    },
    previous() {
      return fs
        .readdirSync(dir)
        .filter((name) => /^[a-f0-9]{40}\.json$/.test(name))
        .map((name) => read(name.slice(0, -5)))
        .filter(Boolean)
        .map((run) =>
          run.status !== "Running"
            ? run
            : {
                ...run,
                status: "Failed",
                end: null,
                message:
                  "Run interrupted. Check CodeBuild and CloudFront before retrying.",
              },
        );
    },
  };
}

async function currentMain() {
  const response = await fetch(
    "https://api.github.com/repos/" + repo + "/git/ref/heads/main",
    {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(3500),
    },
  );
  if (!response.ok) throw Error("GitHub branch verification unavailable.");
  return (await response.json()).object?.sha;
}

export function githubPushHandler({
  secret,
  journal,
  deploy,
  main = currentMain,
}) {
  if (Buffer.byteLength(secret) < 32)
    throw Error("The GitHub webhook secret must be at least 32 bytes.");
  return async (req, json) => {
    if (req.method !== "POST") return json(405, { error: "POST required." });
    if (
      !/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")
    )
      return json(415, { error: "JSON required." });
    const signature = req.headers["x-hub-signature-256"];
    if (
      typeof signature !== "string" ||
      !/^sha256=[a-f0-9]{64}$/.test(signature)
    )
      return json(401, { error: "Invalid webhook signature." });
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        req.resume();
        return json(413, { error: "Webhook payload too large." });
      }
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks);
    const expected = createHmac("sha256", secret).update(raw).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex")))
      return json(401, { error: "Invalid webhook signature." });
    if (req.headers["x-github-event"] !== "push")
      return json(200, { status: "ignored" });

    let push;
    try {
      push = JSON.parse(raw.toString("utf8"));
    } catch {
      return json(400, { error: "Invalid push payload." });
    }
    if (
      !push ||
      push.repository?.full_name !== repo ||
      push.sender?.login !== owner ||
      push.ref !== "refs/heads/main" ||
      push.deleted !== false ||
      push.forced !== false ||
      typeof push.after !== "string" ||
      !shaPattern.test(push.after) ||
      /^0+$/.test(push.after) ||
      !journal.approved(push.after)
    )
      return json(403, {
        error:
          "Push is outside the approved repository, owner, branch or revision.",
      });

    try {
      if (journal.read(push.after)) return json(200, { status: "duplicate" });
      if ((await main()) !== push.after)
        return json(409, { error: "Push no longer matches main." });
      const result = await deploy(push.after);
      return json(result ? 202 : 200, {
        status: result ? "accepted" : "duplicate",
        id: result,
      });
    } catch {
      return json(503, {
        error:
          "Deployment unavailable or busy. Redeliver after resolving the issue.",
      });
    }
  };
}
