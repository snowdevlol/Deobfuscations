-- Polsec / Fulcrum recovery prelude.
--
-- Runs inside the simulated Luau state before the target, so the target's own
-- decoding is observed instead of guessed: every literal it builds through
-- string.char / table.concat, every environment read, every dynamic load and
-- every host call is reported to the parent through __emit.
--
-- Defaults are faithful: a name the target asks for that this file does not
-- define is nil, exactly as a stock Luau state would answer. The few permissive
-- mocks (PolSec, the executor surface) exist to reach code behind a licence
-- gate, and the kind 'mock' event records every use so the report can say so.

local emit = __emit
local realString = string
local realTable = table

local function safeCall(fn, ...)
  local ok, value = pcall(fn, ...)
  if ok then return value end
  return nil
end

-- string ---------------------------------------------------------------
local strShim = setmetatable({}, {__index = realString})
strShim.char = function(...)
  local result = safeCall(realString.char, ...)
  if type(result) == 'string' and #result > 0 then emit('char', result) end
  return result
end
strShim.rep = function(piece, count, separator)
  local result = safeCall(realString.rep, piece, count, separator)
  if type(result) == 'string' and #result > 1 then emit('rep', result) end
  return result
end
string = strShim

-- table ----------------------------------------------------------------
local tblShim = setmetatable({}, {__index = realTable})
tblShim.concat = function(parts, separator)
  local result = safeCall(realTable.concat, parts, separator)
  if type(result) == 'string' and #result > 1 then emit('concat', result) end
  return result
end
table = tblShim

-- `unpack` is the deprecated global name Roblox Luau still answers; a decoder
-- that calls it must not die on a missing function.
unpack = realTable.unpack or unpack

-- permissive mock -------------------------------------------------------
local function permissive()
  local mock
  mock = setmetatable({}, {
    __index = function(_, key) emit('mock', tostring(key)) return mock end,
    __call = function() return mock end,
    __tostring = function() return 'PolSec' end,
    __len = function() return 1 end,
    __concat = function(left, right) return tostring(left) .. tostring(right) end,
    __eq = function() return true end,
    __lt = function() return false end,
    __le = function() return true end,
  })
  return mock
end

local mockValue = permissive()
PolSec = mockValue
POLSEC = mockValue
polsec = mockValue

-- environment ----------------------------------------------------------
local proxy = setmetatable({}, {
  __index = function(_, key)
    emit('getglobal', tostring(key))
    return rawget(_G, key)
  end,
  __newindex = function(_, key) emit('setglobal', tostring(key)) end,
})
getfenv = function() return proxy end
setfenv = function() return proxy end
getgenv = function() return proxy end
getrenv = function() return proxy end
getreg = function() return proxy end

-- executor surface the protection probes for ---------------------------
hookfunction = function(target) emit('executor', 'hookfunction') return target end
hookmetamethod = function() emit('executor', 'hookmetamethod') return mockValue end
getrawmetatable = function(value) emit('executor', 'getrawmetatable') return getmetatable(value) end
setrawmetatable = function(value) emit('executor', 'setrawmetatable') return value end
setreadonly = function() emit('executor', 'setreadonly') return true end
isreadonly = function() emit('executor', 'isreadonly') return false end
checkcaller = function() emit('executor', 'checkcaller') return false end
islclosure = function() emit('executor', 'islclosure') return true end
iscclosure = function() emit('executor', 'iscclosure') return false end
newcclosure = function(fn) emit('executor', 'newcclosure') return fn end
getnamecallmethod = function() emit('executor', 'getnamecallmethod') return 'HttpGet' end
setnamecallmethod = function() emit('executor', 'setnamecallmethod') return true end
identifyexecutor = function() emit('executor', 'identifyexecutor') return 'ArenaEnv', '1.0' end
getconnections = function() emit('executor', 'getconnections') return {} end
firetouchinterest = function() emit('executor', 'firetouchinterest') return nil end
-- register image --------------------------------------------------------
-- The wrapper keeps its state in one table per loop (`W`), and the parent marks
-- the moment that table is built. The image below is then what the wrapper held
-- at that moment — numbers, strings, booleans, table shapes, functions as
-- functions — and not a reading of what it might hold. It is taken when the run
-- first asks the host something, because that is the moment the state stops
-- being the wrapper's own bookkeeping and starts being an answer to the outside
-- world.
local images = {}
local imageWanted = __image_wanted == true
local imageSent = false

