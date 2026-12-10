# Changelog

## [0.2.0] - 2026-12-10

A plugin of its own, on Pi's extension API and Rex. It no longer builds on pi-subagents.

- `subsession` tool: start, send, list, close.
- A watcher per Rex host follows each sub-session's state and wakes the session that started it.
- Widget and footer status; the report file is copied next to the main session.
