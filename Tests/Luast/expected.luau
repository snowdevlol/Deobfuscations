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
            __luast_condition_1 = type(value19) == "table"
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
local callback4 = function(argument8, argument9, argument10)
    local value20 = playersService:GetPlayers()
    table.sort(value20, function(argument11, argument12, argument13)
        local name2 = argument11.Name
        local value21 = name2:lower()
        local name3 = argument12.Name
        return value21 < name3:lower()
    end)
    return value20
end
local callback5 = function(argument14, argument15, argument16, argument17, argument18, argument19)
    local value22, value23, value24
    local __luast_condition_4
    do
        __luast_condition_4 = not argument14
    end
    if __luast_condition_4 then
        do
            return nil
        end
    else
        local __luast_condition_3
        do
            value22 = Arena21.new
            value23 = argument16
            __luast_condition_3 = value23
        end
        if __luast_condition_3 then
            do
                local quad = Arena28.EasingStyle.Quad
                local out = Arena28.EasingDirection.Out
                value24 = value22(value23, quad, out)
                value22 = tweenServiceService:Create(argument14, value24, argument15)
                value22:Play()
                return value22
            end
        else
            do
                value23 = 0.5
            end
            do
                local quad2 = Arena28.EasingStyle.Quad
                local out2 = Arena28.EasingDirection.Out
                value24 = value22(value23, quad2, out2)
                value22 = tweenServiceService:Create(argument14, value24, argument15)
                value22:Play()
                return value22
            end
        end
    end
end
local callback6 = function(argument20, argument21, argument22)
    local value25, value26, value27, value28, value29, value30, value31, value32, value33
    local __luast_condition_7
    do
        value25 = 0
        local huge2 = math.huge
        local data = {}
        value26 = {
            TotalPlayers = 0,
            AverageAccountAge = 0,
            OldestAccount = 0,
            NewestAccount = huge2,
            Teams = data,
        }
        data = Arena27
        huge2 = value5
        value31 = false
        for index2, item2 in data(huge2()) do
            value32 = index2
            value33 = item2
            local value34 = value32
            local value35 = value33
            local __luast_condition_6
            do
                value27 = value11(value35)
                __luast_condition_6 = value27
            end
            if __luast_condition_6 then
                local __luast_condition_5
                do
                    value26.TotalPlayers = value26.TotalPlayers + 1
                    value25 += value27.AccountAge
                    value26.OldestAccount = math.max(value26.OldestAccount, value27.AccountAge)
                    value26.NewestAccount = math.min(value26.NewestAccount, value27.AccountAge)
                    value28 = value27.Team
                    value27 = value26.Teams
                    value29 = value26.Teams[value28]
                    __luast_condition_5 = value29
                end
                if __luast_condition_5 then
                    do
                        value27[value28] = value29 + 1
                    end
                else
                    do
                        value29 = 0
                    end
                    do
                        value27[value28] = value29 + 1
                    end
                end
            else
            end
            if value31 then
                break
            end
        end
        __luast_condition_7 = value26.TotalPlayers > 0
    end
    if __luast_condition_7 then
        do
            value26.AverageAccountAge = value25 / value26.TotalPlayers
        end
        do
            return value26
        end
    else
        do
            value26.NewestAccount = 0
        end
        do
            return value26
        end
    end
end
local callback7 = function()
    local value36 = getStatistics()
    return string.format("Players: %s | Average Account Age: %s days | Updates: %s", value7(value36.TotalPlayers), value7(value36.AverageAccountAge), value7(value9.UpdateCount))
end
local cFrameRef = CFrame
local getServiceRef = game.GetService
local callback8 = function(argument23)
    local value37
    local __luast_condition_12
    do
        __luast_condition_12 = not argument23
    end
    if __luast_condition_12 then
        do
            return "Unknown"
        end
    else
        local __luast_condition_11
        do
            value37 = argument23.AccountAge
            __luast_condition_11 = value37 >= 1000
        end
        if __luast_condition_11 then
            do
                return "Veteran"
            end
        else
            local __luast_condition_10
            do
                __luast_condition_10 = value37 >= 365
            end
            if __luast_condition_10 then
                do
                    return "Experienced"
                end
            else
                local __luast_condition_9
                do
                    __luast_condition_9 = value37 >= 90
                end
                if __luast_condition_9 then
                    do
                        return "Regular"
                    end
                else
                    local __luast_condition_8
                    do
                        __luast_condition_8 = value37 >= 30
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
    local value38 = playersService.PlayerAdded:Connect(function(argument24, argument25, argument26, argument27)
        local name4 = argument24.Name
        value10("Player joined: %s", name4)
        value(argument24)
    end)
    local value39 = playersService.PlayerRemoving:Connect(function(argument28, argument29, argument30, argument31)
        local name5 = argument28.Name
        value10("Player left: %s", name5)
        value4(argument28)
    end)
    insert2(value9.Connections, value38)
    insert2(value9.Connections, value39)
