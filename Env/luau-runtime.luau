-- Arena Env's Luau execution backend. This is a partial behavioral recorder,
-- not Roblox: proxy results and instance/service values are simulated.
-- __arena_target is compiled separately by the host; target source is never
-- interpolated into this recorder or given host callbacks.
local target = __arena_target
local compileDynamic = __arena_compile
local debugInfo = debug.info
local validUtf8 = utf8.len
local base = getfenv(0)
-- Typed observations are accumulated first; rendering is a separate step.
local events = {}
local callbacks = {}
local byteCount = 0
local truncated = false
local maxBytes = 6 * 1024 * 1024
local proxyInfo = setmetatable({}, {__mode = "k"})
local counter = 0
local serviceCache = {}
local httpResults = {}
local httpCounter = 0
local function render(event)
    if event.kind == "call" then return "local " .. event.name .. " = " .. event.path .. "(" .. event.args .. ")" .. event.note end
    if event.kind == "set" then return event.path .. " = " .. event.value end
    if event.kind == "invoke" then return event.name .. "(" .. event.args .. ")" end
    if event.kind == "return" then return "return " .. event.values end
    return event.text
end
local function record(event)
    if truncated then return end
    local line = render(event)
    if byteCount + #line + 1 > maxBytes then
        truncated = true
        events[#events + 1] = {kind="note", text="-- Arena Env: output limit reached; trace incomplete"}
        return
    end
    byteCount += #line + 1
    events[#events + 1] = event
end
local function emit(line) record({kind="line", text=line}) end
local function emitCall(name, path, args, note) record({kind="call", name=name, path=path, args=args, note=note}) end
local function emitSet(path, value) record({kind="set", path=path, value=value}) end
local function quote(s)
    local escaped = string.gsub(s, '[%z\1-\31\127\\"]', function(c)
        if c == '"' then return '\\"' end
        if c == "\\" then return "\\\\" end
        if c == "\n" then return "\\n" end
        if c == "\r" then return "\\r" end
        if c == "\t" then return "\\t" end
        return string.format("\\%03d", string.byte(c))
    end)
    return '"' .. escaped .. '"'
end
local function number(n)
    if n ~= n then return "0/0" end
    if n == math.huge then return "math.huge" end
    if n == -math.huge then return "-math.huge" end
    if n == 0 and 1/n == -math.huge then return "-0.0" end
    return string.format("%.17g", n)
end
local function staticSourceComment(fn)
    local ok, sourceName, line = pcall(debugInfo, fn, "sl")
    if not ok or sourceName ~= "target" then return "" end
    local text = __arena_callback_map[line]
    if not text then return "" end
    local equals = "="
    while string.find(text, "]" .. equals .. "]", 1, true) do equals ..= "=" end
    return " --[" .. equals .. "[ Arena Env: exact static callback source; upvalues may be unresolved; not executed\n" .. text .. "\n]" .. equals .. "]"
end
local serialize
local function scalar(v)
    local info = proxyInfo[v]
    if info then return info.path end
    local kind = type(v)
    if kind == "nil" then return "nil" end
    if kind == "boolean" then return v and "true" or "false" end
    if kind == "number" then return number(v) end
    if kind == "string" then return httpResults[v] or quote(v) end
    if kind == "function" then return "function(...) --[[ function body not captured ]] end" .. staticSourceComment(v) end
    if kind == "thread" then return "nil --[[ thread value not captured ]]" end
    return "nil --[[ unsupported value not captured ]]"
end
serialize = function(root)
    if type(root) ~= "table" or proxyInfo[root] then return scalar(root) end
    local ids, nodes = {}, {}
    local function visit(v, depth)
        if type(v) ~= "table" or proxyInfo[v] or ids[v] then return end
        if depth > 15 or #nodes >= 1024 then return end
        ids[v] = #nodes + 1
        nodes[#nodes + 1] = v
        local n = 0
        for k, x in next, v do
            n += 1
            if n > 150 then break end
            visit(k, depth + 1)
            visit(x, depth + 1)
        end
    end
    visit(root, 0)
    local out = {"(function()", "local __arena_graph = {}"}
    for i = 1, #nodes do out[#out + 1] = "__arena_graph[" .. i .. "] = {}" end
    local function expr(v)
        if ids[v] then return "__arena_graph[" .. ids[v] .. "]" end
        if type(v) == "table" and not proxyInfo[v] then
            return "{ --[[ table depth or graph limit exceeded ]] }"
        end
        return scalar(v)
    end
    for i, node in ipairs(nodes) do
        if getmetatable(node) ~= nil then out[#out + 1] = "--[[ metatable not captured ]]" end
        local n = 0
        for k, v in next, node do
            n += 1
            if n > 150 then out[#out + 1] = "--[[ table entries truncated ]]"; break end
            out[#out + 1] = "__arena_graph[" .. i .. "][" .. expr(k) .. "] = " .. expr(v)
        end
    end
    out[#out + 1] = "return __arena_graph[1]"
    out[#out + 1] = "end)()"
    return table.concat(out, "\n")
end
local function arguments(...)
    local values = table.pack(...)
    -- If two arguments share tables, snapshot the argument list as a single
    -- graph so that the generated call preserves identity and nil arity.
    local owners, shared, count = {}, false, 0
    local function scan(value, owner, depth)
        if type(value) ~= "table" or proxyInfo[value] then return end
        if owners[value] then
            if owners[value] ~= owner then shared = true end
            return
        end
        if depth > 15 or count >= 1024 then return end
        count += 1; owners[value] = owner
        local n = 0
        for k, v in next, value do
            n += 1
            if n > 150 then break end
            scan(k, owner, depth + 1); scan(v, owner, depth + 1)
        end
    end
    if values.n <= 149 then
        for i = 1, values.n do scan(values[i], i, 0) end
        if shared then return "table.unpack(" .. serialize(values) .. ", 1, " .. values.n .. ")" end
    end
    local out = {}
    for i = 1, values.n do out[i] = serialize(values[i]) end
    return table.concat(out, ", ")
end
local function fresh()
    counter += 1
    return "v" .. counter
end
local function access(key)
    if type(key) == "string" and key:match("^[%a_][%w_]*$") and not ({["end"]=true,["if"]=true,["then"]=true,["function"]=true,["local"]=true,["return"]=true,["do"]=true,["for"]=true,["while"]=true,["repeat"]=true,["until"]=true,["else"]=true,["elseif"]=true,["and"]=true,["or"]=true,["not"]=true,["nil"]=true,["false"]=true,["true"]=true,["in"]=true,["break"]=true,["continue"]=true})[key] then
        return "." .. key
    end
    return "[" .. serialize(key) .. "]"
end
local makeProxy
local game
makeProxy = function(path, class, parent, key)
    local object = {}
    local info = {path=path, class=class, parent=parent, key=key, children={}, properties={}, present={}}
    proxyInfo[object] = info
    setmetatable(object, {
        __index = function(_, k)
            if info.present[k] then return info.properties[k] end
            if k == "ClassName" and info.class then return info.class end
            if k == "Name" and info.class then return info.name or info.class end
            if not info.children[k] then
                local childClass
                if info.class == "Players" and k == "LocalPlayer" then childClass = "Player"
                elseif info.class == "Player" and k == "Character" then childClass = "Model"
                elseif info.class == "Player" and k == "PlayerGui" then childClass = "PlayerGui" end
                info.children[k] = makeProxy(path .. access(k), childClass, object, k)
            end
            return info.children[k]
        end,
        __newindex = function(_, k, value)
            info.properties[k] = value
            info.present[k] = true
            emitSet(path .. access(k), serialize(value))
        end,
        __tostring = function() return path end,
        __call = function(_, ...)
            local args = table.pack(...)
            local method = info.parent ~= nil and args.n > 0 and args[1] == info.parent and type(info.key) == "string" and access(info.key) == "." .. info.key
            local start = method and 2 or 1
            local parts = arguments(table.unpack(args, start, args.n))
            local callpath = method and (proxyInfo[info.parent].path .. ":" .. info.key) or path
            if method and info.key == "Disconnect" and proxyInfo[info.parent].class == "RBXScriptConnection" then
                local conn = proxyInfo[info.parent]
                conn.properties.Connected = false
                conn.present.Connected = true
                emit(callpath .. "(" .. parts .. ") --[[ simulated disconnect ]]")
                return nil
            end
            local name = fresh()
            if method and (proxyInfo[info.parent].reference or info.parent) == game and info.key == "HttpGet" then
                -- No network: use a per-call synthetic string which can be
                -- traced through loadstring without confusing unrelated code.
                httpCounter += 1
                local token = "\0ArenaEnvHttp:" .. httpCounter
                httpResults[token] = name
                emitCall(name, callpath, parts, " --[[ simulated response; not fetched ]]")
                return token
            end
            emitCall(name, callpath, parts, " --[[ simulated return ]]")
            -- Record registrations, never call them during the baseline run.
            local seen = {}
            local function collect(value, position, depth)
                if #callbacks >= 32 then return end
                if type(value) == "function" then
                    local ok, src, line = pcall(debugInfo, value, "sl")
                    local fingerprint = callpath .. "|" .. position .. "|" .. (ok and tostring(src) or "?") .. "|" .. (ok and tostring(line) or "?")
                    if #fingerprint <= 4096 then callbacks[#callbacks + 1] = {fn=value, fingerprint=fingerprint} end
                elseif type(value) == "table" and not proxyInfo[value] and not seen[value] and depth < 3 then
                    seen[value] = true
                    local n = 0
                    for k, v in next, value do
                        n += 1; if n > 150 then break end
                        if type(k) == "string" or type(k) == "number" or type(k) == "boolean" then
                            collect(v, position .. "/" .. type(k) .. ":" .. tostring(k), depth + 1)
                        end
                    end
                end
            end
            for i = start, args.n do collect(args[i], tostring(i-start+1), 0) end
            local resultClass = nil
            if info.key == "GetService" and info.parent == game and type(args[start]) == "string" then
                local service = args[start]
                if serviceCache[service] then return serviceCache[service] end
                local result = makeProxy(name, service)
                proxyInfo[result].name = service
                serviceCache[service] = result
                return result
            end
            if info.key == "GetPlayers" and method and proxyInfo[info.parent].class == "Players" then
                -- A single synthetic local player, not evidence about the game.
                local player = info.parent.LocalPlayer
                return {player}
            end
            if info.key == "Connect" or info.key == "Once" or info.key == "ConnectParallel" then resultClass = "RBXScriptConnection" end
            local result = makeProxy(name, resultClass)
            if resultClass == "RBXScriptConnection" then
                proxyInfo[result].properties.Connected = true
                proxyInfo[result].present.Connected = true
            end
            return result
        end,
    })
    return object
end
game = makeProxy("game", "DataModel")
local workspace = makeProxy("workspace", "Workspace")
local script = makeProxy("script", "LocalScript")
local instance = {}
instance.new = function(class, parent)
    local name = fresh()
    local args = parent ~= nil and arguments(class, parent) or arguments(class)
    emitCall(name, "Instance.new", args, " --[[ simulated instance ]]")
    local obj = makeProxy(name, type(class) == "string" and class or "Instance")
    proxyInfo[obj].properties.Parent = parent
    proxyInfo[obj].present.Parent = true
    return obj
end
local vector = {}
vector.new = function(x, y, z)
    if x == nil then x = 0 end
    if y == nil then y = 0 end
    if z == nil then z = 0 end
    if type(x) ~= "number" or type(y) ~= "number" or type(z) ~= "number" then error("Vector3.new expects numbers", 2) end
    local path = "Vector3.new(" .. arguments(x, y, z) .. ")"
    local v = makeProxy(path, "Vector3")
    local props = proxyInfo[v].properties
    props.X, props.Y, props.Z = x, y, z
    proxyInfo[v].present.X, proxyInfo[v].present.Y, proxyInfo[v].present.Z = true, true, true
    return v
end
-- A small set of value constructors used by UI scripts. Values are simulated,
-- not complete Roblox implementations; unsupported operations still fail.
local function checkedNumber(value, name)
    if value == nil then return 0 end
    if type(value) ~= "number" then error(name .. " expects numbers", 3) end
    return value
end
local function valueProxy(path, class, properties)
    local value = makeProxy(path, class)
    local info = proxyInfo[value]
    for key, item in pairs(properties) do info.properties[key] = item; info.present[key] = true end
    return value
end
local vector2 = {}
vector2.new = function(x, y)
    x, y = checkedNumber(x, "Vector2.new"), checkedNumber(y, "Vector2.new")
    return valueProxy("Vector2.new(" .. arguments(x, y) .. ")", "Vector2", {X=x, Y=y})
end
local udim = {}
udim.new = function(scale, offset)
    scale, offset = checkedNumber(scale, "UDim.new"), checkedNumber(offset, "UDim.new")
    return valueProxy("UDim.new(" .. arguments(scale, offset) .. ")", "UDim", {Scale=scale, Offset=offset})
end
local udim2 = {}
local function makeUDim2(path, xs, xo, ys, yo)
    return valueProxy(path, "UDim2", {X=udim.new(xs, xo), Y=udim.new(ys, yo)})
end
udim2.new = function(xs, xo, ys, yo)
    xs, xo, ys, yo = checkedNumber(xs, "UDim2.new"), checkedNumber(xo, "UDim2.new"), checkedNumber(ys, "UDim2.new"), checkedNumber(yo, "UDim2.new")
    return makeUDim2("UDim2.new(" .. arguments(xs, xo, ys, yo) .. ")", xs, xo, ys, yo)
end
udim2.fromScale = function(x, y)
    x, y = checkedNumber(x, "UDim2.fromScale"), checkedNumber(y, "UDim2.fromScale")
    return makeUDim2("UDim2.fromScale(" .. arguments(x, y) .. ")", x, 0, y, 0)
end
udim2.fromOffset = function(x, y)
    x, y = checkedNumber(x, "UDim2.fromOffset"), checkedNumber(y, "UDim2.fromOffset")
    return makeUDim2("UDim2.fromOffset(" .. arguments(x, y) .. ")", 0, x, 0, y)
end
local color = {}
local function makeColor(r, g, b, constructor, ...)
    if type(r) ~= "number" or type(g) ~= "number" or type(b) ~= "number" then error("Color3 expects numbers", 3) end
    local object = makeProxy("Color3." .. constructor .. "(" .. arguments(...) .. ")", "Color3")
    local info = proxyInfo[object]
    info.properties.R, info.properties.G, info.properties.B = r, g, b
    info.present.R, info.present.G, info.present.B = true, true, true
    return object
end
color.new = function(r, g, b)
    if r == nil then r = 0 end
    if g == nil then g = 0 end
    if b == nil then b = 0 end
    return makeColor(r, g, b, "new", r, g, b)
end
color.fromRGB = function(r, g, b)
    if type(r) ~= "number" or type(g) ~= "number" or type(b) ~= "number" then error("Color3.fromRGB expects numbers", 2) end
    return makeColor(r / 255, g / 255, b / 255, "fromRGB", r, g, b)
end
local env = {}
for _, k in ipairs({"assert","error","ipairs","next","pairs","pcall","xpcall","select","tonumber","tostring","type","unpack","rawequal","rawget","rawset","getmetatable","setmetatable","getfenv","setfenv","math","string","table","coroutine","utf8","bit32","buffer","debug","os"}) do
    env[k] = base[k]
end
env._VERSION = "Luau"
env._G = env
local rawGetfenv = getfenv
env.getfenv = function(value)
    if value == 0 then return env end
    local targetValue = value
    if targetValue == nil then targetValue = 2
    elseif type(targetValue) == "number" then targetValue += 1 end
    local result = rawGetfenv(targetValue)
    if result == base then return env end
    return result
end
env.game, env.workspace, env.script = game, workspace, script
env.Game, env.Workspace, env.shared = game, workspace, {}
env.Instance, env.Vector3, env.Color3 = instance, vector, color
env.Vector2, env.UDim, env.UDim2 = vector2, udim, udim2
env.Enum = makeProxy("Enum", nil)
env.getgenv = function() return env end
env.cloneref = function(value)
    local info = proxyInfo[value]
    if not info then return value end
    local name = fresh()
    local clone = makeProxy(name, info.class, info.parent, info.key)
    local copy = proxyInfo[clone]
    copy.properties, copy.present, copy.children = info.properties, info.present, info.children
    copy.name, copy.reference = info.name, info.reference or value
    emit("local " .. name .. " = cloneref(" .. info.path .. ") --[[ simulated reference ]]")
    return clone
end
env.compareinstances = function(a, b)
    local ia, ib = proxyInfo[a], proxyInfo[b]
    return (ia and ia.reference or a) == (ib and ib.reference or b)
end
env.loadstring = function(source, chunkName)
    local httpName = type(source) == "string" and httpResults[source] or nil
    if not httpName then
        if type(source) ~= "string" then return nil, "loadstring expects a string" end
        -- The JS bridge accepts Unicode, not arbitrary Lua byte strings. Refuse
        -- lossy conversion and unsafe control bytes instead of silently
        -- compiling different source or emitting a corrupt trace.
        if not validUtf8(source) or string.find(source, "[%z\1-\8\11\12\14-\31\127]") then
            emit("-- Arena Env: dynamic source contains unsupported binary bytes; not compiled")
            return nil, "Arena Env: binary dynamic source is unsupported"
        end
        local captured = string.sub(source, 1, 32768)
        while not validUtf8(captured) do captured = string.sub(captured, 1, -2) end
        local equals = "="
        while string.find(captured, "]" .. equals .. "]", 1, true) do equals ..= "=" end
        emit("--[" .. equals .. "[ Arena Env: source passed to loadstring; " .. (#source > #captured and "truncated" or "captured") .. "; dynamic code may execute\n" .. captured .. "\n]" .. equals .. "]")
        local fn, err = compileDynamic(source)
        if not fn then
            emit("-- Arena Env: dynamic source failed to compile")
            return nil, err
        end
        -- Keep dynamic code in the same restricted simulated environment.
        setfenv(fn, env)
        return fn
    end
    local loadedName = fresh()
    local extra = chunkName ~= nil and (", " .. serialize(chunkName)) or ""
    emit("local " .. loadedName .. " = loadstring(" .. httpName .. extra .. ") --[[ remote source not fetched ]]")
    return function(...)
        local resultName = fresh()
        emit("local " .. resultName .. " = " .. loadedName .. "(" .. arguments(...) .. ") --[[ simulated loaded result ]]")
        return makeProxy(resultName, nil)
    end
end
local function syntheticTask(label, fn, ...)
    emit("-- Arena Env: simulated task." .. label .. " runs immediately; not Roblox scheduling")
    local co
    if type(fn) == "thread" then co = fn
    elseif type(fn) == "function" then co = coroutine.create(fn)
    else error("task." .. label .. " expects a function or thread", 2) end
    local resumed = table.pack(coroutine.resume(co, ...))
    if not resumed[1] then
        local message = tostring(resumed[2]):gsub("[\r\n]+", " ")
        emit("-- Arena Env: simulated task error: " .. message)
    end
    return co
end
env.task = {
    spawn = function(fn, ...) return syntheticTask("spawn", fn, ...) end,
    defer = function(fn, ...) return syntheticTask("defer", fn, ...) end,
    delay = function(_, fn, ...) return syntheticTask("delay", fn, ...) end,
    wait = function(_) emit("-- Arena Env: simulated task.wait returns zero immediately"); return 0 end,
}
env.print = function(...) record({kind="invoke", name="print", args=arguments(...)}) end
env.warn = function(...) record({kind="invoke", name="warn", args=arguments(...)}) end
env.typeof = function(value)
    local info = proxyInfo[value]
    if info then
        if info.class == "Vector3" or info.class == "Vector2" or info.class == "Color3" or info.class == "UDim" or info.class == "UDim2" then return info.class end
        if info.class == "RBXScriptConnection" then return info.class end
        if info.class then return "Instance" end
        return "ArenaEnvProxy"
    end
    return typeof(value)
end
setfenv(target, env)
local results = table.pack(pcall(target))
if results[1] then
    if results.n > 1 then
        local parts = arguments(table.unpack(results, 2, results.n))
        emit("-- Arena Env: observed top-level return values")
        record({kind="return", values=parts})
    end
else
    local message = tostring(results[2]):gsub("[\r\n]+", " "):gsub("[%z\1-\8\11\12\14-\31]", "?")
    emit("-- Runtime error: " .. message)
end
local observedCount = #events
local scenarioStart = #events
local exploreIndex = __arena_explore_index
if type(exploreIndex) == "number" then
    local callback = callbacks[exploreIndex]
    if callback and callback.fingerprint == __arena_explore_fingerprint then
        emit("-- Arena Env: isolated synthetic callback; no arguments; event did not fire")
        local result = table.pack(pcall(callback.fn))
        if not result[1] then
            local message = tostring(result[2]):gsub("[\r\n]+", " "):gsub("[%z\1-\8\11\12\14-\31]", "?")
            emit("-- Arena Env: synthetic callback error: " .. message)
        end
    else
        emit("-- Arena Env: synthetic callback skipped: replay registration changed")
    end
end
local lines, scenario = {}, {}
for i, event in ipairs(events) do
    local line = render(event)
    if i <= scenarioStart then lines[#lines + 1] = line else scenario[#scenario + 1] = line end
end
local encoded = {}
for _, callback in ipairs(callbacks) do
    local parts = {}
    for i = 1, #callback.fingerprint do parts[i] = string.format("%02x", string.byte(callback.fingerprint, i)) end
    encoded[#encoded + 1] = table.concat(parts)
end
local output = #lines == 0 and "" or ("-- Arena Env: Luau VM; Roblox values and proxy returns are simulated. Trace is partial.\n" .. table.concat(lines, "\n"))
return output, observedCount, table.concat(encoded, ","), table.concat(scenario, "\n")
