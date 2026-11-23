-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local ib_slot_0, ib_slot_1, ib_slot_2
ib_slot_0 = _env["flag"]
if not ib_slot_0 then
    ib_slot_0 = _env["print"]
    ib_slot_1 = "no"
else
    ib_slot_0 = _env["print"]
    ib_slot_1 = "yes"
end
ib_slot_2 = 37.0
ib_slot_0(_unpack({ ib_slot_1, ib_slot_2 }, 1, 2))
ib_slot_0 = _env["print"]
ib_slot_1 = "done"
ib_slot_2 = 37.0
ib_slot_0(_unpack({ ib_slot_1, ib_slot_2 }, 1, 2))
return
