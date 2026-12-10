import { expect, test } from "bun:test";
import { ago, applyEvent, LOCAL, newId, parseWatchLine, type Sub, statusText, wakeText, widgetLines, withReportRequest } from "../src/state.ts";

const subs = () => new Map<string, Sub>();

test("an ID comes from the name, or the first words of the task", () => {
  expect(newId("Fix Login!", "ignored", "a1b2")).toBe("fix-login-a1b2");
  expect(newId(undefined, "Rework the sign up flow and tests", "ff00")).toBe("rework-the-sign-up-ff00");
  expect(newId("   ", "…", "0000")).toBe("sub-0000");
});

test("the brief asks for a report at a path made from the ID", () => {
  const brief = withReportRequest("Do the thing.", "thing-a1b2");
  expect(brief.startsWith("Do the thing.")).toBe(true);
  expect(brief).toContain("`~/.pi/reports/thing-a1b2.md`");
});

test("parseWatchLine ignores what is not an event", () => {
  expect(parseWatchLine('{"type":"ready"}')).toEqual({ type: "ready" });
  expect(parseWatchLine("listening: 4 handlers")).toBeUndefined();
  expect(parseWatchLine('"text"')).toBeUndefined();
});

test("working is tracked without a wake; done, blocked, error and exited wake", () => {
  const m = subs();
  expect(applyEvent(m, LOCAL, { type: "status", id: "a", state: "working" }, 1000)).toBeUndefined();
  expect(m.get("a")).toEqual({ id: "a", host: LOCAL, state: "working", kind: undefined, msg: undefined, since: 1000 });
  const w = applyEvent(m, LOCAL, { type: "status", id: "a", state: "done", tail: "bye" }, 5000);
  expect(w?.state).toBe("done");
  expect(w?.tail).toBe("bye");
  expect(m.get("a")?.since).toBe(5000);
  for (const state of ["blocked", "error", "exited"]) {
    expect(applyEvent(subs(), "box", { type: "status", id: "b", state }, 1)?.state).toBe(state);
  }
});

test("the same state again does not wake again, and keeps its start time", () => {
  const m = subs();
  applyEvent(m, LOCAL, { type: "status", id: "a", state: "done" }, 1000);
  expect(applyEvent(m, LOCAL, { type: "status", id: "a", state: "done" }, 9000)).toBeUndefined();
  expect(m.get("a")?.since).toBe(1000);
});

test("a snapshot of an unknown sub-session is a starting point, a changed one is news", () => {
  const m = subs();
  expect(applyEvent(m, LOCAL, { type: "status", id: "a", state: "done", snapshot: true }, 1)).toBeUndefined();
  expect(m.has("a")).toBe(true);
  applyEvent(m, LOCAL, { type: "status", id: "b", state: "working" }, 1);
  expect(applyEvent(m, LOCAL, { type: "status", id: "b", state: "done", snapshot: true }, 2)?.id).toBe("b");
});

test("closing a busy sub-session is reported, closing a finished one is not", () => {
  const m = subs();
  applyEvent(m, LOCAL, { type: "status", id: "a", state: "working" }, 1);
  expect(applyEvent(m, LOCAL, { type: "closed", id: "a" }, 2)?.msg).toBe("closed while working");
  applyEvent(m, LOCAL, { type: "status", id: "b", state: "done" }, 1);
  expect(applyEvent(m, LOCAL, { type: "closed", id: "b" }, 2)).toBeUndefined();
  expect(m.size).toBe(0);
});

test("status line counts by state and names hosts that are not watched", () => {
  const list: Sub[] = [
    { id: "a", host: LOCAL, state: "working", since: 0 },
    { id: "b", host: "box", state: "working", since: 0 },
    { id: "c", host: "box", state: "done", since: 0 },
  ];
  expect(statusText(list, [])).toBe("sub-sessions: 2 working, 1 done");
  expect(statusText([], ["box"])).toBe("sub-sessions: not watching box");
  expect(statusText([], [])).toBeUndefined();
});

test("widget lines show mark, ID, place, state and time in state", () => {
  const lines = widgetLines(
    [
      { id: "b", host: "box", state: "blocked", kind: "permission", msg: "Deploy?", since: 0 },
      { id: "a", host: LOCAL, state: "working", msg: "a", since: 60_000 },
    ],
    120_000,
  );
  expect(lines).toEqual(["● a  this machine  working  1m", "? b  box  blocked (permission): Deploy?  2m"]);
});

test("ago is short", () => {
  expect(ago(5_000)).toBe("5s");
  expect(ago(125_000)).toBe("2m");
  expect(ago(3_725_000)).toBe("1h02m");
});

test("the wake message says what happened, where the report is, and what can be done", () => {
  const done = wakeText({ id: "a", host: "box", state: "done", msg: "a", since: 0 }, { path: "/r/a.md", fromSession: true });
  expect(done).toBe("Sub-session a on box: done\nIts report: /r/a.md\nIt stays open for follow-ups (subsession send) until you close it.");
  const blocked = wakeText({ id: "a", host: LOCAL, state: "blocked", kind: "question", msg: "Which branch?", since: 0 }, { path: "/r/a.md", fromSession: false });
  expect(blocked).toContain("Sub-session a on this machine: blocked (question): Which branch?");
  expect(blocked).toContain("It wrote no report; the end of its terminal is saved at /r/a.md");
  expect(blocked).toContain("subsession send");
});