end
local callback10 = function(argument32)
    local value40, value41, value42, value43, value44, value45
    local value46
    value46 = 0
    value40 = {}
    local value47 = Arena27
    local value48 = value5
    value43 = false
    for index3, item3 in value47(value48()) do
        value44 = index3
        value45 = item3
        local value49 = value44
        local value50 = value45
        local __luast_condition_13
        do
            value41 = value(value50)
            __luast_condition_13 = value41
        end
        if __luast_condition_13 then
            do
                value40[value49] = {
                    Name = value41.Name,
                    DisplayName = value41.DisplayName,
                    UserId = value41.UserId,
                    Rank = value6(value50),
                    AccountAge = value41.AccountAge,
                }
            end
        else
        end
        if value43 then
            break
        end
    end
    return value40
end
local callback11 = function(argument33, argument34, argument35)
    local value51, value52, value53, value54
    do
        local value55 = Arena27
        local connections = value9.Connections
        value52 = false
        for index4, item4 in value55(connections) do
            value53 = index4
            value54 = item4
            local value56 = value53
            local value57 = value54
            local __luast_condition_14
            do
                __luast_condition_14 = value57.Connected
            end
            if __luast_condition_14 then
                do
                    value57:Disconnect()
                end
            else
            end
            if value52 then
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
local callback13 = function(argument36)
    local value58, value59, value60
    local __luast_condition_17
    do
        value58 = start()
        __luast_condition_17 = not value58
    end
    if __luast_condition_17 then
        do
            return false
        end
    else
        local __luast_condition_16
        do
            value58 = refresh()
            value59 = getSummary()
            value60 = generateReport()
            printRef("System initialized")
            printRef("Player count:", value58)
            printRef("Summary:", value59)
            value58 = value60
            __luast_condition_16 = value58
        end
        if __luast_condition_16 then
            do
                printRef("Report:", value58)
                return true
            end
        else
            do
                value58 = "Unavailable"
            end
            do
                printRef("Report:", value58)
                return true
            end
        end
    end
end
local callback14 = function(argument37, argument38, argument39)
    local value61, value62, value63, value64, value65, value66
    do
        value61 = tostring(math.floor(argument37))
    end
    repeat
        do
            value62, value63 = string.gsub(value61, "^(-?%d+)(%d%d%d)", "%1,%2")
            value61 = value62
            value66 = if (function(argument40, argument41)
                if type(argument40) ~= "number" then
                    return false
                end
                if argument40 % 1 ~= 0 then
                    return false
                end
                local value67 = argument40 < -2147483648
                if value67 then
                else
                    value67 = argument40 > 2147483647
                end
                if value67 then
                    return false
                end
                local value68 = argument40
                value68 = bit32.bxor(value68, 1540483477)
                value68 = bit32.band(value68 * 403 + bit32.lshift(value68, 24), 4294967295)
                value68 = bit32.bxor(value68, bit32.rshift(value68, 13))
                return value68 == argument41
            end)(value63, 544454170) then 1 else 0
            local value69 = 1 - value66
            value64 = 1923 * value66 + 3905 * value69
            value69 = 1 - value66
            value65 = 335 * value66 + 1735 * value69
            value69 = 16777213
            local value70 = value64 * value65
            if (value64 * 1731 + value65 * 2768 + value70) % value69 == 4900198 then
                break
            end
        end
    until false
    do
        return value61
    end
end
local tweenInfoRef = TweenInfo
local callback15 = function(argument42, argument43)
    local value71
    local __luast_condition_18
    do
        value71 = value11(argument42)
        __luast_condition_18 = value71
    end
    if __luast_condition_18 then
        do
            value9.PlayerData[argument42.UserId] = value71
            value9.Cache[argument42.Name] = os.time()
        end
        do
            return value71
        end
    else
        do
            return value71
        end
    end
