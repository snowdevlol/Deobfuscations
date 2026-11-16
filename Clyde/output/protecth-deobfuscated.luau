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
local v0, v1, tweenService, userInputService, replicatedStorageService, v5, lightingService, v7, collectionService, starterGuiService, v10, v11, v14, v17
v0 = game:GetService("Players")
v1 = game:GetService("RunService")
tweenService = game:GetService("TweenService")
userInputService = game:GetService("UserInputService")
replicatedStorageService = game:GetService("ReplicatedStorage")
v5 = game:GetService("HttpService")
lightingService = game:GetService("Lighting")
v7 = game:GetService("Workspace")
collectionService = game:GetService("CollectionService")
starterGuiService = game:GetService("StarterGui")
v10 = v0.LocalPlayer
v11 = v10:WaitForChild("PlayerGui")
local settings = { Enabled = true, Debug = false, UpdateRate = 0.15, MaxDistance = 1000 }
local t13 = { Primary = Color3.fromRGB(255, 116, 17), Secondary = Color3.fromRGB(25, 25, 30), Background = Color3.fromRGB(12, 12, 16), Text = Color3.fromRGB(245, 245, 245), Success = Color3.fromRGB(65, 200, 120), Error = Color3.fromRGB(230, 75, 75) }
settings.Colors = t13
v14 = settings
local system = { Initialized = false, Connections = {}, Objects = {}, Cache = {} }
local statistics = { Updates = 0, Events = 0, PlayersDetected = 0, StartTime = os.clock() }
system.Statistics = statistics
v17 = system
local function v18(...)
  if v14.Debug then
    print("[System]", ...)
  end
  return
end
local function v20(p19, ...)
  table.insert(v17.Connections, p19)
  return p19
end
local function v33(...)
  local v24, v25, v26, v27, v28
  local t21, t22, t23 = ipairs(v17.Connections)
  v24 = t23
  v25 = t22
  v26 = t21
  if type(v26) == "table" then
    local t31, t32 = pcall(getmetatable, v26)
    if t31 and type(t32) == "table" and t32.__iter then
      v26 = t32.__iter(v26)
    elseif t31 and type(t32) == "table" and t32.__call then

    else
      v26, v25, v24 = next, v26, nil
    end
  end
  while true do
    local t29, t30 = v26(v25, v24)
    v28 = t30
    v27 = t29
    v24 = v27
    if v27 ~= nil then
      if v28.Connected then
        v28:Disconnect()
      end
    else
      break
    end
  end
  table.clear(v17.Connections)
  return
end
local function v35(p34, ...)
  if not p34 then
    return nil
  end
  return p34.Character
end
local function v37(p36, ...)
  if not p36 then
    return nil
  end
  return p36:FindFirstChildOfClass("Humanoid")
end
local function v39(p38, ...)
  if not p38 then
    return nil
  end
  return p38:FindFirstChild("HumanoidRootPart")
end
local function v45(p40, ...)
  local v41, v42, v43
  v41 = v35(p40)
  v42 = v37(v41)
  v43 = v39(v41)
  local playerData = { Name = p40.Name, DisplayName = p40.DisplayName, UserId = p40.UserId, Character = v41, Humanoid = v42, RootPart = v43, Health = v42 and v42.Health or 0, MaxHealth = v42 and v42.MaxHealth or 0, Position = v43 and v43.Position or Vector3.zero, IsAlive = v42 ~= nil and v42.Health > 0 }
  return playerData
end
local function v69(p46, p47, ...)
  local v48, v52, v53, v54, v55, v56, v59, v63, v64
  v48 = {}
  local t49, t50, t51 = ipairs((v0 or nil):GetPlayers())
  v52 = t51
  v53 = t50
  v54 = t49
  if type(v54) == "table" then
    local t67, t68 = pcall(getmetatable, v54)
    if t67 and type(t68) == "table" and t68.__iter then
      v54 = t68.__iter(v54)
    elseif t67 and type(t68) == "table" and t68.__call then

    else
      v54, v53, v52 = next, v54, nil
    end
  end
  while true do
    local t57, t58 = v54(v53, v52)
    v56 = t58
    v55 = t57
    v52 = v55
    if v55 ~= nil then
      if v56 ~= (v10 or nil) then
        v59 = v45(v56)
        if v59.IsAlive then
          local t60 = v59.Position
          local t61 = p46
          local t62 = __clyde_vm_op69(t60, t61)
          v63 = t62.Magnitude
          if v63 <= p47 then
            v64 = v63
            v59.Distance = v64
            table.insert(v48, v59)
          end
        end
      end
    else
      break
    end
  end
  table.sort(v48, function(p65, p66, ...)
    return p65.Distance < p66.Distance
  end)
  return v48
