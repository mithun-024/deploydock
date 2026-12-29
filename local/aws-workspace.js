import { randomUUID } from "node:crypto";
import { connectDock } from "../engine/dock.js";
import { repo, commit } from "./model.js";

const reviewed = new Map([
  [commit, "main"],
  ["df025939fd192acba367c885e05c2d10753c88ce", "day1-rollback-b"],
]);
const project = "trusted-fixture";

function errorMessage(error) {
  if (/Expired|Credentials|Login/.test(error.name))
    return "AWS sign-in expired or is unavailable. Renew the deploydock session.";
  if (/AccessDenied|Unauthorized/.test(error.name))
    return "AWS denied the operation for the deploydock profile.";
  if (error.message === "Incomplete build")
    return "CodeBuild did not succeed. See the recorded phase events.";
  return "AWS deployment or HTTPS verification failed. Check the recorded phases and AWS console.";
}

export function createAwsWorkspace(connect = connectDock, journal) {
  const jobs = new Map(journal?.previous().map((run) => [run.id, run]));
  let dock,
    active,
    refresh,
    lastCheck = 0,
    releases = [],
    live = null,
    error = null;

  async function sync() {
    if (active || Date.now() - lastCheck < 15000) return;
    if (refresh) return refresh;
    refresh = (async () => {
      try {
        if (!dock) {
          const candidate = await connect({ operator: "deploydock-dev" });
          if (
            candidate.repository !== repo ||
            candidate.mode !== "vite" ||
            !/^https:\/\/[a-z0-9]+\.cloudfront\.net$/.test(candidate.url)
          )
            throw Error("Unexpected deployment target");
          dock = candidate;
        }
        const [history, current] = await Promise.all([
          dock.releases(),
          dock.activeRelease(),
        ]);
        releases = history
          .filter(
            (m) =>
              m.repository === repo &&
              m.mode === "vite" &&
              m.status === "SUCCEEDED" &&
              (reviewed.has(m.revision) ||
                journal?.read(m.revision)?.id === m.id) &&
              /^[a-f0-9]{32}$/.test(m.id) &&
              Number.isFinite(Date.parse(m.created)),
          )
          .map((m) => ({
            id: m.id,
            project,
            start: Date.parse(m.created),
            end: Date.parse(m.created),
            status: "Ready",
            stage: 5,
            commit: m.revision,
            branch: reviewed.get(m.revision) || "main",
            message: "AWS release",
            logs: [],
            url: dock.url,
          }));
        live = releases.some((r) => r.id === current) ? current : null;
        error = null;
      } catch (e) {
        dock = undefined;
        error = errorMessage(e);
      } finally {
        lastCheck = Date.now();
      }
    })();
    try {
      await refresh;
    } finally {
      refresh = undefined;
    }
  }

  function state(id = null) {
    const runs = new Map(releases.map((r) => [r.id, r]));
    for (const [key, run] of jobs) {
      // A manifest can survive a restart even when the last local event did not.
      if (run.status !== "Running" && runs.has(key) && run.end === null)
        continue;
      runs.set(key, run);
    }
    return {
      mode: "aws",
      repo,
      commit,
      id,
      error,
      cloudBusy: !!active,
      projects: [{ id: project, name: "deploydock-test-app", env: [], live }],
      runs: [...runs.values()].sort((a, b) => b.start - a.start),
    };
  }

  async function snapshot(action) {
    await sync();
    if (!action) return state();
    if (
      !["deploy", "rollback"].includes(action.op) ||
      action.project !== project ||
      action.fail ||
      Object.keys(action).some(
        (key) => !["op", "project", "release", "fail"].includes(key),
      )
    )
      throw Error(
        "Only deploy and rollback are available for the reviewed AWS fixture.",
      );
    return start(action.op, action.release);
  }

  async function start(op, requested, pushCommit) {
    if (!dock || error) throw Error(error || "AWS workspace unavailable.");
    if (
      pushCommit &&
      (journal.read(pushCommit) ||
        releases.some((r) => r.commit === pushCommit))
    )
      return null;
    if (active)
      throw Error("A cloud deployment or rollback is already running.");
    const rollback = op === "rollback";
    const target = rollback && releases.find((r) => r.id === requested);
    if (rollback && !target)
      throw Error("Choose a successful reviewed release.");
    const id = randomUUID().replaceAll("-", "");
    const run = {
      id,
      project,
      start: Date.now(),
      end: null,
      status: "Running",
      stage: rollback ? 3 : 0,
      commit: rollback ? target.commit : pushCommit || commit,
      branch: rollback ? target.branch : "main",
      message: rollback
        ? "Rollback to reviewed release"
        : pushCommit
          ? "GitHub push to main"
          : "Deploy reviewed revision",
      logs: [],
      url: dock.url,
      rollback,
    };
    const log = (stage, message) => run.logs.push([Date.now(), stage, message]);
    let lastPhase = "";
    const report = (event) => {
      if (event.type === "build")
        log("Source", "CodeBuild accepted the reviewed revision.");
      if (event.type === "phase") {
        const { currentPhase, buildStatus, logs } = event.build;
        const phase = currentPhase + " · " + buildStatus;
        if (phase !== lastPhase) log("Build", phase);
        lastPhase = phase;
        if (run.stage < 2) run.stage = 1;
        if (
          logs?.deepLink &&
          /^https:\/\/(?:[a-z0-9-]+\.)?console\.aws\.amazon\.com\//.test(
            logs.deepLink,
          )
        )
          run.logUrl = logs.deepLink;
      }
      if (event.type === "validate") {
        run.stage = 2;
        log("Validate", "CodeBuild succeeded. Checking and sealing artifacts.");
      }
      if (event.type === "publish") {
        run.stage = 3;
        log("Publish", "Publishing the CloudFront router.");
      }
      if (event.type === "verify") {
        run.stage = 4;
        log("Live", "Checking release bytes over HTTPS.");
      }
    };
    if (pushCommit && !journal.claim(run)) return null;
    jobs.set(id, run);
    active = Promise.resolve().then(async () => {
      try {
        await dock.execute(
          op,
          rollback ? target.id : run.commit,
          report,
          rollback ? undefined : id,
        );
        run.stage = 5;
        run.status = "Ready";
        live = rollback ? target.id : id;
        log("Live", "HTTPS release verified.");
      } catch (e) {
        run.status = "Failed";
        log("AWS", errorMessage(e));
      } finally {
        run.end = Date.now();
        active = null;
        lastCheck = 0;
        if (pushCommit) {
          try {
            journal.finish(run);
          } catch {
            log(
              "AWS",
              "Could not save the operation result. The duplicate guard remains in effect.",
            );
          }
        }
      }
    });
    return state(id);
  }
  snapshot.push = async (sha) => {
    if (!journal?.approved(sha))
      throw Error("Review and approve the commit first.");
    await sync();
    return (await start("deploy", null, sha))?.id ?? null;
  };
  return snapshot;
}
