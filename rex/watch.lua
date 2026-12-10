-- Print one JSON line whenever one of OWNER's sub-sessions changes state, until stopped.
--   rex [-S HOST] do --all watch.lua owner=<pi-session-id>
-- A sub-session is a Rex session whose terminal block is labelled ID@OWNER, where OWNER is the ID
-- of the Pi session that started it. Rex blocks carry no other data, so the label is where
-- ownership is recorded.
-- Starts with a snapshot of OWNER's sub-sessions, so a reader can catch up after reconnecting, then
-- prints {"type":"ready"}. Only OWNER's sub-sessions are ever reported.
local TERM = "com.superlogical.terminal"
local TAIL_LINES = 20
-- States in which the reader wants to see what the terminal last showed.
local WITH_TAIL = { done = true, blocked = true, error = true }
local me = rex.args.owner
if type(me) ~= "string" or me == "" then error("owner is required", 0) end

-- block_id -> { id, owner, session_id }, or false for a block that is not a sub-session.
local blocks = {}

local function parse(b)
  if b.creator_name ~= TERM then return nil end
  return (b.label or ""):match("^([^@]+)@(.+)$")
end

-- The last non-blank lines of a block's screen and scrollback. Keep in sync with subsession.lua.
local function tail(sid, block_id)
  local r = rex.block.call(TERM, "format", { session_id = sid, block_id = block_id, format = "text", trim = true, unwrap = true })
  local lines = {}
  for line in ((r and r.content) or ""):gmatch("[^\n]+") do
    if line:find("%S") then lines[#lines + 1] = line end
  end
  return table.concat(lines, "\n", math.max(1, #lines - TAIL_LINES + 1))
end

local function emit(t)
  print(rex.json.encode(t))
  io.stdout:flush()
end

-- Read one session's blocks into `blocks`. Session methods only answer on an attached connection.
local function read_session(sid)
  rex.call("session.attach", { session_id = sid })
  local l = rex.call("session.list_blocks", { session_id = sid })
  for _, b in ipairs(l and l.blocks or {}) do
    local id, owner = parse(b)
    blocks[b.block_id] = id and { id = id, owner = owner, session_id = sid } or false
  end
end

-- The sub-session behind an event, if it is one of OWNER's.
local function mine(ctx)
  if blocks[ctx.block_id] == nil then
    read_session(ctx.session_id)
    if blocks[ctx.block_id] == nil then blocks[ctx.block_id] = false end
  end
  local s = blocks[ctx.block_id]
  if s and s.owner == me then return s end
end

-- Pi's own status record: the one from app "pi". Its subagents report as "pi-subagents".
local function pi_record(records)
  for _, rec in ipairs(records or {}) do
    if rec.app == "pi" then return rec end
  end
end

rex.on("terminal.program_status_changed", function(ctx, ev)
  local rec = ev.record or {}
  if rec.app ~= "pi" then return end
  local s = mine(ctx)
  if not s then return end
  emit{
    type = "status", id = s.id, state = rec.state, kind = rec.kind, msg = rec.msg,
    tail = WITH_TAIL[rec.state] and tail(s.session_id, ctx.block_id) or nil,
  }
end)

-- Pi exited, or never started: the block stays open with no status. Its last lines say why.
rex.on("terminal.child_exited", function(ctx, ev)
  local s = mine(ctx)
  if not s then return end
  emit{
    type = "status", id = s.id, state = "exited",
    msg = ev.error or ("exit " .. tostring(ev.exit_code)), tail = tail(s.session_id, ctx.block_id),
  }
end)

rex.on("block_closed", function(ctx, ev)
  local id = ev.block_id or ctx.block_id
  local s = blocks[id]
  blocks[id] = nil
  if s and s.owner == me then emit{ type = "closed", id = s.id } end
end)

-- A block labelled after this script started (a new sub-session) is read on its first event; the
-- label is set right after the session is created, so forget what was cached before that.
rex.on("session_view_changed", function(ctx)
  for id, s in pairs(blocks) do
    if s == false then blocks[id] = nil end
  end
end)

local r = rex.call("session.list")
for _, s in ipairs(r and r.sessions or {}) do read_session(s.session_id) end
for block_id, s in pairs(blocks) do
  if s and s.owner == me then
    local st = rex.block.call(TERM, "program_status", { session_id = s.session_id, block_id = block_id })
    local rec = pi_record(st and st.records) or {}
    local p = rex.block.call(TERM, "process", { session_id = s.session_id, block_id = block_id })
    local state = (p and p.last_exit) and "exited" or rec.state or "starting"
    emit{ type = "status", snapshot = true, id = s.id, state = state, kind = rec.kind, msg = rec.msg }
  end
end
emit{ type = "ready" }
