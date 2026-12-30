import {
  Palette,
  Logs,
  Settings,
  Import,
  Compare,
  WorkspaceDialog,
} from "./components";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { request, type State, type Run, type Project } from "./api";
import { Signal } from "./Signal";
import "./reference.css";
import "./console.css";
import { Terrain } from "./Terrain";
import { Icon, Mark } from "./ReferenceIcon";
const stages = ["Source", "Build", "Validate", "Publish", "Live"],
  go = (path: string) => (location.hash = path);
const date = (n: number) =>
  new Date(n).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function Badge({ value }: { value: string }) {
  return (
    <span className={"status badge " + value + " " + value.toLowerCase()}>
      {value}
    </span>
  );
}
function App() {
  const [auth, Auth] = useState({ login: null, configured: false });
  useEffect(() => {
    fetch("/auth/status")
      .then((r) => r.json())
      .then(Auth)
      .catch(() => {});
  }, []);
  const [s, S] = useState<State>(),
    [route, R] = useState(location.hash.slice(1) || "dashboard"),
    [err, E] = useState(""),
    [toast, T] = useState(""),
    [q, Q] = useState(""),
    [grid, G] = useState(false),
    [palette, K] = useState(false),
    [term, U] = useState(""),
    [busy, B] = useState(false),
    [step, F] = useState(2),
    [paused, setPaused] = useState(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [workspace, setWorkspace] = useState(false);
  useEffect(() => {
    const fn = () => {
      R(location.hash.slice(1) || "dashboard");
      Q("");
      E("");
    };
    addEventListener("hashchange", fn);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        K((k) => !k);
      }
    };
    addEventListener("keydown", key);
    return () => {
      removeEventListener("hashchange", fn);
      removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    const stream = new EventSource("/api/events");
    stream.onmessage = (e) => {
      S(JSON.parse(e.data));
      E((old) => (old.startsWith("Connection interrupted") ? "" : old));
    };
    stream.onerror = () =>
      E("Connection interrupted. Reconnecting to the local server…");
    return () => stream.close();
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => T(""), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function act(a: object) {
    B(true);
    E("");
    try {
      const v = await request(a);
      S(v);
      return v.id;
    } catch (e) {
      E((e as Error).message);
      return null;
    } finally {
      B(false);
    }
  }
  const cloud = s?.mode === "aws";
  const deploying = busy || s?.cloudBusy || !!s?.error;
  const [page, id, tab = "Overview"] = route.split("/"),
    p = s?.projects.find((p) => p.id === id),
    r = s?.runs.find((r) => r.id === id);
  const project = (p: Project, t = "Overview") =>
    go("project/" + p.id + "/" + t);
  const deploy = async (p: Project, fail = false) => {
    if (
      cloud &&
      !confirm(
        "Start an AWS CodeBuild deployment to CloudFront for the reviewed fixture?",
      )
    )
      return;
    const id = await act({ op: "deploy", project: p.id, fail });
    if (id) go("run/" + id);
  };
  const age = (start: number) => {
    const minutes = Math.max(0, Math.floor((Date.now() - start) / 60000));
    return minutes < 1
      ? "Just now"
      : minutes < 60
        ? minutes + "m ago"
        : minutes < 1440
          ? Math.floor(minutes / 60) + "h ago"
          : Math.floor(minutes / 1440) + "d ago";
  };
  const history = (runs: Run[]) =>
    runs.length ? (
      <div className="history">
        {runs.map((r) => (
          <button className="item" key={r.id} onClick={() => go("run/" + r.id)}>
            <span className="name">
              <strong>
                {s?.projects.find((p) => p.id === r.project)?.name}
              </strong>
              <small>
                <span className="mono">{r.commit.slice(0, 7)}</span> ·{" "}
                {r.message}
                {s?.projects.some((p) => p.live === r.id) ? " · Current" : ""}
              </small>
            </span>
            <Badge value={r.status} />
            <span
              className="sub time"
              title={
                date(r.start) +
                (r.end
                  ? " · " + ((r.end - r.start) / 1000).toFixed(1) + "s"
                  : "")
              }
            >
              {age(r.start)}
            </span>
            <Icon name="chev" />
          </button>
        ))}
      </div>
    ) : (
      <p className="empty">Your first build will appear here.</p>
    );
  const live = s?.runs.find(
    (r) => r.status === "Ready" && s.projects.some((p) => p.live === r.id),
  );
  const liveProject = s?.projects.find((p) => p.id === live?.project);
  const navItems = [
    ["Overview", "dashboard"],
    ["Projects", "projects"],
    ["Deployments", "deployments"],
    ["Usage", "usage"],
  ];
  const projects = s && (
    <section className="section">
      <div className="row spread secthead">
        <h2>
          Projects <span className="counter">{s.projects.length}</span>
        </h2>
        <div className="tools" role="group" aria-label="Project view">
          <button
            className={"plain " + (!grid ? "selected" : "")}
            aria-label="List"
            title="List view"
            aria-pressed={!grid}
            onClick={() => G(false)}
          >
            <Icon name="list" />
          </button>
          <button
            className={"plain " + (grid ? "selected" : "")}
            aria-label="Grid"
            title="Grid view"
            aria-pressed={grid}
            onClick={() => G(true)}
          >
            <Icon name="grid" />
          </button>
        </div>
      </div>
      {page === "projects" && (
        <input
          aria-label="Search projects"
          placeholder="Search projects…"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
      )}
      <div className={grid ? "cards" : ""}>
        {s.projects
          .filter((p) => p.name.includes(q.toLowerCase()))
          .map((p) => {
            const r = s.runs.find((r) => r.project === p.id);
            return (
              <button className="item" key={p.id} onClick={() => project(p)}>
                <Mark />
                <span className="name">
                  <strong>{p.name}</strong>
                  <small>{s.repo}</small>
                </span>
                <span className="mono muted tim">main</span>
                <Badge value={r?.status || "Idle"} />
                <small className="tim">{r ? age(r.start) : "—"}</small>
                <Icon name="chev" />
              </button>
            );
          })}
      </div>
      {!s.projects.filter((p) => p.name.includes(q.toLowerCase())).length && (
        <p className="empty">
          {q
            ? "No matching projects."
            : "Import the trusted test repository to create your first project."}
        </p>
      )}
    </section>
  );
  function panel(p: Project) {
    const runs = s!.runs.filter((x) => x.project === p.id),
      live = runs.find((r) => r.id === p.live);
    return (
      <>
        <small>Project</small>
        <h1>{p.name}</h1>
        <nav>
          {(cloud
            ? ["Overview", "Deployments", "Logs"]
            : ["Overview", "Deployments", "Logs", "Settings"]
          ).map((t) => (
            <button
              className={tab === t ? "selected" : ""}
              onClick={() => project(p, t)}
              key={t}
            >
              {t}
            </button>
          ))}
        </nav>
        {tab === "Settings" && !cloud ? (
          <Settings key={p.id} p={p} repo={s!.repo} act={act} notify={T} />
        ) : tab === "Logs" ? (
          runs[0] ? (
            <Logs r={runs[0]} notify={T} />
          ) : (
            history([])
          )
        ) : (
          <>
            {tab === "Overview" && (
              <div className="feature">
                <div>
                  <small>
                    {cloud ? "CloudFront production" : "Local production"}
                  </small>
                  <h2>
                    {live
                      ? "Release " + live.id.slice(0, 8)
                      : "Awaiting first release"}
                  </h2>
                  <p>{s!.repo} · main</p>
                  {live?.url && (
                    <p>
                      <a href={live.url} target="_blank" rel="noreferrer">
                        Open deployment ↗
                      </a>
                    </p>
                  )}
                  <button disabled={deploying} onClick={() => deploy(p)}>
                    Deploy revision ↗
                  </button>
                </div>
                <Signal />
              </div>
            )}
            <h2>Deployment history</h2>
            {history(runs)}
            {runs.length > 1 && <Compare runs={runs} />}
          </>
        )}
      </>
    );
  }
  return (
    <>
      <div className="bar">
        <header className="wrap">
          <button className="brand plain" onClick={() => go("landing")}>
            <img src="/mark.svg" alt="" />
            DeployDock
          </button>
          <nav aria-label="Workspace navigation">
            {navItems.map(([label, path]) => (
              <button
                key={path}
                className={
                  "plain " +
                  (page === path ||
                  (path === "projects" &&
                    ["project", "import"].includes(page)) ||
                  (path === "deployments" && page === "run")
                    ? "active"
                    : "")
                }
                onClick={() => go(path)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="push row">
            <button
              className="plain"
              onClick={() => K(true)}
              title="Search workspace"
            >
              <Icon name="search" />
              <span className="searchlabel">Search</span>
              <span className="key">Ctrl K</span>
            </button>
            <button
              className="avatar"
              aria-label="Workspace options"
              onClick={() => setWorkspace(true)}
            >
              {auth.login ? String(auth.login).charAt(0).toUpperCase() : "L"}
            </button>
          </div>
        </header>
      </div>
      <main className="wrap" key={route}>
        {s?.error && <aside role="alert">{s.error}</aside>}
        {err && (
          <aside role="alert">
            {err} <button onClick={() => E("")}>Dismiss</button>
          </aside>
        )}
        {!s ? (
          <div className="empty loading">Loading workspace…</div>
        ) : page === "landing" ? (
          <section className="landing">
            <small>DEPLOYDOCK</small>
            <h1>
              From commit
              <br />
              to release.
            </h1>
            <Signal step={step} />
            <input
              aria-label="Explore pipeline stage"
              type="range"
              min="0"
              max="4"
              value={step}
              onChange={(e) => F(+e.target.value)}
            />
            <p>{stages[step]} · Interactive pipeline preview</p>
            <button className="primary" onClick={() => go("dashboard")}>
              {cloud ? "Open AWS workspace →" : "Open local workspace →"}
            </button>{" "}
            <button
              onClick={() =>
                auth.configured
                  ? location.assign("/auth/start")
                  : T(
                      "To enable GitHub sign-in, configure the OAuth app on the local server. This workspace remains accessible on loopback.",
                    )
              }
            >
              {auth.login || "GitHub sign-in"}
            </button>
          </section>
        ) : page === "import" && !cloud ? (
          <Import
            repo={s.repo}
            busy={busy}
            submit={async (name, url, env) => {
              const id = await act({
                op: "import",
                name,
                repo: url,
                branch: "main",
                env,
              });
              if (id) {
                const run = await act({ op: "deploy", project: id });
                go(run ? "run/" + run : "project/" + id);
              }
            }}
          />
        ) : page === "project" && p ? (
          panel(p)
        ) : page === "run" && r ? (
          <>
            <button onClick={() => go("project/" + r.project + "/Deployments")}>
              ← {s.projects.find((p) => p.id === r.project)?.name}
            </button>
            <h1>
              Deployment <code>{r.id.slice(0, 8)}</code>
            </h1>
            <Badge value={r.status} />{" "}
            <code>
              {r.branch} / {r.commit.slice(0, 7)} ·{" "}
              {Math.floor(((r.end ?? Date.now()) - r.start) / 1000)}s
            </code>
            {r.url && r.status === "Ready" && (
              <p>
                <a href={r.url} target="_blank" rel="noreferrer">
                  Open CloudFront site ↗
                </a>
              </p>
            )}
            <div className="runArtwork">
              <Signal
                step={Math.min(r.stage, 4)}
                failed={r.status === "Failed"}
              />
            </div>
            <div className="pipeline">
              {stages.map((t, i) => (
                <details
                  key={t}
                  className={i < r.stage ? "done" : i === r.stage ? "now" : ""}
                >
                  <summary>
                    {t}
                    <small>
                      {i < r.stage
                        ? "Successful"
                        : i === r.stage
                          ? r.status
                          : "Waiting"}
                    </small>
                  </summary>
                  {r.logs.find((l) => l[1] === t)?.[2] ||
                    "Awaiting stage completion"}
                </details>
              ))}
            </div>
            <Logs r={r} notify={T} />
            {r.status !== "Running" && (
              <div className="actions">
                <button
                  disabled={deploying}
                  onClick={() =>
                    deploy(s.projects.find((p) => p.id === r.project)!)
                  }
                >
                  Redeploy
                </button>
                {!cloud && (
                  <button
                    onClick={() =>
                      deploy(
                        s.projects.find((p) => p.id === r.project)!,
                        true,
                      )
                    }
                  >
                    Simulate failure
                  </button>
                )}
                {r.status === "Ready" &&
                  !r.rollback &&
                  s.projects.find((p) => p.id === r.project)?.live !== r.id && (
                    <button
                      disabled={deploying}
                      onClick={async () => {
                        if (
                          !confirm("Switch production to release " + r.id + "?")
                        )
                          return;
                        const result = await act({
                          op: "rollback",
                          project: r.project,
                          release: r.id,
                        });
                        if (result && cloud) go("run/" + result);
                        else if (result) T("Local production switched");
                      }}
                    >
                      Roll back to this release
                    </button>
                  )}
              </div>
            )}
          </>
        ) : page === "usage" ? (
          <>
            <div className="row heading spread">
              <div className="row">
                <h1>Usage</h1>
                <span className="tag">
                  {cloud ? "AWS · us-east-1" : "Local demo"}
                </span>
              </div>
            </div>
            <div className="solo">
              <section className="panel stats">
                <div className="row spread">
                  <h2>Activity</h2>
                  <span className="sub">Last 7 days</span>
                </div>
                {(() => {
                  const recent = s.runs.filter(
                    (r) => Date.now() - r.start < 604800000,
                  );
                  const finished = recent.filter((r) => r.end);
                  const days = Array.from(
                    { length: 7 },
                    (_, i) =>
                      recent.filter(
                        (r) =>
                          Math.floor((Date.now() - r.start) / 86400000) ===
                          6 - i,
                      ).length,
                  );
                  return (
                    <>
                      <div className="row spread">
                        {[
                          [
                            cloud
                              ? "Recorded releases and operations"
                              : "Local deployments",
                            recent.length,
                          ],
                          [
                            "Success rate",
                            finished.length
                              ? Math.round(
                                  (100 *
                                    finished.filter((r) => r.status === "Ready")
                                      .length) /
                                    finished.length,
                                ) + "%"
                              : "—",
                          ],
                          [
                            cloud ? "Billed build time" : "Simulation time",
                            cloud
                              ? "—"
                              : Math.round(
                                  finished.reduce(
                                    (n, r) => n + (r.end! - r.start),
                                    0,
                                  ) / 60000,
                                ) + "m",
                          ],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <span className="sub">{label}</span>
                            <div className="big">{value}</div>
                          </div>
                        ))}
                      </div>
                      <div>
                        <div className="chart">
                          {days.map((n, i) => (
                            <i
                              key={i}
                              title={n + " deployments"}
                              style={{
                                height:
                                  Math.max(
                                    2,
                                    (n * 100) / Math.max(1, ...days),
                                  ) + "%",
                              }}
                            />
                          ))}
                        </div>
                        <div className="days">
                          {days.map((_, i) => (
                            <span key={i}>
                              {new Date(
                                Date.now() - (6 - i) * 86400000,
                              ).toLocaleDateString("en", { weekday: "short" })}
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </section>
              <p className="usageNote">
                {cloud
                  ? "Release activity only. Check actual AWS usage and billing in the administrator console."
                  : "Simulated activity across this workspace. AWS usage is unavailable in local mode."}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="row heading spread">
              <div className="row">
                <h1>
                  {page === "projects"
                    ? "Projects"
                    : page === "deployments"
                      ? "Deployments"
                      : "Overview"}
                </h1>
                <span className="tag">
                  {cloud ? "AWS · us-east-1" : "Local demo"}
                </span>
              </div>
              {!cloud && page !== "deployments" && (
                <button className="primary" onClick={() => go("import")}>
                  <Icon name="plus" />
                  Import repository
                </button>
              )}
            </div>
            {page === "projects" ? (
              projects
            ) : page === "deployments" ? (
              <section className="section">
                <div className="secthead row">
                  <h2>Deployment history</h2>
                </div>
                {history(s.runs)}
              </section>
            ) : (
              <>
                <div className="top">
                  <section className="panel hero">
                    <Terrain paused={paused} />
                    <div>
                      <div className="row">
                        <span className="over">
                          {live
                            ? "Latest release"
                            : cloud
                              ? "AWS workspace"
                              : "Local workspace"}
                        </span>
                        {live && <Badge value={live.status} />}
                      </div>
                      <h2>
                        {liveProject?.name || "Deploy your first project"}
                      </h2>
                      <p>
                        {live?.message ||
                          (cloud
                            ? "Deploy the reviewed test repository to CloudFront."
                            : "Try a simulated deployment from import through rollback.")}
                      </p>
                      {live?.url && (
                        <p>
                          <a href={live.url} target="_blank" rel="noreferrer">
                            Open CloudFront site ↗
                          </a>
                        </p>
                      )}
                      {live && (
                        <div className="row mono releaseMeta">
                          <Icon name="branch" />
                          {live.branch} · {live.commit.slice(0, 7)} ·{" "}
                          {age(live.start)}
                        </div>
                      )}
                    </div>
                    <div className="row">
                      {live && liveProject ? (
                        <>
                          <button
                            className="primary"
                            onClick={() => go("run/" + live.id)}
                          >
                            <Icon name="logs" />
                            View deployment
                          </button>
                          <button
                            disabled={deploying}
                            onClick={() => deploy(liveProject)}
                          >
                            <Icon name="redo" />
                            Redeploy
                          </button>
                        </>
                      ) : cloud ? (
                        <button
                          className="primary"
                          disabled={deploying}
                          onClick={() => deploy(s.projects[0])}
                        >
                          Deploy reviewed revision <Icon name="arrow" />
                        </button>
                      ) : (
                        <button
                          className="primary"
                          onClick={() => go("import")}
                        >
                          Choose repository <Icon name="arrow" />
                        </button>
                      )}
                      <button
                        className="plain push"
                        aria-label="Toggle animation"
                        aria-pressed={paused}
                        title={paused ? "Play animation" : "Pause animation"}
                        onClick={() => setPaused((v) => !v)}
                      >
                        <Icon name={paused ? "play" : "pause"} />
                      </button>
                    </div>
                  </section>
                </div>
                <div className="bottom">
                  {projects}
                  <section className="section">
                    <div className="row spread secthead">
                      <h2>Recent deployments</h2>
                      <button
                        className="plain"
                        onClick={() => go("deployments")}
                      >
                        View all <Icon name="arrow" />
                      </button>
                    </div>
                    {history(s.runs.slice(0, 4))}
                  </section>
                </div>
              </>
            )}
          </>
        )}
        <footer className="row spread">
          <span>
            {cloud
              ? "AWS workspace · Live deployments"
              : "Local demo · Simulated data"}
          </span>
          <button className="plain" onClick={() => setWorkspace(true)}>
            {cloud ? "Workspace options" : "Demo settings"} <Icon name="down" />
          </button>
        </footer>
      </main>
      {workspace && (
        <WorkspaceDialog
          cloud={cloud}
          close={() => setWorkspace(false)}
          login={auth.login}
        />
      )}
      {palette && (
        <Palette
          close={() => {
            K(false);
            U("");
          }}
          term={term}
          search={U}
          items={[
            ["Overview", "dashboard"],
            ["Projects", "projects"],
            ["Deployments", "deployments"],
            ...(cloud ? [] : [["Import repository", "import"]]),
            ["Usage", "usage"],
            ["Landing", "landing"],
            ...(s?.projects || []).map((p) => [p.name, "project/" + p.id]),
          ]}
        />
      )}
      {toast && (
        <aside className="toast" role="status">
          {toast}
        </aside>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
