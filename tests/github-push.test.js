import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { githubPushHandler, pushJournal } from "../local/github-push.js";
import { createAwsWorkspace } from "../local/aws-workspace.js";
import { repo } from "../local/model.js";

const secret = "test-value-only-not-a-production-secret";
const sha = "c".repeat(40);
const url = "https://verified.cloudfront.net";
const valid = {
  repository: { full_name: repo },
  sender: { login: repo.split("/")[0] },
  ref: "refs/heads/main",
  deleted: false,
  forced: false,
  after: sha,
};
const sign = (raw) =>
  "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");

function send(handler, body, signature = sign(body), event = "push") {
  const req = Readable.from([Buffer.from(body)]);
  req.method = "POST";
  req.headers = {
    "content-type": "application/json",
    "x-hub-signature-256": signature,
    "x-github-event": event,
  };
  return handler(req, (code, payload) => ({ code, ...payload }));
}

test("validates raw webhook bytes before authorizing the owner, repository, ref and SHA", async () => {
  const raw = JSON.stringify(valid);
  let head = sha,
    builds = 0;
  const handler = githubPushHandler({
    secret,
    journal: { approved: (candidate) => candidate === sha, read: () => null },
    deploy: async () => {
      builds++;
      return "release-id";
    },
    main: async () => head,
  });
  assert.equal((await send(handler, raw + " ", sign(raw))).code, 401);
  for (const patch of [
    { repository: { full_name: "other/project" } },
    { sender: { login: "other" } },
    { ref: "refs/heads/other" },
    { deleted: true },
    { forced: true },
    { after: "d".repeat(40) },
  ]) {
    assert.equal(
      (await send(handler, JSON.stringify({ ...valid, ...patch }))).code,
      403,
    );
  }
  assert.equal((await send(handler, raw, undefined, "ping")).status, "ignored");
  head = "d".repeat(40);
  assert.equal((await send(handler, raw)).code, 409);
  assert.equal(builds, 0);
  head = sha;
  assert.equal((await send(handler, raw)).code, 202);
  assert.equal(builds, 1);
});

test("concurrent deliveries claim a SHA once and survive a server restart", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "deploydock-push-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const journal = pushJournal(dir, sha);
  const history = [];
  const calls = [];
  let finish,
    active = null;
  const connect = async () => ({
    repository: repo,
    url,
    mode: "vite",
    releases: async () => history,
    activeRelease: async () => active,
    execute: async (op, revision, report, id) => {
      calls.push([op, revision]);
      report({
        type: "phase",
        build: { currentPhase: "BUILD", buildStatus: "IN_PROGRESS" },
      });
      await new Promise((resolve) => {
        finish = resolve;
      });
      active = id;
      history.push({
        id,
        repository: repo,
        mode: "vite",
        revision,
        status: "SUCCEEDED",
        created: new Date().toISOString(),
      });
    },
  });
  const workspace = createAwsWorkspace(connect, journal);
  const handler = githubPushHandler({
    secret,
    journal,
    deploy: workspace.push,
    main: async () => sha,
  });
  const raw = JSON.stringify(valid);
  const results = await Promise.all([send(handler, raw), send(handler, raw)]);
  assert.deepEqual(results.map((result) => result.code).sort(), [200, 202]);
  assert.deepEqual(calls, [["deploy", sha]]);
  assert.equal(statSync(path.join(dir, sha + ".json")).mode & 0o777, 0o600);
  assert.equal((await workspace()).runs[0].branch, "main");
  assert.equal((await workspace()).runs[0].status, "Running");
  const reopened = pushJournal(dir, sha);
  const restarted = createAwsWorkspace(connect, reopened);
  assert.equal(await restarted.push(sha), null);
  finish();
  await setImmediate();
  const retired = createAwsWorkspace(connect, pushJournal(dir, ""));
  assert.equal((await retired()).projects[0].live, active);
  assert.equal((await retired()).runs[0].status, "Ready");
  assert.deepEqual(calls, [["deploy", sha]]);
});
