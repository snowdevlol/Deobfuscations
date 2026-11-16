local function __clyde_vm_getmm(obj, name)
  local ok, mt = pcall(getmetatable, obj)
  if ok and mt and type(mt) == "table" then return rawget(mt, name) end
  return nil
end
local function __clyde_vm_op68(a, b)
  if type(a) == "number" and type(b) == "number" then return a + b end
  local mm = __clyde_vm_getmm(a, "__add") or __clyde_vm_getmm(b, "__add")
  if mm then return mm(a, b) end
  return a + b
end
local function __clyde_vm_op69(a, b)
  if type(a) == "number" and type(b) == "number" then return a - b end
  local mm = __clyde_vm_getmm(a, "__sub") or __clyde_vm_getmm(b, "__sub")
  if mm then return mm(a, b) end
  return a - b
end
local function __clyde_vm_op71(a, b)
  if type(a) == "number" and type(b) == "number" then return a / b end
  local mm = __clyde_vm_getmm(a, "__div") or __clyde_vm_getmm(b, "__div")
  if mm then return mm(a, b) end
  return a / b
end
local function __clyde_vm_op72(a, b)
  if type(a) == "number" and type(b) == "number" then return a % b end
  local mm = __clyde_vm_getmm(a, "__mod") or __clyde_vm_getmm(b, "__mod")
  if mm then return mm(a, b) end
  return a % b
end
local function __clyde_vm_op74(a, b)
  local leftType = type(a)
  if (leftType == "string" or leftType == "number") and (type(b) == "string" or type(b) == "number") then return a .. b end
  local mm = __clyde_vm_getmm(a, "__concat") or __clyde_vm_getmm(b, "__concat")
  if mm then return mm(a, b) end
  return a .. b
end
local v2, v5, v17, v23, v31, v33, v54, v60
v2 = game:GetService("Players")
v5 = game:GetService("RunService")
game:GetService("TweenService")
game:GetService("UserInputService")
game:GetService("ReplicatedStorage")
v17 = game:GetService("HttpService")
game:GetService("Lighting")
v23 = game:GetService("Workspace")
game:GetService("CollectionService")
game:GetService("StarterGui")
v31 = v2.LocalPlayer
v33 = v31:WaitForChild("PlayerGui")
local settings = { Enabled = true, Debug = false, UpdateRate = 0.15, MaxDistance = 1000 }
local t35 = {}
local t38 = Color3.fromRGB(255, 116, 17)
t35.Primary = t38
local t41 = Color3.fromRGB(25, 25, 30)
t35.Secondary = t41
local t44 = Color3.fromRGB(12, 12, 16)
t35.Background = t44
local t47 = Color3.fromRGB(245, 245, 245)
t35.Text = t47
local t50 = Color3.fromRGB(65, 200, 120)
t35.Success = t50
local t53 = Color3.fromRGB(230, 75, 75)
t35.Error = t53
settings.Colors = t35
v54 = settings
local system = { Initialized = false, Connections = {}, Objects = {}, Cache = {} }
local statistics = { Updates = 0, Events = 0, PlayersDetected = 0 }
local t59 = os.clock()
statistics.StartTime = t59
system.Statistics = statistics
v60 = system
local function v64(...)
  if v54.Debug then
    print("[System]", ...)
  end
  return
end
local function v70(p65, ...)
  local t67 = table.insert
  local t68 = v60.Connections
  t67(t68, p65)
  return p65
end
local function v92(...)
  local v76, v77, v78, v79, v80
  local t71 = ipairs
  local t72 = v60.Connections
  v78, v77, v76 = t71(t72)
  local t89 = v78
  if type(t89) == "table" then
    local t90, t91 = pcall(getmetatable, t89)
    if t90 and type(t91) == "table" and t91.__iter then
      v78 = t91.__iter(t89)
    elseif t90 and type(t91) == "table" and t91.__call then

    else
      v78 = next
      v77 = t89
      v76 = nil
    end
  end
  while true do
    local t81, t82 = v78(v77, v76)
    v80 = t82
    v79 = t81
    v76 = v79
    if v79 ~= nil then
      if v80.Connected then
        v80:Disconnect()
      end
    else
      break
    end
  end
  local t86 = table.clear
  local t87 = v60.Connections
  t86(t87)
  return
