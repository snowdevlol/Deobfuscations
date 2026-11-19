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
    local data, value12, flag, value13, value14
    local number
    number = 0
    data = {}
    local getSummaryRef = getSummary
    flag = false
    for index, item in getSummaryRef(argument5) do
        value13 = index
        value14 = item
        local value15 = value13
        local value16 = value14
        local __luast_condition_1
        do
            __luast_condition_1 = type(value16) == "table"
        end
        if __luast_condition_1 then
            do
                data[value15] = value3(value16)
            end
        else
            do
                data[value15] = value16
            end
        end
        if flag then
            break
        end
    end
    return data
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
    local getPlayersResult = playersService:GetPlayers()
    table.sort(getPlayersResult, function(argument11, argument12, argument13)
        local name2 = argument11.Name
        local lowerResult = name2:lower()
        local name3 = argument12.Name
        return lowerResult < name3:lower()
    end)
    return getPlayersResult
end
local callback5 = function(argument14, argument15, argument16, argument17, argument18, argument19)
    local value17, value18, value19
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
            value17 = Arena21.new
            value18 = argument16
            __luast_condition_3 = value18
        end
        if __luast_condition_3 then
            do
                local quad = Arena28.EasingStyle.Quad
                local out = Arena28.EasingDirection.Out
                value19 = value17(value18, quad, out)
                value17 = tweenServiceService:Create(argument14, value19, argument15)
                value17:Play()
                return value17
            end
        else
            do
                value18 = 0.5
            end
            do
                local quad2 = Arena28.EasingStyle.Quad
                local out2 = Arena28.EasingDirection.Out
                value19 = value17(value18, quad2, out2)
                value17 = tweenServiceService:Create(argument14, value19, argument15)
                value17:Play()
                return value17
            end
        end
    end
end
local callback6 = function(argument20, argument21, argument22)
    local value20, value21, value22, value23, value24, value25, value26, value27, value28
    local __luast_condition_7
    do
        value20 = 0
        local huge2 = math.huge
        local data2 = {}
        value21 = {
            TotalPlayers = 0,
            AverageAccountAge = 0,
            OldestAccount = 0,
            NewestAccount = huge2,
            Teams = data2,
        }
        data2 = Arena27
        huge2 = value5
        value26 = false
        for index2, item2 in data2(huge2()) do
            value27 = index2
            value28 = item2
            local value29 = value27
            local value30 = value28
            local __luast_condition_6
            do
                value22 = value11(value30)
                __luast_condition_6 = value22
            end
            if __luast_condition_6 then
                local __luast_condition_5
                do
                    value21.TotalPlayers = value21.TotalPlayers + 1
                    value20 += value22.AccountAge
                    value21.OldestAccount = math.max(value21.OldestAccount, value22.AccountAge)
                    value21.NewestAccount = math.min(value21.NewestAccount, value22.AccountAge)
                    value23 = value22.Team
                    value22 = value21.Teams
                    value24 = value21.Teams[value23]
                    __luast_condition_5 = value24
                end
                if __luast_condition_5 then
                    do
                        value22[value23] = value24 + 1
                    end
                else
                    do
                        value24 = 0
                    end
                    do
                        value22[value23] = value24 + 1
                    end
                end
            else
            end
            if value26 then
                break
            end
        end
        __luast_condition_7 = value21.TotalPlayers > 0
    end
    if __luast_condition_7 then
        do
            value21.AverageAccountAge = value20 / value21.TotalPlayers
        end
        do
            return value21
        end
    else
        do
            value21.NewestAccount = 0
        end
        do
            return value21
        end
    end
end
local callback7 = function()
    local getStatisticsResult = getStatistics()
    return string.format("Players: %s | Average Account Age: %s days | Updates: %s", value7(getStatisticsResult.TotalPlayers), value7(getStatisticsResult.AverageAccountAge), value7(value9.UpdateCount))
