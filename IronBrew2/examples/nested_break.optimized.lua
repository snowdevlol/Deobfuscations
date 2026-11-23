-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
for ib_for_0 = 1, 3, 1 do
    _env.print(_unpack({ "outer", ib_for_0 }, 1, 2))
    for ib_for_1 = 1, 3, 1 do
        if _env.flag then
            break
        end
        _env.print(_unpack({ "inner", ib_for_0, ib_for_1 }, 1, 3))
    end
    _env.print(_unpack({ "after-inner", ib_for_0 }, 1, 2))
end
_env.print(_unpack({ "done" }, 1, 1))
return
