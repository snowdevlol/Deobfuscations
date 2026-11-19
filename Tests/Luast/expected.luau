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
            value55 = if (function(__luast_integer_value)
                return type(__luast_integer_value) == "number" and __luast_integer_value == 0
            end)((value52)) then 1 else 0
            local value56 = 1 - value55
            value53 = 1923 * value55 + 3905 * value56
            value56 = 1 - value55
            value54 = 335 * value55 + 1735 * value56
            value56 = 16777213
            local value57 = value53 * value54
            if (value53 * 1731 + value54 * 2768 + value57) % value56 == 4900198 then
                break
            end
        end
    until false
    do
        return value50
    end
end
local tweenInfoRef = TweenInfo
local callback15 = function(argument40, argument41)
    local value58
    local __luast_condition_18
    do
        value58 = value11(argument40)
        __luast_condition_18 = value58
    end
    if __luast_condition_18 then
        do
            value9.PlayerData[argument40.UserId] = value58
            value9.Cache[argument40.Name] = os.time()
        end
        do
            return value58
        end
    else
        do
            return value58
        end
    end
end
local infoRef = debug.info
local callback16 = function(argument42, argument43)
    local value59, value60, value61, value62, value63, value64
    local __luast_condition_21
    do
        __luast_condition_21 = not (type(argument42) == "string")
    end
    if __luast_condition_21 then
        do
            return nil
        end
    else
        do
            value59 = argument42:lower()
            local value65 = Arena27
            local playersServiceRef = playersService
            local getPlayers2 = playersServiceRef.GetPlayers
            value62 = false
            for index5, item5 in value65(getPlayers2(playersServiceRef)) do
                value63 = index5
                value64 = item5
                local value66 = value63
                local value67 = value64
                local __luast_condition_20
                do
                    value60 = value67.Name
                    __luast_condition_20 = value60:lower() == value59
                end
                if __luast_condition_20 then
                    do
                        return value67
                    end
                else
                    local __luast_condition_19
                    do
                        value60 = value67.DisplayName
                        __luast_condition_19 = value60:lower() == value59
                    end
                    if __luast_condition_19 then
                        do
                            return value67
                        end
                    else
                    end
                end
                if value62 then
                    break
                end
            end
            return nil
        end
    end
end
local lenRef = utf8.len
local callback17 = function()
    local value68, value69, flag3, value70, value71
    local number3
    number3 = 0
    value68 = value5()
    local value72 = Arena27
    flag3 = false
    for index6, item6 in value72(value68) do
        value70 = index6
        value71 = item6
        local value73 = value70
        local value74 = value71
        do
            value(value74)
        end
        if flag3 then
            break
        end
    end
    value9.UpdateCount = value9.UpdateCount + 1
    value72 = #value68
    local updateCount = value9.UpdateCount
    value10("Updated %d players. Update #%d", value72, updateCount)
    return #value68
end
local ipairsRef = ipairs
local enumRef = Enum
local unpackRef = unpack
local gameRef = game
local value75, httpServiceService, runServiceService, value76, replicatedStorageService, value77, localPlayer, value78, stop, findPlayer, getPlayers, value79, value80, value81
playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, value75, value9, value10, value3, value7, value11, value, value4, value5, getStatistics, value76, value77, generateReport, refresh, value8, value2, start, stop, getSummary, findPlayer, value6, getPlayers, value78 = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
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
value75 = {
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
local value82
do
    value81 = (1)
    local value83 = 1 - value81
    value79 = 492 * value81 + 102 * value83
    value83 = 1 - value81
    value80 = 55 * value81 + 1460 * value83
    value83 = 16777213
    local value84 = value79 * value80
    value82 = (value79 * 3565 + value80 * 245 + value84) % value83 == 1794515
end
do
    do
        value7 = callback14
        value11 = function(argument44)
            local value85, value86
            local __luast_condition_26
            do
                __luast_condition_26 = not argument44
            end
            if __luast_condition_26 then
                do
                    return nil
                end
            else
                local __luast_condition_25
                do
                    value85, value86 = pcallRef(function()
                        local name, displayName, userId, accountAge, value87, team
                        local __luast_condition_24
                        do
                            name = argument44.Name
                            displayName = argument44.DisplayName
                            userId = argument44.UserId
                            accountAge = argument44.AccountAge
                            value87 = argument44.Team
                            __luast_condition_24 = value87
                        end
                        if __luast_condition_24 then
                            do
                                value87 = argument44.Team.Name
                            end
                            local __luast_condition_22
                            do
                                team = value87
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
                                team = value87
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
                    __luast_condition_25 = value85
                end
                if __luast_condition_25 then
                    do
                        return value86
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value86)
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
        value76 = function(argument45)
            local clockResult = os.clock()
            return function(argument46, ...)
                local format2 = string.format
                local value88, value89
                local __luast_condition_27
                do
                    __luast_condition_27 = not value75.Debug
                end
                if __luast_condition_27 then
                    do
                        return
                    end
                else
                    do
                        value88 = os.clock() - clockResult
                        value89 = format2(tostring(argument46), ...)
                        printRef(format2("[%s][%.2f] %s", argument45, value88, value89))
                    end
                end
            end
        end
        value10 = value76("Arena")
    end
    do
        value77 = callback5
    end
    do
        generateReport = function(argument47)
            local value90, value91, value92
            local __luast_condition_28
            do
                value91 = getStatistics()
                value90 = {
                    Timestamp = os.time(),
                    Version = value75.Version,
                    PlayerCount = value91.TotalPlayers,
                    AverageAge = value91.AverageAccountAge,
                    OldestAccount = value91.OldestAccount,
                    Teams = value91.Teams,
                }
                value91, value92 = pcallRef(function()
                    return httpServiceService:JSONEncode(value90)
                end)
                __luast_condition_28 = not value91
            end
            if __luast_condition_28 then
                do
                    warn("Could not encode report:", value92)
                    return nil
                end
            else
                do
                    return value92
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
        value78 = callback13
    end
    do
        value78()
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
end
