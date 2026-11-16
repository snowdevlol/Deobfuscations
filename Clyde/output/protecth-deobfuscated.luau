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
local function v91(...)
  local v76, v77, v78, v79, v80
  local t71 = ipairs
  local t72 = v60.Connections
  local t73, t74, t75 = t71(t72)
  v76 = t75
  v77 = t74
  v78 = t73
  if type(v78) == "table" then
    local t89, t90 = pcall(getmetatable, v78)
    if t89 and type(t90) == "table" and t90.__iter then
      v78 = t90.__iter(v78)
    elseif t89 and type(t90) == "table" and t90.__call then

    else
      v78, v77, v76 = next, v78, nil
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
local function v94(p92, ...)
  if not p92 then
    return nil
  end
  return p92.Character
end
local function v96(p95, ...)
  if not p95 then
    return nil
  end
  return p95:FindFirstChildOfClass("Humanoid")
end
local function v98(p97, ...)
  if not p97 then
    return nil
  end
  return p97:FindFirstChild("HumanoidRootPart")
end
local function v118(p99, ...)
  local v101, v103, v105
  local t100 = v94(p99)
  local t102 = v96(t100)
  local t104 = v98(t100)
  local t106 = {}
  local t107 = p99.Name
  t106.Name = t107
  local t108 = p99.DisplayName
  t106.DisplayName = t108
  local t109 = p99.UserId
  t106.UserId = t109
  t106.Character = t100
  t106.Humanoid = t102
  t106.RootPart = t104
  local t111 = t102 and t102.Health or 0
  t106.Health = t111
  local t113 = t102 and t102.MaxHealth or 0
  t106.MaxHealth = t113
  local t115 = t104 and t104.Position or Vector3.zero
  t106.Position = t115
  local t117 = t102 ~= nil and t102.Health > 0
  t106.IsAlive = t117
  return t106
end
local function v155(p119, p120, ...)
  local v121, v126, v127, v128, v129, v130, v134, v140, v141
  v121 = {}
  local t123, t124, t125 = ipairs((v2 or nil):GetPlayers())
  v126 = t125
  v127 = t124
  v128 = t123
  if type(v128) == "table" then
    local t153, t154 = pcall(getmetatable, v128)
    if t153 and type(t154) == "table" and t154.__iter then
      v128 = t154.__iter(v128)
    elseif t153 and type(t154) == "table" and t154.__call then

    else
      v128, v127, v126 = next, v128, nil
    end
  end
  while true do
    local t131, t132 = v128(v127, v126)
    v130 = t132
    v129 = t131
    v126 = v129
    if v129 ~= nil then
      if v130 ~= (v31 or nil) then
        v134 = v118(v130)
        if v134.IsAlive then
          local t136 = v134.Position
          local t137 = p119
          v140 = __clyde_vm_op69(t136, t137).Magnitude
          if v140 <= p120 then
            v141 = v140
            v134.Distance = v141
            table.insert(v121, v134)
          end
        end
      end
    else
      break
    end
  end
  table.sort(v121, function(p147, p148, ...)
    local t149 = p147.Distance
    local t150 = p148.Distance
    return t149 < t150
  end)
  return v121
end
local function v179(p156, p157, p158, ...)
  local v162, v168, v169, v170, v171, v172, v175, v176
  v162 = Instance.new(p156)
  local t163 = pairs
  local t164 = p157 or {}
  local t165, t166, t167 = t163(t164)
  v168 = t167
  v169 = t166
  v170 = t165
  if type(v170) == "table" then
    local t177, t178 = pcall(getmetatable, v170)
    if t177 and type(t178) == "table" and t178.__iter then
      v170 = t178.__iter(v170)
    elseif t177 and type(t178) == "table" and t178.__call then

    else
      v170, v169, v168 = next, v170, nil
    end
  end
  while true do
    local t173, t174 = v170(v169, v168)
    v172 = t174
    v171 = t173
    v168 = v171
    if v171 ~= nil then
      v175 = v172
      v162[v171] = v175
    else
      break
    end
  end
  if p158 then
    v176 = p158
    v162.Parent = v176
  end
  return v162
end
local function v188(p180, p181, ...)
  local t182 = {}
  local t183 = v179
  local t185 = UDim.new
  local t186 = p181 or 8
  local t187 = t185(0, t186)
  t182.CornerRadius = t187
  return t183("UICorner", t182, p180)
