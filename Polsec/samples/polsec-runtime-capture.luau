-- Polsec / Fulcrum runtime capture.
--
-- The loader build `2110b36bd2979af9` sends nothing over HTTP. Its executed path
-- decodes fourteen strings, writes seven of them into registers, clears `string`
-- and `getfenv`, and then spins without reaching a new state — so there is no
-- request to answer and no body inside the file. The names it decodes say where
-- the body does come from instead: `PolSec`, `Loaded`, `IsLoaded`, `Wait`,
-- `format`, `getgenv`, `_G`, `getmetatable`. That is an in-process runtime, not
-- a URL.
--
-- So this file watches the boundary the body must cross: the executor's runtime
-- table, `loadstring`/`load`/`require`, and the HTTP functions an executor
-- exposes. Anything of 32 bytes or more that crosses one of them is written out
-- as `polsec-capture-N.lua` next to `polsec-capture-log.txt`, and the log says
-- which function it came from. It collects no names, no accounts and no
-- identifiers; it only keeps script text and answers, and lists every file it
-- wrote so the list can be checked.
--
-- Use, in an executor that has a PolSec runtime loaded:
--   1. execute this file (it prints `ready`),
--   2. run the loader exactly as usual,
--   3. send back `polsec-capture-log.txt` and every `polsec-capture-N.lua`.
-- `CAPTURE-RUNTIME.md` next to this file says the same in full.

local PREFIX = 'polsec-capture-'
local MIN_BYTES = 32
local log = {}
local index = 0

local function say(...)
  local parts = {}
  for i = 1, select('#', ...) do parts[i] = tostring((select(i, ...))) end
  log[#log + 1] = table.concat(parts, ' ')
end

local canWrite = type(writefile) == 'function'

local function flush()
  if not canWrite then return end
  pcall(writefile, PREFIX .. 'log.txt', table.concat(log, '\n'))
end

-- A captured value is kept only when it is script text. `poke` says where it
-- came from, so a file can be traced back to the call that produced it.
local function keep(value, poke)
  if type(value) ~= 'string' or #value < MIN_BYTES then return end
  index = index + 1
  local name = PREFIX .. index .. '.lua'
  if canWrite then
    pcall(writefile, name, '-- captured from ' .. poke .. '\n' .. value)
    say('wrote', name, #value .. ' byte(s)', 'from', poke)
    flush()
  else
    say('saw', #value .. ' byte(s) from', poke, '(writefile is missing, nothing saved)')
  end
end

local genv = (type(getgenv) == 'function' and getgenv()) or _G

-- 1. the runtime table the loader names ---------------------------------
local function watchTable(tbl, label)
  if type(tbl) ~= 'table' then
    say(label, 'is', type(tbl), '- not watching it')
    return
  end
  local keys = {}
  for key in next, tbl do
    if type(tbl[key]) == 'function' then keys[#keys + 1] = key end
  end
  for _, key in ipairs(keys) do
    local original = tbl[key]
    tbl[key] = function(...)
      local args = table.pack(...)
      for i = 1, args.n do keep(args[i], label .. '.' .. tostring(key) .. ' argument ' .. i) end
      return original(...)
    end
  end
  say('watching', #keys .. ' function(s) on', label)
  flush()
end

-- The runtime may be installed before this file runs or only when the loader
-- starts, so a table that is missing now is looked for again for a while instead
-- of being written off. `shared` is checked because some executors put it there.
local watched = {}
local function watchOnce(tbl, label)
  if type(tbl) ~= 'table' or watched[tbl] then return false end
  watched[tbl] = true
  watchTable(tbl, label)
  return true
end

local function findRuntime()
  local places = {
    { genv.PolSec, 'getgenv().PolSec' }, { genv.POLSEC, 'getgenv().POLSEC' }, { genv.polsec, 'getgenv().polsec' },
    { _G.PolSec, '_G.PolSec' }, { _G.POLSEC, '_G.POLSEC' }, { _G.polsec, '_G.polsec' },
    { type(shared) == 'table' and shared.PolSec or nil, 'shared.PolSec' },
  }
  local found = false
  for _, place in ipairs(places) do
    if watchOnce(place[1], place[2]) then found = true end
  end
  return found
end

if not findRuntime() then
  say('no PolSec table yet - looking for it for 60 s')
  flush()
end

local spawn = type(task) == 'table' and type(task.spawn) == 'function' and task.spawn or nil
local wait = type(task) == 'table' and type(task.wait) == 'function' and task.wait or nil
if spawn and wait then
  spawn(function()
    for _ = 1, 60 do
      if findRuntime() then break end
      pcall(wait, 1)
    end
  end)
end

-- 2. every chunk a loader hands to the engine ---------------------------
for _, name in ipairs({ 'loadstring', 'load', 'require' }) do
  local original = genv[name]
  if type(original) == 'function' then
    local wrapper = function(chunk, ...)
      keep(chunk, name .. ' chunk')
      return original(chunk, ...)
    end
    if type(setreadonly) == 'function' and type(isreadonly) == 'function' then
      pcall(setreadonly, original, false)
    end
    local ok = pcall(function() genv[name] = wrapper end)
    _G[name] = wrapper
    say('wrapped', name, ok and '' or '(globals were read-only, _G only)')
  end
end

-- 3. the HTTP surface, so a request and its answer are both kept --------
for _, name in ipairs({ 'HttpGet', 'HttpGetAsync', 'request', 'http_request' }) do
  local original = genv[name]
  if type(original) == 'function' then
    genv[name] = function(url, ...)
      say(name, tostring(url))
      keep(url, name .. ' url')
      local answer = original(url, ...)
      keep(answer, name .. ' answer')
      return answer
    end
    say('wrapped', name)
  end
end

say('ready; run the loader now')
flush()

if canWrite then
  print('[polsec capture] ready. Files appear as ' .. PREFIX .. 'N.lua next to ' .. PREFIX .. 'log.txt')
else
  print('[polsec capture] this executor has no writefile; the log above is all it can keep')
end
