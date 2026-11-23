-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local ib_slot_0, ib_slot_1, ib_slot_2, ib_loop_index_3, ib_slot_4, ib_slot_5, ib_slot_6, ib_loop_index_7, ib_slot_8, ib_slot_9, ib_slot_10, ib_slot_11
ib_slot_0 = 1.0
ib_slot_1 = 3.0
ib_slot_2 = 1.0
ib_slot_0 = ib_slot_0 - ib_slot_2
for ib_for_0 = 1.0, ib_slot_1, ib_slot_2 do
    ib_loop_index_3 = ib_for_0
    ib_slot_4 = _env["print"]
    ib_slot_5 = "outer"
    ib_slot_6 = ib_loop_index_3
    ib_slot_4(_unpack({ ib_slot_5, ib_slot_6 }, 1, 2))
    ib_slot_4 = 1.0
    ib_slot_5 = 3.0
    ib_slot_6 = 1.0
    ib_slot_4 = ib_slot_4 - ib_slot_6
    while true do
        local _step = ib_slot_6
        local _index = ib_slot_4 + _step
        ib_slot_4 = _index
        if _step > 0 then
            if not (_index <= ib_slot_5) then
                break
            end
        else
            if not (_index >= ib_slot_5) then
                break
            end
        end
        ib_loop_index_7 = _index
        ib_slot_8 = _env["flag"]
        if ib_slot_8 then
            break
        else
            ib_slot_8 = _env["print"]
            ib_slot_9 = "inner"
            ib_slot_10 = ib_loop_index_3
            ib_slot_11 = ib_loop_index_7
            ib_slot_8(_unpack({ ib_slot_9, ib_slot_10, ib_slot_11 }, 1, 3))
        end
    end
    ib_slot_4 = _env["print"]
    ib_slot_5 = "after-inner"
    ib_slot_6 = ib_loop_index_3
    ib_slot_4(_unpack({ ib_slot_5, ib_slot_6 }, 1, 2))
end
ib_slot_0 = _env["print"]
ib_slot_1 = "done"
ib_slot_0(_unpack({ ib_slot_1 }, 1, 1))
return
