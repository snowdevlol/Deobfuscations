-- Deterministic Lua 5.1 example for testing IronBrew 2 Edited.
local total = 0
local function clamp(n, lo, hi)
    if n < lo then return lo end
    if n > hi then return hi end
    return n
end

local function stage_01(value)
    local bias = 1
    local factor = 3
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_02(value)
    local bias = 2
    local factor = 4
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_03(value)
    local bias = 3
    local factor = 5
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_04(value)
    local bias = 4
    local factor = 6
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_05(value)
    local bias = 5
    local factor = 7
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_06(value)
    local bias = 6
    local factor = 8
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_07(value)
    local bias = 7
    local factor = 2
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_08(value)
    local bias = 8
    local factor = 3
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_09(value)
    local bias = 9
    local factor = 4
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_10(value)
    local bias = 10
    local factor = 5
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_11(value)
    local bias = 11
    local factor = 6
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_12(value)
    local bias = 12
    local factor = 7
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_13(value)
    local bias = 13
    local factor = 8
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_14(value)
    local bias = 14
    local factor = 2
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_15(value)
    local bias = 15
    local factor = 3
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_16(value)
    local bias = 16
    local factor = 4
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_17(value)
    local bias = 17
    local factor = 5
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_18(value)
    local bias = 18
    local factor = 6
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_19(value)
    local bias = 19
    local factor = 7
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_20(value)
    local bias = 20
    local factor = 8
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_21(value)
    local bias = 21
    local factor = 2
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_22(value)
    local bias = 22
    local factor = 3
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_23(value)
    local bias = 23
    local factor = 4
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_24(value)
    local bias = 24
    local factor = 5
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_25(value)
    local bias = 25
    local factor = 6
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_26(value)
    local bias = 26
    local factor = 7
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_27(value)
    local bias = 27
    local factor = 8
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_28(value)
    local bias = 28
    local factor = 2
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_29(value)
    local bias = 29
    local factor = 3
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_30(value)
    local bias = 30
    local factor = 4
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_31(value)
    local bias = 31
    local factor = 5
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_32(value)
    local bias = 32
    local factor = 6
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_33(value)
    local bias = 33
    local factor = 7
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_34(value)
    local bias = 34
    local factor = 8
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_35(value)
    local bias = 35
    local factor = 2
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_36(value)
    local bias = 36
    local factor = 3
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_37(value)
    local bias = 37
    local factor = 4
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_38(value)
    local bias = 38
    local factor = 5
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_39(value)
    local bias = 39
    local factor = 6
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local function stage_40(value)
    local bias = 40
    local factor = 7
    local adjusted = clamp(value + bias, 0, 100000)
    if adjusted % 2 == 0 then
        return adjusted + factor
    end
    return adjusted - factor
end

local stages = {
    stage_01, stage_02, stage_03, stage_04, stage_05,
    stage_06, stage_07, stage_08, stage_09, stage_10,
    stage_11, stage_12, stage_13, stage_14, stage_15,
    stage_16, stage_17, stage_18, stage_19, stage_20,
    stage_21, stage_22, stage_23, stage_24, stage_25,
    stage_26, stage_27, stage_28, stage_29, stage_30,
    stage_31, stage_32, stage_33, stage_34, stage_35,
    stage_36, stage_37, stage_38, stage_39, stage_40,
}
for index, stage in ipairs(stages) do
    total = stage(total)
    if index % 10 == 0 then
        print("checkpoint", index, total)
    end
end
print("final", total)
