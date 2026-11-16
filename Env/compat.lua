--[[
  Env/compat.lua — fills the gaps between a stock Lua VM and the Luau/Roblox
  surface that obfuscated Roblox scripts assume.

  Load it BEFORE Kolenv.lua:

      lua  Env/compat.lua Env/Kolenv.lua ...   -- (or via Env/run.js)

  Why this exists: Kolenv is written for a generic Lua 5.1+ interpreter and
  patches up a lot on its own, but two gaps break real Clyde Maximum samples:

    1. `loadstring` is absent. Maximum's header does
       `getfenv()["loadstring"] or getfenv()["load"]`; on a Lua 5.2+ VM the
       first lookup is nil… which is fine — but Kolenv's *sandbox* only
       forwards `load`, so any script asking for `loadstring` by name inside
       the sandboxed environment gets nil and dies with
       "attempt to call a nil value".

    2. `_VERSION` differs. Clyde Maximum reads it as an integrity signal.

  Everything installed here is installed into the *global* table, and Kolenv's
  sandbox `__index` forwards unknown keys to `_G`, so these reach the target.
  Nothing here weakens Kolenv's own blocklist: `io`, `os.execute`, `debug`
  hooks, `package`, `require` stay blocked in the sandbox exactly as before.
]]

local function install(name, value)
    if rawget(_G, name) == nil then
        rawset(_G, name, value)
    end
end

-- Lua 5.2+ removed loadstring; Roblox still exposes it as an alias of load.
install("loadstring", function(chunk, chunkname)
    if type(chunk) ~= "string" then
        return nil, "loadstring expects a string"
    end
    return load(chunk, chunkname or "=(loadstring)")
end)

-- Lua 5.2+ removed unpack (moved to table.unpack).
install("unpack", table.unpack or unpack)

-- Luau's `typeof` is `type` plus a few extra tags. A plain Lua VM has no
-- Roblox userdata, so `type` is the correct answer for everything it can see.
install("typeof", function(value)
    local t = type(value)
    if t == "userdata" then
        local mt = getmetatable(value)
        if mt and type(mt) == "table" and type(mt.__type) == "string" then
            return mt.__type
        end
    end
    return t
end)

-- Roblox/Luau `task` library, mapped onto plain Lua coroutines. Scheduler
-- ordering is not reproduced; this exists so scripts that merely *reference*
-- task.spawn/defer/wait do not crash before reaching their observable work.
local function noop() end
if rawget(_G, "task") == nil then
    local function spawn(fn, ...)
        if type(fn) ~= "function" then return nil end
        local args = table.pack(...)
        local co = coroutine.create(function() return fn(table.unpack(args, 1, args.n)) end)
        coroutine.resume(co)
        return co
    end
    rawset(_G, "task", {
        spawn = spawn,
        defer = spawn,
        -- No real scheduler exists here, so delayed work runs immediately.
        -- Recording a delay() the script never performed would be worse.
        delay = function(_seconds, fn, ...) return spawn(fn, ...) end,
        wait = function(seconds) return tonumber(seconds) or 0 end,
        cancel = noop,
        synchronize = noop,
        desynchronize = noop,
    })
end

-- Lua 5.4 dropped bit32; Luau always has it. Provide from the 5.4 bitwise
-- operators when the VM does not ship the library.
if rawget(_G, "bit32") == nil then
    local toBits = function(x)
        return (math.tointeger and math.tointeger(x)) or math.floor(tonumber(x) or 0)
    end
    rawset(_G, "bit32", {
        band = function(a, b, ...)
            local r = toBits(a) & toBits(b)
            for _ = 1, select("#", ...) do
                r = r & toBits((select(_, ...)))
            end
            return r & 0xFFFFFFFF
        end,
        bor = function(a, b, ...)
            local r = toBits(a) | toBits(b)
            for _ = 1, select("#", ...) do
                r = r | toBits((select(_, ...)))
            end
            return r & 0xFFFFFFFF
        end,
        bxor = function(a, b, ...)
            local r = toBits(a) ~ toBits(b)
            for _ = 1, select("#", ...) do
                r = r ~ toBits((select(_, ...)))
            end
            return r & 0xFFFFFFFF
        end,
        bnot = function(a) return (~toBits(a)) & 0xFFFFFFFF end,
        lshift = function(a, n) return (toBits(a) << toBits(n)) & 0xFFFFFFFF end,
        rshift = function(a, n) return (toBits(a) >> toBits(n)) & 0xFFFFFFFF end,
        arshift = function(a, n) return toBits(a) >> toBits(n) end,
        extract = function(n, field, width)
            width = width or 1
            return (toBits(n) >> field) & ((1 << width) - 1)
        end,
        replace = function(n, v, field, width)
            width = width or 1
            local mask = ((1 << width) - 1) << field
            return ((toBits(n) & ~mask) | ((toBits(v) << field) & mask)) & 0xFFFFFFFF
        end,
        btest = function(a, b, ...)
            local r = toBits(a) & toBits(b)
            for _ = 1, select("#", ...) do
                r = r & toBits((select(_, ...)))
            end
            return r ~= 0
        end,
        countlz = function(a)
            local n = 0
            for i = 31, 0, -1 do
                if ((toBits(a) >> i) & 1) == 1 then break end
                n = n + 1
            end
            return n
        end,
        countrz = function(a)
            local n = 0
            for i = 0, 31 do
                if ((toBits(a) >> i) & 1) == 1 then break end
                n = n + 1
            end
            return n
        end,
    })
end

-- Luau keeps `_VERSION` at "Luau"; obfuscators fingerprint it.
rawset(_G, "_VERSION", "Luau")

-- Common Roblox globals that are pure no-ops when captured rather than run.
install("warn", rawget(_G, "warn") or function() end)
install("gcinfo", rawget(_G, "gcinfo") or function() return 0 end)
install("tick", rawget(_G, "tick") or os.clock)
install("time", rawget(_G, "time") or os.time)
install("elapsedTime", rawget(_G, "elapsedTime") or os.clock)
install("shared", rawget(_G, "shared") or {})

return true