end
local cFrameRef = CFrame
local getServiceRef = game.GetService
local callback8 = function(argument23)
    local value31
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
            value31 = argument23.AccountAge
            __luast_condition_11 = value31 >= 1000
        end
        if __luast_condition_11 then
            do
                return "Veteran"
            end
        else
            local __luast_condition_10
            do
                __luast_condition_10 = value31 >= 365
            end
            if __luast_condition_10 then
                do
                    return "Experienced"
                end
            else
                local __luast_condition_9
                do
                    __luast_condition_9 = value31 >= 90
                end
                if __luast_condition_9 then
                    do
                        return "Regular"
                    end
                else
                    local __luast_condition_8
                    do
                        __luast_condition_8 = value31 >= 30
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
    local connectResult = playersService.PlayerAdded:Connect(function(argument24, argument25, argument26, argument27)
        local name4 = argument24.Name
        value10("Player joined: %s", name4)
        value(argument24)
    end)
    local connectResult2 = playersService.PlayerRemoving:Connect(function(argument28, argument29, argument30, argument31)
        local name5 = argument28.Name
        value10("Player left: %s", name5)
        value4(argument28)
    end)
    insert2(value9.Connections, connectResult)
    insert2(value9.Connections, connectResult2)
end
local callback10 = function(argument32)
    local data3, value32, value33, flag2, value34, value35
    local number2
    number2 = 0
    data3 = {}
    local value36 = Arena27
    local value37 = value5
    flag2 = false
    for index3, item3 in value36(value37()) do
        value34 = index3
        value35 = item3
        local value38 = value34
        local value39 = value35
        local __luast_condition_13
        do
            value32 = value(value39)
            __luast_condition_13 = value32
        end
        if __luast_condition_13 then
            do
                data3[value38] = {
                    Name = value32.Name,
                    DisplayName = value32.DisplayName,
                    UserId = value32.UserId,
                    Rank = value6(value39),
                    AccountAge = value32.AccountAge,
                }
            end
        else
        end
        if flag2 then
            break
        end
    end
    return data3
end
local callback11 = function(argument33, argument34, argument35)
    local value40, value41, value42, value43
    do
        local value44 = Arena27
        local connections = value9.Connections
        value41 = false
        for index4, item4 in value44(connections) do
            value42 = index4
            value43 = item4
            local value45 = value42
            local value46 = value43
            local __luast_condition_14
            do
                __luast_condition_14 = value46.Connected
            end
            if __luast_condition_14 then
                do
                    value46:Disconnect()
                end
            else
            end
            if value41 then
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
    local value47, value48, value49
    local __luast_condition_17
    do
        value47 = start()
        __luast_condition_17 = not value47
    end
    if __luast_condition_17 then
        do
            return false
        end
    else
        local __luast_condition_16
        do
            value47 = refresh()
            value48 = getSummary()
            value49 = generateReport()
            printRef("System initialized")
            printRef("Player count:", value47)
            printRef("Summary:", value48)
            value47 = value49
            __luast_condition_16 = value47
        end
        if __luast_condition_16 then
            do
                printRef("Report:", value47)
                return true
            end
        else
            do
                value47 = "Unavailable"
            end
            do
                printRef("Report:", value47)
                return true
            end
        end
    end
end
local callback14 = function(argument37, argument38, argument39)
    local value50, value51, value52, value53, value54, value55
    do
        value50 = tostring(math.floor(argument37))
    end
    repeat
        do
            value51, value52 = string.gsub(value50, "^(-?%d+)(%d%d%d)", "%1,%2")
            value50 = value51
            value55 = if (function(argument40, argument41)
                if type(argument40) ~= "number" then
                    return false
                end
                if argument40 % 1 ~= 0 then
                    return false
                end
                local value56 = argument40 < -2147483648
                if value56 then
                else
                    value56 = argument40 > 2147483647
                end
                if value56 then
                    return false
                end
                local value57 = argument40
                value57 = bit32.bxor(value57, 1540483477)
                value57 = bit32.band(value57 * 403 + bit32.lshift(value57, 24), 4294967295)
                value57 = bit32.bxor(value57, bit32.rshift(value57, 13))
                return value57 == argument41
            end)(value52, 544454170) then 1 else 0
            local value58 = 1 - value55
            value53 = 1923 * value55 + 3905 * value58
            value58 = 1 - value55
            value54 = 335 * value55 + 1735 * value58
            value58 = 16777213
            local value59 = value53 * value54
            if (value53 * 1731 + value54 * 2768 + value59) % value58 == 4900198 then
                break
            end
        end
    until false
    do
        return value50
    end