end
local function v95(p93, ...)
  if not p93 then
    return nil
  end
  return p93.Character
end
local function v97(p96, ...)
  if not p96 then
    return nil
  end
  return p96:FindFirstChildOfClass("Humanoid")
end
local function v99(p98, ...)
  if not p98 then
    return nil
  end
  return p98:FindFirstChild("HumanoidRootPart")
end
local function v119(p100, ...)
  local v102, v104, v106
  local t101 = v95(p100)
  local t103 = v97(t101)
  local t105 = v99(t101)
  local t107 = {}
  local t108 = p100.Name
  t107.Name = t108
  local t109 = p100.DisplayName
  t107.DisplayName = t109
  local t110 = p100.UserId
  t107.UserId = t110
  t107.Character = t101
  t107.Humanoid = t103
  t107.RootPart = t105
  local t112 = t103 and t103.Health or 0
  t107.Health = t112
  local t114 = t103 and t103.MaxHealth or 0
  t107.MaxHealth = t114
  local t116 = t105 and t105.Position or Vector3.zero
  t107.Position = t116
  local t118 = t103 ~= nil and t103.Health > 0
  t107.IsAlive = t118
  return t107
end
local function v157(p120, p121, ...)
  local v122, v127, v128, v129, v130, v131, v135, v141, v142
  v122 = {}
  v129, v128, v127 = ipairs((v2 or nil):GetPlayers())
  local t154 = v129
  if type(t154) == "table" then
    local t155, t156 = pcall(getmetatable, t154)
    if t155 and type(t156) == "table" and t156.__iter then
      v129 = t156.__iter(t154)
    elseif t155 and type(t156) == "table" and t156.__call then

    else
      v129 = next
      v128 = t154
      v127 = nil
    end
  end
  while true do
    local t132, t133 = v129(v128, v127)
    v131 = t133
    v130 = t132
    v127 = v130
    if v130 ~= nil then
      if v131 ~= (v31 or nil) then
        v135 = v119(v131)
        if v135.IsAlive then
          local t137 = v135.Position
          local t138 = p120
          v141 = __clyde_vm_op69(t137, t138).Magnitude
          if v141 <= p121 then
            v142 = v141
            v135.Distance = v142
            table.insert(v122, v135)
          end
        end
      end
    else
      break
    end
  end
  table.sort(v122, function(p148, p149, ...)
    local t150 = p148.Distance
    local t151 = p149.Distance
    return t150 < t151
  end)
  return v122
end
local function v182(p158, p159, p160, ...)
  local v164, v170, v171, v172, v173, v174, v177, v178
  v164 = Instance.new(p158)
  local t165 = pairs
  local t166 = p159 or {}
  v172, v171, v170 = t165(t166)
  local t179 = v172
  if type(t179) == "table" then
    local t180, t181 = pcall(getmetatable, t179)
    if t180 and type(t181) == "table" and t181.__iter then
      v172 = t181.__iter(t179)
    elseif t180 and type(t181) == "table" and t181.__call then

    else
      v172 = next
      v171 = t179
      v170 = nil
    end
  end
  while true do
    local t175, t176 = v172(v171, v170)
    v174 = t176
    v173 = t175
    v170 = v173
    if v173 ~= nil then
      v177 = v174
      v164[v173] = v177
    else
      break
    end
  end
  if p160 then
    v178 = p160
    v164.Parent = v178
  end
  return v164
end
local function v191(p183, p184, ...)
  local t185 = {}
  local t186 = v182
  local t188 = UDim.new
  local t189 = p184 or 8
  local t190 = t188(0, t189)
  t185.CornerRadius = t190
  return t186("UICorner", t185, p183)
end
local function v199(p192, p193, p194, ...)
  local t195 = {}
  local t196 = v182
  local t197 = p193 or v54.Colors.Primary
  t195.Color = t197
  local t198 = p194 or 1
  t195.Thickness = t198
  t195.Transparency = 0.15
  return t196("UIStroke", t195, p192)
