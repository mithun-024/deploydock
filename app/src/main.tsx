import { Palette, Logs, Settings, Import, Compare } from "./components";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { request, type State, type Run, type Project } from "./api";
import { Signal } from "./Signal";
import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/geist-mono/index.css";
import "./style.css";
import "./refinement.css";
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
    <span className={"badge " + value}>
      <i />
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
    [step, F] = useState(2);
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
  const [page, id, tab = "Overview"] = route.split("/"),
    p = s?.projects.find((p) => p.id === id),
    r = s?.runs.find((r) => r.id === id);
  const project = (p: Project, t = "Overview") =>
    go("project/" + p.id + "/" + t);
  const deploy = async (p: Project, fail = false) => {
    const id = await act({ op: "deploy", project: p.id, fail });
    if (id) go("run/" + id);
  };
  const history = (runs: Run[]) =>
    runs.length ? (
      <div className="history">
        {runs.map((r) => (
          <button key={r.id} onClick={() => go("run/" + r.id)}>
            <Badge value={r.status} />
            <span>
              {s?.projects.find((p) => p.id === r.project)?.name}
              <small>{r.message}</small>
            </span>
            <code>{r.commit.slice(0, 7)}</code>
            <small>
              {r.end ? ((r.end - r.start) / 1000).toFixed(1) + "s · " : ""}
              {date(r.start)}{" "}
              {s?.projects.some((p) => p.live === r.id) && " · Current"}
            </small>
            <b>↗</b>
          </button>
        ))}
      </div>
    ) : (
      <div className="empty">No deployment runs yet.</div>
    );
  function panel(p: Project) {
    const runs = s!.runs.filter((x) => x.project === p.id),
      live = runs.find((r) => r.id === p.live);
    return (
      <>
        <small>Project</small>
        <h1>{p.name}</h1>
        <nav>
          {["Overview", "Deployments", "Logs", "Settings"].map((t) => (
            <button
              className={tab === t ? "selected" : ""}
              onClick={() => project(p, t)}
              key={t}
            >
              {t}
            </button>
          ))}
        </nav>
        {tab === "Settings" ? (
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
                  <small>Local production</small>
                  <h2>
                    {live
                      ? "Release " + live.id.slice(0, 8)
                      : "Awaiting first release"}
                  </h2>
                  <p>{s!.repo} · main</p>
                  <button disabled={busy} onClick={() => deploy(p)}>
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
      <header>
        <button className="brand" onClick={() => go("landing")}>
          <img src="/mark.svg" />
          DeployDock
        </button>
        <span className="slash">/</span>
        <select
          aria-label="Workspace"
          value={page === "landing" ? "landing" : "dashboard"}
          onChange={(e) => go(e.target.value)}
        >
          <option value="dashboard">Local workspace</option>
          <option value="landing">Launch page</option>
        </select>
        <nav className="toplinks" aria-label="Workspace navigation">
          <button
            aria-current={
              ["dashboard", "import", "project", "run"].includes(page)
                ? "page"
                : undefined
            }
            onClick={() => go("dashboard")}
          >
            Projects
          </button>
          <button
            aria-current={page === "usage" ? "page" : undefined}
            onClick={() => go("usage")}
          >
            Usage
          </button>
        </nav>
        <button
          title="Search projects and commands (Ctrl or ⌘ + K)"
          className="keys"
          onClick={() => K(true)}
        >
          ⌕ Search workspace <kbd>⌘ K</kbd>
        </button>
      </header>
      <main key={route}>
        <div className="rail">
          <span className="local">● Local demo</span>
        </div>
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
              Open local workspace →
            </button>{" "}
            <button
              onClick={() =>
                auth.configured
                  ? location.assign("/auth/start")
                  : T(
                      "To enable GitHub sign-in, configure the OAuth app on the local server. The demo workspace is available now.",
                    )
              }
            >
              {auth.login || "GitHub sign-in"}
            </button>
          </section>
        ) : page === "import" ? (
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
              main / {r.commit.slice(0, 7)} ·{" "}
              {Math.floor(((r.end ?? Date.now()) - r.start) / 1000)}s
            </code>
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
                  onClick={() =>
                    deploy(s.projects.find((p) => p.id === r.project)!)
                  }
                >
                  Redeploy
                </button>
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
                {r.status === "Ready" &&
                  s.projects.find((p) => p.id === r.project)?.live !== r.id && (
                    <button
                      onClick={async () => {
                        if (
                          confirm(
                            "Switch local production to release " + r.id + "?",
                          ) &&
                          (await act({
                            op: "rollback",
                            project: r.project,
                            release: r.id,
                          }))
                        )
                          T("Local production switched");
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
            <h1>Workspace usage</h1>
            {[
              ["Local deployments", s.runs.length],
              [
                "Simulation time",
                s.runs.reduce((n, r) => n + (r.end ? r.end - r.start : 0), 0) /
                  60000 +
                  " min",
              ],
              [
                "Success rate",
                s.runs.some((r) => r.end)
                  ? Math.round(
                      (100 *
                        s.runs.filter((r) => r.status === "Ready").length) /
                        s.runs.filter((r) => r.end).length,
                    ) + "%"
                  : "—",
              ],
              [
                "AWS build minutes, storage and billing",
                "Unavailable in local mode",
              ],
            ].map(([a, b]) => (
              <div className="metric" key={a}>
                {a}
                <strong>{b}</strong>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="title">
              <div>
                <h1>Project overview</h1>
              </div>
              <button className="primary" onClick={() => go("import")}>
                ＋ Import repository
              </button>
            </div>
            <div className="feature">
              <div>
                <small>
                  <i className="square" /> Release channel
                </small>
                <h2>
                  {s.projects.find((p) => p.live)?.name || "Your first release"}
                </h2>
                <p>
                  {s.projects.some((p) => p.live)
                    ? "Current local release · main"
                    : "Import a repository to follow a commit through build, validation, and release."}
                </p>
                <button
                  onClick={() =>
                    s.projects.some((p) => p.live)
                      ? go("run/" + s.projects.find((p) => p.live)!.live)
                      : go("import")
                  }
                >
                  {s.projects.some((p) => p.live)
                    ? "Inspect release"
                    : "Set up a project"}{" "}
                  ↗
                </button>
              </div>
              <Signal />
            </div>
            <section>
              <div className="title">
                <h2>
                  Projects <sup>{s.projects.length}</sup>
                </h2>
                <div className="tools">
                  <input
                    placeholder="Search projects…"
                    aria-label="Search projects"
                    value={q}
                    onChange={(e) => Q(e.target.value)}
                  />
                  <div
                    className="segmented"
                    role="group"
                    aria-label="Project view"
                  >
                    {["List", "Grid"].map((view) => (
                      <button
                        key={view}
                        title={view + " view"}
                        aria-pressed={grid === (view === "Grid")}
                        onClick={() => G(view === "Grid")}
                      >
                        {view}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className={grid ? "grid" : "list"}>
                {s.projects
                  .filter((p) => p.name.includes(q.toLowerCase()))
                  .map((p) => {
                    const r = s.runs.find((r) => r.project === p.id);
                    return (
                      <button
                        key={p.id}
                        className="row"
                        onClick={() => project(p)}
                      >
                        <img
                          className="projectPreview"
                          src="/fixture-preview.jpg"
                          alt="Local preview of the reviewed test site"
                        />
                        <span>
                          <strong>{p.name}</strong>
                          <small>main · {s.commit.slice(0, 7)}</small>
                        </span>
                        <Badge value={r?.status || "Idle"} />
                        <small>{r ? date(r.start) : "No deployments"}</small>
                        <b>↗</b>
                      </button>
                    );
                  })}
              </div>
              {!s.projects.filter((p) => p.name.includes(q.toLowerCase()))
                .length && (
                <div className="empty">
                  {q
                    ? "No matching projects."
                    : "Import the trusted test repository to create your first project."}
                </div>
              )}
            </section>
            <section>
              <div className="title">
                <h2>Recent deployments</h2>
                <button onClick={() => go("usage")}>View usage ↗</button>
              </div>
              {history(s.runs.slice(0, 5))}
            </section>
          </>
        )}
      </main>
      <footer>
        <span>DeployDock</span>
        <button onClick={() => go("dashboard")}>Projects</button>
        <button onClick={() => go("usage")}>Usage</button>
      </footer>
      {palette && (
        <Palette
          close={() => {
            K(false);
            U("");
          }}
          term={term}
          search={U}
          items={[
            ["Projects", "dashboard"],
            ["Import repository", "import"],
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