end
local tweenInfoRef = TweenInfo
local callback15 = function(argument42, argument43)
    local value60
    local __luast_condition_18
    do
        value60 = value11(argument42)
        __luast_condition_18 = value60
    end
    if __luast_condition_18 then
        do
            value9.PlayerData[argument42.UserId] = value60
            value9.Cache[argument42.Name] = os.time()
        end
        do
            return value60
        end
    else
        do
            return value60
        end
    end
end
local infoRef = debug.info
local callback16 = function(argument44, argument45)
    local value61, value62, value63, value64, value65, value66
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
            value61 = argument44:lower()
            local value67 = Arena27
            local playersServiceRef = playersService
            local getPlayers2 = playersServiceRef.GetPlayers
            value64 = false
            for index5, item5 in value67(getPlayers2(playersServiceRef)) do
                value65 = index5
                value66 = item5
                local value68 = value65
                local value69 = value66
                local __luast_condition_20
                do
                    value62 = value69.Name
                    __luast_condition_20 = value62:lower() == value61
                end
                if __luast_condition_20 then
                    do
                        return value69
                    end
                else
                    local __luast_condition_19
                    do
                        value62 = value69.DisplayName
                        __luast_condition_19 = value62:lower() == value61
                    end
                    if __luast_condition_19 then
                        do
                            return value69
                        end
                    else
                    end
                end
                if value64 then
                    break
                end
            end
            return nil
        end
    end
end
local lenRef = utf8.len
local callback17 = function()
    local value70, value71, flag3, value72, value73
    local number3
    number3 = 0
    value70 = value5()
    local value74 = Arena27
    flag3 = false
    for index6, item6 in value74(value70) do
        value72 = index6
        value73 = item6
        local value75 = value72
        local value76 = value73
        do
            value(value76)
        end
        if flag3 then
            break
        end
    end
    value9.UpdateCount = value9.UpdateCount + 1
    value74 = #value70
    local updateCount = value9.UpdateCount
    value10("Updated %d players. Update #%d", value74, updateCount)
    return #value70
