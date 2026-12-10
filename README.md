# pi-rex-subsession

Sub-sessions for [Pi](https://pi.dev): a full Pi in its own [Rex](https://www.superlogical.com/rex)
session, started and followed from the session that needs the work.

A subagent is narrow on purpose. A sub-session is a normal Pi session: every tool, skill and project
instruction, in a Rex session you can open, watch and type into, on this machine or another Rex
host. The session that started it stays free. It sees a row per sub-session, and it is woken when
one finishes, gets stuck, fails or exits, with the path of a report file.

This is its own plugin. It needs Pi and Rex, and nothing else. [pi-orchestrator](https://github.com/CharlesSOo/pi-orchestrator)
builds on it, but nothing here needs that package.

## Install

Install it in the folder of the session that should manage sub-sessions, your orchestrator, and
nowhere else:

```sh
cd /path/to/orchestrator
pi install -l git:github.com/CharlesSOo/pi-rex-subsession
```

`-l` writes the package into that folder's `.pi/settings.json`, so only a Pi started there has the
tool. Pi loads a folder's packages only once you trust the folder: it asks the first time you start
Pi there, and `pi -a` trusts it for one run. Installed for the whole user instead, every session would have it. Inside a sub-session the
plugin switches itself off, so sub-sessions never start their own.

A sub-session on another machine needs Pi and a Rex server there (`rex hosts` lists the hosts this
machine knows). The plugin is not needed on that machine.

## The tool

The plugin adds one tool, `subsession`. The model decides when a piece of work deserves one; the
tool's description tells it what a sub-session costs and when it pays off.

| Action | Arguments | Does |
|---|---|---|
| `start` | `task`, `cwd`, `machine?`, `name?`, `model?` | Starts a Pi on the brief in a new Rex session and returns at once |
| `send` | `id`, `message` | Types a message into it: an answer, a correction, a follow-up |
| `list` | | This session's sub-sessions and their state |
| `close` | `id` | Ends it and removes its Rex session |

`machine` is a Rex host label; left out, the sub-session runs on this machine. Where to run is the
model's call: where the repository lives and is current, what needs this machine (a local browser,
local files), or what you tell it.

## What you see

- A widget line per sub-session: a mark, its ID, where it runs, its state, and how long it has been
  in that state. The footer shows the counts.
- A message in the conversation when a sub-session finishes (`done`), waits for an answer
  (`blocked`), fails (`error`) or its Pi exits. When the main session is idle the message starts a
  turn; when it is busy the model reads it between tool calls.
- The sub-session itself, as a Rex session named after its ID. Open it like any other.

Nothing waits: the main session takes prompts while sub-sessions work.

## Reports

Every brief ends with a request to write a short report to `~/.pi/reports/<id>.md` on the
sub-session's machine. When the sub-session stops, the plugin copies that file (with `rex cp` from
another host) to `reports/<id>.md` in a folder next to the main session's file, and the message
gives the path. With no report, the last lines of the sub-session's terminal are saved instead. The
main session reads the file when it needs the detail, so results stay out of its context.

## How it is split

| Side | Does | Where |
|---|---|---|
| Pi | the tool, the widget and footer, the wake message, the report file, which host each sub-session is on | `extensions/subsession.ts`, `src/state.ts` |
| Rex | the session, its state (Pi reports it with the Program Status protocol), typing into it, carrying the report | `rex/subsession.lua`, `rex/watch.lua`, `rex cp` |

A sub-session belongs to the Pi session that started it. Rex records that on the terminal's label
(`ID@OWNER`), and every operation and the watcher act only on the caller's own. One `rex do --all
watch.lua` runs per Rex host in use and reconnects after a sleep or a restart.

## Limits

- `/new`, `/resume` and a fork start a new Pi session; sub-sessions started before are no longer its
  own. They keep running in Rex until closed there.
- The row shows state and time. The model and what it is doing right now are not shown yet.
- Tried on one machine so far, not across hosts.

## Develop

`bun install`, then `bun test` and `bun run typecheck`. To try a checkout, `pi -e /path/to/pi-rex-subsession`.
