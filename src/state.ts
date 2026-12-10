// Pure logic behind the sub-session extension: IDs, watcher lines to state changes, and the text
// shown in the status line, the widget and the wake message. No I/O here.

/** One line printed by rex/watch.lua. */
export interface WatchEvent {
  /** status, closed, or ready (after the opening snapshot). */
  type: string;
  id?: string;
  state?: string;
  kind?: string;
  msg?: string;
  /** The last lines of the sub-session's terminal, sent with states that wake the owner. */
  tail?: string;
  snapshot?: boolean;
}

export interface Sub {
  id: string;
  /** Rex host label, or "local" for this machine. */
  host: string;
  state: string;
  kind?: string;
  msg?: string;
  /** When it entered `state`, in ms. */
  since: number;
}

/** A state change the owner is told about. */
export interface Wake extends Sub {
  tail?: string;
}

export const LOCAL = "local";

/** States the owning session is woken for. */
const WAKE = new Set(["done", "blocked", "error", "exited"]);

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** A sub-session ID, which is also its Rex session label: `fix-login-a1b2`. */
export function newId(name: string | undefined, task: string, suffix: string): string {
  const base = slug(name ?? task.split(/\s+/).slice(0, 4).join(" ")).slice(0, 32).replace(/-+$/, "") || "sub";
  return `${base}-${suffix}`;
}

/** Where a sub-session's Pi is asked to write its report, relative to its home folder. */
export const remoteReport = (id: string) => `.pi/reports/${id}.md`;

/** Added to every brief, so the result comes back as a file. */
export function withReportRequest(task: string, id: string): string {
  return (
    `${task}\n\n---\n` +
    `You are a sub-session: another Pi session started you to handle this one piece of work, and it is told when you finish. ` +
    `When you finish, or when you cannot continue, write a short report to \`~/${remoteReport(id)}\` (create the folder): ` +
    `the outcome first, then what changed, what you checked, and what is still open.`
  );
}

export function parseWatchLine(line: string): WatchEvent | undefined {
  try {
    const ev = JSON.parse(line);
    return ev && typeof ev === "object" && typeof ev.type === "string" ? ev : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Apply one watcher event from `host` to `subs` (ID to sub-session). Returns the wake for the
 * owner, when the change is one it should hear about.
 */
export function applyEvent(subs: Map<string, Sub>, host: string, ev: WatchEvent, now: number): Wake | undefined {
  if (!ev.id) return undefined;
  const before = subs.get(ev.id);
  if (ev.type === "closed") {
    subs.delete(ev.id);
    // Closing one that had finished is the normal end; closing a busy one is worth a word.
    if (before && !WAKE.has(before.state)) return { ...before, state: "closed", msg: `closed while ${before.state}`, since: now };
    return undefined;
  }
  if (ev.type !== "status" || !ev.state) return undefined;
  const changed = !before || before.state !== ev.state || before.msg !== ev.msg;
  const sub: Sub = { id: ev.id, host, state: ev.state, kind: ev.kind, msg: ev.msg, since: changed || !before ? now : before.since };
  subs.set(ev.id, sub);
  // A snapshot of one not seen before is the starting point, not a change.
  const isNews = before ? before.state !== ev.state : !ev.snapshot;
  return isNews && WAKE.has(ev.state) ? { ...sub, tail: ev.tail } : undefined;
}

const describeState = (s: Pick<Sub, "id" | "state" | "kind" | "msg">) => {
  // Pi's message for a finished run is just the session name; keep a message only when it says more.
  const msg = s.msg && s.msg !== s.id ? s.msg : undefined;
  return s.state + (s.kind ? ` (${s.kind})` : "") + (msg ? `: ${msg}` : "");
};

const place = (host: string) => (host === LOCAL ? "this machine" : host);

export function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

/** The footer status: counts by state, and the hosts whose watcher is down. */
export function statusText(subs: Iterable<Sub>, down: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const s of subs) counts.set(s.state, (counts.get(s.state) ?? 0) + 1);
  const parts: string[] = [];
  if (counts.size) parts.push([...counts].map(([state, n]) => `${n} ${state}`).join(", "));
  if (down.length) parts.push(`not watching ${down.map(place).join(", ")}`);
  return parts.length ? `sub-sessions: ${parts.join(" · ")}` : undefined;
}

const MARK: Record<string, string> = { working: "●", done: "✓", blocked: "?", error: "✗", exited: "✗", idle: "○", starting: "…" };

/** One line per sub-session for the widget: mark, ID, place, state, how long it has been in it. */
export function widgetLines(subs: Iterable<Sub>, now: number): string[] {
  return [...subs]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => `${MARK[s.state] ?? "·"} ${s.id}  ${place(s.host)}  ${describeState(s)}  ${ago(now - s.since)}`);
}

/** What the owner reads when a sub-session finishes, gets stuck, fails or goes away. */
export function wakeText(w: Wake, report: { path: string; fromSession: boolean } | undefined): string {
  const lines = [`Sub-session ${w.id} on ${place(w.host)}: ${describeState(w)}`];
  if (report) lines.push(report.fromSession ? `Its report: ${report.path}` : `It wrote no report; the end of its terminal is saved at ${report.path}`);
  if (w.state === "blocked") lines.push(`It is waiting. Answer it with subsession send if the brief or the user already settled the question; otherwise ask the user.`);
  if (w.state === "done") lines.push(`It stays open for follow-ups (subsession send) until you close it.`);
  return lines.join("\n");
}
