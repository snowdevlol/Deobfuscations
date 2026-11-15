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
local playersService, runService, tweenService, userInputService, replicatedStorageService, httpService, lightingService, workspaceService, collectionService, starterGuiService, v10, v11, v14, v17, v18, v19, v32, v33, v34, v35, v40, v60, v76, v79, v81, v83, v97, v106, v153, v167, v175, v214, v217, v228, v242, v244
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
local t13 = {}
t13.Primary = Color3.fromRGB(255, 116, 17)
t13.Secondary = Color3.fromRGB(25, 25, 30)
t13.Background = Color3.fromRGB(12, 12, 16)
t13.Text = Color3.fromRGB(245, 245, 245)
t13.Success = Color3.fromRGB(65, 200, 120)
t13.Error = Color3.fromRGB(230, 75, 75)
t12.Colors = t13
v14 = t12
local t15 = { Initialized = false }
t15.Connections = {}
t15.Objects = {}
t15.Cache = {}
local t16 = { Updates = 0, Events = 0, PlayersDetected = 0 }
t16.StartTime = os.clock()
t15.Statistics = t16
v17 = t15
v18 = function(...)
  if v14.Debug then
    print("[System]", ...)
  end
  return
end
v19 = function(p0, ...)
  table.insert(v17.Connections, p0)
  return p0
end
v32 = function(...)
  local v23, v24, v25, v26, v27
  local t20, t21, t22 = ipairs(v17.Connections)
  v23 = t22
  v24 = t21
  v25 = t20
  if type(v25) == "table" then
    local t30, t31 = pcall(getmetatable, v25)
    if t30 and type(t31) == "table" and t31.__iter then
      v25 = t31.__iter(v25)
    elseif t30 and type(t31) == "table" and t31.__call then

    else
      v25, v24, v23 = next, v25, nil
    end
  end
  while true do
    local t28, t29 = v25(v24, v23)
    v27 = t29
    v26 = t28
    v23 = v26
    if v26 ~= nil then
      if v27.Connected then
        v27:Disconnect()
      end
    else
      break
    end
  end
  table.clear(v17.Connections)
  return
end
v33 = function(p0, ...)
  if not p0 then
    return nil
  end
  return p0.Character
end
v34 = function(p0, ...)
  if not p0 then
    return nil
  end
  return p0:FindFirstChildOfClass("Humanoid")
end
v35 = function(p0, ...)
  if not p0 then
    return nil
  end
  return p0:FindFirstChild("HumanoidRootPart")
end
v40 = function(p0, ...)
  local v36, v37, v38
  v36 = v33(p0)
  v37 = v34(v36)
  v38 = v35(v36)
  local t39 = {}
  t39.Name = p0.Name
  t39.DisplayName = p0.DisplayName
  t39.UserId = p0.UserId
  t39.Character = v36
  t39.Humanoid = v37
  t39.RootPart = v38
  t39.Health = v37 and v37.Health or 0
  t39.MaxHealth = v37 and v37.MaxHealth or 0
  t39.Position = v38 and v38.Position or Vector3.zero
  t39.IsAlive = v37 ~= nil and v37.Health > 0
  return t39
end
v60 = function(p0, p1, ...)
  local v41, v45, v46, v47, v48, v49, v52, v56, v57
  v41 = {}
  local t42, t43, t44 = ipairs(playersService:GetPlayers())
  v45 = t44
  v46 = t43
  v47 = t42
  if type(v47) == "table" then
    local t58, t59 = pcall(getmetatable, v47)
    if t58 and type(t59) == "table" and t59.__iter then
      v47 = t59.__iter(v47)
    elseif t58 and type(t59) == "table" and t59.__call then

    else
      v47, v46, v45 = next, v47, nil
    end
  end
  while true do
    local t50, t51 = v47(v46, v45)
    v49 = t51
    v48 = t50
    v45 = v48
    if v48 ~= nil then
      if v49 ~= v10 then
        v52 = v40(v49)
        if v52.IsAlive then
          local t53 = v52.Position
          local t54 = p0
          local t55 = __clyde_vm_op69(t53, t54)
          v56 = t55.Magnitude
          if v56 <= p1 then
            v57 = v56
            v52.Distance = v57
            table.insert(v41, v52)
          end
        end
      end
    else
      break
    end
  end
  table.sort(v41, function(p0, p1, ...)
    return p0.Distance < p1.Distance
  end)
  return v41
