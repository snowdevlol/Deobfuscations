-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local ib_slot_0, ib_slot_1, ib_slot_2, ib_loop_index_3, ib_slot_4, ib_slot_5, ib_slot_6, ib_slot_7
ib_slot_0 = 4.0
ib_slot_1 = 1.0
ib_slot_2 = -1.0
ib_slot_0 = ib_slot_0 - ib_slot_2
while true do
    local _step = ib_slot_2
    local _index = ib_slot_0 + _step
    ib_slot_0 = _index
    if _step > 0 then
        if not (_index <= ib_slot_1) then
            break
        end
    else
        if not (_index >= ib_slot_1) then
            break
        end
    end
    ib_loop_index_3 = _index
    ib_slot_4 = _env["print"]
    ib_slot_5 = "reverse"
    ib_slot_6 = 59.0
    ib_slot_7 = ib_loop_index_3
    ib_slot_4(_unpack({ ib_slot_5, ib_slot_6, ib_slot_7 }, 1, 3))
end
ib_slot_0 = _env["print"]
ib_slot_1 = "done"
ib_slot_0(_unpack({ ib_slot_1 }, 1, 1))
return
