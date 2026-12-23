import { randomBytes } from "node:crypto";
export const repo = "mithun-024/deploydock-test-app",
  commit = "ad57dc1b9130207a62043a2270db7e88facb4d8d";
export const stages = ["Source", "Build", "Validate", "Publish", "Live"];
export const initial = () => ({ projects: [], runs: [] });
function names(input) {
  if (
    !Array.isArray(input) ||
    input.length > 30 ||
    !input.every(
      (k) => typeof k === "string" && /^[A-Z_][A-Z0-9_]{0,63}$/.test(k),
    )
  )
    throw Error("Use up to 30 environment variable names.");
  return [...new Set(input)];
}
const id = () => randomBytes(8).toString("hex");
export function advance(s, now = Date.now()) {
  for (const r of s.runs.filter((r) => r.status === "Running")) {
    while (r.stage < 5 && now >= r.start + (r.stage + 1) * 1800) {
      const time = r.start + (r.stage + 1) * 1800,
        label = stages[r.stage];
      if (r.fail && r.stage === 2) {
        r.status = "Failed";
        r.end = time;
        r.logs.push([
          time,
          label,
          "Validation failed: simulated output is missing index.html",
        ]);
        break;
      }
      r.logs.push([
        time,
        label,
        [
          "Reviewed commit selected",
          "Vite bundle simulated",
          "Manifest checks passed",
          "Release recorded locally",
          "Local production pointer updated",
        ][r.stage++],
      ]);
      if (r.stage === 5) {
        r.status = "Ready";
        r.end = time;
        s.projects.find((p) => p.id === r.project).live = r.id;
      }
    }
  }
}
export function mutate(s, a) {
  const p = s.projects.find((p) => p.id === a.project);
  if (a.op === "import") {
    if (
      ![repo, "https://github.com/" + repo].includes(a.repo) ||
      a.branch !== "main"
    )
      throw Error("Choose the reviewed repository and main branch.");
    if (
      typeof a.name !== "string" ||
      !/^[-a-z0-9]{1,48}$/.test(a.name) ||
      s.projects.some((p) => p.name === a.name)
    )
      throw Error("Use a unique lowercase project name.");
    const project = {
      name: a.name,
      id: id(),
      env: names(a.env ?? []),
      live: null,
    };
    s.projects.unshift(project);
    return project.id;
  }
  if (!p) throw Error("Project unavailable.");
  if (s.runs.some((r) => r.project === p.id && r.status === "Running"))
    throw Error("Wait for the current simulation to finish.");
  if (a.op === "deploy") {
    const r = {
      id: id(),
      project: p.id,
      start: Date.now(),
      end: null,
      status: "Running",
      stage: 0,
      logs: [],
      fail: a.fail === true,
      commit,
      branch: "main",
      message: "Initialize DeployDock Day 1 checkpoint",
    };
    s.runs.unshift(r);
    return r.id;
  }
  if (a.op === "rollback") {
    if (
      !s.runs.some(
        (r) => r.id === a.release && r.project === p.id && r.status === "Ready",
      )
    )
      throw Error("Choose a successful release.");
    p.live = a.release;
    return p.id;
  }
  if (a.op === "settings") {
    p.env = names(a.env);
    return p.id;
  }
  if (a.op === "delete" && a.confirm === p.name) {
    s.projects = s.projects.filter((x) => x !== p);
    s.runs = s.runs.filter((r) => r.project !== p.id);
    return "";
  }
  throw Error("The confirmation did not match.");
}
