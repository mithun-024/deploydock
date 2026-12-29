export type Project = {
  id: string;
  name: string;
  live: string | null;
  env: string[];
};
export type Run = {
  id: string;
  project: string;
  start: number;
  end: number | null;
  status: "Running" | "Ready" | "Failed";
  stage: number;
  logs: [number, string, string][];
  commit: string;
  branch: string;
  message: string;
  url?: string;
  logUrl?: string;
  rollback?: boolean;
};
export type State = {
  projects: Project[];
  runs: Run[];
  repo: string;
  commit: string;
  id: string | null;
  mode?: "local" | "aws";
  error?: string | null;
  cloudBusy?: boolean;
};
export async function request(action?: object): Promise<State> {
  const res = await fetch(
    "/api/workspace",
    action
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