end
local function v88(p70, p71, p72, ...)
  local v73, v77, v78, v79, v80, v81, v84, v85
  v73 = Instance.new(p70)
  local t74, t75, t76 = pairs(p71 or {})
  v77 = t76
  v78 = t75
  v79 = t74
  if type(v79) == "table" then
    local t86, t87 = pcall(getmetatable, v79)
    if t86 and type(t87) == "table" and t87.__iter then
      v79 = t87.__iter(v79)
    elseif t86 and type(t87) == "table" and t87.__call then

    else
      v79, v78, v77 = next, v79, nil
    end
  end
  while true do
    local t82, t83 = v79(v78, v77)
    v81 = t83
    v80 = t82
    v77 = v80
    if v80 ~= nil then
      v84 = v81
      v73[v80] = v84
    else
      break
    end
  end
  if p72 then
    v85 = p72
    v73.Parent = v85
  end
  return v73
end
local function v93(p89, p90, ...)
  local t91 = {}
  local t92 = v88
  t91.CornerRadius = UDim.new(0, p90 or 8)
  return t92("UICorner", t91, p89)
end
local function v98(p94, p95, p96, ...)
  local strokeConfig = { Color = p95 or v14.Colors.Primary, Thickness = p96 or 1, Transparency = 0.15 }
  return v88("UIStroke", strokeConfig, p94)
end
local function v104(p99, p100, p101, p102, ...)
  local labelConfig = { BackgroundTransparency = 1, Text = p100 or "", TextColor3 = v14.Colors.Text, TextSize = 14, Font = Enum.Font.GothamMedium, Size = p101, Position = p102, TextXAlignment = Enum.TextXAlignment.Left }
  return v88("TextLabel", labelConfig, p99)
end
local function v121(p105, p106, p107, ...)
  local v110
  local labelConfig = { BackgroundColor3 = v14.Colors.Secondary, Text = p106, TextColor3 = v14.Colors.Text, TextSize = 13, Font = Enum.Font.GothamBold, AutoButtonColor = true }
  local t109 = v88
  labelConfig.Size = UDim2.new(1, 0, 0, 36)
  v110 = t109("TextButton", labelConfig, p105)
  v93(v110, 6)
  v98(v110, v14.Colors.Primary, 1)
  v110.Activated:Connect(function(...)
    local v112, v116, v119, v120
    local t111 = v17.Statistics
    local t114 = t111.Events
    local t115 = __clyde_vm_op68(t114, 1)
    t111.Events = t115
    if p107 or nil then
      local t117, t118 = pcall(p107 or nil)
      v119 = t118
      v120 = t117
      if not v120 then
        warn("[Button Error]", v119)
      end
    end
    return
  end)
  return v110
end
local function v131(p122, ...)
  local v126, v130
  local t123 = math.floor
  local t124 = p122
  local t125 = __clyde_vm_op71(t124, 60)
  v126 = t123(t125)
  local t127 = math.floor
  local t128 = p122
  local t129 = __clyde_vm_op72(t128, 60)
  v130 = t127(t129)
  return string.format("%02d:%02d", v126, v130)
