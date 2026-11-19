local playersService
local value
local getSummary
local refresh
local value2
local generateReport
local tweenServiceService
local value3
local value4
local value5
local value6
local value7
local value8
local value9
local value10
local start
local getStatistics
local value11
local callback = function(argument, argument2, argument3, argument4)
    value9.PlayerData[argument.UserId] = nil
    value9.Cache[argument.Name] = nil
end
local callback2 = function(argument5, argument6, argument7)
    local value12, value13, value14, value15, value16
    local value17
    value17 = 0
    value12 = {}
    local getSummaryRef = getSummary
    value14 = false
    for index, item in getSummaryRef(argument5) do
        value15 = index
        value16 = item
        local value18 = value15
        local value19 = value16
        local __luast_condition_1
        do
            __luast_condition_1 = (function(argument8, argument9, argument10, argument11)
                if type(argument8) ~= "string" then
                    return false
                end
                if #argument8 ~= argument9 then
                    return false
                end
                local number = 5381
                local value20 = buffer.fromstring(argument8)
                local number2 = 0
                while true do
                    if number2 <= argument9 - 4 then
                        local value21 = buffer.readu32(value20, number2)
                        number = bit32.bxor(number, value21)
                        number = bit32.band(number * 33, 4294967295)
                        number2 = number2 + 4
                    else
                        break
                    end
                end
                while true do
                    if number2 < argument9 then
                        local value22 = buffer.readu8(value20, number2)
                        number = bit32.bxor(number, value22)
                        number = bit32.band(number * 33, 4294967295)
                        number2 = number2 + 1
                    else
                        break
                    end
                end
                if number ~= argument10 then
                    return false
                end
                return argument8 == argument11
            end)(type(value19), 5, 248602996, "table")
        end
        if __luast_condition_1 then
            do
                value12[value18] = value3(value19)
            end
        else
            do
                value12[value18] = value19
            end
        end
        if value14 then
            break
        end
    end
    return value12
end
local pairsRef = pairs
local printRef = print
local callback3 = function()
    local __luast_condition_2
    do
        __luast_condition_2 = not value9.Running
    end
    if __luast_condition_2 then
        do
            return false
        end
    else
        do
            value9.Running = false
            value2()
            value10("System stopped")
            return true
        end
    end
end
local pcallRef = pcall
local callback4 = function(argument12, argument13, argument14)
    local value23 = playersService:GetPlayers()
    table.sort(value23, function(argument15, argument16, argument17)
        local name2 = argument15.Name
        local value24 = name2:lower()
        local name3 = argument16.Name
        return value24 < name3:lower()
    end)
    return value23
end
local callback5 = function(argument18, argument19, argument20, argument21, argument22, argument23)
    local value25, value26, value27
    local __luast_condition_4
    do
        __luast_condition_4 = not argument18
    end
    if __luast_condition_4 then
        do
            return nil
        end
    else
        local __luast_condition_3
        do
            value25 = Arena21.new
            value26 = argument20
            __luast_condition_3 = value26
        end
        if __luast_condition_3 then
            do
                local quad = Arena28.EasingStyle.Quad
                local out = Arena28.EasingDirection.Out
                value27 = value25(value26, quad, out)
                value25 = tweenServiceService:Create(argument18, value27, argument19)
                value25:Play()
                return value25
            end
        else
            do
                value26 = 0.5
            end
            do
                local quad2 = Arena28.EasingStyle.Quad
                local out2 = Arena28.EasingDirection.Out
                value27 = value25(value26, quad2, out2)
                value25 = tweenServiceService:Create(argument18, value27, argument19)
                value25:Play()
                return value25
            end
        end
    end