end
local function v215(p200, p201, p202, p203, ...)
  local t204 = { BackgroundTransparency = 1 }
  local t205 = v182
  local t206 = p201 or ""
  t204.Text = t206
  local t208 = v54.Colors.Text
  t204.TextColor3 = t208
  t204.TextSize = 14
  local t211 = Enum.Font.GothamMedium
  t204.Font = t211
  t204.Size = p202
  t204.Position = p203
  local t214 = Enum.TextXAlignment.Left
  t204.TextXAlignment = t214
  return t205("TextLabel", t204, p200)
end
local function v254(p216, p217, p218, ...)
  local v232
  local t219 = {}
  local t220 = v182
  local t222 = v54.Colors.Secondary
  t219.BackgroundColor3 = t222
  t219.Text = p217
  local t224 = v54.Colors.Text
  t219.TextColor3 = t224
  t219.TextSize = 13
  local t227 = Enum.Font.GothamBold
  t219.Font = t227
  t219.AutoButtonColor = true
  local t230 = UDim2.new(1, 0, 0, 36)
  t219.Size = t230
  local t231 = t220("TextButton", t219, p216)
  v191(t231, 6)
  local t234 = v199
  local t235 = t231
  local t237 = v54.Colors.Primary
  t234(t235, t237, 1)
  t231.Activated:Connect(function(...)
    local v241, v245, v249, v250
    local t240 = v60.Statistics
    local t243 = t240.Events
    local t244 = __clyde_vm_op68(t243, 1)
    t240.Events = t244
    if p218 or nil then
      local t247, t248 = pcall(p218 or nil)
      v249 = t248
      v250 = t247
      if not v250 then
        warn("[Button Error]", v249)
      end
    end
    return
  end)
  return t231
end
local function v270(p255, ...)
  local v261, v267
  local t257 = math.floor
  local t258 = p255
  local t259 = __clyde_vm_op71(t258, 60)
  local t260 = t257(t259)
  local t263 = math.floor
  local t264 = p255
  local t265 = __clyde_vm_op72(t264, 60)
  local t266 = t263(t265)
  return string.format("%02d:%02d", t260, t266)
end
local function v420(...)
  local v272, v280, v294, v309, v330, v349, v358, v367, v376
  v272 = (v33 or nil):FindFirstChild("TestInterface")
  if v272 then
    v272:Destroy()
  end
  local t274 = { Name = "TestInterface", ResetOnSpawn = false }
  local t275 = v182
  local t278 = Enum.ZIndexBehavior.Sibling
  t274.ZIndexBehavior = t278
  v280 = t275("ScreenGui", t274, v33 or nil)
  local t281 = { Name = "Main" }
  local t282 = v182
  local t285 = UDim2.fromOffset(460, 340)
  t281.Size = t285
  local t287 = UDim2.new
  local t288 = -230
  local t289 = -170
  local t290 = t287(0.5, t288, 0.5, t289)
  t281.Position = t290
  local t292 = v54.Colors.Background
  t281.BackgroundColor3 = t292
  t281.BorderSizePixel = 0
  local t293 = t282("Frame", t281, v280)
  v191(t293, 12)
  local t296 = v199
  local t297 = t293
  local t299 = v54.Colors.Primary
  t296(t297, t299, 1.5)
  local t301 = {}
  local t302 = v182
  local t305 = UDim2.new(1, 0, 0, 48)
  t301.Size = t305
  local t307 = v54.Colors.Secondary
  t301.BackgroundColor3 = t307
  t301.BorderSizePixel = 0
  local t308 = t302("Frame", t301, t293)
  v191(t308, 12)
  local t311 = v215
  local t312 = t308
  local t315 = UDim2.new(0.7, 0, 1, 0)
  local t317 = UDim2.fromOffset
  t311(t312, "SYSTEM MONITOR", t315, t317(18, 0))
  local t319 = {}
  local t320 = v182
  local t322 = UDim2.new
  local t323 = -36
  local t324 = -110
  local t325 = t322(1, t323, 1, t324)
  t319.Size = t325
  local t328 = UDim2.fromOffset(18, 65)
  t319.Position = t328
  t319.BackgroundTransparency = 1
  local t329 = t320("Frame", t319, t293)
  local t331 = {}
  local t332 = v182
  local t335 = UDim.new(0, 8)
  t331.Padding = t335
  local t338 = Enum.SortOrder.LayoutOrder
  t331.SortOrder = t338
  t332("UIListLayout", t331, t329)
  local t341 = v215
  local t342 = t329
  local t345 = UDim2.new(1, 0, 0, 25)
  local t347 = UDim2.new
  v349 = t341(t342, "Status: Initializing...", t345, t347())
  local t350 = v215
  local t351 = t329
  local t354 = UDim2.new(1, 0, 0, 25)
  local t356 = UDim2.new
  v358 = t350(t351, "Players: 0", t354, t356())
  local t359 = v215
  local t360 = t329
  local t363 = UDim2.new(1, 0, 0, 25)
  local t365 = UDim2.new
  v367 = t359(t360, "Updates: 0", t363, t365())
  local t368 = v215
  local t369 = t329
  local t372 = UDim2.new(1, 0, 0, 25)
  local t374 = UDim2.new
  v376 = t368(t369, "Uptime: 00:00", t372, t374())
  v254(t329, "Refresh Statistics", function(...)
    local v378, v382
    local t377 = v60.Statistics
    local t380 = t377.Updates
    local t381 = __clyde_vm_op68(t380, 1)
    t377.Updates = t381
    return
  end)
  v254(t329, "Close Interface", function(...)
    v92()
    ;(v280 or nil):Destroy()
    return
  end)
  local function v418(...)
    local v392, v397, v401, v407, v417
    if not (v280 or nil).Parent then
      return
    end
    local t391 = #(v2 or nil):GetPlayers()
    local t395 = v54.Enabled and "Running" or "Disabled"
    local t396 = __clyde_vm_op74("Status: ", t395)
    ;(v349 or nil).Text = t396
    local t399 = tostring(t391)
    local t400 = __clyde_vm_op74("Players: ", t399)
    ;(v358 or nil).Text = t400
    local t402 = tostring
    local t404 = v60.Statistics.Updates
    local t405 = t402(t404)
    local t406 = __clyde_vm_op74("Updates: ", t405)
    ;(v367 or nil).Text = t406
    local t408 = v270
    local t411 = os.clock()
    local t413 = v60.Statistics.StartTime
    local t414 = __clyde_vm_op69(t411, t413)
    local t415 = t408(t414)
    local t416 = __clyde_vm_op74("Uptime: ", t415)
    ;(v376 or nil).Text = t416
    return
  end
  local interface = { Gui = v280, Main = t293, Refresh = v418 }
  return interface