end
local function v178(...)
  local v132, v134, v137, v140, v143, v146, v147, v148, v149, v150, v157, v158
  v132 = (v11 or nil):FindFirstChild("TestInterface")
  if v132 then
    v132:Destroy()
  end
  local t133 = { Name = "TestInterface", ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }
  v134 = v88("ScreenGui", t133, v11 or nil)
  local t135 = { Name = "Main" }
  local t136 = v88
  t135.Size = UDim2.fromOffset(460, 340)
  t135.Position = UDim2.new(0.5, -230, 0.5, -170)
  t135.BackgroundColor3 = v14.Colors.Background
  t135.BorderSizePixel = 0
  v137 = t136("Frame", t135, v134)
  v93(v137, 12)
  v98(v137, v14.Colors.Primary, 1.5)
  local t138 = {}
  local t139 = v88
  t138.Size = UDim2.new(1, 0, 0, 48)
  t138.BackgroundColor3 = v14.Colors.Secondary
  t138.BorderSizePixel = 0
  v140 = t139("Frame", t138, v137)
  v93(v140, 12)
  v104(v140, "SYSTEM MONITOR", UDim2.new(0.7, 0, 1, 0), UDim2.fromOffset(18, 0))
  local t141 = {}
  local t142 = v88
  t141.Size = UDim2.new(1, -36, 1, -110)
  t141.Position = UDim2.fromOffset(18, 65)
  t141.BackgroundTransparency = 1
  v143 = t142("Frame", t141, v137)
  local t144 = {}
  local t145 = v88
  t144.Padding = UDim.new(0, 8)
  t144.SortOrder = Enum.SortOrder.LayoutOrder
  v146 = t145("UIListLayout", t144, v143)
  v147 = v104(v143, "Status: Initializing...", UDim2.new(1, 0, 0, 25), UDim2.new())
  v148 = v104(v143, "Players: 0", UDim2.new(1, 0, 0, 25), UDim2.new())
  v149 = v104(v143, "Updates: 0", UDim2.new(1, 0, 0, 25), UDim2.new())
  v150 = v104(v143, "Uptime: 00:00", UDim2.new(1, 0, 0, 25), UDim2.new())
  v157 = v121(v143, "Refresh Statistics", function(...)
    local v152, v156
    local t151 = v17.Statistics
    local t154 = t151.Updates
    local t155 = __clyde_vm_op68(t154, 1)
    t151.Updates = t155
    return
  end)
  v158 = v121(v143, "Close Interface", function(...)
    v33()
    ;(v134 or nil):Destroy()
    return
  end)
  local function v176(...)
    local v159, v162, v165, v168, v175
    if not (v134 or nil).Parent then
      return
    end
    v159 = #(v0 or nil):GetPlayers()
    local t160 = v14.Enabled and "Running" or "Disabled"
    local t161 = __clyde_vm_op74("Status: ", t160)
    ;(v147 or nil).Text = t161
    local t163 = tostring(v159)
    local t164 = __clyde_vm_op74("Players: ", t163)
    ;(v148 or nil).Text = t164
    local t166 = tostring(v17.Statistics.Updates)
    local t167 = __clyde_vm_op74("Updates: ", t166)
    ;(v149 or nil).Text = t167
    local t169 = v131
    local t170 = os.clock()
    local t171 = v17.Statistics.StartTime
    local t172 = __clyde_vm_op69(t170, t171)
    local t173 = t169(t172)
    local t174 = __clyde_vm_op74("Uptime: ", t173)
    ;(v150 or nil).Text = t174
    return
  end
  local interface = { Gui = v134, Main = v137, Refresh = v176 }
  return interface
end
local function v194(...)
  v20((v0 or nil).PlayerAdded:Connect(function(p179, ...)
    local v181, v185
    local t180 = v17.Statistics
    local t183 = t180.Events
    local t184 = __clyde_vm_op68(t183, 1)
    t180.Events = t184
    v18("Player joined:", p179.Name)
    return
  end))
  v20((v0 or nil).PlayerRemoving:Connect(function(p186, ...)
    local v188, v192
    local t187 = v17.Statistics
    local t190 = t187.Events
    local t191 = __clyde_vm_op68(t190, 1)
    t187.Events = t191
    v17.Cache[p186.UserId] = nil
    v18("Player left:", p186.Name)
    return
  end))
  return
end
local function v203(...)
  v20((v10 or nil).CharacterAdded:Connect(function(p195, ...)
    local v197, v201, v202
    local t196 = v17.Statistics
    local t199 = t196.Events
    local t200 = __clyde_vm_op68(t199, 1)
    t196.Events = t200
    v202 = p195:WaitForChild("Humanoid", 10)
    if v202 then
      v18("Character loaded:", p195.Name)
    end
    return
  end))
  return
