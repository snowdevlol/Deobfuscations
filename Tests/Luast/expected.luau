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
    local value37
    value37 = 0
    while true do
        value37 = (value37 * 14271 + 9732) % 16384
        if value37 < 5649 then
            if value37 < 5506 then
                if value37 < 2383 then
                    if value37 < 1280 then
                        break
                    elseif value37 == 1280 then
                        value29.NewestAccount = 0
                        value37 = 3
                    else
                        break
                    end
                elseif value37 < 3393 then
                    break
                elseif value37 == 3393 then
                    return value29
                else
                    break
                end
            else
                break
            end
        elseif value37 < 9732 then
            if value37 < 8412 then
                if value37 < 7619 then
                    break
                elseif value37 == 7619 then
                    value29.AverageAccountAge = value28 / value29.TotalPlayers
                    value37 = 3
                else
                    break
                end
            else
                break
            end
        elseif value37 < 11401 then
            if value37 == 9732 then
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
                    local value38 = value35
                    local value39 = value36
                    local __luast_condition_6
                    do
                        value30 = value11(value39)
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
                value37 = if value29.TotalPlayers > 0 then 1 else 4
            else
                value37 = 8412
                continue
            end
        else
            break
        end
    end
end
local callback7 = function()
    local value40 = getStatistics()
    return string.format("Players: %s | Average Account Age: %s days | Updates: %s", value7(value40.TotalPlayers), value7(value40.AverageAccountAge), value7(value9.UpdateCount))
end
local cFrameRef = CFrame
local getServiceRef = game.GetService
local callback8 = function(argument27)
    local value41
    local __luast_condition_11
    do
        __luast_condition_11 = not argument27
    end
    if __luast_condition_11 then
        do
            return "Unknown"
        end
    else
        local __luast_condition_10
        do
            value41 = argument27.AccountAge
            __luast_condition_10 = value41 >= 1000
        end
        if __luast_condition_10 then
            do
                return "Veteran"
            end
        else
            local __luast_condition_9
            do
                __luast_condition_9 = value41 >= 365
            end
            if __luast_condition_9 then
                do
                    return "Experienced"
                end
            else
                local __luast_condition_8
                do
                    __luast_condition_8 = value41 >= 90
                end
                if __luast_condition_8 then
                    do
                        return "Regular"
                    end
                else
                    local __luast_condition_7
                    do
                        __luast_condition_7 = value41 >= 30
                    end
                    if __luast_condition_7 then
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
    local value42 = playersService.PlayerAdded:Connect(function(argument28, argument29, argument30, argument31)
        local name4 = argument28.Name
        value10("Player joined: %s", name4)
        value(argument28)
    end)
    local value43 = playersService.PlayerRemoving:Connect(function(argument32, argument33, argument34, argument35)
        local name5 = argument32.Name
        value10("Player left: %s", name5)
        value4(argument32)
    end)
    insert2(value9.Connections, value42)
    insert2(value9.Connections, value43)
end
local callback10 = function(argument36)
    local value44, value45, value46, value47, value48, value49
    local value50
    value50 = 0
    value44 = {}
    local value51 = Arena27
    local value52 = value5
    value47 = false
    for index3, item3 in value51(value52()) do
        value48 = index3
        value49 = item3
        local value53 = value48
        local value54 = value49
        local __luast_condition_12
        do
            value45 = value(value54)
            __luast_condition_12 = value45
        end
        if __luast_condition_12 then
            do
                value44[value53] = {
	Name = value45.Name,
	DisplayName = value45.DisplayName,
	UserId = value45.UserId,
	Rank = value6(value54),
	AccountAge = value45.AccountAge,
}
            end
        else
        end
        if value47 then
            break
        end
    end
    return value44
end
local callback11 = function(argument37, argument38, argument39)
    local value55, value56, value57, value58
    local value59
    value59 = 1
    while true do
        value59 = 16203 - value59
        if value59 < 16203 then
            if value59 < 16202 then
                break
            elseif value59 == 16202 then
                local value60 = Arena27
                local connections = value9.Connections
                value56 = false
                for index4, item4 in value60(connections) do
                    value57 = index4
                    value58 = item4
                    local value61 = value57
                    local value62 = value58
                    local __luast_condition_13
                    do
                        __luast_condition_13 = value62.Connected
                    end
                    if __luast_condition_13 then
                        do
                            value62:Disconnect()
                        end
                    else
                    end
                    if value56 then
                        break
                    end
                end
                table.clear(value9.Connections)
                value59 = 0
            else
                value59 = 1012
                continue
            end
        else
            break
        end
    end
