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
local playersService, runService, tweenService, userInputService, replicatedStorageService, httpService, lightingService, workspaceService, collectionService, starterGuiService, v10, v11, v14, v17, v18, v20, v33, v35, v37, v39, v45, v69, v88, v93, v98, v104, v121, v131, v178, v194, v203, v242, v245, v256, v272, v274
playersService = game:GetService("Players")
runService = game:GetService("RunService")
tweenService = game:GetService("TweenService")
userInputService = game:GetService("UserInputService")
replicatedStorageService = game:GetService("ReplicatedStorage")
httpService = game:GetService("HttpService")
lightingService = game:GetService("Lighting")
workspaceService = game:GetService("Workspace")
collectionService = game:GetService("CollectionService")
starterGuiService = game:GetService("StarterGui")
v10 = playersService.LocalPlayer
v11 = v10:WaitForChild("PlayerGui")
local t12 = { Enabled = true, Debug = false, UpdateRate = 0.15, MaxDistance = 1000 }
local t13 = { Primary = Color3.fromRGB(255, 116, 17), Secondary = Color3.fromRGB(25, 25, 30), Background = Color3.fromRGB(12, 12, 16), Text = Color3.fromRGB(245, 245, 245), Success = Color3.fromRGB(65, 200, 120), Error = Color3.fromRGB(230, 75, 75) }
t12.Colors = t13
v14 = t12
local t15 = { Initialized = false, Connections = {}, Objects = {}, Cache = {} }
local t16 = { Updates = 0, Events = 0, PlayersDetected = 0, StartTime = os.clock() }
t15.Statistics = t16
v17 = t15
v18 = function(...)
  if (v14 or nil).Debug then
    print("[System]", ...)
  end
  return
end
v20 = function(p19, ...)
  table.insert((v17 or nil).Connections, p19)
  return p19
end
v33 = function(...)
  local v24, v25, v26, v27, v28
  for v27, v28 in ipairs((v17 or nil).Connections) do
    if v28.Connected then
      v28:Disconnect()
    end
  end
  table.clear((v17 or nil).Connections)
  return
end
v35 = function(p34, ...)
  if not p34 then
    return nil
  end
  return p34.Character
end
v37 = function(p36, ...)
  if not p36 then
    return nil
  end
  return p36:FindFirstChildOfClass("Humanoid")
end
v39 = function(p38, ...)
  if not p38 then
    return nil
  end
  return p38:FindFirstChild("HumanoidRootPart")
end
v45 = function(p40, ...)
  local v41, v42, v43
  v41 = (v35 or nil)(p40)
  v42 = (v37 or nil)(v41)
  v43 = (v39 or nil)(v41)
  local t44 = { Name = p40.Name, DisplayName = p40.DisplayName, UserId = p40.UserId, Character = v41, Humanoid = v42, RootPart = v43, Health = v42 and v42.Health or 0, MaxHealth = v42 and v42.MaxHealth or 0, Position = v43 and v43.Position or Vector3.zero, IsAlive = v42 ~= nil and v42.Health > 0 }
  return t44
end
v69 = function(p46, p47, ...)
  local v48, v52, v53, v54, v55, v56, v59, v63, v64
  v48 = {}
  for v55, v56 in ipairs((playersService or nil):GetPlayers()) do
    if v56 ~= (v10 or nil) then
      v59 = (v45 or nil)(v56)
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
  end
  table.sort(v48, function(p65, p66, ...)
    return p65.Distance < p66.Distance
  end)
  return v48
end
v88 = function(p70, p71, p72, ...)
  local v73, v77, v78, v79, v80, v81, v84, v85
  v73 = Instance.new(p70)
  for v80, v81 in pairs(p71 or {}) do
    v84 = v81
    v73[v80] = v84
  end
  if p72 then
    v85 = p72
    v73.Parent = v85
  end
  return v73
end
v93 = function(p89, p90, ...)
  local t91 = {}
  local t92 = v88 or nil
  t91.CornerRadius = UDim.new(0, p90 or 8)
  return t92("UICorner", t91, p89)
end
v98 = function(p94, p95, p96, ...)
  local t97 = { Color = p95 or (v14 or nil).Colors.Primary, Thickness = p96 or 1, Transparency = 0.15 }
  return (v88 or nil)("UIStroke", t97, p94)
end
v104 = function(p99, p100, p101, p102, ...)
  local t103 = { BackgroundTransparency = 1, Text = p100 or "", TextColor3 = (v14 or nil).Colors.Text, TextSize = 14, Font = Enum.Font.GothamMedium, Size = p101, Position = p102, TextXAlignment = Enum.TextXAlignment.Left }
  return (v88 or nil)("TextLabel", t103, p99)