end
local function v450(...)
  local t421 = v70
  local t422 = (v2 or nil).PlayerAdded
  t421(t422:Connect(function(p423, ...)
    local v425, v429
    local t424 = v60.Statistics
    local t427 = t424.Events
    local t428 = __clyde_vm_op68(t427, 1)
    t424.Events = t428
    local t430 = v64
    local t431 = p423.Name
    t430("Player joined:", t431)
    return
  end))
  local t434 = v70
  local t435 = (v2 or nil).PlayerRemoving
  t434(t435:Connect(function(p436, ...)
    local v438, v442
    local t437 = v60.Statistics
    local t440 = t437.Events
    local t441 = __clyde_vm_op68(t440, 1)
    t437.Events = t441
    local t444 = v60.Cache
    local t445 = p436.UserId
    t444[t445] = nil
    local t446 = v64
    local t447 = p436.Name
    t446("Player left:", t447)
    return
  end))
  return
end
local function v466(...)
  local t451 = v70
  local t452 = (v31 or nil).CharacterAdded
  t451(t452:Connect(function(p453, ...)
    local v455, v459, v461
    local t454 = v60.Statistics
    local t457 = t454.Events
    local t458 = __clyde_vm_op68(t457, 1)
    t454.Events = t458
    v461 = p453:WaitForChild("Humanoid", 10)
    if v461 then
      local t462 = v64
      local t463 = p453.Name
      t462("Character loaded:", t463)
    end
    return
  end))
  return