end
local function v196(p189, p190, p191, ...)
  local t192 = {}
  local t193 = v179
  local t194 = p190 or v54.Colors.Primary
  t192.Color = t194
  local t195 = p191 or 1
  t192.Thickness = t195
  t192.Transparency = 0.15
  return t193("UIStroke", t192, p189)
end
local function v212(p197, p198, p199, p200, ...)
  local t201 = { BackgroundTransparency = 1 }
  local t202 = v179
  local t203 = p198 or ""
  t201.Text = t203
  local t205 = v54.Colors.Text
  t201.TextColor3 = t205
  t201.TextSize = 14
  local t208 = Enum.Font.GothamMedium
  t201.Font = t208
  t201.Size = p199
  t201.Position = p200
  local t211 = Enum.TextXAlignment.Left
  t201.TextXAlignment = t211
  return t202("TextLabel", t201, p197)
end
local function v251(p213, p214, p215, ...)
  local v229
  local t216 = {}
  local t217 = v179
  local t219 = v54.Colors.Secondary
  t216.BackgroundColor3 = t219
  t216.Text = p214
  local t221 = v54.Colors.Text
  t216.TextColor3 = t221
  t216.TextSize = 13
  local t224 = Enum.Font.GothamBold
  t216.Font = t224
  t216.AutoButtonColor = true
  local t227 = UDim2.new(1, 0, 0, 36)
  t216.Size = t227
  local t228 = t217("TextButton", t216, p213)
  v188(t228, 6)
  local t231 = v196
  local t232 = t228
  local t234 = v54.Colors.Primary
  t231(t232, t234, 1)
  t228.Activated:Connect(function(...)
    local v238, v242, v246, v247
    local t237 = v60.Statistics
    local t240 = t237.Events
    local t241 = __clyde_vm_op68(t240, 1)
    t237.Events = t241
    if p215 or nil then
      local t244, t245 = pcall(p215 or nil)
      v246 = t245
      v247 = t244
      if not v247 then
        warn("[Button Error]", v246)
      end
    end
    return
  end)
  return t228
end
local function v267(p252, ...)
  local v258, v264
  local t254 = math.floor
  local t255 = p252
  local t256 = __clyde_vm_op71(t255, 60)
  local t257 = t254(t256)
  local t260 = math.floor
  local t261 = p252
  local t262 = __clyde_vm_op72(t261, 60)
  local t263 = t260(t262)
  return string.format("%02d:%02d", t257, t263)