end
local newRef = TweenInfo.new
local callback12 = function()
    local __luast_condition_14
    do
        __luast_condition_14 = value9.Running
    end
    if __luast_condition_14 then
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
    local value63, value64, value65
    local __luast_condition_16
    do
        value63 = start()
        __luast_condition_16 = not value63
    end
    if __luast_condition_16 then
        do
            return false
        end
    else
        local __luast_condition_15
        do
            value63 = refresh()
            value64 = getSummary()
            value65 = generateReport()
            printRef("System initialized")
            printRef("Player count:", value63)
            printRef("Summary:", value64)
            value63 = value65
            __luast_condition_15 = value63
        end
        if __luast_condition_15 then
            do
                printRef("Report:", value63)
                return true
            end
        else
            do
                value63 = "Unavailable"
            end
            do
                printRef("Report:", value63)
                return true
            end
        end
    end
end
local callback14 = function(argument41, argument42, argument43)
    local value66, value67, value68, value69, value70, value71
    local value72
    value72 = 8
    while true do
        value72 = 6402 - value72
        if value72 < 6399 then
            if value72 < 6396 then
                if value72 < 6394 then
                    if value72 < 5318 then
                        break
                    elseif value72 < 5490 then
                        break
                    elseif value72 < 6393 then
                        break
                    elseif value72 == 6393 then
                        value72 = 6
                    else
                        value72 = 6401
                        continue
                    end
                elseif value72 < 6395 then
                    value66 = tostring(math.floor(argument41))
                    value72 = 3
                elseif value72 == 6395 then
                    value72 = 6
                else
                    value72 = 6398
                    continue
                end
            elseif value72 < 6398 then
                if value72 < 6397 then
                    if value72 == 6396 then
                        return value66
                    else
                        value72 = 6400
                        continue
                    end
                elseif value72 == 6397 then
                    value72 = 3
                else
                    value72 = 5318
                    continue
                end
            elseif value72 == 6398 then
                value72 = 5
            else
                value72 = 5490
                continue
            end
        elseif value72 < 6401 then
            if value72 < 6400 then
                value72 = if true then 1 else 6
            elseif value72 == 6400 then
                value67, value68 = string.gsub(value66, "^(-?%d+)(%d%d%d)", "%1,%2")
                value66 = value67
                value71 = if (function(argument44, argument45)
                    if type(argument44) ~= "number" then
                        return false
                    end
                    if argument44 % 1 ~= 0 then
                        return false
                    end
                    local value73 = argument44 < -2147483648
                    if value73 then
                    else
                        value73 = argument44 > 2147483647
                    end
                    if value73 then
                        return false
                    end
                    local value74 = argument44
                    value74 = bit32.bxor(value74, 1540483477)
                    value74 = bit32.band(value74 * 403 + bit32.lshift(value74, 24), 4294967295)
                    value74 = bit32.bxor(value74, bit32.rshift(value74, 13))
                    return value74 == argument45
                end)(value68, 544454170) then 1 else 0
                local value75 = 1 - value71
                value69 = 1923 * value71 + 3905 * value75
                value75 = 1 - value71
                value70 = 335 * value71 + 1735 * value75
                value75 = 16777213
                local value76 = value69 * value70
                value72 = if (value69 * 1731 + value70 * 2768 + value76) % value75 == 4900198 then 9 else 4
            else
                value72 = 6401
                continue
            end
        elseif value72 < 6402 then
            if value72 == 6401 then
                value72 = if true then 2 else 7
            else
                value72 = 15603
                continue
            end
        else
            break
        end
    end
