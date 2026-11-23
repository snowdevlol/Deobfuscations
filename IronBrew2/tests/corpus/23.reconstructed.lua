-- Unverified source candidate; inferred VM-slot names, not original names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local ib_slot_0, ib_slot_1, ib_slot_2, ib_slot_3, ib_slot_4
ib_slot_0 = 24.0
ib_slot_1 = 27.0
ib_slot_2 = _env["print"]
ib_slot_3 = "sum"
do
    local _left, _right = ib_slot_0, ib_slot_1
    ib_slot_4 = _left + _right
end
ib_slot_2(_unpack({ ib_slot_3, ib_slot_4 }, 1, 2))
return
