-- Arena Env's Luau execution backend. This is a partial behavioral recorder,
-- not Roblox: proxy results and instance/service values are simulated.
-- __arena_target is compiled separately by the host; target source is never
-- interpolated into this recorder or given host callbacks.
local target = __arena_target
local base = getfenv(0)
local lines = {}
local byteCount = 0
local truncated = false
local maxBytes = 6 * 1024 * 1024
local proxyInfo = setmetatable({}, {__mode = "k"})
local counter = 0
local serviceCache = {}
local httpResults = {}
local httpCounter = 0
local function emit(line)
    if truncated then return end
    if byteCount + #line + 1 > maxBytes then
        truncated = true
        lines[#lines + 1] = "-- Arena Env: output limit reached; trace incomplete"
        return
    end
    byteCount += #line + 1
    lines[#lines + 1] = line
end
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
local serialize
local function scalar(v)
    local info = proxyInfo[v]
    if info then return info.path end
    local kind = type(v)
    if kind == "nil" then return "nil" end
    if kind == "boolean" then return v and "true" or "false" end
    if kind == "number" then return number(v) end
    if kind == "string" then return httpResults[v] or quote(v) end
    if kind == "function" then return "function(...) --[[ function body not captured ]] end" end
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
            if not info.children[k] then info.children[k] = makeProxy(path .. access(k), nil, object, k) end
            return info.children[k]
        end,
        __newindex = function(_, k, value)
            info.properties[k] = value
            info.present[k] = true
            emit(path .. access(k) .. " = " .. serialize(value))
        end,
        __tostring = function() return path end,
        __call = function(_, ...)
            local args = table.pack(...)
            local method = info.parent ~= nil and args.n > 0 and args[1] == info.parent and type(info.key) == "string" and access(info.key) == "." .. info.key
            local start = method and 2 or 1
            local parts = arguments(table.unpack(args, start, args.n))
            local callpath = method and (proxyInfo[info.parent].path .. ":" .. info.key) or path
            local name = fresh()
            if method and (proxyInfo[info.parent].reference or info.parent) == game and info.key == "HttpGet" then
                -- No network: use a per-call synthetic string which can be
                -- traced through loadstring without confusing unrelated code.
                httpCounter += 1
                local token = "\0ArenaEnvHttp:" .. httpCounter
                httpResults[token] = name
                emit("local " .. name .. " = " .. callpath .. "(" .. parts .. ") --[[ simulated response; not fetched ]]")
                return token
            end
            emit("local " .. name .. " = " .. callpath .. "(" .. parts .. ") --[[ simulated return ]]" )
            local resultClass = nil
            if info.key == "GetService" and info.parent == game and type(args[start]) == "string" then
                local service = args[start]
                if serviceCache[service] then return serviceCache[service] end
                local result = makeProxy(name, service)
                proxyInfo[result].name = service
                serviceCache[service] = result
                return result
            end
            if info.key == "Connect" or info.key == "Once" then resultClass = "RBXScriptConnection" end
            return makeProxy(name, resultClass)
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
    emit("local " .. name .. " = Instance.new(" .. args .. ") --[[ simulated instance ]]" )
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
env.game, env.workspace, env.script = game, workspace, script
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
        emit("-- Arena Env: dynamic loadstring source unavailable in Luau backend; not executed")
        return nil, "Arena Env: Luau dynamic source compilation is unavailable"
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
env.print = function(...) emit("print(" .. arguments(...) .. ")") end
env.warn = function(...) emit("warn(" .. arguments(...) .. ")") end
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
        emit("return " .. parts)
    end
else
    local message = tostring(results[2]):gsub("[\r\n]+", " "):gsub("[%z\1-\8\11\12\14-\31]", "?")
    emit("-- Runtime error: " .. message)
end
if #lines == 0 then return "", 0 end
return "-- Arena Env: Luau VM; Roblox values and proxy returns are simulated. Trace is partial.\n" .. table.concat(lines, "\n"), #lines