__flc_register = function(value)
  if imageWanted and type(value) == 'table' and #images < 8 then
    local known = false
    for index = 1, #images do
      if images[index] == value then known = true break end
    end
    if not known then images[#images + 1] = value end
  end
  return value
end

local function escapeText(text)
  return (realString.gsub(text, '[%c\"\\]', function(character)
    if character == '\"' then return '\\\"' end
    if character == '\\' then return '\\\\' end
    return realString.format('\\u%04x', realString.byte(character))
  end))
end

local function imageOf(value, depth, seen, budget)
  local kind = type(value)
  if kind == 'number' then return tostring(value) end
  if kind == 'boolean' then return tostring(value) end
  if kind == 'string' then return '"' .. escapeText(value) .. '"' end
  if kind ~= 'table' then return '"<' .. kind .. '>"' end
  if depth <= 0 then return '"<depth>"' end
  if seen[value] then return '"<seen>"' end
  if budget.left <= 0 then return '"<budget>"' end
  budget.left = budget.left - 1
  seen[value] = true
  local parts = {}
  local count = #value
  if count > 0 then
    for index = 1, count do
      if index > budget.items then parts[#parts + 1] = '"<rest>"' break end
      parts[#parts + 1] = imageOf(value[index], depth - 1, seen, budget)
    end
    seen[value] = nil
    return '[' .. realTable.concat(parts, ',') .. ']'
  end
  local keys = {}
  for key in pairs(value) do
    local keyKind = type(key)
    if keyKind == 'string' or keyKind == 'number' then keys[#keys + 1] = key end
    if #keys >= budget.items then break end
  end
  realTable.sort(keys, function(left, right) return tostring(left) < tostring(right) end)
  for index = 1, #keys do
    local key = keys[index]
    parts[#parts + 1] = '"' .. escapeText(tostring(key)) .. '":' .. imageOf(value[key], depth - 1, seen, budget)
  end
  seen[value] = nil
  return '{' .. realTable.concat(parts, ',') .. '}'
end

local function imageText()
  local budget = { left = 4000, items = 48 }
  local bodies = {}
  for index = 1, #images do
    bodies[#bodies + 1] = '{"cells":' .. imageOf(images[index], 5, {}, budget) .. '}'
  end
  return '{"tables":[' .. realTable.concat(bodies, ',') .. ']}'
end

-- The parent reads events in batches, so one image is sent in pieces of 8,000
-- bytes: a single event is capped, and a cut image would not be a JSON document.
local function sendImage()
  if imageSent or not imageWanted then return end
  imageSent = true
  local ok, image = pcall(imageText)
  if not ok or type(image) ~= 'string' then return end
  local step = 8000
  local total = math.ceil(#image / step)
  for index = 1, total do
    local piece = realString.sub(image, (index - 1) * step + 1, index * step)
    emit('image', index .. '/' .. total .. '/' .. piece)
  end
end

-- A host answer is only ever one the caller supplied with the run: a recording
-- of what the real service sent. Without one the request is reported as
-- unanswered and answered with the permissive mock, exactly as before.
local hostAnswer = __host
local function askHost(kind, key)
  sendImage()
  local answer = hostAnswer and safeCall(hostAnswer, kind, key)
  if answer ~= nil then
    emit('host-answer', kind .. ' ' .. key)
    return answer
  end
  emit('host-unanswered', kind .. ' ' .. key)
  return nil
end
request = function(options)
  local url = tostring(options and options.Url or options)
  emit('http', url)
  local answer = askHost('http', url)
  if answer ~= nil then return answer end
  return mockValue
end
http_request = request
syn = mockValue
fluxus = mockValue
KRNL_LOADED = false
is_sirhurt_closure = function() return false end
is_synapse_function = function() return false end

-- dynamic load ---------------------------------------------------------
local function recordLoad(name, payload)
  if type(payload) == 'string' then emit('load', payload) else emit('load', '<non-string ' .. type(payload) .. '>') end
  return function() return nil end
end
loadstring = function(payload) return recordLoad('loadstring', payload) end
load = function(payload) return recordLoad('load', payload) end
require = function(payload) emit('require', tostring(payload)) return mockValue end

-- host -----------------------------------------------------------------
local hostServices = setmetatable({}, {
  __index = function(_, key)
    emit('game', tostring(key))
    local service
    service = setmetatable({}, {
      __index = function(_, member)
        emit('gameMember', tostring(member))
        if member == 'LocalPlayer' then return {UserId = 1, Name = 'ArenaEnv', Character = mockValue} end
        if member == 'HttpEnabled' or member == 'IsLoaded' then return true end
        if member == 'MaxPlayers' or member == 'PlaceId' or member == 'GameId' or member == 'JobId' then return 0 end
        if member == 'HttpGet' or member == 'HttpGetAsync' or member == 'HttpPost' or member == 'HttpPostAsync' then
          return function(url)
            local key = tostring(url)
            emit('http', key)
            local answer = askHost('http', key)
            if answer ~= nil then return answer end
            return ''
          end
        end
        if member == 'GetChildren' or member == 'GetDescendants' then return function() return {} end end
        if member == 'FindFirstChild' or member == 'WaitForChild' or member == 'FindFirstChildOfClass' then
          return function() return mockValue end
        end
        return function() return mockValue end
      end,
    })
    return service
  end,
})
game = hostServices
Game = hostServices
workspace = mockValue
Workspace = mockValue
script = {Name = 'ArenaEnv', Parent = workspace}
players = hostServices.Players
Instance = {new = function(className) emit('instance', tostring(className)) return mockValue end}
Enum = mockValue
typeof = function(value) return type(value) end
print = function(...)
  local parts = {}
  for index = 1, select('#', ...) do parts[index] = tostring((select(index, ...))) end
  emit('print', realTable.concat(parts, ' '))
end
warn = function(...)
  local parts = {}
  for index = 1, select('#', ...) do parts[index] = tostring((select(index, ...))) end
  emit('warn', realTable.concat(parts, ' '))
end
tick = function() return 0 end
time = function() return 0 end
elapsedTime = function() return 0 end
task = {
  wait = function() emit('task', 'wait') return 0 end,
  spawn = function(fn) emit('task', 'spawn') return nil end,
  delay = function() emit('task', 'delay') return nil end,
  defer = function(fn) emit('task', 'defer') return nil end,
  synchronize = function(fn) emit('task', 'synchronize') return nil end,
  cancel = function() emit('task', 'cancel') return nil end,
}
wait = function() emit('task', 'wait') return 0 end
spawn = function() emit('task', 'spawn') return nil end
delay = function() emit('task', 'delay') return nil end

-- dispatch tracing ----------------------------------------------------
-- The parent patches each dispatch fetch with a call here, so the sequence of
-- (state group, opcode, operand) triples can be read back and lifted.
-- Two questions the step's own numbers cannot answer — "is this memo flag still
-- nil?" and "what does this register hold?" — are read where they are still in
-- scope: at the fetch. The readers are passed as closures so nothing is computed
-- once the trace has enough steps to cover the path.
__flc_flags = function(...)
  local out = {}
  for index = 1, select('#', ...) do
    out[index] = (select(index, ...) == nil) and '1' or '0'
  end
  return realTable.concat(out)
end

__flc_cells = function(...)
  local out = {}
  for index = 1, select('#', ...) do
    local value = select(index, ...)
    local kind = type(value)
    if value == nil then out[index] = 'n'
    elseif kind == 'number' then out[index] = tostring(value)
    elseif kind == 'boolean' then out[index] = value and 'b' or 'f'
    elseif kind == 'string' then out[index] = 's'
    else out[index] = 't' end
  end
  return realTable.concat(out, ',')
end

-- Probes are only read while the trace is still short. Every statement the lift
-- can list is produced by one of the first few hundred steps, so reading past
-- that would cost time without adding an answer.
local probeLimit = __flc_probe_limit or 4000
local probed = 0
local probedTriple = {}
__flc_want = function(site, group, opcode, operand)
  if probed < probeLimit then
    probed = probed + 1
    probedTriple[site .. ':' .. group .. ':' .. opcode .. ':' .. operand] = true
    return true
  end
  -- Past the limit only a step this run has never taken before is worth reading:
  -- a repeated step selects the branch its first reading already covered.
  local key = site .. ':' .. group .. ':' .. opcode .. ':' .. operand
  if probedTriple[key] then return false end
  probedTriple[key] = true
  return true
end

__flc_trace = function(site, group, opcode, operand, xDiv, hMod, sDiv, sAdd, sMod, flags, cells)
  emit('dispatch', realTable.concat({
    site, group, opcode, operand, xDiv, hMod, sDiv, sAdd, sMod,
    flags or '', cells or '',
  }, ':'))
end

-- stop conditions ------------------------------------------------------
local steps = 0
local budget = __step_budget_limit or 200000
__step_budget = function()
  steps = steps + 1
  if steps > budget then error('POLSEC_LOOP_BUDGET', 0) end
end
__steps = function() return steps end