end
local ipairsRef = ipairs
local enumRef = Enum
local unpackRef = unpack
local gameRef = game
local value77, httpServiceService, runServiceService, value78, replicatedStorageService, value79, localPlayer, value80, stop, findPlayer, getPlayers, value81, value82, value83
playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, value77, value9, value10, value3, value7, value11, value, value4, value5, getStatistics, value78, value79, generateReport, refresh, value8, value2, start, stop, getSummary, findPlayer, value6, getPlayers, value80 = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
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
value77 = {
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
local value84
do
    value83 = (1)
    local value85 = 1 - value83
    value81 = 492 * value83 + 102 * value85
    value85 = 1 - value83
    value82 = 55 * value83 + 1460 * value85
    value85 = 16777213
    local value86 = value81 * value82
    value84 = (value81 * 3565 + value82 * 245 + value86) % value85 == 1794515
end
if value84 then
    do
        value7 = callback14
        value11 = function(argument46)
            local value87, value88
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
                    value87, value88 = pcallRef(function()
                        local name, displayName, userId, accountAge, value89, team
                        local __luast_condition_24
                        do
                            name = argument46.Name
                            displayName = argument46.DisplayName
                            userId = argument46.UserId
                            accountAge = argument46.AccountAge
                            value89 = argument46.Team
                            __luast_condition_24 = value89
                        end
                        if __luast_condition_24 then
                            do
                                value89 = argument46.Team.Name
                            end
                            local __luast_condition_22
                            do
                                team = value89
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
                                team = value89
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
                    __luast_condition_25 = value87
                end
                if __luast_condition_25 then
                    do
                        return value88
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value88)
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
        value78 = function(argument47)
            local clockResult = os.clock()
            return function(argument48, ...)
                local format2 = string.format
                local value90, value91
                local __luast_condition_27
                do
                    __luast_condition_27 = not value77.Debug
                end
                if __luast_condition_27 then
                    do
                        return
                    end
                else
                    do
                        value90 = os.clock() - clockResult
                        value91 = format2(tostring(argument48), ...)
                        printRef(format2("[%s][%.2f] %s", argument47, value90, value91))
                    end
                end
            end
        end
        value10 = value78("Arena")
    end
    do
        value79 = callback5
    end
    do
        generateReport = function(argument49)
            local value92, value93, value94
            local __luast_condition_28
            do
                value93 = getStatistics()
                value92 = {
                    Timestamp = os.time(),
                    Version = value77.Version,
                    PlayerCount = value93.TotalPlayers,
                    AverageAge = value93.AverageAccountAge,
                    OldestAccount = value93.OldestAccount,
                    Teams = value93.Teams,
                }
                value93, value94 = pcallRef(function()
                    return httpServiceService:JSONEncode(value92)
                end)
                __luast_condition_28 = not value93
            end
            if __luast_condition_28 then
                do
                    warn("Could not encode report:", value94)
                    return nil
                end
            else
                do
                    return value94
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
        value80 = callback13
    end
    do
        value80()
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
            local value95, value96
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
                    value95, value96 = pcallRef(function()
                        local value97, value98, value99, value100, value101, value102
                        local __luast_condition_31
                        do
                            value97 = argument50.Name
                            value98 = argument50.DisplayName
                            value99 = argument50.UserId
                            value100 = argument50.AccountAge
                            value101 = argument50.Team
                            __luast_condition_31 = value101
                        end
                        if __luast_condition_31 then
                            do
                                value101 = argument50.Team.Name
                            end
                            local __luast_condition_29
                            do
                                value102 = value101
                                __luast_condition_29 = value102
                            end
                            if __luast_condition_29 then
                                do
                                    return {
                                        Name = value97,
                                        DisplayName = value98,
                                        UserId = value99,
                                        AccountAge = value100,
                                        Team = value102,
                                    }
                                end
                            else
                                do
                                    value102 = "None"
                                end
                                do
                                    return {
                                        Name = value97,
                                        DisplayName = value98,
                                        UserId = value99,
                                        AccountAge = value100,
                                        Team = value102,
                                    }
                                end
                            end
                        else
                            local __luast_condition_30
                            do
                                value102 = value101
                                __luast_condition_30 = value102
                            end
                            if __luast_condition_30 then
                                do
                                    return {
                                        Name = value97,
                                        DisplayName = value98,
                                        UserId = value99,
                                        AccountAge = value100,
                                        Team = value102,
                                    }
                                end
                            else
                                do
                                    value102 = "None"
                                end
                                do
                                    return {
                                        Name = value97,
                                        DisplayName = value98,
                                        UserId = value99,
                                        AccountAge = value100,
                                        Team = value102,
                                    }
                                end
                            end
                        end
                    end)
                    __luast_condition_32 = value95
                end
                if __luast_condition_32 then
                    do
                        return value96
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value96)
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
        value78 = function(argument51)
            local clockResult2 = os.clock()
            return function(argument52, ...)
                local format3 = string.format
                local value103, value104
                local __luast_condition_34
                do
                    __luast_condition_34 = not value77.Debug
                end
                if __luast_condition_34 then
                    do
                        return
                    end
                else
                    do
                        value103 = os.clock() - clockResult2
                        value104 = format3(tostring(argument52), ...)
                        printRef(format3("[%s][%.2f] %s", argument51, value103, value104))
                    end
                end
            end
        end
        value10 = value78("Arena")
    end
    value79 = callback5
    do
        generateReport = function(argument53)
            local value105, value106, value107
            local __luast_condition_35
            do
                value106 = getStatistics()
                value105 = {
                    Timestamp = os.time(),
                    Version = value77.Version,
                    PlayerCount = value106.TotalPlayers,
                    AverageAge = value106.AverageAccountAge,
                    OldestAccount = value106.OldestAccount,
                    Teams = value106.Teams,
                }
                value106, value107 = pcallRef(function()
                    return httpServiceService:JSONEncode(value105)
                end)
                __luast_condition_35 = not value106
            end
            if __luast_condition_35 then
                do
                    warn("Could not encode report:", value107)
                    return nil
                end
            else
                do
                    return value107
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
    value80 = callback13
    value80()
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
