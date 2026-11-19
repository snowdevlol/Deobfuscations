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
    local value70
    value70 = 8
    while true do
        value70 = 6402 - value70
        if value70 < 6399 then
            if value70 < 6396 then
                if value70 < 6394 then
                    if value70 < 5318 then
                        break
                    elseif value70 < 5490 then
                        break
                    elseif value70 < 6393 then
                        break
                    elseif value70 == 6393 then
                        value70 = 6
                    else
                        value70 = 6401
                        continue
                    end
                elseif value70 < 6395 then
                    value64 = tostring(math.floor(argument41))
                    value70 = 3
                elseif value70 == 6395 then
                    value70 = 6
                else
                    value70 = 6398
                    continue
                end
            elseif value70 < 6398 then
                if value70 < 6397 then
                    if value70 == 6396 then
                        return value64
                    else
                        value70 = 6400
                        continue
                    end
                elseif value70 == 6397 then
                    value70 = 3
                else
                    value70 = 5318
                    continue
                end
            elseif value70 == 6398 then
                value70 = 5
            else
                value70 = 5490
                continue
            end
        elseif value70 < 6401 then
            if value70 < 6400 then
                value70 = (1)
            elseif value70 == 6400 then
                value65, value66 = string.gsub(value64, "^(-?%d+)(%d%d%d)", "%1,%2")
                value64 = value65
                value69 = if (function(argument44, argument45)
                    if type(argument44) ~= "number" then
                        return false
                    end
                    if argument44 % 1 ~= 0 then
                        return false
                    end
                    local value71 = argument44 < -2147483648
                    if value71 then
                    else
                        value71 = argument44 > 2147483647
                    end
                    if value71 then
                        return false
                    end
                    local value72 = argument44
                    value72 = bit32.bxor(value72, 1540483477)
                    value72 = bit32.band(value72 * 403 + bit32.lshift(value72, 24), 4294967295)
                    value72 = bit32.bxor(value72, bit32.rshift(value72, 13))
                    return value72 == argument45
                end)(value66, 544454170) then 1 else 0
                local value73 = 1 - value69
                value67 = 1923 * value69 + 3905 * value73
                value73 = 1 - value69
                value68 = 335 * value69 + 1735 * value73
                value73 = 16777213
                local value74 = value67 * value68
                value70 = if (value67 * 1731 + value68 * 2768 + value74) % value73 == 4900198 then 9 else 4
            else
                value70 = 6401
                continue
            end
        elseif value70 < 6402 then
            if value70 == 6401 then
                value70 = (2)
            else
                value70 = 15603
                continue
            end
        else
            break
        end
    end
end
local tweenInfoRef = TweenInfo
local callback15 = function(argument46, argument47)
    local value75
    local value76
    value76 = 0
    while true do
        value76 = bit32.bxor(value76, 1924)
        if value76 < 5149 then
            if value76 < 1927 then
                if value76 < 1925 then
                    if value76 == 1924 then
                        value75 = value11(argument46)
                        value76 = if value75 then 2 else 1
                    else
                        break
                    end
                elseif value76 < 1926 then
                    if value76 == 1925 then
                        return value75
                    else
                        value76 = 6266
                        continue
                    end
                elseif value76 == 1926 then
                    value9.PlayerData[argument46.UserId] = value75
                    value9.Cache[argument46.Name] = os.time()
                    value76 = 1
                else
                    value76 = 15511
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
    local value77, value78, value79, value80, value81, value82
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
            local value83 = buffer.fromstring(argument50)
            local number4 = 0
            while true do
                if number4 <= argument51 - 4 then
                    local value84 = buffer.readu32(value83, number4)
                    number3 = bit32.bxor(number3, value84)
                    number3 = bit32.band(number3 * 33, 4294967295)
                    number4 = number4 + 4
                else
                    break
                end
            end
            while true do
                if number4 < argument51 then
                    local value85 = buffer.readu8(value83, number4)
                    number3 = bit32.bxor(number3, value85)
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
            value77 = argument48:lower()
            local value86 = Arena27
            local playersServiceRef = playersService
            local getPlayers2 = playersServiceRef.GetPlayers
            value80 = false
            for index5, item5 in value86(getPlayers2(playersServiceRef)) do
                value81 = index5
                value82 = item5
                local value87 = value81
                local value88 = value82
                local __luast_condition_19
                do
                    value78 = value88.Name
                    __luast_condition_19 = value78:lower() == value77
                end
                if __luast_condition_19 then
                    do
                        return value88
                    end
                else
                    local __luast_condition_18
                    do
                        value78 = value88.DisplayName
                        __luast_condition_18 = value78:lower() == value77
                    end
                    if __luast_condition_18 then
                        do
                            return value88
                        end
                    else
                    end
                end
                if value80 then
                    break
                end
            end
            return nil
        end
    end