end
v76 = function(p0, p1, p2, ...)
  local v61, v65, v66, v67, v68, v69, v72, v73
  v61 = Instance.new(p0)
  local t62, t63, t64 = pairs(p1 or {})
  v65 = t64
  v66 = t63
  v67 = t62
  if type(v67) == "table" then
    local t74, t75 = pcall(getmetatable, v67)
    if t74 and type(t75) == "table" and t75.__iter then
      v67 = t75.__iter(v67)
    elseif t74 and type(t75) == "table" and t75.__call then

    else
      v67, v66, v65 = next, v67, nil
    end
  end
  while true do
    local t70, t71 = v67(v66, v65)
    v69 = t71
    v68 = t70
    v65 = v68
    if v68 ~= nil then
      v72 = v69
      v61[v68] = v72
    else
      break
    end
  end
  if p2 then
    v73 = p2
    v61.Parent = v73
  end
  return v61
end
v79 = function(p0, p1, ...)
  local t77 = {}
  local t78 = v76
  t77.CornerRadius = UDim.new(0, p1 or 8)
  return t78("UICorner", t77, p0)
end
v81 = function(p0, p1, p2, ...)
  local t80 = {}
  t80.Color = p1 or v14.Colors.Primary
  t80.Thickness = p2 or 1
  t80.Transparency = 0.15
  return v76("UIStroke", t80, p0)
end
v83 = function(p0, p1, p2, p3, ...)
  local t82 = { BackgroundTransparency = 1 }
  t82.Text = p1 or ""
  t82.TextColor3 = v14.Colors.Text
  t82.TextSize = 14
  t82.Font = Enum.Font.GothamMedium
  t82.Size = p2
  t82.Position = p3
  t82.TextXAlignment = Enum.TextXAlignment.Left
  return v76("TextLabel", t82, p0)
end
v97 = function(p0, p1, p2, ...)
  local v86
  local t84 = {}
  t84.BackgroundColor3 = v14.Colors.Secondary
  t84.Text = p1
  t84.TextColor3 = v14.Colors.Text
  t84.TextSize = 13
  t84.Font = Enum.Font.GothamBold
  t84.AutoButtonColor = true
  local t85 = v76
  t84.Size = UDim2.new(1, 0, 0, 36)
  v86 = t85("TextButton", t84, p0)
  v79(v86, 6)
  v81(v86, v14.Colors.Primary, 1)
  v86.Activated:Connect(function(...)
    local v88, v92, v95, v96
    local t87 = v17.Statistics
    v88 = t87
    local t90 = t87.Events
    local t91 = __clyde_vm_op68(t90, 1)
    v92 = t91
    v88.Events = v92
    if p2 then
      local t93, t94 = pcall(p2)
      v95 = t94
      v96 = t93
      if not v96 then
        warn("[Button Error]", v95)
      end
    end
    return
  end)
  return v86
end
v106 = function(p0, ...)
  local v101, v105
  local t98 = math.floor
  local t99 = p0
  local t100 = __clyde_vm_op71(t99, 60)
  v101 = t98(t100)
  local t102 = math.floor
  local t103 = p0
  local t104 = __clyde_vm_op72(t103, 60)
  v105 = t102(t104)
  return string.format("%02d:%02d", v101, v105)
