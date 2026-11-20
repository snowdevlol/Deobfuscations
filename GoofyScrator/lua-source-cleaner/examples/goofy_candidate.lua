-- This File Deobfuscation By Arena Devs,

-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.
-- Tuple helpers simplified assuming standard select/unpack; behavior and debug traces may differ.
-- Heuristic payload view: a matched guard bundle, including calls and early returns, was removed.
-- This can change errors, side effects and execution paths; the original output is the authoritative reference.
-- Arena Goofy v11 reconstructed source; behavior not verified.
local unpack_values = table.unpack or unpack
local function pack_values(...)
    return {
        n = select("#", ...),
        ...,
    }
end

local GetService_57 = game:GetService("Players")
game:GetService("RunService")
local time_65 = os.time()
local function callback_68(argument_69)
    local values_70 = {}
    for index_71 = 1, #argument_69, 1 do
        local byte_72 = string.byte(argument_69, index_71)
        values_70[index_71] = (byte_72 + 1)
    end
    return values_70
end
local pack_values_75 = pack_values(callback_68("Arena Deobfuscations"))
local unpack_values_77 = unpack_values(pack_values_75, 1, pack_values_75.n)
local function callback_78(argument_79)
    local values_80 = {}
    for key_81, item_82 in ipairs(argument_79) do
        local char_83 = string.char((item_82 - 1))
        values_80[key_81] = char_83
    end
    return table.concat(values_80)
end
local callback_78_88 = callback_78(unpack_values_77)
local function callback_90(argument_91)
    print("Player joined:", argument_91.Name)
    print("Calculated Score:", ((((((((argument_91.UserId % 100) + 50) * 2.5) + 2) + 4) + 6) + 8) + 10))
end
GetService_57.PlayerAdded.Connect(GetService_57.PlayerAdded, callback_90)
local function callback_92(argument_93)
    print("Player left:", argument_93.Name)
end
GetService_57.PlayerRemoving.Connect(GetService_57.PlayerRemoving, callback_92)
local function callback_94()
    print("========== REPORT ==========")
    print("Version:", "1.5.0")
    local function callback_96(argument_97)
        local loop_value_98 = 0
        for key_99, item_100 in pairs(argument_97.Data) do
            loop_value_98 = (loop_value_98 + 1)
        end
        return loop_value_98
    end
    local values_101 = {}
    values_101.Name = "ArenaData"
    local values_102 = {}
    values_102.Username = "Player001"
    values_102.Level = 25
    values_102.Experience = 12500
    values_102.Premium = false
    values_101.Data = values_102
    values_101.CreatedAt = time_65
    local values_103 = {}
    values_103.__index = values_103
    local function callback_104(argument_105)
        local time_106 = os.time()
        local values_109 = {}
        values_109.Name = argument_105
        local values_110 = {}
        values_109.Data = values_110
        values_109.CreatedAt = time_106
        setmetatable(values_109, values_103)
        return values_109
    end
    values_103.new = callback_104
    local function callback_111(argument_112, argument_113, argument_114)
        argument_112.Data[argument_113] = argument_114
        return true
    end
    values_103.Set = callback_111
    local function callback_115(argument_116, argument_117, argument_118)
        local value_119
        if ((argument_116.Data[argument_117] == nil) == false) then
            value_119 = argument_116.Data[argument_117]
        else
            value_119 = argument_118
        end
        return value_119
    end
    values_103.Get = callback_115
    local function callback_120(argument_121, argument_122)
        if argument_121.Data[argument_122] then
            argument_121.Data[argument_122] = nil
        end
        return (not (not argument_121.Data[argument_122]))
    end
    values_103.Remove = callback_120
    values_103.Count = callback_96
    setmetatable(values_101, values_103)
    local pack_values_123 = pack_values(callback_96(values_101))
    print("Data Count:", unpack_values(pack_values_123, 1, pack_values_123.n))
    print("Decoded:", (callback_78_88 or nil))
    for key_127, item_128 in pairs(values_101.Data) do
        print(key_127, item_128)
    end
    print("============================")
end
callback_94()
local values_132 = {}
values_132.Name = "ArenaData"
local values_133 = {}
values_133.Username = "Player001"
values_133.Level = 25
values_133.Experience = 12500
values_133.Premium = false
values_132.Data = values_133
values_132.CreatedAt = time_65
local values_134 = {}
values_134.__index = values_134
local function callback_135(argument_136)
    local time_137 = os.time()
    local values_140 = {}
    values_140.Name = argument_136
    local values_141 = {}
    values_140.Data = values_141
    values_140.CreatedAt = time_137
    setmetatable(values_140, values_134)
    return values_140
end
values_134.new = callback_135
local function callback_142(argument_143, argument_144, argument_145)
    argument_143.Data[argument_144] = argument_145
    return true
end
values_134.Set = callback_142
local function callback_146(argument_147, argument_148, argument_149)
    local value_150
    if ((argument_147.Data[argument_148] == nil) == false) then
        value_150 = argument_147.Data[argument_148]
    else
        value_150 = argument_149
    end
    return value_150
end
values_134.Get = callback_146
local function callback_151(argument_152, argument_153)
    if argument_152.Data[argument_153] then
        argument_152.Data[argument_153] = nil
    end
    return (not (not argument_152.Data[argument_153]))
end
values_134.Remove = callback_151
local function callback_154(argument_155)
    local loop_value_156 = 0
    for key_157, item_158 in pairs(argument_155.Data) do
        loop_value_156 = (loop_value_156 + 1)
    end
    return loop_value_156
end
values_134.Count = callback_154
setmetatable(values_132, values_134)
local function callback_159(...)
    local pack_values_160 = pack_values(...)
    return (((((((pack_values_160[1] + pack_values_160[2]) * pack_values_160[3]) + 2) + 4) + 6) + 8) + 10)
end
local function callback_163(...)
    local pack_values_164 = pack_values(...)
    local function callback_167(argument_168)
        local values_169 = {}
        for index_170 = 1, #argument_168, 1 do
            local byte_171 = string.byte(argument_168, index_170)
            values_169[index_170] = (byte_171 + 1)
        end
        return values_169
    end
    return callback_167(unpack_values(pack_values_164, 1, pack_values_164.n))
end
local function callback_176(...)
    local pack_values_177 = pack_values(...)
    local function callback_180(argument_181)
        local values_182 = {}
        for key_183, item_184 in ipairs(argument_181) do
            local char_185 = string.char((item_184 - 1))
            values_182[key_183] = char_185
        end
        return table.concat(values_182)
    end
    return callback_180(unpack_values(pack_values_177, 1, pack_values_177.n))
end
return {
    Config = {
        Version = "1.5.0",
        Debug = true,
        MaxPlayers = 20,
        Multiplier = 2.5,
        Settings = {
            Enabled = true,
            AutoSave = false,
            RetryCount = 3,
        },
    },
    Manager = values_132,
    Calculate = callback_159,
    Encode = callback_163,
    Decode = callback_176,
}