end
local function v417(...)
  local v269, v277, v291, v306, v327, v346, v355, v364, v373
  v269 = (v33 or nil):FindFirstChild("TestInterface")
  if v269 then
    v269:Destroy()
  end
  local t271 = { Name = "TestInterface", ResetOnSpawn = false }
  local t272 = v179
  local t275 = Enum.ZIndexBehavior.Sibling
  t271.ZIndexBehavior = t275
  v277 = t272("ScreenGui", t271, v33 or nil)
  local t278 = { Name = "Main" }
  local t279 = v179
  local t282 = UDim2.fromOffset(460, 340)
  t278.Size = t282
  local t284 = UDim2.new
  local t285 = -230
  local t286 = -170
  local t287 = t284(0.5, t285, 0.5, t286)
  t278.Position = t287
  local t289 = v54.Colors.Background
  t278.BackgroundColor3 = t289
  t278.BorderSizePixel = 0
  local t290 = t279("Frame", t278, v277)
  v188(t290, 12)
  local t293 = v196
  local t294 = t290
  local t296 = v54.Colors.Primary
  t293(t294, t296, 1.5)
  local t298 = {}
  local t299 = v179
  local t302 = UDim2.new(1, 0, 0, 48)
  t298.Size = t302
  local t304 = v54.Colors.Secondary
  t298.BackgroundColor3 = t304
  t298.BorderSizePixel = 0
  local t305 = t299("Frame", t298, t290)
  v188(t305, 12)
  local t308 = v212
  local t309 = t305
  local t312 = UDim2.new(0.7, 0, 1, 0)
  local t314 = UDim2.fromOffset
  t308(t309, "SYSTEM MONITOR", t312, t314(18, 0))
  local t316 = {}
  local t317 = v179
  local t319 = UDim2.new
  local t320 = -36
  local t321 = -110
  local t322 = t319(1, t320, 1, t321)
  t316.Size = t322
  local t325 = UDim2.fromOffset(18, 65)
  t316.Position = t325
  t316.BackgroundTransparency = 1
  local t326 = t317("Frame", t316, t290)
  local t328 = {}
  local t329 = v179
  local t332 = UDim.new(0, 8)
  t328.Padding = t332
  local t335 = Enum.SortOrder.LayoutOrder
  t328.SortOrder = t335
  t329("UIListLayout", t328, t326)
  local t338 = v212
  local t339 = t326
  local t342 = UDim2.new(1, 0, 0, 25)
  local t344 = UDim2.new
  v346 = t338(t339, "Status: Initializing...", t342, t344())
  local t347 = v212
  local t348 = t326
  local t351 = UDim2.new(1, 0, 0, 25)
  local t353 = UDim2.new
  v355 = t347(t348, "Players: 0", t351, t353())
  local t356 = v212
  local t357 = t326
  local t360 = UDim2.new(1, 0, 0, 25)
  local t362 = UDim2.new
  v364 = t356(t357, "Updates: 0", t360, t362())
  local t365 = v212
  local t366 = t326
  local t369 = UDim2.new(1, 0, 0, 25)
  local t371 = UDim2.new
  v373 = t365(t366, "Uptime: 00:00", t369, t371())
  v251(t326, "Refresh Statistics", function(...)
    local v375, v379
    local t374 = v60.Statistics
    local t377 = t374.Updates
    local t378 = __clyde_vm_op68(t377, 1)
    t374.Updates = t378
    return
  end)
  v251(t326, "Close Interface", function(...)
    v91()
    ;(v277 or nil):Destroy()
    return
  end)
  local function v415(...)
    local v389, v394, v398, v404, v414
    if not (v277 or nil).Parent then
      return
    end
    local t388 = #(v2 or nil):GetPlayers()
    local t392 = v54.Enabled and "Running" or "Disabled"
    local t393 = __clyde_vm_op74("Status: ", t392)
    ;(v346 or nil).Text = t393
    local t396 = tostring(t388)
    local t397 = __clyde_vm_op74("Players: ", t396)
    ;(v355 or nil).Text = t397
    local t399 = tostring
    local t401 = v60.Statistics.Updates
    local t402 = t399(t401)
    local t403 = __clyde_vm_op74("Updates: ", t402)
    ;(v364 or nil).Text = t403
    local t405 = v267
    local t408 = os.clock()
    local t410 = v60.Statistics.StartTime
    local t411 = __clyde_vm_op69(t408, t410)
    local t412 = t405(t411)
    local t413 = __clyde_vm_op74("Uptime: ", t412)
    ;(v373 or nil).Text = t413
    return
  end
  local interface = { Gui = v277, Main = t290, Refresh = v415 }
  return interface
end
local function v447(...)
  local t418 = v70
  local t419 = (v2 or nil).PlayerAdded
  t418(t419:Connect(function(p420, ...)
    local v422, v426
    local t421 = v60.Statistics
    local t424 = t421.Events
    local t425 = __clyde_vm_op68(t424, 1)
    t421.Events = t425
    local t427 = v64
    local t428 = p420.Name
    t427("Player joined:", t428)
    return
  end))
  local t431 = v70
  local t432 = (v2 or nil).PlayerRemoving
  t431(t432:Connect(function(p433, ...)
    local v435, v439
    local t434 = v60.Statistics
    local t437 = t434.Events
    local t438 = __clyde_vm_op68(t437, 1)
    t434.Events = t438
    local t441 = v60.Cache
    local t442 = p433.UserId
    t441[t442] = nil
    local t443 = v64
    local t444 = p433.Name
    t443("Player left:", t444)
    return
  end))
  return
end
local function v463(...)
  local t448 = v70
  local t449 = (v31 or nil).CharacterAdded
  t448(t449:Connect(function(p450, ...)
    local v452, v456, v458
    local t451 = v60.Statistics
    local t454 = t451.Events
    local t455 = __clyde_vm_op68(t454, 1)
    t451.Events = t455
    v458 = p450:WaitForChild("Humanoid", 10)
    if v458 then
      local t459 = v64
      local t460 = p450.Name
      t459("Character loaded:", t460)
    end
    return
  end))
  return
