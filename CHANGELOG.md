# Changelog

## [0.2.2] - 2026-12-10

- The plugin does nothing inside a sub-session, so sub-sessions cannot start their own.
- The README says to install it in the orchestrator folder only.

## [0.2.1] - 2026-12-10

- Starting a sub-session in a folder that does not exist now fails with an error and leaves no
  session. Before, Rex fell back to another folder and Pi worked there.
- The wake message says whether the report was written by the sub-session or is the end of its
  terminal.

## [0.2.0] - 2026-12-10

A plugin of its own, on Pi's extension API and Rex. It no longer builds on pi-subagents.

- `subsession` tool: start, send, list, close.
- A watcher per Rex host follows each sub-session's state and wakes the session that started it.
- Widget and footer status; the report file is copied next to the main session.