end
local function v242(...)
  local v205, v209, v210, v211, v212, v213, v217, v218, v221, v223, v224, v227, v229, v230, v233, v235, v236, v239
  local workspaceStats = { Parts = 0, Models = 0, Folders = 0, Other = 0 }
  v205 = workspaceStats
  local t206, t207, t208 = ipairs((v7 or nil):GetDescendants())
  v209 = t208
  v210 = t207
  v211 = t206
  if type(v211) == "table" then
    local t240, t241 = pcall(getmetatable, v211)
    if t240 and type(t241) == "table" and t241.__iter then
      v211 = t241.__iter(v211)
    elseif t240 and type(t241) == "table" and t241.__call then

    else
      v211, v210, v209 = next, v211, nil
    end
  end
  while true do
    local t214, t215 = v211(v210, v209)
    v213 = t215
    v212 = t214
    v209 = v212
    if v212 ~= nil then
      if v213:IsA("BasePart") then
        local t216 = v205
        v217 = t216
        v218 = "Parts"
        local t219 = t216.Parts
        local t220 = __clyde_vm_op68(t219, 1)
        v221 = t220
        v217[v218] = v221
      elseif v213:IsA("Model") then
        local t222 = v205
        v223 = t222
        v224 = "Models"
        local t225 = t222.Models
        local t226 = __clyde_vm_op68(t225, 1)
        v227 = t226
        v223[v224] = v227
      elseif v213:IsA("Folder") then
        local t228 = v205
        v229 = t228
        v230 = "Folders"
        local t231 = t228.Folders
        local t232 = __clyde_vm_op68(t231, 1)
        v233 = t232
        v229[v230] = v233
      else
        local t234 = v205
        v235 = t234
        v236 = "Other"
        local t237 = t234.Other
        local t238 = __clyde_vm_op68(t237, 1)
        v239 = t238
        v235[v236] = v239
      end
    else
      break
    end
  end
  return v205
end
local function v245(...)
  local v243, v244
  v243 = (v10 or nil).Character
  v244 = v39(v243)
  if not v244 then
    return {}
  end
  return v69(v244.Position, v14.MaxDistance)
end
local function v256(...)
  local v246, v251, v254, v255
  v246 = v242()
  local sessionReport = { Session = (v5 or nil):GenerateGUID(false), Player = (v10 or nil).Name, UserId = (v10 or nil).UserId, Timestamp = os.time() }
  local t248 = os.clock()
  local t249 = v17.Statistics.StartTime
  local t250 = __clyde_vm_op69(t248, t249)
  sessionReport.Runtime = t250
  sessionReport.Events = v17.Statistics.Events
  sessionReport.Updates = v17.Statistics.Updates
  sessionReport.Workspace = v246
  v251 = sessionReport
  local t252, t253 = pcall(function(...)
    return (v5 or nil):JSONEncode(v251)
  end)
  v254 = t253
  v255 = t252
  if v255 then
    v18("Session report generated:", v254)
  end
  return v251
end
local function v272(...)
  local v258, v261
  if v17.Initialized then
    return false
  end
  ;(v17 or nil).Initialized = true
  v18("Initializing system...")
  v194()
  v203()
  v258 = v178()
  v20((v1 or nil).Heartbeat:Connect(function(p259, ...)
    local v260
    v17.Cache.LastDelta = p259
    return
  end))
  v261 = 0
  v20((v1 or nil).Heartbeat:Connect(function(p262, ...)
    local v267, v268, v271
    local t263 = v261 or nil
    local t264 = p262
    local t265 = __clyde_vm_op68(t263, t264)
    v261 = t265
    if (v261 or nil) >= v14.UpdateRate then
      v261 = 0
      local t266 = v17.Statistics
      v267 = t266
      v268 = "Updates"
      local t269 = t266.Updates
      local t270 = __clyde_vm_op68(t269, 1)
      v271 = t270
      v267[v268] = v271
      ;(v258 or nil).Refresh()
    end
    return
  end))
  v18("System initialized successfully")
  return true
end
local function v274(...)
  if not v17.Initialized then
    return
  end
  v256()
  v33()
  ;(v17 or nil).Initialized = false
  v18("System shutdown complete")
  return
end
v272()
task.delay(30, function(...)
  local v275, v276
  if v17.Initialized then
    v275 = v245()
    v276 = #v275
    v17.Statistics.PlayersDetected = v276
    v18("Nearby players:", #v275)
  end
  return
end)
return