end
local callback6 = function(argument24, argument25, argument26)
    local value28, value29, value30, value31, value32, value33, value34, value35, value36
    local __luast_condition_7
    do
        value28 = 0
        local huge2 = math.huge
        local data = {}
        value29 = {
            TotalPlayers = 0,
            AverageAccountAge = 0,
            OldestAccount = 0,
            NewestAccount = huge2,
            Teams = data,
        }
        data = Arena27
        huge2 = value5
        value34 = false
        for index2, item2 in data(huge2()) do
            value35 = index2
            value36 = item2
            local value37 = value35
            local value38 = value36
            local __luast_condition_6
            do
                value30 = value11(value38)
                __luast_condition_6 = value30
            end
            if __luast_condition_6 then
                local __luast_condition_5
                do
                    value29.TotalPlayers = value29.TotalPlayers + 1
                    value28 += value30.AccountAge
                    value29.OldestAccount = math.max(value29.OldestAccount, value30.AccountAge)
                    value29.NewestAccount = math.min(value29.NewestAccount, value30.AccountAge)
                    value31 = value30.Team
                    value30 = value29.Teams
                    value32 = value29.Teams[value31]
                    __luast_condition_5 = value32
                end
                if __luast_condition_5 then
                    do
                        value30[value31] = value32 + 1
                    end
                else
                    do
                        value32 = 0
                    end
                    do
                        value30[value31] = value32 + 1
                    end
                end
            else
            end
            if value34 then
                break
            end
        end
        __luast_condition_7 = value29.TotalPlayers > 0
    end
    if __luast_condition_7 then
        do
            value29.AverageAccountAge = value28 / value29.TotalPlayers
        end
        do
            return value29
        end
    else
        do
            value29.NewestAccount = 0
        end
        do
            return value29
        end
    end
end
local callback7 = function()
    local value39 = getStatistics()
    return string.format("Players: %s | Average Account Age: %s days | Updates: %s", value7(value39.TotalPlayers), value7(value39.AverageAccountAge), value7(value9.UpdateCount))
end
local cFrameRef = CFrame
local getServiceRef = game.GetService
local callback8 = function(argument27)
    local value40
    local __luast_condition_12
    do
        __luast_condition_12 = not argument27
    end
    if __luast_condition_12 then
        do
            return "Unknown"
        end
    else
        local __luast_condition_11
        do
            value40 = argument27.AccountAge
            __luast_condition_11 = value40 >= 1000
        end
        if __luast_condition_11 then
            do
                return "Veteran"
            end
        else
            local __luast_condition_10
            do
                __luast_condition_10 = value40 >= 365
            end
            if __luast_condition_10 then
                do
                    return "Experienced"
                end
            else
                local __luast_condition_9
                do
                    __luast_condition_9 = value40 >= 90
                end
                if __luast_condition_9 then
                    do
                        return "Regular"
                    end
                else
                    local __luast_condition_8
                    do
                        __luast_condition_8 = value40 >= 30
                    end
                    if __luast_condition_8 then
                        do
                            return "New"
                        end
                    else
                        do
                            return "Beginner"
                        end
                    end
                end
            end
        end
    end
end
local callback9 = function()
    local insert2 = table.insert
    local value41 = playersService.PlayerAdded:Connect(function(argument28, argument29, argument30, argument31)
        local name4 = argument28.Name
        value10("Player joined: %s", name4)
        value(argument28)
    end)
    local value42 = playersService.PlayerRemoving:Connect(function(argument32, argument33, argument34, argument35)
        local name5 = argument32.Name
        value10("Player left: %s", name5)
        value4(argument32)
    end)
    insert2(value9.Connections, value41)
    insert2(value9.Connections, value42)
end
local callback10 = function(argument36)
    local value43, value44, value45, value46, value47, value48
    local value49
    value49 = 0
    value43 = {}
    local value50 = Arena27
    local value51 = value5
    value46 = false
    for index3, item3 in value50(value51()) do
        value47 = index3
        value48 = item3
        local value52 = value47
        local value53 = value48
        local __luast_condition_13
        do
            value44 = value(value53)
            __luast_condition_13 = value44
        end
        if __luast_condition_13 then
            do
                value43[value52] = {
                    Name = value44.Name,
                    DisplayName = value44.DisplayName,
                    UserId = value44.UserId,
                    Rank = value6(value53),
                    AccountAge = value44.AccountAge,
                }
            end
        else
        end
        if value46 then
            break
        end
    end
    return value43
end
local callback11 = function(argument37, argument38, argument39)
    local value54, value55, value56, value57
    do
        local value58 = Arena27
        local connections = value9.Connections
        value55 = false
        for index4, item4 in value58(connections) do
            value56 = index4
            value57 = item4
            local value59 = value56
            local value60 = value57
            local __luast_condition_14
            do
                __luast_condition_14 = value60.Connected
            end
            if __luast_condition_14 then
                do
                    value60:Disconnect()
                end
            else
            end
            if value55 then
                break
            end
        end
        table.clear(value9.Connections)
    end
