# pi-rex-subsession

Sub-sessions for [Pi](https://pi.dev): a full Pi session in its own [Rex](https://www.superlogical.com/rex) tab,
started and tracked like a subagent.

A subagent is narrow on purpose: a clean prompt, a short tool list, one job. A sub-session is the
opposite end: a normal Pi, with every tool, skill and project instruction, running where you can
watch it, on this machine or a server. The session that started it stays free while it works and
is told when it finishes.

It needs [pi-subagents](https://github.com/nicobailon/pi-subagents) and Rex. pi-subagents does the
placing, the tracking and the wake; this package supplies the agent that makes the child a full
session.

## Install

```sh
pi install git:github.com/CharlesSOo/pi-rex-subsession
```

Install it on every machine a sub-session should run on: a child looks up its agent on the machine
it runs on. A sub-session takes the model of the session that starts it unless you set one:

```json
"subagents": { "agentOverrides": { "subsession": { "model": "provider/model-id", "thinking": "medium" } } }
```

## Use

The agent is advertised to the model, so it can choose a sub-session on its own when the work
calls for one. To start one yourself:

```js
subagent({
  agent: "subsession",
  task: "<a full brief: goal, done condition, facts and files, constraints>",
  cwd: "<project folder>",
  async: true,
  options: { machine: "local", context: "fresh" }   // or a pi-subagents machine name for a server
})
```

What you get, all from pi-subagents:

- a visible Pi in a new Rex tab, labelled `subagent-<id>`;
- its state, last activity and model in the parent, like any subagent;
- a message that wakes the parent when it finishes, with its reply and the path of its session file;
- `subagent({ action: "steer", id, message })` while it runs.

To give it a Rex session of its own, move its tab; it keeps running:

```sh
rex new my-task
rex window move subagent-<id> --to my-task
```

## Limits

These come from how pi-subagents places a child in a terminal:

- It starts with fresh context and does one piece of work. Once it has finished, the parent cannot
  resume it; type into its tab, or send text with `rex send`.
- It cannot start subagents or sub-sessions of its own.
- On a server it opens in that machine's `subagents` Rex session.

## Planned

- Follow-ups to a finished sub-session through Rex (`rex send`), with a wake when it finishes again.
- Its own named Rex session from the start, without the manual move.
- Its report copied back as a file next to the parent's session.