end
local tweenInfoRef = TweenInfo
local callback15 = function(argument46, argument47)
    local value77
    local value78
    value78 = 0
    while true do
        value78 = bit32.bxor(value78, 1924)
        if value78 < 5149 then
            if value78 < 1927 then
                if value78 < 1925 then
                    if value78 == 1924 then
                        value77 = value11(argument46)
                        value78 = if value77 then 2 else 1
                    else
                        break
                    end
                elseif value78 < 1926 then
                    if value78 == 1925 then
                        return value77
                    else
                        value78 = 6266
                        continue
                    end
                elseif value78 == 1926 then
                    value9.PlayerData[argument46.UserId] = value77
                    value9.Cache[argument46.Name] = os.time()
                    value78 = 1
                else
                    value78 = 15511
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
    local value79, value80, value81, value82, value83, value84
    local value85
    value85 = 2
    while true do
        value85 = 8216 - value85
        if value85 < 8216 then
            if value85 < 8215 then
                if value85 < 3815 then
                    break
                elseif value85 < 8213 then
                    break
                elseif value85 < 8214 then
                    if value85 == 8213 then
                        return nil
                    else
                        value85 = 8214
                        continue
                    end
                elseif value85 == 8214 then
                    value85 = if not (function(argument50, argument51, argument52, argument53)
                        if type(argument50) ~= "string" then
                            return false
                        end
                        if #argument50 ~= argument51 then
                            return false
                        end
                        local number3 = 5381
                        local value86 = buffer.fromstring(argument50)
                        local number4 = 0
                        while true do
                            if number4 <= argument51 - 4 then
                                local value87 = buffer.readu32(value86, number4)
                                number3 = bit32.bxor(number3, value87)
                                number3 = bit32.band(number3 * 33, 4294967295)
                                number4 = number4 + 4
                            else
                                break
                            end
                        end
                        while true do
                            if number4 < argument51 then
                                local value88 = buffer.readu8(value86, number4)
                                number3 = bit32.bxor(number3, value88)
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
                    end)(type(argument48), 6, 2175009567, "string") then 3 else 0
                else
                    value85 = 11284
                    continue
                end
            else
                break
            end
        elseif value85 < 8823 then
            if value85 == 8216 then
                value79 = argument48:lower()
                local value89 = Arena27
                local playersServiceRef = playersService
                local getPlayers2 = playersServiceRef.GetPlayers
                value82 = false
                for index5, item5 in value89(getPlayers2(playersServiceRef)) do
                    value83 = index5
                    value84 = item5
                    local value90 = value83
                    local value91 = value84
                    local __luast_condition_18
                    do
                        value80 = value91.Name
                        __luast_condition_18 = value80:lower() == value79
                    end
                    if __luast_condition_18 then
                        do
                            return value91
                        end
                    else
                        local __luast_condition_17
                        do
                            value80 = value91.DisplayName
                            __luast_condition_17 = value80:lower() == value79
                        end
                        if __luast_condition_17 then
                            do
                                return value91
                            end
                        else
                        end
                    end
                    if value82 then
                        break
                    end
                end
                return nil
            else
                value85 = 13895
                continue
            end
        else
            break
        end
    end
end
local lenRef = utf8.len
local callback17 = function()
    local value92, value93, value94, value95, value96
    local value97
    value97 = 0
    value92 = value5()
    local value98 = Arena27
    value94 = false
    for index6, item6 in value98(value92) do
        value95 = index6
        value96 = item6
        local value99 = value95
        local value100 = value96
        do
            value(value100)
        end
        if value94 then
            break
        end
    end
    value9.UpdateCount = value9.UpdateCount + 1
    value98 = #value92
    local updateCount = value9.UpdateCount
    value10("Updated %d players. Update #%d", value98, updateCount)
    return #value92