end
local function v510(...)
  local v468, v473, v474, v475, v476, v477, v482, v483, v486, v489, v490, v493, v496, v497, v500, v502, v503, v506
  local workspaceStats = { Parts = 0, Models = 0, Folders = 0, Other = 0 }
  v468 = workspaceStats
  v475, v474, v473 = ipairs((v23 or nil):GetDescendants())
  local t507 = v475
  if type(t507) == "table" then
    local t508, t509 = pcall(getmetatable, t507)
    if t508 and type(t509) == "table" and t509.__iter then
      v475 = t509.__iter(t507)
    elseif t508 and type(t509) == "table" and t509.__call then

    else
      v475 = next
      v474 = t507
      v473 = nil
    end
  end
  while true do
    local t478, t479 = v475(v474, v473)
    v477 = t479
    v476 = t478
    v473 = v476
    if v476 ~= nil then
      if v477:IsA("BasePart") then
        local t481 = v468
        v482 = t481
        v483 = "Parts"
        local t484 = t481.Parts
        v486 = __clyde_vm_op68(t484, 1)
        v482[v483] = v486
      else
        if v477:IsA("Model") then
          local t488 = v468
          v489 = t488
          v490 = "Models"
          local t491 = t488.Models
          v493 = __clyde_vm_op68(t491, 1)
          v489[v490] = v493
        else
          if v477:IsA("Folder") then
            local t495 = v468
            v496 = t495
            v497 = "Folders"
            local t498 = t495.Folders
            v500 = __clyde_vm_op68(t498, 1)
            v496[v497] = v500
          else
            local t501 = v468
            v502 = t501
            v503 = "Other"
            local t504 = t501.Other
            v506 = __clyde_vm_op68(t504, 1)
            v502[v503] = v506
          end
        end
      end
    else
      break
    end
  end
  return v468
end
local function v518(...)
  local v512, v514
  local t511 = (v31 or nil).Character
  v514 = v99(t511)
  if not v514 then
    return {}
  end
  local t515 = v157
  local t516 = v514.Position
  local t517 = v54.MaxDistance
  return t515(t516, t517)
end
local function v545(...)
  local v520, v538, v542, v543
  local t519 = v510()
  local t521 = {}
  local t522 = (v17 or nil):GenerateGUID(false)
  t521.Session = t522
  local t523 = (v31 or nil).Name
  t521.Player = t523
  local t524 = (v31 or nil).UserId
  t521.UserId = t524
  local t527 = os.time()
  t521.Timestamp = t527
  local t530 = os.clock()
  local t532 = v60.Statistics.StartTime
  local t533 = __clyde_vm_op69(t530, t532)
  t521.Runtime = t533
  local t535 = v60.Statistics.Events
  t521.Events = t535
  local t537 = v60.Statistics.Updates
  t521.Updates = t537
  t521.Workspace = t519
  v538 = t521
  v543, v542 = pcall(function(...)
    return (v17 or nil):JSONEncode(v538)
  end)
  if v543 then
    v64("Session report generated:", v542)
  end
  return v538
end
local function v578(...)
  local v552, v559
  if v60.Initialized then
    return false
  end
  ;(v60 or nil).Initialized = true
  v64("Initializing system...")
  v450()
  v466()
  v552 = v420()
  local t553 = v70
  local t554 = (v5 or nil).Heartbeat
  t553(t554:Connect(function(p555, ...)
    local v556
    local t557 = v60.Cache
    t557.LastDelta = p555
    return
  end))
  v559 = 0
  local t560 = v70
  local t561 = (v5 or nil).Heartbeat
  t560(t561:Connect(function(p562, ...)
    local v569, v570, v573
    local t563 = v559 or nil
    local t564 = p562
    v559 = __clyde_vm_op68(t563, t564)
    local t566 = v559 or nil
    local t567 = v54.UpdateRate
    if t566 >= t567 then
      v559 = 0
      local t568 = v60.Statistics
      v569 = t568
      v570 = "Updates"
      local t571 = t568.Updates
      v573 = __clyde_vm_op68(t571, 1)
      v569[v570] = v573
      ;(v552 or nil).Refresh()
    end
    return
  end))
  v64("System initialized successfully")
  return true
end
local function v584(...)
  if not v60.Initialized then
    return
  end
  v545()
  v92()
  ;(v60 or nil).Initialized = false
  v64("System shutdown complete")
  return
end
v578()
task.delay(30, function(...)
  local v590, v592
  if v60.Initialized then
    v590 = v518()
    v592 = #v590
    local t593 = v60.Statistics
    t593.PlayersDetected = v592
    local t594 = v64
    local t595 = #v590
    t594("Nearby players:", t595)
  end
  return
end)
return
