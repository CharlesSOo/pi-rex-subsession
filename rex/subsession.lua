-- Operations on sub-sessions on one Rex server, each in a single connection.
--   rex [-S HOST] do subsession.lua --args '{"op":"list","owner":"<pi-session-id>"}'
-- A sub-session is a Rex session labelled ID whose terminal block is labelled ID@OWNER and runs
-- Pi. OWNER is the ID of the Pi session that started it. Every op acts only on OWNER's
-- sub-sessions, so an ID alone never grants access to another session's.
--
-- ops: adopt { id, owner }        label the block of the just-created session ID; fail if Pi died
--      send  { id, owner, text }  type a message into it and submit
--      list  { owner }            OWNER's sub-sessions with their state
--      close { id, owner }        end it and remove its Rex session
local TERM = "com.superlogical.terminal"
local TAIL_LINES = 20
local a = rex.args
if type(a.owner) ~= "string" or a.owner == "" then error("owner is required", 0) end

local function call(method, args)
  local r, err = rex.call(method, args)
  if not r then error(method .. ": " .. tostring(err), 0) end
  return r
end

-- Keep in sync with watch.lua.
local function parse(b)
  if b.creator_name ~= TERM then return nil end
  return (b.label or ""):match("^([^@]+)@(.+)$")
end

-- Session methods only answer on a connection attached to that session.
local function blocks_of(sid)
  rex.call("session.attach", { session_id = sid })
  return call("session.list_blocks", { session_id = sid }).blocks or {}
end

local function session_id(label)
  for _, s in ipairs(call("session.list").sessions or {}) do
    if s.label == label then return s.session_id end
  end
end

local function exited(sid, block_id)
  local p = rex.block.call(TERM, "process", { session_id = sid, block_id = block_id })
  return p and p.last_exit
end

-- Keep in sync with watch.lua.
local function tail(sid, block_id)
  local r = rex.block.call(TERM, "format", { session_id = sid, block_id = block_id, format = "text", trim = true, unwrap = true })
  local lines = {}
  for line in ((r and r.content) or ""):gmatch("[^\n]+") do
    if line:find("%S") then lines[#lines + 1] = line end
  end
  return table.concat(lines, "\n", math.max(1, #lines - TAIL_LINES + 1))
end

-- Pi's own status record, from app "pi".
local function status(sid, block_id)
  local r = rex.block.call(TERM, "program_status", { session_id = sid, block_id = block_id })
  for _, rec in ipairs(r and r.records or {}) do
    if rec.app == "pi" then return rec end
  end
  return {}
end

-- OWNER's sub-session ID: its Rex session and block.
local function find(id)
  local sid = session_id(id)
  if not sid then error("no sub-session " .. id, 0) end
  for _, b in ipairs(blocks_of(sid)) do
    local name, owner = parse(b)
    if name == id then
      if owner ~= a.owner then error("sub-session " .. id .. " belongs to another Pi session", 0) end
      return sid, b.block_id
    end
  end
  error("no sub-session " .. id, 0)
end

if a.op == "adopt" then
  local sid = session_id(a.id)
  if not sid then error("no Rex session " .. a.id, 0) end
  local block_id
  for _, b in ipairs(blocks_of(sid)) do
    if b.creator_name == TERM then block_id = b.block_id; break end
  end
  if not block_id then error("session " .. a.id .. " has no terminal", 0) end
  call("session.set_block_label", { session_id = sid, block_id = block_id, label = a.id .. "@" .. a.owner })
  -- Pi failing at start (bad folder, bad flag, missing binary) must not leave a silent dead session.
  rex.sleep(2.5)
  local p = exited(sid, block_id)
  if p then
    local out = tail(sid, block_id)
    rex.call("session.destroy", { session_id = sid })
    error("Pi exited at once (" .. tostring(p.error or p.exit_code) .. ")" .. (out ~= "" and (":\n" .. out) or ""), 0)
  end
  return { session_id = sid, block_id = block_id }
end

if a.op == "send" then
  local sid, block_id = find(a.id)
  if exited(sid, block_id) then error("sub-session " .. a.id .. " is not running (its Pi has exited)", 0) end
  -- Bracketed paste keeps a multi-line message as one message; Enter then submits it.
  local function write(data)
    local r, err = rex.block.call(TERM, "write", { session_id = sid, block_id = block_id, data = data })
    if not r then error("write: " .. tostring(err), 0) end
  end
  write("\27[200~" .. a.text .. "\27[201~")
  rex.sleep(0.3)
  write("\r")
  return { sent = true }
end

if a.op == "list" then
  local out = {}
  for _, s in ipairs(call("session.list").sessions or {}) do
    for _, b in ipairs(blocks_of(s.session_id)) do
      local id, owner = parse(b)
      if owner == a.owner then
        local rec = status(s.session_id, b.block_id)
        local state = exited(s.session_id, b.block_id) and "exited" or rec.state or "starting"
        out[#out + 1] = { id = id, state = state, kind = rec.kind, msg = rec.msg }
      end
    end
  end
  return { subsessions = out }
end

if a.op == "close" then
  local sid = find(a.id)
  call("session.destroy", { session_id = sid })
  return { closed = true }
end

error("unknown op: " .. tostring(a.op), 0)