end
local ipairsRef = ipairs
local enumRef = Enum
local unpackRef = unpack
local gameRef = game
local value101, httpServiceService, runServiceService, value102, replicatedStorageService, value103, localPlayer, value104, stop, findPlayer, getPlayers, value105, value106, value107
playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, value101, value9, value10, value3, value7, value11, value, value4, value5, getStatistics, value102, value103, generateReport, refresh, value8, value2, start, stop, getSummary, findPlayer, value6, getPlayers, value104 = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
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
value101 = {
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
local value108
do
    value107 = if 1948 * 127608907 + 5 + 3 <= 1948 * 127608907 + 5 + 3 + 6 then 1 else 0
    local value109 = 1 - value107
    value105 = 492 * value107 + 102 * value109
    value109 = 1 - value107
    value106 = 55 * value107 + 1460 * value109
    value109 = 16777213
    local value110 = value105 * value106
    value108 = (value105 * 3565 + value106 * 245 + value110) % value109 == 1794515
end
if value108 then
    do
        value7 = callback14
        value11 = function(argument54)
            local value111, value112
            local __luast_condition_23
            do
                __luast_condition_23 = not argument54
            end
            if __luast_condition_23 then
                do
                    return nil
                end
            else
                local __luast_condition_22
                do
                    value111, value112 = pcallRef(function()
                        local name, displayName, userId, accountAge, value113, team
                        local __luast_condition_21
                        do
                            name = argument54.Name
                            displayName = argument54.DisplayName
                            userId = argument54.UserId
                            accountAge = argument54.AccountAge
                            value113 = argument54.Team
                            __luast_condition_21 = value113
                        end
                        if __luast_condition_21 then
                            do
                                value113 = argument54.Team.Name
                            end
                            local __luast_condition_19
                            do
                                team = value113
                                __luast_condition_19 = team
                            end
                            if __luast_condition_19 then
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
                            local __luast_condition_20
                            do
                                team = value113
                                __luast_condition_20 = team
                            end
                            if __luast_condition_20 then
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
                    __luast_condition_22 = value111
                end
                if __luast_condition_22 then
                    do
                        return value112
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value112)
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
        value102 = function(argument55)
            local value114 = os.clock()
            return function(argument56, ...)
                local format2 = string.format
                local value115, value116
                local value117
                value117 = 2
                while true do
                    value117 = bit32.bxor(value117, 15276)
                    if value117 < 14387 then
                        break
                    elseif value117 < 15278 then
                        if value117 < 15276 then
                            break
                        elseif value117 < 15277 then
                            value115 = os.clock() - value114
                            value116 = format2(tostring(argument56), ...)
                            printRef(format2("[%s][%.2f] %s", argument55, value115, value116))
                            value117 = 1
                        else
                            break
                        end
                    elseif value117 < 15279 then
                        value117 = if not value101.Debug then 3 else 0
                    elseif value117 < 15970 then
                        if value117 == 15279 then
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
        value10 = value102("Arena")
    end
    do
        value103 = callback5
    end
    do
        generateReport = function(argument57)
            local value118, value119, value120
            local __luast_condition_24
            do
                value119 = getStatistics()
                value118 = {
	Timestamp = os.time(),
	Version = value101.Version,
	PlayerCount = value119.TotalPlayers,
	AverageAge = value119.AverageAccountAge,
	OldestAccount = value119.OldestAccount,
	Teams = value119.Teams,
}
                value119, value120 = pcallRef(function()
                    return httpServiceService:JSONEncode(value118)
                end)
                __luast_condition_24 = not value119
            end
            if __luast_condition_24 then
                do
                    warn("Could not encode report:", value120)
                    return nil
                end
            else
                do
                    return value120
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
        value104 = callback13
    end
    do
        value104()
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
            local value121, value122
            local __luast_condition_29
            do
                __luast_condition_29 = not argument58
            end
            if __luast_condition_29 then
                do
                    return nil
                end
            else
                local __luast_condition_28
                do
                    value121, value122 = pcallRef(function()
                        local value123, value124, value125, value126, value127, value128
                        local __luast_condition_27
                        do
                            value123 = argument58.Name
                            value124 = argument58.DisplayName
                            value125 = argument58.UserId
                            value126 = argument58.AccountAge
                            value127 = argument58.Team
                            __luast_condition_27 = value127
                        end
                        if __luast_condition_27 then
                            do
                                value127 = argument58.Team.Name
                            end
                            local __luast_condition_25
                            do
                                value128 = value127
                                __luast_condition_25 = value128
                            end
                            if __luast_condition_25 then
                                do
                                    return {
	Name = value123,
	DisplayName = value124,
	UserId = value125,
	AccountAge = value126,
	Team = value128,
}
                                end
                            else
                                do
                                    value128 = "None"
                                end
                                do
                                    return {
	Name = value123,
	DisplayName = value124,
	UserId = value125,
	AccountAge = value126,
	Team = value128,
}
                                end
                            end
                        else
                            local __luast_condition_26
                            do
                                value128 = value127
                                __luast_condition_26 = value128
                            end
                            if __luast_condition_26 then
                                do
                                    return {
	Name = value123,
	DisplayName = value124,
	UserId = value125,
	AccountAge = value126,
	Team = value128,
}
                                end
                            else
                                do
                                    value128 = "None"
                                end
                                do
                                    return {
	Name = value123,
	DisplayName = value124,
	UserId = value125,
	AccountAge = value126,
	Team = value128,
}
                                end
                            end
                        end
                    end)
                    __luast_condition_28 = value121
                end
                if __luast_condition_28 then
                    do
                        return value122
                    end
                else
                    do
                        warn("Failed to retrieve player information:", value122)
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
        value102 = function(argument59)
            local value129 = os.clock()
            return function(argument60, ...)
                local format3 = string.format
                local value130, value131
                local value132
                value132 = 2
                while true do
                    value132 = bit32.bxor(value132, 15276)
                    if value132 < 14387 then
                        break
                    elseif value132 < 15278 then
                        if value132 < 15276 then
                            break
                        elseif value132 < 15277 then
                            value130 = os.clock() - value129
                            value131 = format3(tostring(argument60), ...)
                            printRef(format3("[%s][%.2f] %s", argument59, value130, value131))
                            value132 = 1
                        else
                            break
                        end
                    elseif value132 < 15279 then
                        value132 = if not value101.Debug then 3 else 0
                    elseif value132 < 15970 then
                        if value132 == 15279 then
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
        value10 = value102("Arena")
    end
    value103 = callback5
    do
        generateReport = function(argument61)
            local value133, value134, value135
            local __luast_condition_30
            do
                value134 = getStatistics()
                value133 = {
	Timestamp = os.time(),
	Version = value101.Version,
	PlayerCount = value134.TotalPlayers,
	AverageAge = value134.AverageAccountAge,
	OldestAccount = value134.OldestAccount,
	Teams = value134.Teams,
}
                value134, value135 = pcallRef(function()
                    return httpServiceService:JSONEncode(value133)
                end)
                __luast_condition_30 = not value134
            end
            if __luast_condition_30 then
                do
                    warn("Could not encode report:", value135)
                    return nil
                end
            else
                do
                    return value135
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
    value104 = callback13
    value104()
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