end
local infoRef = debug.info
local callback16 = function(argument44, argument45)
    local value72, value73, value74, value75, value76, value77
    local __luast_condition_21
    do
        __luast_condition_21 = not (type(argument44) == "string")
    end
    if __luast_condition_21 then
        do
            return nil
        end
    else
        do
            value72 = argument44:lower()
            local value78 = Arena27
            local playersServiceRef = playersService
            local getPlayers2 = playersServiceRef.GetPlayers
            value75 = false
            for index5, item5 in value78(getPlayers2(playersServiceRef)) do
                value76 = index5
                value77 = item5
                local value79 = value76
                local value80 = value77
                local __luast_condition_20
                do
                    value73 = value80.Name
                    __luast_condition_20 = value73:lower() == value72
                end
                if __luast_condition_20 then
                    do
                        return value80
                    end
                else
                    local __luast_condition_19
                    do
                        value73 = value80.DisplayName
                        __luast_condition_19 = value73:lower() == value72
                    end
                    if __luast_condition_19 then
                        do
                            return value80
                        end
                    else
                    end
                end
                if value75 then
                    break
                end
            end
            return nil
        end
    end
end
local lenRef = utf8.len
local callback17 = function()
    local value81, value82, value83, value84, value85
    local value86
    value86 = 0
    value81 = value5()
    local value87 = Arena27
    value83 = false
    for index6, item6 in value87(value81) do
        value84 = index6
        value85 = item6
        local value88 = value84
        local value89 = value85
        do
            value(value89)
        end
        if value83 then
            break
        end
    end
    value9.UpdateCount = value9.UpdateCount + 1
    value87 = #value81
    local updateCount = value9.UpdateCount
    value10("Updated %d players. Update #%d", value87, updateCount)
    return #value81