end
local newRef = TweenInfo.new
local callback12 = function()
    local __luast_condition_15
    do
        __luast_condition_15 = value9.Running
    end
    if __luast_condition_15 then
        do
            return false
        end
    else
        do
            value9.Running = true
            refresh()
            value8()
            value10("System started")
            return true
        end
    end
end
local callback13 = function(argument40)
    local value61, value62, value63
    local __luast_condition_17
    do
        value61 = start()
        __luast_condition_17 = not value61
    end
    if __luast_condition_17 then
        do
            return false
        end
    else
        local __luast_condition_16
        do
            value61 = refresh()
            value62 = getSummary()
            value63 = generateReport()
            printRef("System initialized")
            printRef("Player count:", value61)
            printRef("Summary:", value62)
            value61 = value63
            __luast_condition_16 = value61
        end
        if __luast_condition_16 then
            do
                printRef("Report:", value61)
                return true
            end
        else
            do
                value61 = "Unavailable"
            end
            do
                printRef("Report:", value61)
                return true
            end
        end
    end
end
local callback14 = function(argument41, argument42, argument43)
    local value64, value65, value66, value67, value68, value69
    do
        value64 = tostring(math.floor(argument41))
    end
    repeat
        do
            value65, value66 = string.gsub(value64, "^(-?%d+)(%d%d%d)", "%1,%2")
            value64 = value65
            value69 = if (function(argument44, argument45)
                if type(argument44) ~= "number" then
                    return false
                end
                if argument44 % 1 ~= 0 then
                    return false
                end
                local value70 = argument44 < -2147483648
                if value70 then
                else
                    value70 = argument44 > 2147483647
                end
                if value70 then
                    return false
                end
                local value71 = argument44
                value71 = bit32.bxor(value71, 1540483477)
                value71 = bit32.band(value71 * 403 + bit32.lshift(value71, 24), 4294967295)
                value71 = bit32.bxor(value71, bit32.rshift(value71, 13))
                return value71 == argument45
            end)(value66, 544454170) then 1 else 0
            local value72 = 1 - value69
            value67 = 1923 * value69 + 3905 * value72
            value72 = 1 - value69
            value68 = 335 * value69 + 1735 * value72
            value72 = 16777213
            local value73 = value67 * value68
            if (value67 * 1731 + value68 * 2768 + value73) % value72 == 4900198 then
                break
            end
        end
    until false
    do
        return value64
    end
end
local tweenInfoRef = TweenInfo
local callback15 = function(argument46, argument47)
    local value74
    local value75
    value75 = 0
    while true do
        value75 = bit32.bxor(value75, 1924)
        if value75 < 5149 then
            if value75 < 1927 then
                if value75 < 1925 then
                    if value75 == 1924 then
                        value74 = value11(argument46)
                        value75 = if value74 then 2 else 1
                    else
                        break
                    end
                elseif value75 < 1926 then
                    if value75 == 1925 then
                        return value74
                    else
                        value75 = 6266
                        continue
                    end
                elseif value75 == 1926 then
                    value9.PlayerData[argument46.UserId] = value74
                    value9.Cache[argument46.Name] = os.time()
                    value75 = 1
                else
                    value75 = 15511
                    continue
                end
            else
                break
            end
        else
            break
        end
    end
