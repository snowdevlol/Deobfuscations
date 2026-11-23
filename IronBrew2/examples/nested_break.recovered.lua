-- Unverified source candidate; synthetic register names.
local _unpack = unpack
local _env = (getfenv or function()
    return _ENV
end)()
local r0, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11
r0 = 1.0
r1 = 3.0
r2 = 1.0
r0 = r0 - r2
while true do
    local _step = r2
    local _index = r0 + _step
    r0 = _index
    if _step > 0 then
        if not (_index <= r1) then
            break
        end
    else
        if not (_index >= r1) then
            break
        end
    end
    r3 = _index
    r4 = _env["print"]
    r5 = "outer"
    r6 = r3
    r4(_unpack({ r5, r6 }, 1, 2))
    r4 = 1.0
    r5 = 3.0
    r6 = 1.0
    r4 = r4 - r6
    while true do
        local _step = r6
        local _index = r4 + _step
        r4 = _index
        if _step > 0 then
            if not (_index <= r5) then
                break
            end
        else
            if not (_index >= r5) then
                break
            end
        end
        r7 = _index
        r8 = _env["flag"]
        if r8 then
            break
        else
            r8 = _env["print"]
            r9 = "inner"
            r10 = r3
            r11 = r7
            r8(_unpack({ r9, r10, r11 }, 1, 3))
        end
    end
    r4 = _env["print"]
    r5 = "after-inner"
    r6 = r3
    r4(_unpack({ r5, r6 }, 1, 2))
end
r0 = _env["print"]
r1 = "done"
r0(_unpack({ r1 }, 1, 1))
return
