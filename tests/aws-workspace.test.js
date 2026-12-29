import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createAwsWorkspace } from "../local/aws-workspace.js";
import { commit, repo } from "../local/model.js";

const url = "https://verified.cloudfront.net";
const saved = "a".repeat(32);
const oldRelease = {
  id: saved,
  created: "2026-12-29T00:00:00Z",
  status: "SUCCEEDED",
  revision: commit,
  repository: repo,
  mode: "vite",
};

test("AWS workspace pins revision, reports status and serializes publish and rollback", async () => {
  const history = [
    oldRelease,
    { ...oldRelease, id: "b".repeat(32), revision: "b".repeat(40) },
  ];
  const calls = [];
  let current = saved;
  let finish;
  const workspace = createAwsWorkspace(async ({ operator }) => {
    assert.equal(operator, "deploydock-dev");
    return {
      repository: repo,
      mode: "vite",
      url,
      releases: async () => history,
      activeRelease: async () => current,
      execute: async (op, arg, report, id) => {
        calls.push([op, arg]);
        report({
          type: "phase",
          build: {
            currentPhase: "BUILD",
            buildStatus: "IN_PROGRESS",
            logs: {
              deepLink:
                "https://us-east-1.console.aws.amazon.com/cloudwatch/home",
            },
          },
        });
        await new Promise((resolve) => {
          finish = resolve;
        });
        current = id || arg;
        if (id)
          history.unshift({
            ...oldRelease,
            id,
            created: new Date().toISOString(),
          });
      },
    };
  });
  const initial = await workspace();
  assert.deepEqual(
    initial.runs.map((r) => r.id),
    [saved],
  );
  assert.equal(initial.projects[0].live, saved);
  const project = initial.projects[0].id;
  await assert.rejects(
    workspace({ op: "deploy", project, revision: "b".repeat(40) }),
    /reviewed AWS fixture/,
  );
  const started = await workspace({ op: "deploy", project });
  assert.notEqual(started.id, saved);
  await assert.rejects(
    workspace({ op: "rollback", project, release: saved }),
    /already running/,
  );
  const running = (await workspace()).runs.find((r) => r.id === started.id);
  assert.equal(running.status, "Running");
  assert.match(running.logs[0][2], /BUILD · IN_PROGRESS/);
  assert.match(running.logUrl, /console\.aws\.amazon\.com/);
  assert.deepEqual(calls, [["deploy", commit]]);
  finish();
  await setImmediate();
  assert.equal((await workspace()).projects[0].live, started.id);
  const rollback = await workspace({ op: "rollback", project, release: saved });
  assert.notEqual(rollback.id, saved);
  finish();
  await setImmediate();
  const final = await workspace();
  assert.equal(final.projects[0].live, saved);
  assert.equal(final.runs.find((r) => r.id === rollback.id).status, "Ready");
  assert.deepEqual(calls, [
    ["deploy", commit],
    ["rollback", saved],
  ]);
});

test("AWS workspace refuses an unexpected target and withholds internal error text", async () => {
  const snapshot = createAwsWorkspace(async () => ({
    repository: "unreviewed/repository",
    mode: "vite",
    url,
  }));
  const state = await snapshot();
  assert.ok(state.error);
  assert.equal(state.runs.length, 0);
  await assert.rejects(snapshot({ op: "deploy", project: "trusted-fixture" }));
});