end
v153 = function(...)
  local v107, v109, v112, v115, v118, v121, v122, v123, v124, v125, v132, v133, v151
  v107 = v11:FindFirstChild("TestInterface")
  if v107 then
    v107:Destroy()
  end
  local t108 = { Name = "TestInterface", ResetOnSpawn = false }
  t108.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
  v109 = v76("ScreenGui", t108, v11)
  local t110 = { Name = "Main" }
  local t111 = v76
  t110.Size = UDim2.fromOffset(460, 340)
  t110.Position = UDim2.new(0.5, -230, 0.5, -170)
  t110.BackgroundColor3 = v14.Colors.Background
  t110.BorderSizePixel = 0
  v112 = t111("Frame", t110, v109)
  v79(v112, 12)
  v81(v112, v14.Colors.Primary, 1.5)
  local t113 = {}
  local t114 = v76
  t113.Size = UDim2.new(1, 0, 0, 48)
  t113.BackgroundColor3 = v14.Colors.Secondary
  t113.BorderSizePixel = 0
  v115 = t114("Frame", t113, v112)
  v79(v115, 12)
  v83(v115, "SYSTEM MONITOR", UDim2.new(0.7, 0, 1, 0), UDim2.fromOffset(18, 0))
  local t116 = {}
  local t117 = v76
  t116.Size = UDim2.new(1, -36, 1, -110)
  t116.Position = UDim2.fromOffset(18, 65)
  t116.BackgroundTransparency = 1
  v118 = t117("Frame", t116, v112)
  local t119 = {}
  local t120 = v76
  t119.Padding = UDim.new(0, 8)
  t119.SortOrder = Enum.SortOrder.LayoutOrder
  v121 = t120("UIListLayout", t119, v118)
  v122 = v83(v118, "Status: Initializing...", UDim2.new(1, 0, 0, 25), UDim2.new())
  v123 = v83(v118, "Players: 0", UDim2.new(1, 0, 0, 25), UDim2.new())
  v124 = v83(v118, "Updates: 0", UDim2.new(1, 0, 0, 25), UDim2.new())
  v125 = v83(v118, "Uptime: 00:00", UDim2.new(1, 0, 0, 25), UDim2.new())
  v132 = v97(v118, "Refresh Statistics", function(...)
    local v127, v131
    local t126 = v17.Statistics
    v127 = t126
    local t129 = t126.Updates
    local t130 = __clyde_vm_op68(t129, 1)
    v131 = t130
    v127.Updates = v131
    return
  end)
  v133 = v97(v118, "Close Interface", function(...)
    v32()
    v109:Destroy()
    return
  end)
  v151 = function(...)
    local v134, v137, v140, v143, v150
    if not v109.Parent then
      return
    end
    v134 = #playersService:GetPlayers()
    local t135 = v14.Enabled and "Running" or "Disabled"
    local t136 = __clyde_vm_op74("Status: ", t135)
    v137 = t136
    v122.Text = v137
    local t138 = tostring(v134)
    local t139 = __clyde_vm_op74("Players: ", t138)
    v140 = t139
    v123.Text = v140
    local t141 = tostring(v17.Statistics.Updates)
    local t142 = __clyde_vm_op74("Updates: ", t141)
    v143 = t142
    v124.Text = v143
    local t144 = v106
    local t145 = os.clock()
    local t146 = v17.Statistics.StartTime
    local t147 = __clyde_vm_op69(t145, t146)
    local t148 = t144(t147)
    local t149 = __clyde_vm_op74("Uptime: ", t148)
    v150 = t149
    v125.Text = v150
    return
  end
  local t152 = {}
  t152.Gui = v109
  t152.Main = v112
  t152.Refresh = v151
  return t152
end
v167 = function(...)
  v19(playersService.PlayerAdded:Connect(function(p0, ...)
    local v155, v159
    local t154 = v17.Statistics
    v155 = t154
    local t157 = t154.Events
    local t158 = __clyde_vm_op68(t157, 1)
    v159 = t158
    v155.Events = v159
    v18("Player joined:", p0.Name)
    return
  end))
  v19(playersService.PlayerRemoving:Connect(function(p0, ...)
    local v161, v165
    local t160 = v17.Statistics
    v161 = t160
    local t163 = t160.Events
    local t164 = __clyde_vm_op68(t163, 1)
    v165 = t164
    v161.Events = v165
    v17.Cache[p0.UserId] = nil
    v18("Player left:", p0.Name)
    return
  end))
  return
end
v175 = function(...)
  v19(v10.CharacterAdded:Connect(function(p0, ...)
    local v169, v173, v174
    local t168 = v17.Statistics
    v169 = t168
    local t171 = t168.Events
    local t172 = __clyde_vm_op68(t171, 1)
    v173 = t172
    v169.Events = v173
    v174 = p0:WaitForChild("Humanoid", 10)
    if v174 then
      v18("Character loaded:", p0.Name)
    end
    return
  end))
  return
