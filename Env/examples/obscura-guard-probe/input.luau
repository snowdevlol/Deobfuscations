-- Probe: what would an anti-dumper guard see in this environment?
-- This is a detector simulator, not a payload. It only reads and prints.
local report = {}

local function add(line) table.insert(report, line) end

-- 1. Environment keys. Obscura documents hashing environment keys against a
-- hidden set of dumper internals, so any leftover instrumentation name is a hit.
local keys = {}
local g = getgenv()
for k in pairs(g) do table.insert(keys, tostring(k)) end
table.sort(keys)
local suspicious = {}
for _, k in ipairs(keys) do
    if k:match("^_*arena") or k:match("^_*psu") or k:lower():match("dumper")
        or k:lower():match("logger") or k:lower():match("deobf")
        or k:lower():match("trace") or k:lower():match("hook") then
        table.insert(suspicious, k)
    end
end
add(string.format("env keys: %d", #keys))
add("suspicious keys: " .. (#suspicious > 0 and table.concat(suspicious, ",") or "none"))

-- 2. Are the builtins native? A wrapper written in Lua reports a source name;
-- real C functions report [C].
local function sourceOf(name, fn)
    local ok, source = pcall(function() return debug.info(fn, "s") end)
    if not ok then return name .. "=<unreadable>" end
    return name .. "=" .. tostring(source)
end
add(sourceOf("print", print))
add(sourceOf("pairs", pairs))
add(sourceOf("pcall", pcall))
add(sourceOf("getgenv", getgenv))
add(sourceOf("HttpGet", game.HttpGet))

-- 3. The context a gated build expects.
add("SCRIPT_KEY=" .. tostring(getgenv().SCRIPT_KEY))
add("PlaceId=" .. tostring(game.PlaceId))
add("GameId=" .. tostring(game.GameId))
add("JobId=" .. tostring(game.JobId))
add("identifyexecutor=" .. tostring(identifyexecutor))

-- 4. Environment-level tells.
add("getfenv(0)==getgenv(): " .. tostring(getfenv(0) == getgenv()))
local envKeys = 0
for _ in pairs(getfenv(0)) do envKeys += 1 end
add("getfenv(0) keys: " .. envKeys)
add("tick=" .. tostring(tick ~= nil) .. " os.clock=" .. tostring(os.clock ~= nil))
add("typeof Vector3=" .. typeof(Vector3.new(1, 2, 3)))
add("debug.getinfo=" .. tostring(debug.getinfo ~= nil) .. " debug.info=" .. tostring(debug.info ~= nil))

print(table.concat(report, "\n"))
