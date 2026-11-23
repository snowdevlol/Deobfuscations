-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
for i = 1, 3 do
    _env.print(_unpack({ "outer", i }, 1, 2))
    for j = 1, 3 do
        if _env.flag then
            break
        end
        _env.print(_unpack({ "inner", i, j }, 1, 3))
    end
    _env.print(_unpack({ "after-inner", i }, 1, 2))
end
_env.print(_unpack({ "done" }, 1, 1))
return