end
local infoRef = debug.info
local callback16 = function(argument48, argument49)
    local value76, value77, value78, value79, value80, value81
    local __luast_condition_20
    do
        __luast_condition_20 = not (function(argument50, argument51, argument52, argument53)
            if type(argument50) ~= "string" then
                return false
            end
            if #argument50 ~= argument51 then
                return false
            end
            local number3 = 5381
            local value82 = buffer.fromstring(argument50)
            local number4 = 0
            while true do
                if number4 <= argument51 - 4 then
                    local value83 = buffer.readu32(value82, number4)
                    number3 = bit32.bxor(number3, value83)
                    number3 = bit32.band(number3 * 33, 4294967295)
                    number4 = number4 + 4
                else
                    break
                end
            end
            while true do
                if number4 < argument51 then
                    local value84 = buffer.readu8(value82, number4)
                    number3 = bit32.bxor(number3, value84)
                    number3 = bit32.band(number3 * 33, 4294967295)
                    number4 = number4 + 1
                else
                    break
                end
            end
            if number3 ~= argument52 then
                return false
            end
            return argument50 == argument53
        end)(type(argument48), 6, 2175009567, "string")
    end
    if __luast_condition_20 then
        do
            return nil
        end
    else
        do
            value76 = argument48:lower()
            local value85 = Arena27
            local playersServiceRef = playersService
            local getPlayers2 = playersServiceRef.GetPlayers
            value79 = false
            for index5, item5 in value85(getPlayers2(playersServiceRef)) do
                value80 = index5
                value81 = item5
                local value86 = value80
                local value87 = value81
                local __luast_condition_19
                do
                    value77 = value87.Name
                    __luast_condition_19 = value77:lower() == value76
                end
                if __luast_condition_19 then
                    do
                        return value87
                    end
                else
                    local __luast_condition_18
                    do
                        value77 = value87.DisplayName
                        __luast_condition_18 = value77:lower() == value76
                    end
                    if __luast_condition_18 then
                        do
                            return value87
                        end
                    else
                    end
                end
                if value79 then
                    break
                end
            end
            return nil
        end
    end
end
local lenRef = utf8.len
local callback17 = function()
    local value88, value89, value90, value91, value92
    local value93
    value93 = 0
    value88 = value5()
    local value94 = Arena27
    value90 = false
    for index6, item6 in value94(value88) do
        value91 = index6
        value92 = item6
        local value95 = value91
        local value96 = value92
        do
            value(value96)
        end
        if value90 then
            break
        end
    end
    value9.UpdateCount = value9.UpdateCount + 1
    value94 = #value88
    local updateCount = value9.UpdateCount
    value10("Updated %d players. Update #%d", value94, updateCount)
    return #value88
end
local ipairsRef = ipairs
local enumRef = Enum
local unpackRef = unpack
local gameRef = game
local value97, httpServiceService, runServiceService, value98, replicatedStorageService, value99, localPlayer, value100, stop, findPlayer, getPlayers, value101, value102, value103
playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, value97, value9, value10, value3, value7, value11, value, value4, value5, getStatistics, value98, value99, generateReport, refresh, value8, value2, start, stop, getSummary, findPlayer, value6, getPlayers, value100 = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
playersService = gameRef:GetService("Players")
do
    local gameRefRef = gameRef
    runServiceService = gameRefRef:GetService("RunService")
    gameRefRef = gameRef
    tweenServiceService = gameRefRef:GetService("TweenService")
end
do
    local gameRefRef2 = gameRef
    replicatedStorageService = gameRefRef2:GetService("ReplicatedStorage")
    gameRefRef2 = gameRef
    httpServiceService = gameRefRef2:GetService("HttpService")
end
localPlayer = playersService.LocalPlayer
value97 = {
    Enabled = true,
    Debug = false,
    MaxPlayers = 100,
    UpdateInterval = 1,
    Version = "1.0.0",
    Theme = "Dark",
    Settings = { ShowNames = true, ShowStats = true, AutoUpdate = true },
}
value9 = { Running = false, Connections = {}, PlayerData = {}, Cache = {}, UpdateCount = 0 }
value3 = callback2
local value104
do
    value103 = (1)
    local value105 = 1 - value103
    value101 = 492 * value103 + 102 * value105
    value105 = 1 - value103
    value102 = 55 * value103 + 1460 * value105
    value105 = 16777213
    local value106 = value101 * value102
    value104 = (value101 * 3565 + value102 * 245 + value106) % value105 == 1794515