end
local lenRef = utf8.len
local callback17 = function()
    local value89, value90, value91, value92, value93
    local value94
    value94 = 0
    value89 = value5()
    local value95 = Arena27
    value91 = false
    for index6, item6 in value95(value89) do
        value92 = index6
        value93 = item6
        local value96 = value92
        local value97 = value93
        do
            value(value97)
        end
        if value91 then
            break
        end
    end
    value9.UpdateCount = value9.UpdateCount + 1
    value95 = #value89
    local updateCount = value9.UpdateCount
    value10("Updated %d players. Update #%d", value95, updateCount)
    return #value89
end
local ipairsRef = ipairs
local enumRef = Enum
local unpackRef = unpack
local gameRef = game
local value98, httpServiceService, runServiceService, value99, replicatedStorageService, value100, localPlayer, value101, stop, findPlayer, getPlayers, value102, value103, value104
playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, value98, value9, value10, value3, value7, value11, value, value4, value5, getStatistics, value99, value100, generateReport, refresh, value8, value2, start, stop, getSummary, findPlayer, value6, getPlayers, value101 = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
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
value98 = {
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
local value105
do
    value104 = (1)
    local value106 = 1 - value104
    value102 = 492 * value104 + 102 * value106
    value106 = 1 - value104
    value103 = 55 * value104 + 1460 * value106
    value106 = 16777213
    local value107 = value102 * value103
    value105 = (value102 * 3565 + value103 * 245 + value107) % value106 == 1794515
end
if value105 then
    do
        value7 = callback14
        value11 = function(argument54)
            local value108, value109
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
                    value108, value109 = pcallRef(function()
                        local name, displayName, userId, accountAge, value110, team
                        local __luast_condition_23
                        do
                            name = argument54.Name
                            displayName = argument54.DisplayName
                            userId = argument54.UserId
                            accountAge = argument54.AccountAge
                            value110 = argument54.Team
                            __luast_condition_23 = value110
                        end
                        if __luast_condition_23 then
                            do
                                value110 = argument54.Team.Name
                            end
                            local __luast_condition_21
                            do
                                team = value110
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
                                team = value110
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
                    __luast_condition_24 = value108
                end
                if __luast_condition_24 then
                    do
                        return value109
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value109)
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
        value99 = function(argument55)
            local value111 = os.clock()
            return function(argument56, ...)
                local format2 = string.format
                local value112, value113
                local value114
                value114 = 2
                while true do
                    value114 = bit32.bxor(value114, 15276)
                    if value114 < 14387 then
                        break
                    elseif value114 < 15278 then
                        if value114 < 15276 then
                            break
                        elseif value114 < 15277 then
                            value112 = os.clock() - value111
                            value113 = format2(tostring(argument56), ...)
                            printRef(format2("[%s][%.2f] %s", argument55, value112, value113))
                            value114 = 1
                        else
                            break
                        end
                    elseif value114 < 15279 then
                        value114 = if not value98.Debug then 3 else 0
                    elseif value114 < 15970 then
                        if value114 == 15279 then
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
        value10 = value99("Arena")
    end
    do
        value100 = callback5
    end
    do
        generateReport = function(argument57)
            local value115, value116, value117
            local __luast_condition_26
            do
                value116 = getStatistics()
                value115 = {
                    Timestamp = os.time(),
                    Version = value98.Version,
                    PlayerCount = value116.TotalPlayers,
                    AverageAge = value116.AverageAccountAge,
                    OldestAccount = value116.OldestAccount,
                    Teams = value116.Teams,
                }
                value116, value117 = pcallRef(function()
                    return httpServiceService:JSONEncode(value115)
                end)
                __luast_condition_26 = not value116
            end
            if __luast_condition_26 then
                do
                    warn("Could not encode report:", value117)
                    return nil
                end
            else
                do
                    return value117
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
        value101 = callback13
    end
    do
        value101()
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
            local value118, value119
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
                    value118, value119 = pcallRef(function()
                        local value120, value121, value122, value123, value124, value125
                        local __luast_condition_29
                        do
                            value120 = argument58.Name
                            value121 = argument58.DisplayName
                            value122 = argument58.UserId
                            value123 = argument58.AccountAge
                            value124 = argument58.Team
                            __luast_condition_29 = value124
                        end
                        if __luast_condition_29 then
                            do
                                value124 = argument58.Team.Name
                            end
                            local __luast_condition_27
                            do
                                value125 = value124
                                __luast_condition_27 = value125
                            end
                            if __luast_condition_27 then
                                do
                                    return {
                                        Name = value120,
                                        DisplayName = value121,
                                        UserId = value122,
                                        AccountAge = value123,
                                        Team = value125,
                                    }
                                end
                            else
                                do
                                    value125 = "None"
                                end
                                do
                                    return {
                                        Name = value120,
                                        DisplayName = value121,
                                        UserId = value122,
                                        AccountAge = value123,
                                        Team = value125,
                                    }
                                end
                            end
                        else
                            local __luast_condition_28
                            do
                                value125 = value124
                                __luast_condition_28 = value125
                            end
                            if __luast_condition_28 then
                                do
                                    return {
                                        Name = value120,
                                        DisplayName = value121,
                                        UserId = value122,
                                        AccountAge = value123,
                                        Team = value125,
                                    }
                                end
                            else
                                do
                                    value125 = "None"
                                end
                                do
                                    return {
                                        Name = value120,
                                        DisplayName = value121,
                                        UserId = value122,
                                        AccountAge = value123,
                                        Team = value125,
                                    }
                                end
                            end
                        end
                    end)
                    __luast_condition_30 = value118
                end
                if __luast_condition_30 then
                    do
                        return value119
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value119)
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
        value99 = function(argument59)
            local value126 = os.clock()
            return function(argument60, ...)
                local format3 = string.format
                local value127, value128
                local value129
                value129 = 2
                while true do
                    value129 = bit32.bxor(value129, 15276)
                    if value129 < 14387 then
                        break
                    elseif value129 < 15278 then
                        if value129 < 15276 then
                            break
                        elseif value129 < 15277 then
                            value127 = os.clock() - value126
                            value128 = format3(tostring(argument60), ...)
                            printRef(format3("[%s][%.2f] %s", argument59, value127, value128))
                            value129 = 1
                        else
                            break
                        end
                    elseif value129 < 15279 then
                        value129 = if not value98.Debug then 3 else 0
                    elseif value129 < 15970 then
                        if value129 == 15279 then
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
        value10 = value99("Arena")
    end
    value100 = callback5
    do
        generateReport = function(argument61)
            local value130, value131, value132
            local __luast_condition_32
            do
                value131 = getStatistics()
                value130 = {
                    Timestamp = os.time(),
                    Version = value98.Version,
                    PlayerCount = value131.TotalPlayers,
                    AverageAge = value131.AverageAccountAge,
                    OldestAccount = value131.OldestAccount,
                    Teams = value131.Teams,
                }
                value131, value132 = pcallRef(function()
                    return httpServiceService:JSONEncode(value130)
                end)
                __luast_condition_32 = not value131
            end
            if __luast_condition_32 then
                do
                    warn("Could not encode report:", value132)
                    return nil
                end
            else
                do
                    return value132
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
    value101 = callback13
    value101()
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
