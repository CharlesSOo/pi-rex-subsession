# pi-rex-subsession

> **Not in use (2026-12-10).** pi-orchestrator went back to pi-subagents only: its children already
> run in Rex tabs and can be steered and resumed, and in practice the model chose them almost every
> time. This repository is left as it was at v0.2.2; the 0.3.0 changes described below were not built.

Sub-sessions for [Pi](https://pi.dev): agents that are whole Pi sessions, each in its own
[Rex](https://www.superlogical.com/rex) session, managed the way you manage subagents.

Rex can start a session anywhere and keep it running, so a Pi can hand a piece of work to another
full Pi: every tool, skill and project instruction, in a session you can open, watch and type into,
on this machine or another Rex host. That is an agent, but not a subagent in the usual sense: it is
not a narrow child inside the parent, it is a peer session.

This plugin gives the session that starts them the interface it already knows from subagents:
start one with a task, carry on, be woken with the result as a file, steer it, stop it, and see a
row for each while they run. The other side needs nothing installed: a sub-session is an ordinary Pi
in an ordinary Rex session.

It needs Pi and Rex, and nothing else.

> **Read this first.** This README describes the plugin as it is meant to be. What is not built
> yet is listed under [Status](#status).

## Install

```sh
pi install git:github.com/CharlesSOo/pi-rex-subsession
```

A sub-session on another machine needs Pi and a Rex server there (`rex hosts` lists the hosts this
machine knows). The plugin is not needed on that machine.

## Like a subagent

The same shape as the `subagent` tool, so nothing new has to be learned:

| | Subagent | Sub-session |
|---|---|---|
| Start | `subagent({ agent, task })` | `subsession({ task, cwd })` |
| The call returns | at once, when async | at once, always |
| When it stops | the parent is woken with the result | the parent is woken with the state and the report's path |
| The result | a file under the parent's session folder | a file under the parent's session folder |
| Follow it | `status` | `status` |
| Talk to it | `steer`, or `resume` once it has ended | `steer`, at any time |
| End it | `stop` | `stop` |
| While it runs | a row in the parent | a row in the parent |

What is different, and why you would pick one:

| | Subagent | Sub-session |
|---|---|---|
| What it is | a child with one role's tools and prompt | a normal Pi session, with everything one has |
| Where it lives | a run that belongs to the parent | its own Rex session, on any Rex host |
| You | get its result | can open it, watch it and type into it |
| After it finishes | it is over; `resume` starts a new child from its saved session | its Pi stays open with its context until you `stop` it, so there is nothing to resume |
| Cost | small: a narrow context | a whole session's context |

So: a subagent for a narrow job whose answer you want back, a sub-session for a piece of work big
enough to deserve its own session, or one you want to watch. The model makes that call; the tool's
description tells it what a sub-session costs.

## The tool

One tool, `subsession`.

| Call | Does |
|---|---|
| `subsession({ task, cwd, machine?, name?, model? })` | Starts a Pi on the brief in a new Rex session and returns at once |
| `subsession({ action: "status" })` | This session's sub-sessions: where each runs, its model, its state, for how long |
| `subsession({ action: "steer", id, message })` | Types a message into it: a correction while it works, an answer when it waits, the next task when it has finished |
| `subsession({ action: "stop", id })` | Ends it and removes its Rex session |

- `task` is the whole brief. The sub-session knows nothing else.
- `cwd` is the folder to work in, a path on the machine it runs on. A folder that does not exist is
  an error, not a session somewhere else.
- `machine` is a Rex host label. Left out, it runs on this machine.
- The tool does only what needs the plugin: starting one, the wake, the rows, the report. A
  sub-session is an ordinary Rex session named after its ID, so everything else is plain `rex`:
  `rex capture -s <id>` to read its screen, `rex forward open` for a port it serves.

Nothing waits. Every call returns at once, and the session that made it takes prompts while
sub-sessions work.

## What you see

- **A row per sub-session**, above the input: a mark, its name, where it runs, its model, its
  state, how long it has been in that state, and what it is doing now. The footer shows the counts.
- **A message when one stops**: finished (`done`), waiting for an answer (`blocked`), failed
  (`error`), or its Pi exited. When the parent is idle the message starts a turn; when it is busy
  the model reads it between tool calls.
- **The sub-session itself**, as a Rex session with the same name. Open it like any other.

## Results are files

Every brief ends with a request to write a short report to `~/.pi/reports/<id>.md` on the
sub-session's machine. When the sub-session stops, the plugin copies that file (with `rex cp` from
another host) to `reports/<id>.md` in a folder next to the parent's session file, and the message
gives the path. With no report, the last lines of the sub-session's screen are saved there instead.
The parent reads the file when it needs the detail, so results stay out of its context.

## How it is split

| Side | Does | Where |
|---|---|---|
| Pi | the tool, the rows and footer, the wake message, the report file, which host each sub-session is on | `extensions/subsession.ts`, `src/state.ts` |
| Rex | the session, its state (Pi reports it with Rex's Program Status protocol), typing into it, carrying the report | `rex/subsession.lua`, `rex/watch.lua`, `rex cp` |

A sub-session belongs to the Pi session that started it. Rex records that on the terminal's label
(`ID@OWNER`), and every operation and the watcher act only on the caller's own. One `rex do --all
watch.lua` runs per Rex host in use and reconnects after a sleep or a restart.

A sub-session does not start sub-sessions of its own: inside one, the plugin does nothing.

## Status

Version 0.2.2. Built and tried on one machine: start, the wake, the report file, a follow-up, two
at once, one that wrote no report, a missing folder, close.

Not built yet:

- **The subagent names.** The tool's actions are still `start`, `send`, `list` and `close`. They
  become the default call, `steer`, `status` and `stop`.
- **The model and the current activity in the row.** A row shows the name, the place, the state
  and the time.
- **How long it ran, in the wake message**, and a line in the report request asking for anything
  about the brief or the machine that got in its way.
- **Another host.** Nothing has been tried across machines yet, including `rex cp` of the report.

Limits that stay:

- `/new` and a fork start a new Pi session, and sub-sessions started before are no longer its own.
  They keep running in Rex until closed there.

## Develop

`bun install`, then `bun test` and `bun run typecheck`. To try a checkout, `pi -e /path/to/pi-rex-subsession`.
