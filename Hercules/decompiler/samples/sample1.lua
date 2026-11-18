local function candidate_entry(__herc_ambiguous_empty, __herc_vm_abs, __herc_vm_format, __herc_vm_select, __herc_vm_tonumber, __herc_vm_tostring, __herc_vm_type, __herc_vm_unpack)
    return function()
        local Arena1, Arena2, Arena3, Arena4, Arena5, Arena6, Arena7, Arena8, Arena9, Arena10, Arena11, Arena12, Arena13, Arena14, Arena15, Arena16, Arena17, Arena18, Arena19, Arena20, Arena21, Arena22, Arena23, Arena24, Arena25, Arena26, Arena27, Arena28, Arena29, Arena30, Arena31
        local __herc_open = {}
        local function __herc_capture(i, get, set)
            local cell = __herc_open[i]
            if not cell then cell = {get = get, set = set}; __herc_open[i] = cell end
            return cell
        end
        local function __herc_close(base)
            for i = base, 30 do
                local cell = __herc_open[i]
                if cell then
                    local value = cell.get()
                    cell.get = function() return value end
                    cell.set = function(v) value = v end
                    __herc_open[i] = nil
                end
            end
        end
        local __herc_pc = 0
        while true do
            if __herc_pc == 0 then
                Arena1 = debug
                Arena2 = type
                Arena3 = pcall
                Arena4 = xpcall
                Arena5 = tostring
                Arena6 = error
                Arena7 = rawget
                Arena8 = pairs
                Arena9 = getmetatable
                Arena10 = setmetatable
                Arena11 = rawget
                Arena12 = rawset
                Arena13 = rawequal
                Arena14 = collectgarbage
                Arena15 = select
                Arena16 = coroutine
                Arena17 = _G
                Arena18 = (function(__herc_up) return function()
        local Arena1, Arena2, Arena3, Arena4, Arena5, Arena6, Arena7, Arena8, Arena9
        local __herc_pc = 0
        while true do
            if __herc_pc == 0 then
                Arena1 = __herc_up[0].get()
                Arena2 = __herc_up[1].get()
                Arena1 = Arena1(Arena2)
                if (Arena1 == "table") then
                    __herc_pc = 7
                else
                    __herc_pc = 5
                end
            elseif __herc_pc == 5 then
                Arena1 = false
                return Arena1
            elseif __herc_pc == 7 then
                Arena1 = __herc_up[2].get()
                Arena2 = {}
                Arena3 = "getinfo"
                Arena4 = "getlocal"
                Arena2[1] = Arena3
                Arena2[2] = Arena4
                Arena1, Arena2, Arena3 = Arena1(Arena2)
                __herc_pc = 27
            elseif __herc_pc == 19 then
                Arena6 = __herc_up[0].get()
                Arena7 = __herc_up[1].get()
                Arena7 = Arena7[Arena5]
                Arena6 = Arena6(Arena7)
                if (Arena6 == "function") then
                    __herc_pc = 27
                else
                    __herc_pc = 25
                end
            elseif __herc_pc == 25 then
                Arena6 = false
                return Arena6
            elseif __herc_pc == 27 then
                Arena4, Arena5 = Arena1(Arena2, Arena3)
                if Arena4 ~= nil then
                    Arena3 = Arena4
                    __herc_pc = 19
                else
                    __herc_pc = 29
                end
            elseif __herc_pc == 29 then
                Arena1 = true
                return Arena1
            else
                error("invalid Hercules control-flow target")
            end
        end
    end end)({[0] = __herc_capture(1, function() return Arena2 end, function(__herc_v) Arena2 = __herc_v end), [1] = __herc_capture(0, function() return Arena1 end, function(__herc_v) Arena1 = __herc_v end), [2] = __herc_capture(7, function() return Arena8 end, function(__herc_v) Arena8 = __herc_v end)})
                Arena19 = Arena18
                Arena19 = Arena19()
                if Arena19 then
                    __herc_pc = 29
                else
                    __herc_pc = 25
                end
            elseif __herc_pc == 25 then
                Arena19 = Arena6
                Arena20 = "Tamper Detected! Reason: Debug library incomplete"
                Arena19(Arena20)
                __herc_close(0)
                return
            elseif __herc_pc == 29 then
                Arena21 = (function(__herc_up) return function(Arena1)
        local Arena2, Arena3, Arena4
        Arena2 = __herc_up[0].get()
        Arena2 = Arena2.getinfo
        Arena3 = Arena1
        Arena2 = Arena2(Arena3, "Sl")
        if not Arena2 then
            Arena3 = Arena2
            return Arena3
        else
            Arena3 = Arena2.linedefined
            Arena4 = Arena2.lastlinedefined
            if (Arena3 == Arena4) then
                Arena3 = true
                return Arena3
            else
                Arena3 = false
                return Arena3
            end
        end
    end end)({[0] = __herc_capture(0, function() return Arena1 end, function(__herc_v) Arena1 = __herc_v end)})
                Arena22 = (function(__herc_up) return function(Arena1)
        local Arena2, Arena3, Arena4, Arena5, Arena6, Arena7
        local __herc_pc = 0
        while true do
            if __herc_pc == 0 then
                Arena2 = 1.0
                __herc_pc = 1
            elseif __herc_pc == 1 then
                Arena3 = __herc_up[0].get()
                Arena3 = Arena3.getupvalue
                Arena4 = Arena1
                Arena5 = Arena2
                Arena3, Arena4 = Arena3(Arena4, Arena5)
                if Arena3 then
                    __herc_pc = 9
                else
                    __herc_pc = 8
                end
            elseif __herc_pc == 8 then
                Arena3 = true
                return Arena3
            elseif __herc_pc == 9 then
                Arena5 = __herc_up[1].get()
                Arena6 = Arena4
                Arena5 = Arena5(Arena6)
                if not (Arena5 == "function") then
                    __herc_pc = 24
                else
                    __herc_pc = 14
                end
            elseif __herc_pc == 14 then
                Arena5 = __herc_up[2].get()
                Arena6 = Arena4
                Arena5 = Arena5(Arena6)
                if Arena5 then
                    __herc_pc = 24
                else
                    __herc_pc = 19
                end
            elseif __herc_pc == 19 then
                Arena5 = false
                Arena6 = "Suspicious upvalue: "
                Arena7 = Arena3
                do local __herc_concat = ""
                do local __herc_value = Arena6; if __herc_vm_type(__herc_value) == "number" then if __herc_value % 1 == 0 then __herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end
                do local __herc_value = Arena7; if __herc_vm_type(__herc_value) == "number" then if __herc_value % 1 == 0 then __herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end
                Arena6 = __herc_concat end
                return Arena5, Arena6
            elseif __herc_pc == 24 then
                Arena2 = (Arena2 + 1.0)
                __herc_pc = 1
            else
                error("invalid Hercules control-flow target")
            end
        end
    end end)({[0] = __herc_capture(0, function() return Arena1 end, function(__herc_v) Arena1 = __herc_v end), [1] = __herc_capture(1, function() return Arena2 end, function(__herc_v) Arena2 = __herc_v end), [2] = __herc_capture(20, function() return Arena21 end, function(__herc_v) Arena21 = __herc_v end)})
                Arena25 = (function(__herc_up) return function()
        local Arena1, Arena2, Arena3, Arena4, Arena5, Arena6, Arena7, Arena8, Arena9, Arena10, Arena11
        local __herc_pc = 0
        while true do
            if __herc_pc == 0 then
                Arena1 = __herc_up[0].get()
                Arena1, Arena2 = Arena1()
                if Arena1 then
                    __herc_pc = 7
                else
                    __herc_pc = 4
                end
            elseif __herc_pc == 4 then
                Arena3 = false
                Arena4 = Arena2
                return Arena3, Arena4
            elseif __herc_pc == 7 then
                Arena3 = 2.0
                Arena4 = 4.0
                Arena5 = 1.0
                do local __herc_i, __herc_l, __herc_s = __herc_vm_tonumber(Arena3), __herc_vm_tonumber(Arena4), __herc_vm_tonumber(Arena5); Arena3 = __herc_i - __herc_s; Arena4 = __herc_l; Arena5 = __herc_s end
                __herc_pc = 56
            elseif __herc_pc == 20 then
                Arena7 = __herc_up[2].get()
                Arena7 = Arena7.getinfo
                Arena8 = Arena6
                Arena7 = Arena7(Arena8, "f")
                if not Arena7 then
                    __herc_pc = 43
                else
                    __herc_pc = 27
                end
            elseif __herc_pc == 27 then
                Arena8 = Arena7.func
                if not Arena8 then
                    __herc_pc = 43
                else
                    __herc_pc = 30
                end
            elseif __herc_pc == 30 then
                Arena8 = false
                Arena9 = "Native function replaced or wrapped"
                return Arena8, Arena9
            elseif __herc_pc == 43 then
                Arena1 = true
                __herc_pc = 56
            elseif __herc_pc == 56 then
                do local __herc_step = Arena5; local __herc_n = Arena3 + __herc_step; local __herc_limit = Arena4; local __herc_positive = __herc_step == __herc_vm_abs(__herc_step); if (__herc_positive and __herc_n <= __herc_limit) or (not __herc_positive and __herc_n >= __herc_limit) then Arena3 = __herc_n; Arena6 = __herc_n; __herc_pc = 20 else __herc_pc = 57 end end
            elseif __herc_pc == 57 then
                Arena3 = true
                return Arena3
            else
                error("invalid Hercules control-flow target")
            end
        end
    end end)({[0] = __herc_capture(21, function() return Arena22 end, function(__herc_v) Arena22 = __herc_v end), [2] = __herc_capture(0, function() return Arena1 end, function(__herc_v) Arena1 = __herc_v end)})
                Arena26 = Arena25
                Arena26, Arena27 = Arena26()
                if Arena26 then
                    __herc_pc = 88
                else
                    __herc_pc = 73
                end
            elseif __herc_pc == 73 then
                Arena28 = Arena6
                Arena29 = "Tamper Detected! Reason: "
                Arena30 = Arena5
                Arena31 = Arena27
                Arena30 = Arena30(Arena31)
                do local __herc_concat = ""
                do local __herc_value = Arena29; if __herc_vm_type(__herc_value) == "number" then if __herc_value % 1 == 0 then __herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end
                do local __herc_value = Arena30; if __herc_vm_type(__herc_value) == "number" then if __herc_value % 1 == 0 then __herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end
                Arena29 = __herc_concat end
                Arena28(Arena29)
                __herc_pc = 80
            elseif __herc_pc == 80 then
                Arena28 = Arena6
                Arena29 = "Tamper Detected! Reason: "
                Arena30 = Arena5
                Arena31 = Arena27
                Arena30 = Arena30(Arena31)
                do local __herc_concat = ""
                do local __herc_value = Arena29; if __herc_vm_type(__herc_value) == "number" then if __herc_value % 1 == 0 then __herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end
                do local __herc_value = Arena30; if __herc_vm_type(__herc_value) == "number" then if __herc_value % 1 == 0 then __herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end
                Arena29 = __herc_concat end
                Arena28(Arena29)
                __herc_pc = 80
            elseif __herc_pc == 88 then
                __herc_close(0)
                Arena1 = (function(__herc_up) return function(Arena1)
        local Arena2
        Arena2 = 65.0
        return
    end end)({})
                Arena2 = 39.0
                Arena6 = 53.0
                Arena6 = loadstring
                Arena7 = game
                Arena8 = Arena7
                Arena7 = Arena7.HttpGet
                Arena9 = "https://raw.githubusercontent.com/Moha-space/FLUENT-V2-PLUS-/refs/heads/main/Library"
                do local __herc_values = (function(...) return {n = __herc_vm_select("#", ...), ...} end)(Arena7(Arena8, Arena9))
                if __herc_values.n >= 1 then Arena7 = __herc_values[1] end
                if __herc_values.n >= 2 then Arena8 = __herc_values[2] end
                if __herc_values.n >= 3 then Arena9 = __herc_values[3] end
                if __herc_values.n >= 4 then Arena10 = __herc_values[4] end
                if __herc_values.n >= 5 then Arena11 = __herc_values[5] end
                Arena6 = Arena6(__herc_vm_unpack(__herc_values, 1, __herc_values.n)) end
                Arena6 = Arena6()
                Arena7 = loadstring
                Arena8 = game
                Arena9 = Arena8
                Arena8 = Arena8.HttpGet
                Arena10 = "https://raw.githubusercontent.com/dawid-scripts/Fluent/master/Addons/SaveManager.lua"
                do local __herc_values = (function(...) return {n = __herc_vm_select("#", ...), ...} end)(Arena8(Arena9, Arena10))
                if __herc_values.n >= 1 then Arena8 = __herc_values[1] end
                if __herc_values.n >= 2 then Arena9 = __herc_values[2] end
                if __herc_values.n >= 3 then Arena10 = __herc_values[3] end
                if __herc_values.n >= 4 then Arena11 = __herc_values[4] end
                Arena7 = Arena7(__herc_vm_unpack(__herc_values, 1, __herc_values.n)) end
                Arena7()
                Arena8 = Arena6
                Arena7 = Arena6.CreateWindow
                Arena9 = {}
                Arena9.Title = "  ZENX HUB KEY SYSTEM"
                Arena9.Search = false
                Arena9.TabWidth = 120.0
                Arena10 = UDim2
                Arena10 = Arena10.fromOffset
                Arena11 = 460.0
                Arena12 = 320.0
                Arena10 = Arena10(Arena11, Arena12)
                Arena9.Size = Arena10
                Arena9.Acrylic = true
                Arena10 = Enum
                Arena10 = Arena10.KeyCode
                Arena10 = Arena10.LeftControl
                Arena9.MinimizeKey = Arena10
                Arena10 = game
                Arena10 = Arena10.Players
                Arena10 = Arena10.LocalPlayer
                Arena10 = Arena10.DisplayName
                Arena9.UserInfoTitle = Arena10
                Arena7 = Arena7(Arena8, Arena9)
                Arena9 = Arena7
                Arena8 = Arena7.AddTab
                Arena10 = {}
                Arena10.Title = "KEY SYSTEM"
                Arena8 = Arena8(Arena9, Arena10)
                Arena9 = "ZenxOnTop"
                Arena10 = "https://discord.gg/sP25pvurtH"
                Arena12 = Arena8
                Arena11 = Arena8.AddInput
                Arena13 = "KeyInput"
                Arena14 = {}
                Arena14.Title = "ENTER YOUR KEY"
                Arena14.Default = __herc_ambiguous_empty
                Arena14.Numeric = false
                Arena11 = Arena11(Arena12, Arena13, Arena14)
                Arena13 = Arena8
                Arena12 = Arena8.AddButton
                Arena14 = {}
                Arena14.Title = "CHECK KEY "
                Arena15 = (function(__herc_up) return function()
        local Arena1, Arena2, Arena3, Arena4
        Arena1 = __herc_up[0].get()
        Arena1 = Arena1.Value
        Arena2 = __herc_up[1].get()
        if (Arena1 == Arena2) then
            Arena1 = game.StarterGui
            Arena2 = Arena1
            Arena1 = Arena1.SetCore
            Arena3 = "SendNotification"
            Arena4 = {}
            Arena4.Title = " VERIFIED"
            Arena4.Duration = 3.0
            Arena1(Arena2, Arena3, Arena4)
            task.wait(1.0)
            Arena1 = loadstring
            Arena2 = game
            Arena4 = "https://raw.githubusercontent.com/GLAMZORO/ZenXhub/refs/heads/main/Zenxhub.lua"
            do local __herc_values = (function(...) return {n = __herc_vm_select("#", ...), ...} end)(Arena2:HttpGet(Arena4))
            if __herc_values.n >= 1 then Arena2 = __herc_values[1] end
            if __herc_values.n >= 2 then Arena3 = __herc_values[2] end
            if __herc_values.n >= 3 then Arena4 = __herc_values[3] end
            Arena1 = Arena1(__herc_vm_unpack(__herc_values, 1, __herc_values.n)) end
            Arena1()
            return
        else
            Arena1 = game.StarterGui
            Arena2 = Arena1
            Arena1 = Arena1.SetCore
            Arena3 = "SendNotification"
            Arena4 = {}
            Arena4.Title = "INVALID KEY"
            Arena1(Arena2, Arena3, Arena4)
            return
        end
    end end)({[0] = __herc_capture(10, function() return Arena11 end, function(__herc_v) Arena11 = __herc_v end), [1] = __herc_capture(8, function() return Arena9 end, function(__herc_v) Arena9 = __herc_v end)})
                Arena14.Callback = Arena15
                Arena12(Arena13, Arena14)
                Arena13 = Arena8
                Arena12 = Arena8.AddButton
                Arena14 = {}
                Arena14.Title = " GET KEY"
                Arena15 = (function(__herc_up) return function()
        local Arena1, Arena2, Arena3, Arena4
        Arena1 = setclipboard
        Arena2 = __herc_up[0].get()
        Arena1(Arena2)
        return
    end end)({[0] = __herc_capture(9, function() return Arena10 end, function(__herc_v) Arena10 = __herc_v end)})
                Arena14.Callback = Arena15
                Arena12(Arena13, Arena14)
                Arena12 = 16.0
                Arena17 = (function(__herc_up) return function(Arena1)
        local Arena2
        Arena2 = 76.0
        return
    end end)({})
                __herc_close(0)
                return
            else
                error("invalid Hercules control-flow target")
            end
        end
    end
end