end
v214 = function(...)
  local v177, v181, v182, v183, v184, v185, v189, v190, v193, v195, v196, v199, v201, v202, v205, v207, v208, v211
  local t176 = { Parts = 0, Models = 0, Folders = 0, Other = 0 }
  v177 = t176
  local t178, t179, t180 = ipairs(workspaceService:GetDescendants())
  v181 = t180
  v182 = t179
  v183 = t178
  if type(v183) == "table" then
    local t212, t213 = pcall(getmetatable, v183)
    if t212 and type(t213) == "table" and t213.__iter then
      v183 = t213.__iter(v183)
    elseif t212 and type(t213) == "table" and t213.__call then

    else
      v183, v182, v181 = next, v183, nil
    end
  end
  while true do
    local t186, t187 = v183(v182, v181)
    v185 = t187
    v184 = t186
    v181 = v184
    if v184 ~= nil then
      if v185:IsA("BasePart") then
        local t188 = v177
        v189 = t188
        v190 = "Parts"
        local t191 = t188.Parts
        local t192 = __clyde_vm_op68(t191, 1)
        v193 = t192
        v189[v190] = v193
      elseif v185:IsA("Model") then
        local t194 = v177
        v195 = t194
        v196 = "Models"
        local t197 = t194.Models
        local t198 = __clyde_vm_op68(t197, 1)
        v199 = t198
        v195[v196] = v199
      elseif v185:IsA("Folder") then
        local t200 = v177
        v201 = t200
        v202 = "Folders"
        local t203 = t200.Folders
        local t204 = __clyde_vm_op68(t203, 1)
        v205 = t204
        v201[v202] = v205
      else
        local t206 = v177
        v207 = t206
        v208 = "Other"
        local t209 = t206.Other
        local t210 = __clyde_vm_op68(t209, 1)
        v211 = t210
        v207[v208] = v211
      end
    else
      break
    end
  end
  return v177
end
v217 = function(...)
  local v215, v216
  v215 = v10.Character
  v216 = v35(v215)
  if not v216 then
    return {}
  end
  return v60(v216.Position, v14.MaxDistance)
end
v228 = function(...)
  local v218, v223, v226, v227
  v218 = v214()
  local t219 = {}
  t219.Session = httpService:GenerateGUID(false)
  t219.Player = v10.Name
  t219.UserId = v10.UserId
  t219.Timestamp = os.time()
  local t220 = os.clock()
  local t221 = v17.Statistics.StartTime
  local t222 = __clyde_vm_op69(t220, t221)
  t219.Runtime = t222
  t219.Events = v17.Statistics.Events
  t219.Updates = v17.Statistics.Updates
  t219.Workspace = v218
  v223 = t219
  local t224, t225 = pcall(function(...)
    return httpService:JSONEncode(v223)
  end)
  v226 = t225
  v227 = t224
  if v227 then
    v18("Session report generated:", v226)
  end
  return v223
end
v242 = function(...)
  local v230, v232
  if v17.Initialized then
    return false
  end
  v17.Initialized = true
  v18("Initializing system...")
  v167()
  v175()
  v230 = v153()
  v19(runService.Heartbeat:Connect(function(p0, ...)
    local v231
    v231 = p0
    v17.Cache.LastDelta = v231
    return
  end))
  v232 = 0
  v19(runService.Heartbeat:Connect(function(p0, ...)
    local v237, v238, v241
    local t233 = v232
    local t234 = p0
    local t235 = __clyde_vm_op68(t233, t234)
    v232 = t235
    if v232 >= v14.UpdateRate then
      v232 = 0
      local t236 = v17.Statistics
      v237 = t236
      v238 = "Updates"
      local t239 = t236.Updates
      local t240 = __clyde_vm_op68(t239, 1)
      v241 = t240
      v237[v238] = v241
      v230.Refresh()
    end
    return
  end))
  v18("System initialized successfully")
  return true
end
v244 = function(...)
  if not v17.Initialized then
    return
  end
  v228()
  v32()
  v17.Initialized = false
  v18("System shutdown complete")
  return
end
v242()
task.delay(30, function(...)
  local v245, v246
  if v17.Initialized then
    v245 = v217()
    v246 = #v245
    v17.Statistics.PlayersDetected = v246
    v18("Nearby players:", #v245)
  end
  return
end)
return
