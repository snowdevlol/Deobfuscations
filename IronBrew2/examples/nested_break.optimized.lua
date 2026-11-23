-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local ib_slot_4, ib_slot_5, ib_slot_6, ib_slot_8, ib_slot_9, ib_slot_10, ib_slot_11
for ib_for_0 = 1.0, 3.0, 1.0 do
    ib_slot_4 = _env.print
    ib_slot_5 = "outer"
    ib_slot_6 = ib_for_0
    ib_slot_4(_unpack({ ib_slot_5, ib_slot_6 }, 1, 2))
    for ib_for_1 = 1.0, 3.0, 1.0 do
        ib_slot_8 = _env.flag
        if ib_slot_8 then
            break
        else
            ib_slot_8 = _env.print
            ib_slot_9 = "inner"
            ib_slot_10 = ib_for_0
            ib_slot_11 = ib_for_1
            ib_slot_8(_unpack({ ib_slot_9, ib_slot_10, ib_slot_11 }, 1, 3))
        end
    end
    ib_slot_4 = _env.print
    ib_slot_5 = "after-inner"
    ib_slot_6 = ib_for_0
    ib_slot_4(_unpack({ ib_slot_5, ib_slot_6 }, 1, 2))
end
_env.print(_unpack({ "done" }, 1, 1))
return
