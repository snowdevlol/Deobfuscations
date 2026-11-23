-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local ib_slot_0, ib_slot_1, ib_slot_2, ib_loop_index_3, ib_slot_4, ib_slot_5, ib_slot_6, ib_slot_7
ib_slot_0 = 1.0
ib_slot_1 = 4.0
ib_slot_2 = 1.0
ib_slot_0 = ib_slot_0 - ib_slot_2
for ib_for_0 = 1.0, ib_slot_1, ib_slot_2 do
    ib_loop_index_3 = ib_for_0
    ib_slot_4 = _env["flag"]
    if not ib_slot_4 then
        ib_slot_4 = _env["print"]
        ib_slot_5 = "body"
        ib_slot_6 = 15.0
        ib_slot_7 = ib_loop_index_3
        ib_slot_4(_unpack({ ib_slot_5, ib_slot_6, ib_slot_7 }, 1, 3))
    else
        break
    end
end
ib_slot_0 = _env["print"]
ib_slot_1 = "done"
ib_slot_0(_unpack({ ib_slot_1 }, 1, 1))
return