end
if value104 then
    do
        value7 = callback14
        value11 = function(argument54)
            local value107, value108
            local __luast_condition_25
            do
                __luast_condition_25 = not argument54
            end
            if __luast_condition_25 then
                do
                    return nil
                end
            else
                local __luast_condition_24
                do
                    value107, value108 = pcallRef(function()
                        local name, displayName, userId, accountAge, value109, team
                        local __luast_condition_23
                        do
                            name = argument54.Name
                            displayName = argument54.DisplayName
                            userId = argument54.UserId
                            accountAge = argument54.AccountAge
                            value109 = argument54.Team
                            __luast_condition_23 = value109
                        end
                        if __luast_condition_23 then
                            do
                                value109 = argument54.Team.Name
                            end
                            local __luast_condition_21
                            do
                                team = value109
                                __luast_condition_21 = team
                            end
                            if __luast_condition_21 then
                                do
                                    return {
                                        Name = name,
                                        DisplayName = displayName,
                                        UserId = userId,
                                        AccountAge = accountAge,
                                        Team = team,
                                    }
                                end
                            else
                                do
                                    team = "None"
                                end
                                do
                                    return {
                                        Name = name,
                                        DisplayName = displayName,
                                        UserId = userId,
                                        AccountAge = accountAge,
                                        Team = team,
                                    }
                                end
                            end
                        else
                            local __luast_condition_22
                            do
                                team = value109
                                __luast_condition_22 = team
                            end
                            if __luast_condition_22 then
                                do
                                    return {
                                        Name = name,
                                        DisplayName = displayName,
                                        UserId = userId,
                                        AccountAge = accountAge,
                                        Team = team,
                                    }
                                end
                            else
                                do
                                    team = "None"
                                end
                                do
                                    return {
                                        Name = name,
                                        DisplayName = displayName,
                                        UserId = userId,
                                        AccountAge = accountAge,
                                        Team = team,
                                    }
                                end
                            end
                        end
                    end)
                    __luast_condition_24 = value107
                end
                if __luast_condition_24 then
                    do
                        return value108
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value108)
                        return nil
                    end
                end
            end
        end
        value = callback15
        value4 = callback
    end
    do
        value5 = callback4
    end
    do
        getStatistics = callback6
    end
    do
        value98 = function(argument55)
            local value110 = os.clock()
            return function(argument56, ...)
                local format2 = string.format
                local value111, value112
                local value113
                value113 = 2
                while true do
                    value113 = bit32.bxor(value113, 15276)
                    if value113 < 14387 then
                        break
                    elseif value113 < 15278 then
                        if value113 < 15276 then
                            break
                        elseif value113 < 15277 then
                            value111 = os.clock() - value110
                            value112 = format2(tostring(argument56), ...)
                            printRef(format2("[%s][%.2f] %s", argument55, value111, value112))
                            value113 = 1
                        else
                            break
                        end
                    elseif value113 < 15279 then
                        value113 = if not value97.Debug then 3 else 0
                    elseif value113 < 15970 then
                        if value113 == 15279 then
                            return
                        else
                            break
                        end
                    else
                        break
                    end
                end
            end
        end
        value10 = value98("Arena")
    end
    do
        value99 = callback5
    end
    do
        generateReport = function(argument57)
            local value114, value115, value116
            local __luast_condition_26
            do
                value115 = getStatistics()
                value114 = {
                    Timestamp = os.time(),
                    Version = value97.Version,
                    PlayerCount = value115.TotalPlayers,
                    AverageAge = value115.AverageAccountAge,
                    OldestAccount = value115.OldestAccount,
                    Teams = value115.Teams,
                }
                value115, value116 = pcallRef(function()
                    return httpServiceService:JSONEncode(value114)
                end)
                __luast_condition_26 = not value115
            end
            if __luast_condition_26 then
                do
                    warn("Could not encode report:", value116)
                    return nil
                end
            else
                do
                    return value116
                end
            end
        end
    end
    do
        refresh = callback17
    end
    do
        value8 = callback9
        value2 = callback11
    end
    do
        start = callback12
    end
    do
        stop = callback3
    end
    do
        getSummary = callback7
    end
    do
        findPlayer = callback16
    end
    do
        value6 = callback8
    end
    do
        getPlayers = callback10
    end
    do
        value100 = callback13
    end
    do
        value100()
    end
    do
        return {
            Start = start,
            Stop = stop,
            Refresh = refresh,
            GetSummary = getSummary,
            GetPlayers = getPlayers,
            FindPlayer = findPlayer,
            GetStatistics = getStatistics,
            GenerateReport = generateReport,
        }
    end
