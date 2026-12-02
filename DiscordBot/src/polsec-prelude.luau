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
request = function(options) emit('http', tostring(options and options.Url or options)) return mockValue end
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
          return function(url) emit('http', tostring(url)) return '' end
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
__flc_trace = function(site, group, opcode, operand, xDiv, hMod, sDiv, sAdd, sMod)
  emit('dispatch', realTable.concat({ site, group, opcode, operand, xDiv, hMod, sDiv, sAdd, sMod }, ':'))
end

-- stop conditions ------------------------------------------------------
local steps = 0
local budget = __step_budget_limit or 200000
__step_budget = function()
  steps = steps + 1
  if steps > budget then error('POLSEC_LOOP_BUDGET', 0) end
end
__steps = function() return steps end