end
local ipairsRef = ipairs
local enumRef = Enum
local unpackRef = unpack
local gameRef = game
local value90, httpServiceService, runServiceService, value91, replicatedStorageService, value92, localPlayer, value93, stop, findPlayer, getPlayers, value94, value95, value96
playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, value90, value9, value10, value3, value7, value11, value, value4, value5, getStatistics, value91, value92, generateReport, refresh, value8, value2, start, stop, getSummary, findPlayer, value6, getPlayers, value93 = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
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
value90 = {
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
local value97
do
    value96 = (1)
    local value98 = 1 - value96
    value94 = 492 * value96 + 102 * value98
    value98 = 1 - value96
    value95 = 55 * value96 + 1460 * value98
    value98 = 16777213
    local value99 = value94 * value95
    value97 = (value94 * 3565 + value95 * 245 + value99) % value98 == 1794515
end
if value97 then
    do
        value7 = callback14
        value11 = function(argument46)
            local value100, value101
            local __luast_condition_26
            do
                __luast_condition_26 = not argument46
            end
            if __luast_condition_26 then
                do
                    return nil
                end
            else
                local __luast_condition_25
                do
                    value100, value101 = pcallRef(function()
                        local name, displayName, userId, accountAge, value102, team
                        local __luast_condition_24
                        do
                            name = argument46.Name
                            displayName = argument46.DisplayName
                            userId = argument46.UserId
                            accountAge = argument46.AccountAge
                            value102 = argument46.Team
                            __luast_condition_24 = value102
                        end
                        if __luast_condition_24 then
                            do
                                value102 = argument46.Team.Name
                            end
                            local __luast_condition_22
                            do
                                team = value102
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
                        else
                            local __luast_condition_23
                            do
                                team = value102
                                __luast_condition_23 = team
                            end
                            if __luast_condition_23 then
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
                    __luast_condition_25 = value100
                end
                if __luast_condition_25 then
                    do
                        return value101
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value101)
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
        value91 = function(argument47)
            local value103 = os.clock()
            return function(argument48, ...)
                local format2 = string.format
                local value104, value105
                local __luast_condition_27
                do
                    __luast_condition_27 = not value90.Debug
                end
                if __luast_condition_27 then
                    do
                        return
                    end
                else
                    do
                        value104 = os.clock() - value103
                        value105 = format2(tostring(argument48), ...)
                        printRef(format2("[%s][%.2f] %s", argument47, value104, value105))
                    end
                end
            end
        end
        value10 = value91("Arena")
    end
    do
        value92 = callback5
    end
    do
        generateReport = function(argument49)
            local value106, value107, value108
            local __luast_condition_28
            do
                value107 = getStatistics()
                value106 = {
                    Timestamp = os.time(),
                    Version = value90.Version,
                    PlayerCount = value107.TotalPlayers,
                    AverageAge = value107.AverageAccountAge,
                    OldestAccount = value107.OldestAccount,
                    Teams = value107.Teams,
                }
                value107, value108 = pcallRef(function()
                    return httpServiceService:JSONEncode(value106)
                end)
                __luast_condition_28 = not value107
            end
            if __luast_condition_28 then
                do
                    warn("Could not encode report:", value108)
                    return nil
                end
            else
                do
                    return value108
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
        value93 = callback13
    end
    do
        value93()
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
        value = function(argument50)
            local value109, value110
            local __luast_condition_33
            do
                __luast_condition_33 = not argument50
            end
            if __luast_condition_33 then
                do
                    return nil
                end
            else
                local __luast_condition_32
                do
                    value109, value110 = pcallRef(function()
                        local value111, value112, value113, value114, value115, value116
                        local __luast_condition_31
                        do
                            value111 = argument50.Name
                            value112 = argument50.DisplayName
                            value113 = argument50.UserId
                            value114 = argument50.AccountAge
                            value115 = argument50.Team
                            __luast_condition_31 = value115
                        end
                        if __luast_condition_31 then
                            do
                                value115 = argument50.Team.Name
                            end
                            local __luast_condition_29
                            do
                                value116 = value115
                                __luast_condition_29 = value116
                            end
                            if __luast_condition_29 then
                                do
                                    return {
                                        Name = value111,
                                        DisplayName = value112,
                                        UserId = value113,
                                        AccountAge = value114,
                                        Team = value116,
                                    }
                                end
                            else
                                do
                                    value116 = "None"
                                end
                                do
                                    return {
                                        Name = value111,
                                        DisplayName = value112,
                                        UserId = value113,
                                        AccountAge = value114,
                                        Team = value116,
                                    }
                                end
                            end
                        else
                            local __luast_condition_30
                            do
                                value116 = value115
                                __luast_condition_30 = value116
                            end
                            if __luast_condition_30 then
                                do
                                    return {
                                        Name = value111,
                                        DisplayName = value112,
                                        UserId = value113,
                                        AccountAge = value114,
                                        Team = value116,
                                    }
                                end
                            else
                                do
                                    value116 = "None"
                                end
                                do
                                    return {
                                        Name = value111,
                                        DisplayName = value112,
                                        UserId = value113,
                                        AccountAge = value114,
                                        Team = value116,
                                    }
                                end
                            end
                        end
                    end)
                    __luast_condition_32 = value109
                end
                if __luast_condition_32 then
                    do
                        return value110
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value110)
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
        value91 = function(argument51)
            local value117 = os.clock()
            return function(argument52, ...)
                local format3 = string.format
                local value118, value119
                local __luast_condition_34
                do
                    __luast_condition_34 = not value90.Debug
                end
                if __luast_condition_34 then
                    do
                        return
                    end
                else
                    do
                        value118 = os.clock() - value117
                        value119 = format3(tostring(argument52), ...)
                        printRef(format3("[%s][%.2f] %s", argument51, value118, value119))
                    end
                end
            end
        end
        value10 = value91("Arena")
    end
    value92 = callback5
    do
        generateReport = function(argument53)
            local value120, value121, value122
            local __luast_condition_35
            do
                value121 = getStatistics()
                value120 = {
                    Timestamp = os.time(),
                    Version = value90.Version,
                    PlayerCount = value121.TotalPlayers,
                    AverageAge = value121.AverageAccountAge,
                    OldestAccount = value121.OldestAccount,
                    Teams = value121.Teams,
                }
                value121, value122 = pcallRef(function()
                    return httpServiceService:JSONEncode(value120)
                end)
                __luast_condition_35 = not value121
            end
            if __luast_condition_35 then
                do
                    warn("Could not encode report:", value122)
                    return nil
                end
            else
                do
                    return value122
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
    value93 = callback13
    value93()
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