else
    do
        value11 = callback14
        value = function(argument58)
            local value117, value118
            local __luast_condition_31
            do
                __luast_condition_31 = not argument58
            end
            if __luast_condition_31 then
                do
                    return nil
                end
            else
                local __luast_condition_30
                do
                    value117, value118 = pcallRef(function()
                        local value119, value120, value121, value122, value123, value124
                        local __luast_condition_29
                        do
                            value119 = argument58.Name
                            value120 = argument58.DisplayName
                            value121 = argument58.UserId
                            value122 = argument58.AccountAge
                            value123 = argument58.Team
                            __luast_condition_29 = value123
                        end
                        if __luast_condition_29 then
                            do
                                value123 = argument58.Team.Name
                            end
                            local __luast_condition_27
                            do
                                value124 = value123
                                __luast_condition_27 = value124
                            end
                            if __luast_condition_27 then
                                do
                                    return {
                                        Name = value119,
                                        DisplayName = value120,
                                        UserId = value121,
                                        AccountAge = value122,
                                        Team = value124,
                                    }
                                end
                            else
                                do
                                    value124 = "None"
                                end
                                do
                                    return {
                                        Name = value119,
                                        DisplayName = value120,
                                        UserId = value121,
                                        AccountAge = value122,
                                        Team = value124,
                                    }
                                end
                            end
                        else
                            local __luast_condition_28
                            do
                                value124 = value123
                                __luast_condition_28 = value124
                            end
                            if __luast_condition_28 then
                                do
                                    return {
                                        Name = value119,
                                        DisplayName = value120,
                                        UserId = value121,
                                        AccountAge = value122,
                                        Team = value124,
                                    }
                                end
                            else
                                do
                                    value124 = "None"
                                end
                                do
                                    return {
                                        Name = value119,
                                        DisplayName = value120,
                                        UserId = value121,
                                        AccountAge = value122,
                                        Team = value124,
                                    }
                                end
                            end
                        end
                    end)
                    __luast_condition_30 = value117
                end
                if __luast_condition_30 then
                    do
                        return value118
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value118)
                        return nil
                    end
                end
            end
        end
        value4 = callback15
        value7 = callback
    end
    value5 = callback4
    getStatistics = callback6
    do
        value98 = function(argument59)
            local value125 = os.clock()
            return function(argument60, ...)
                local format3 = string.format
                local value126, value127
                local value128
                value128 = 2
                while true do
                    value128 = bit32.bxor(value128, 15276)
                    if value128 < 14387 then
                        break
                    elseif value128 < 15278 then
                        if value128 < 15276 then
                            break
                        elseif value128 < 15277 then
                            value126 = os.clock() - value125
                            value127 = format3(tostring(argument60), ...)
                            printRef(format3("[%s][%.2f] %s", argument59, value126, value127))
                            value128 = 1
                        else
                            break
                        end
                    elseif value128 < 15279 then
                        value128 = if not value97.Debug then 3 else 0
                    elseif value128 < 15970 then
                        if value128 == 15279 then
                            return
                        else
                            break
                        end
                    else
                        break
                    end
                end
            end
        end
        value10 = value98("Arena")
    end
    value99 = callback5
    do
        generateReport = function(argument61)
            local value129, value130, value131
            local __luast_condition_32
            do
                value130 = getStatistics()
                value129 = {
                    Timestamp = os.time(),
                    Version = value97.Version,
                    PlayerCount = value130.TotalPlayers,
                    AverageAge = value130.AverageAccountAge,
                    OldestAccount = value130.OldestAccount,
                    Teams = value130.Teams,
                }
                value130, value131 = pcallRef(function()
                    return httpServiceService:JSONEncode(value129)
                end)
                __luast_condition_32 = not value130
            end
            if __luast_condition_32 then
                do
                    warn("Could not encode report:", value131)
                    return nil
                end
            else
                do
                    return value131
                end
            end
        end
    end
    refresh = callback17
    value8 = callback9
    value2 = callback11
    start = callback12
    stop = callback3
    getSummary = callback7
    findPlayer = callback16
    value6 = callback8
    getPlayers = callback10
    value100 = callback13
    value100()
    return {
        Start = start,
        Stop = stop,
        Refresh = refresh,
        GetSummary = getSummary,
        GetPlayers = getPlayers,
        FindPlayer = findPlayer,
        GetStatistics = getStatistics,
        GenerateReport = generateReport,
    }
end