end
v121 = function(p105, p106, p107, ...)
  local v110
  local t108 = { BackgroundColor3 = (v14 or nil).Colors.Secondary, Text = p106, TextColor3 = (v14 or nil).Colors.Text, TextSize = 13, Font = Enum.Font.GothamBold, AutoButtonColor = true }
  local t109 = v88 or nil
  t108.Size = UDim2.new(1, 0, 0, 36)
  v110 = t109("TextButton", t108, p105)
  ;(v93 or nil)(v110, 6)
  ;(v98 or nil)(v110, (v14 or nil).Colors.Primary, 1)
  v110.Activated:Connect(function(...)
    local v112, v116, v119, v120
    local t111 = (v17 or nil).Statistics
    v112 = t111
    local t114 = t111.Events
    local t115 = __clyde_vm_op68(t114, 1)
    v116 = t115
    v112.Events = v116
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
v131 = function(p122, ...)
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
v178 = function(...)
  local v132, v134, v137, v140, v143, v146, v147, v148, v149, v150, v157, v158, v176
  v132 = (v11 or nil):FindFirstChild("TestInterface")
  if v132 then
    v132:Destroy()
  end
  local t133 = { Name = "TestInterface", ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }
  v134 = (v88 or nil)("ScreenGui", t133, v11 or nil)
  local t135 = { Name = "Main" }
  local t136 = v88 or nil
  t135.Size = UDim2.fromOffset(460, 340)
  t135.Position = UDim2.new(0.5, -230, 0.5, -170)
  t135.BackgroundColor3 = (v14 or nil).Colors.Background
  t135.BorderSizePixel = 0
  v137 = t136("Frame", t135, v134)
  ;(v93 or nil)(v137, 12)
  ;(v98 or nil)(v137, (v14 or nil).Colors.Primary, 1.5)
  local t138 = {}
  local t139 = v88 or nil
  t138.Size = UDim2.new(1, 0, 0, 48)
  t138.BackgroundColor3 = (v14 or nil).Colors.Secondary
  t138.BorderSizePixel = 0
  v140 = t139("Frame", t138, v137)
  ;(v93 or nil)(v140, 12)
  ;(v104 or nil)(v140, "SYSTEM MONITOR", UDim2.new(0.7, 0, 1, 0), UDim2.fromOffset(18, 0))
  local t141 = {}
  local t142 = v88 or nil
  t141.Size = UDim2.new(1, -36, 1, -110)
  t141.Position = UDim2.fromOffset(18, 65)
  t141.BackgroundTransparency = 1
  v143 = t142("Frame", t141, v137)
  local t144 = {}
  local t145 = v88 or nil
  t144.Padding = UDim.new(0, 8)
  t144.SortOrder = Enum.SortOrder.LayoutOrder
  v146 = t145("UIListLayout", t144, v143)
  v147 = (v104 or nil)(v143, "Status: Initializing...", UDim2.new(1, 0, 0, 25), UDim2.new())
  v148 = (v104 or nil)(v143, "Players: 0", UDim2.new(1, 0, 0, 25), UDim2.new())
  v149 = (v104 or nil)(v143, "Updates: 0", UDim2.new(1, 0, 0, 25), UDim2.new())
  v150 = (v104 or nil)(v143, "Uptime: 00:00", UDim2.new(1, 0, 0, 25), UDim2.new())
  v157 = (v121 or nil)(v143, "Refresh Statistics", function(...)
    local v152, v156
    local t151 = (v17 or nil).Statistics
    v152 = t151
    local t154 = t151.Updates
    local t155 = __clyde_vm_op68(t154, 1)
    v156 = t155
    v152.Updates = v156
    return
  end)
  v158 = (v121 or nil)(v143, "Close Interface", function(...)
    (v33 or nil)()
    ;(v134 or nil):Destroy()
    return
  end)
  v176 = function(...)
    local v159, v162, v165, v168, v175
    if not (v134 or nil).Parent then
      return
    end
    v159 = #(playersService or nil):GetPlayers()
    local t160 = (v14 or nil).Enabled and "Running" or "Disabled"
    local t161 = __clyde_vm_op74("Status: ", t160)
    v162 = t161
    ;(v147 or nil).Text = v162
    local t163 = tostring(v159)
    local t164 = __clyde_vm_op74("Players: ", t163)
    v165 = t164
    ;(v148 or nil).Text = v165
    local t166 = tostring((v17 or nil).Statistics.Updates)
    local t167 = __clyde_vm_op74("Updates: ", t166)
    v168 = t167
    ;(v149 or nil).Text = v168
    local t169 = v131 or nil
    local t170 = os.clock()
    local t171 = (v17 or nil).Statistics.StartTime
    local t172 = __clyde_vm_op69(t170, t171)
    local t173 = t169(t172)
    local t174 = __clyde_vm_op74("Uptime: ", t173)
    v175 = t174
    ;(v150 or nil).Text = v175
    return
  end
  local t177 = { Gui = v134, Main = v137, Refresh = v176 }
  return t177
end
v194 = function(...)
  (v20 or nil)((playersService or nil).PlayerAdded:Connect(function(p179, ...)
    local v181, v185
    local t180 = (v17 or nil).Statistics
    v181 = t180
    local t183 = t180.Events
    local t184 = __clyde_vm_op68(t183, 1)
    v185 = t184
    v181.Events = v185
    ;(v18 or nil)("Player joined:", p179.Name)
    return
  end))
  ;(v20 or nil)((playersService or nil).PlayerRemoving:Connect(function(p186, ...)
    local v188, v192
    local t187 = (v17 or nil).Statistics
    v188 = t187
    local t190 = t187.Events
    local t191 = __clyde_vm_op68(t190, 1)
    v192 = t191
    v188.Events = v192
    ;(v17 or nil).Cache[p186.UserId] = nil
    ;(v18 or nil)("Player left:", p186.Name)
    return
  end))
  return
end
v203 = function(...)
  (v20 or nil)((v10 or nil).CharacterAdded:Connect(function(p195, ...)
    local v197, v201, v202
    local t196 = (v17 or nil).Statistics
    v197 = t196
    local t199 = t196.Events
    local t200 = __clyde_vm_op68(t199, 1)
    v201 = t200
    v197.Events = v201
    v202 = p195:WaitForChild("Humanoid", 10)
    if v202 then
      (v18 or nil)("Character loaded:", p195.Name)
    end
    return
  end))
  return
end
v242 = function(...)
  local v205, v209, v210, v211, v212, v213, v217, v218, v221, v223, v224, v227, v229, v230, v233, v235, v236, v239
  local t204 = { Parts = 0, Models = 0, Folders = 0, Other = 0 }
  v205 = t204
  for v212, v213 in ipairs((workspaceService or nil):GetDescendants()) do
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
  end
  return v205
end
v245 = function(...)
  local v243, v244
  v243 = (v10 or nil).Character
  v244 = (v39 or nil)(v243)
  if not v244 then
    return {}
  end
  return (v69 or nil)(v244.Position, (v14 or nil).MaxDistance)
end
v256 = function(...)
  local v246, v251, v254, v255
  v246 = (v242 or nil)()
  local t247 = { Session = (httpService or nil):GenerateGUID(false), Player = (v10 or nil).Name, UserId = (v10 or nil).UserId, Timestamp = os.time() }
  local t248 = os.clock()
  local t249 = (v17 or nil).Statistics.StartTime
  local t250 = __clyde_vm_op69(t248, t249)
  t247.Runtime = t250
  t247.Events = (v17 or nil).Statistics.Events
  t247.Updates = (v17 or nil).Statistics.Updates
  t247.Workspace = v246
  v251 = t247
  local t252, t253 = pcall(function(...)
    return (httpService or nil):JSONEncode(v251 or nil)
  end)
  v254 = t253
  v255 = t252
  if v255 then
    (v18 or nil)("Session report generated:", v254)
  end
  return v251
end
v272 = function(...)
  local v258, v261
  if (v17 or nil).Initialized then
    return false
  end
  ;(v17 or nil).Initialized = true
  ;(v18 or nil)("Initializing system...")
  ;(v194 or nil)()
  ;(v203 or nil)()
  v258 = (v178 or nil)()
  ;(v20 or nil)((runService or nil).Heartbeat:Connect(function(p259, ...)
    local v260
    v260 = p259
    ;(v17 or nil).Cache.LastDelta = v260
    return
  end))
  v261 = 0
  ;(v20 or nil)((runService or nil).Heartbeat:Connect(function(p262, ...)
    local v267, v268, v271
    local t263 = v261 or nil
    local t264 = p262
    local t265 = __clyde_vm_op68(t263, t264)
    v261 = t265
    if (v261 or nil) >= (v14 or nil).UpdateRate then
      v261 = 0
      local t266 = (v17 or nil).Statistics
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
  ;(v18 or nil)("System initialized successfully")
  return true
end
v274 = function(...)
  if not (v17 or nil).Initialized then
    return
  end
  ;(v256 or nil)()
  ;(v33 or nil)()
  ;(v17 or nil).Initialized = false
  ;(v18 or nil)("System shutdown complete")
  return
end
v272()
task.delay(30, function(...)
  local v275, v276
  if (v17 or nil).Initialized then
    v275 = (v245 or nil)()
    v276 = #v275
    ;(v17 or nil).Statistics.PlayersDetected = v276
    ;(v18 or nil)("Nearby players:", #v275)
  end
  return
end)
return
