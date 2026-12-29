import { useState, useEffect, useRef } from "react";
import { Signal } from "./Signal";
import type { Project, Run } from "./api";
const go = (s: string) => (location.hash = s);
export function Palette({
  close,
  term,
  search,
  items,
}: {
  close: () => void;
  term: string;
  search: (s: string) => void;
  items: string[][];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      onKeyDown={(e) => {
        if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
        const choices = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-command]"),
        );
        if (!choices.length) return;
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          choices[0].click();
          return;
        }
        if (e.key === "Enter") return;
        e.preventDefault();
        const index = choices.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        choices[
          (index + (e.key === "ArrowDown" ? 1 : -1) + choices.length) %
            choices.length
        ].focus();
      }}
      aria-label="Workspace commands"
      ref={ref}
      onCancel={close}
    >
      <h2>Jump to…</h2>
      <input
        autoFocus
        placeholder="Find project or command…"
        aria-label="Command search"
        value={term}
        onChange={(e) => search(e.target.value)}
      />
      {items
        .filter(([n]) => n.toLowerCase().includes(term.toLowerCase()))
        .map(([n, url]) => (
          <button
            data-command
            key={url}
            onClick={() => {
              go(url);
              close();
            }}
          >
            {n} ↗
          </button>
        ))}
      <button onClick={close}>Close</button>
    </dialog>
  );
}
export function Logs({ r, notify }: { r: Run; notify: (s: string) => void }) {
  const [q, Q] = useState(""),
    [auto, A] = useState(true),
    ref = useRef<HTMLPreElement>(null);
  const text = r.logs
    .filter((l) => l.join(" ").toLowerCase().includes(q.toLowerCase()))
    .map(
      ([t, k, m]) =>
        new Date(t).toISOString().slice(11, 19) + "  " + k.padEnd(9) + " " + m,
    )
    .join("\n");
  useEffect(() => {
    if (auto && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text, auto]);
  return (
    <>
      <h2>{r.url ? "Deployment events" : "Build output"}</h2>
      {r.url &&
        (r.logUrl ? (
          <p>
            <a href={r.logUrl} target="_blank" rel="noreferrer">
              Open build logs in AWS ↗
            </a>
          </p>
        ) : (
          <p>
            Full build output is available in AWS with CloudWatch Logs access.
          </p>
        ))}
      <div className="tools">
        <input
          aria-label="Filter logs"
          placeholder="Filter logs…"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <button aria-pressed={auto} onClick={() => A(!auto)}>
          Follow {auto ? "on" : "off"}
        </button>
        <button
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => notify("Logs copied"),
              () => notify("Clipboard unavailable"),
            )
          }
        >
          Copy
        </button>
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([text]));
            a.download = r.id + ".log";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          Download
        </button>
      </div>
      <pre ref={ref}>
        {text ||
          (q
            ? "No matching logs"
            : r.url
              ? "No deployment events recorded."
              : "Waiting for simulated output…")}
      </pre>
    </>
  );
}
export function Settings({
  p,
  repo,
  act,
  notify,
}: {
  p: Project;
  repo: string;
  act: (a: object) => Promise<string | null>;
  notify: (s: string) => void;
}) {
  const [env, V] = useState(p.env.join(", "));
  return (
    <section>
      <h2>Repository configuration</h2>
      <p>{repo} · main · Vite</p>
      <label>
        Environment variable names
        <input
          value={env}
          onChange={(e) => V(e.target.value)}
          placeholder="PUBLIC_LABEL"
        />
      </label>
      <button
        onClick={async () => {
          if (
            await act({
              op: "settings",
              project: p.id,
              env: env
                .split(",")
                .map((k) => k.trim())
                .filter(Boolean),
            })
          )
            notify("Settings saved");
        }}
      >
        Save settings
      </button>{" "}
      <button
        onClick={async () => {
          const name = prompt(
            "Type " + p.name + " to delete this local project and history",
          );
          if (
            name !== null &&
            (await act({ op: "delete", project: p.id, confirm: name })) !== null
          )
            go("dashboard");
        }}
      >
        Delete project
      </button>
    </section>
  );
}
export function Import({
  repo,
  busy,
  submit,
}: {
  repo: string;
  busy: boolean;
  submit: (name: string, url: string, env: string[]) => Promise<void>;
}) {
  const [name, N] = useState("test-app"),
    [url, U] = useState("https://github.com/" + repo),
    [env, V] = useState(""),
    [review, R] = useState(false);
  return (
    <>
      <button onClick={() => go("dashboard")}>← Projects</button>
      <h1>{review ? "Review deployment" : "Import repository"}</h1>
      <div className="importLayout">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (review)
              void submit(
                name,
                url,
                env
                  .split(",")
                  .map((k) => k.trim())
                  .filter(Boolean),
              );
            else R(true);
          }}
        >
          <h2>Repository settings</h2>
          <label>
            Repository
            <select
              disabled={review}
              onChange={() => U("https://github.com/" + repo)}
            >
              <option>{repo}</option>
            </select>
          </label>
          <label>
            Public repository URL
            <input
              required
              readOnly={review}
              value={url}
              onChange={(e) => U(e.target.value)}
            />
          </label>
          <label>
            Project name
            <input
              pattern="[-a-z0-9]{1,48}"
              required
              readOnly={review}
              value={name}
              onChange={(e) => N(e.target.value)}
            />
          </label>
          <label>
            Branch
            <select disabled={review}>
              <option>main</option>
            </select>
          </label>
          <details open={review}>
            <summary>Build configuration · React / Vite</summary>
            <p>Reviewed fixture · root ./ · npm run build → dist/</p>
            <label>
              Environment names only (comma separated)
              <input
                pattern="([A-Z_][A-Z0-9_]{0,63}(, *[A-Z_][A-Z0-9_]{0,63})*)?"
                readOnly={review}
                value={env}
                onChange={(e) => V(e.target.value)}
              />
            </label>
          </details>
          {review && (
            <button type="button" onClick={() => R(false)}>
              Edit
            </button>
          )}{" "}
          <button disabled={busy} className="primary">
            {review ? "Deploy locally" : "Review configuration"} →
          </button>
        </form>
        <aside className="config">
          <small>Deployment summary</small>
          <h2>{name || "Untitled project"}</h2>
          <Signal step={review ? 2 : 0} />
          <dl>
            {[
              ["Framework", "ϟ  React / Vite"],
              ["Repository", url.replace("https://github.com/", "") || "—"],
              ["Branch", "main"],
              ["Root directory", "./"],
              ["Build", "npm run build"],
              ["Output", "dist/"],
              [
                "Environment",
                env.split(",").filter((k) => k.trim()).length +
                  " variable names",
              ],
              ["Destination", "Local workspace"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </>
  );
}
export function Compare({ runs }: { runs: Run[] }) {
  const [left, L] = useState(runs[1].id),
    [right, R] = useState(runs[0].id);
  return (
    <details className="compare">
      <summary>Compare two runs</summary>
      <div>
        {[
          [left, L],
          [right, R],
        ].map(([id, set], i) => {
          const r = runs.find((r) => r.id === id) || runs[0];
          return (
            <article key={i}>
              <select
                aria-label={"Comparison run " + (i + 1)}
                value={r.id}
                onChange={(e) => (set as (s: string) => void)(e.target.value)}
              >
                {runs.map((r) => (
                  <option key={r.id}>{r.id}</option>
                ))}
              </select>
              <p>
                {r.status} · {r.stage}/5 stages
              </p>
              <code>
                {r.branch} / {r.commit.slice(0, 7)}
              </code>
            </article>
          );
        })}
      </div>
    </details>
  );
}

export function WorkspaceDialog({
  close,
  login,
  cloud,
}: {
  close: () => void;
  login: string | null;
  cloud?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label="Workspace options">
      <div className="row spread">
        <h2>{cloud ? "AWS workspace" : "Local workspace"}</h2>
        <button className="plain" onClick={close} aria-label="Close">
          ×
        </button>
      </div>
      <p>
        {cloud
          ? "Deployments use the reviewed test repository and the existing CloudFront distribution."
          : "Projects and deployments are simulated, with history saved locally."}
      </p>
      {login && <p>Signed in as {login}</p>}
      <div className="row workspaceActions">
        <button
          onClick={() => {
            go("dashboard");
            close();
          }}
        >
          Overview
        </button>
        <button
          onClick={() => {
            go("landing");
            close();
          }}
        >
          Launch page
        </button>
      </div>
    </dialog>
  );
}