end
local function v506(...)
  local v465, v470, v471, v472, v473, v474, v479, v480, v483, v486, v487, v490, v493, v494, v497, v499, v500, v503
  local workspaceStats = { Parts = 0, Models = 0, Folders = 0, Other = 0 }
  v465 = workspaceStats
  local t467, t468, t469 = ipairs((v23 or nil):GetDescendants())
  v470 = t469
  v471 = t468
  v472 = t467
  if type(v472) == "table" then
    local t504, t505 = pcall(getmetatable, v472)
    if t504 and type(t505) == "table" and t505.__iter then
      v472 = t505.__iter(v472)
    elseif t504 and type(t505) == "table" and t505.__call then

    else
      v472, v471, v470 = next, v472, nil
    end
  end
  while true do
    local t475, t476 = v472(v471, v470)
    v474 = t476
    v473 = t475
    v470 = v473
    if v473 ~= nil then
      if v474:IsA("BasePart") then
        local t478 = v465
        v479 = t478
        v480 = "Parts"
        local t481 = t478.Parts
        v483 = __clyde_vm_op68(t481, 1)
        v479[v480] = v483
      else
        if v474:IsA("Model") then
          local t485 = v465
          v486 = t485
          v487 = "Models"
          local t488 = t485.Models
          v490 = __clyde_vm_op68(t488, 1)
          v486[v487] = v490
        else
          if v474:IsA("Folder") then
            local t492 = v465
            v493 = t492
            v494 = "Folders"
            local t495 = t492.Folders
            v497 = __clyde_vm_op68(t495, 1)
            v493[v494] = v497
          else
            local t498 = v465
            v499 = t498
            v500 = "Other"
            local t501 = t498.Other
            v503 = __clyde_vm_op68(t501, 1)
            v499[v500] = v503
          end
        end
      end
    else
      break
    end
  end
  return v465
end
local function v514(...)
  local v508, v510
  local t507 = (v31 or nil).Character
  v510 = v98(t507)
  if not v510 then
    return {}
  end
  local t511 = v155
  local t512 = v510.Position
  local t513 = v54.MaxDistance
  return t511(t512, t513)
end
local function v541(...)
  local v516, v534, v538, v539
  local t515 = v506()
  local t517 = {}
  local t518 = (v17 or nil):GenerateGUID(false)
  t517.Session = t518
  local t519 = (v31 or nil).Name
  t517.Player = t519
  local t520 = (v31 or nil).UserId
  t517.UserId = t520
  local t523 = os.time()
  t517.Timestamp = t523
  local t526 = os.clock()
  local t528 = v60.Statistics.StartTime
  local t529 = __clyde_vm_op69(t526, t528)
  t517.Runtime = t529
  local t531 = v60.Statistics.Events
  t517.Events = t531
  local t533 = v60.Statistics.Updates
  t517.Updates = t533
  t517.Workspace = t515
  v534 = t517
  local t536, t537 = pcall(function(...)
    return (v17 or nil):JSONEncode(v534)
  end)
  v538 = t537
  v539 = t536
  if v539 then
    v64("Session report generated:", v538)
  end
  return v534
end
local function v574(...)
  local v548, v555
  if v60.Initialized then
    return false
  end
  ;(v60 or nil).Initialized = true
  v64("Initializing system...")
  v447()
  v463()
  v548 = v417()
  local t549 = v70
  local t550 = (v5 or nil).Heartbeat
  t549(t550:Connect(function(p551, ...)
    local v552
    local t553 = v60.Cache
    t553.LastDelta = p551
    return
  end))
  v555 = 0
  local t556 = v70
  local t557 = (v5 or nil).Heartbeat
  t556(t557:Connect(function(p558, ...)
    local v565, v566, v569
    local t559 = v555 or nil
    local t560 = p558
    v555 = __clyde_vm_op68(t559, t560)
    local t562 = v555 or nil
    local t563 = v54.UpdateRate
    if t562 >= t563 then
      v555 = 0
      local t564 = v60.Statistics
      v565 = t564
      v566 = "Updates"
      local t567 = t564.Updates
      v569 = __clyde_vm_op68(t567, 1)
      v565[v566] = v569
      ;(v548 or nil).Refresh()
    end
    return
  end))
  v64("System initialized successfully")
  return true
end
local function v580(...)
  if not v60.Initialized then
    return
  end
  v541()
  v91()
  ;(v60 or nil).Initialized = false
  v64("System shutdown complete")
  return
end
v574()
task.delay(30, function(...)
  local v586, v588
  if v60.Initialized then
    v586 = v514()
    v588 = #v586
    local t589 = v60.Statistics
    t589.PlayersDetected = v588
    local t590 = v64
    local t591 = #v586
    t590("Nearby players:", t591)
  end
  return
end)
return
