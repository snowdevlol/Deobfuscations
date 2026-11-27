-- ExFuscator Env: simulated partial behavioral trace; not recovered source or guaranteed replay-safe.
-- Baseline callbacks are not executed or recovered; task scheduling and Roblox objects are simulated.
-- Arena Env: Luau VM; Roblox values and proxy returns are simulated. Trace is partial.
local v1 = game:GetService("Players") --[[ simulated return ]]
local v2 = game:GetService("TweenService") --[[ simulated return ]]
local v3 = game:GetService("UserInputService") --[[ simulated return ]]
local v4 = v1.LocalPlayer:WaitForChild("PlayerGui") --[[ simulated return ]]
-- ExFuscator Env: simulated PlayerGui lookup; not a real Roblox child
local v5 = Instance.new("ScreenGui") --[[ simulated instance ]]
v5.Name = "SkyHub"
v5.ResetOnSpawn = false
v5.IgnoreGuiInset = true
v5.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
v5.Parent = v1.LocalPlayer.PlayerGui
local v6 = Instance.new("Frame") --[[ simulated instance ]]
v6.Size = UDim2.fromOffset(320, 220)
v6.Position = UDim2.new(0.5, -160, 0.5, -110)
v6.BackgroundColor3 = Color3.fromRGB(2, 2, 2)
v6.BorderSizePixel = 0
v6.ClipsDescendants = true
v6.Parent = v5
local v7 = Instance.new("UIStroke") --[[ simulated instance ]]
v7.Color = Color3.fromRGB(255, 255, 255)
v7.Thickness = 1
v7.Transparency = 0.34999999999999998
v7.Parent = v6
local v8 = Instance.new("Frame") --[[ simulated instance ]]
v8.Size = UDim2.new(1, 0, 0, 48)
v8.BackgroundColor3 = Color3.fromRGB(7, 7, 7)
v8.BorderSizePixel = 0
v8.Parent = v6
local v9 = Instance.new("Frame") --[[ simulated instance ]]
v9.Size = UDim2.new(1, 0, 1, -48)
v9.Position = UDim2.fromOffset(0, 48)
v9.BackgroundColor3 = Color3.fromRGB(2, 2, 2)
v9.BorderSizePixel = 0
v9.Parent = v6
local v10 = Instance.new("TextLabel") --[[ simulated instance ]]
v10.Name = "Title"
v10.Size = UDim2.new(0, 130, 0, 22)
v10.Position = UDim2.fromOffset(10, 7)
v10.BackgroundTransparency = 1
v10.Text = "Sky Hub"
v10.TextColor3 = Color3.fromRGB(220, 220, 220)
v10.TextSize = 15
v10.Font = Enum.Font.GothamMedium
v10.TextXAlignment = Enum.TextXAlignment.Left
v10.TextTransparency = 1
v10.ZIndex = 3
v10.Parent = v8
local v11 = Instance.new("TextLabel") --[[ simulated instance ]]
v11.Name = "Status"
v11.Size = UDim2.new(0, 130, 0, 15)
v11.Position = UDim2.fromOffset(11, 27)
v11.BackgroundTransparency = 1
v11.Text = "Ready"
v11.TextColor3 = Color3.fromRGB(70, 70, 70)
v11.TextSize = 9
v11.Font = Enum.Font.Gotham
v11.TextXAlignment = Enum.TextXAlignment.Left
v11.TextTransparency = 1
v11.ZIndex = 3
v11.Parent = v8
local v12 = Instance.new("TextButton") --[[ simulated instance ]]
v12.Name = "Minimize"
v12.Size = UDim2.fromOffset(30, 30)
v12.Position = UDim2.new(1, -66, 0, 9)
v12.BackgroundTransparency = 1
v12.BorderSizePixel = 0
v12.Text = "—"
v12.TextColor3 = Color3.fromRGB(150, 150, 150)
v12.TextSize = 17
v12.Font = Enum.Font.GothamMedium
v12.AutoButtonColor = false
v12.TextTransparency = 1
v12.Parent = v8
local v13 = Instance.new("TextButton") --[[ simulated instance ]]
v13.Name = "Close"
v13.Size = UDim2.fromOffset(30, 30)
v13.Position = UDim2.new(1, -34, 0, 9)
v13.BackgroundTransparency = 1
v13.BorderSizePixel = 0
v13.Text = "×"
v13.TextColor3 = Color3.fromRGB(150, 150, 150)
v13.TextSize = 20
v13.Font = Enum.Font.Gotham
v13.AutoButtonColor = false
v13.TextTransparency = 1
v13.Parent = v8
local v14 = Instance.new("ImageButton") --[[ simulated instance ]]
v14.Name = "FloatingIcon"
v14.Size = UDim2.fromOffset(52, 52)
v14.Position = UDim2.new(0, 20, 0.5, -26)
v14.BackgroundColor3 = Color3.fromRGB(5, 5, 5)
v14.BorderSizePixel = 0
v14.Image = "rbxassetid://135835461212398"
v14.ScaleType = Enum.ScaleType.Fit
v14.AutoButtonColor = false
v14.Visible = false
v14.Active = true
v14.Parent = v5
local v15 = Instance.new("UICorner") --[[ simulated instance ]]
v15.CornerRadius = UDim.new(0, 11)
v15.Parent = v14
local v16 = Instance.new("UIStroke") --[[ simulated instance ]]
v16.Color = Color3.fromRGB(255, 255, 255)
v16.Thickness = 1
v16.Transparency = 0.34999999999999998
v16.Parent = v14
local v17 = Instance.new("UIScale") --[[ simulated instance ]]
v17.Scale = 1
v17.Parent = v6
local v18 = Instance.new("UIScale") --[[ simulated instance ]]
v18.Scale = 1
v18.Parent = v14
local v19 = v8.InputBegan:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v20 = v8.InputEnded:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v21 = v3.InputChanged:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v22 = v14.InputBegan:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v23 = v14.InputChanged:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v24 = v3.InputChanged:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v25 = v3.InputEnded:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v26 = v12.Activated:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
local v27 = v13.Activated:Connect(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]
v17.Scale = 0.95999999999999996
v6.Position = UDim2.new(0.5, -160, 0.5, -110)
-- Arena Env: simulated task.defer runs immediately; not Roblox scheduling
v10.Position = UDim2.fromOffset(7, 7)
v11.Position = UDim2.fromOffset(8, 27)
v12.Position = UDim2.new(1, -66, 0, 12)
v13.Position = UDim2.new(1, -34, 0, 12)
v10.TextTransparency = 1
v11.TextTransparency = 1
v12.TextTransparency = 1
v13.TextTransparency = 1
local v28 = v2:Create(v10, TweenInfo.new(0.28000000000000003, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
local __arena_graph = {}
__arena_graph[1] = {}
__arena_graph[1]["TextTransparency"] = 0
__arena_graph[1]["Position"] = UDim2.fromOffset(10, 7)
return __arena_graph[1]
end)()) --[[ simulated return ]]
local v29 = v28:Play() --[[ simulated return ]]
-- Arena Env: simulated task.delay runs immediately; not Roblox scheduling
local v30 = v2:Create(v11, TweenInfo.new(0.25, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
local __arena_graph = {}
__arena_graph[1] = {}
__arena_graph[1]["TextTransparency"] = 0
__arena_graph[1]["Position"] = UDim2.fromOffset(11, 27)
return __arena_graph[1]
end)()) --[[ simulated return ]]
local v31 = v30:Play() --[[ simulated return ]]
-- Arena Env: simulated task.delay runs immediately; not Roblox scheduling
local v32 = v2:Create(v12, TweenInfo.new(0.22, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
local __arena_graph = {}
__arena_graph[1] = {}
__arena_graph[1]["TextTransparency"] = 0
__arena_graph[1]["Position"] = UDim2.new(1, -66, 0, 9)
return __arena_graph[1]
end)()) --[[ simulated return ]]
local v33 = v32:Play() --[[ simulated return ]]
local v34 = v2:Create(v13, TweenInfo.new(0.22, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
local __arena_graph = {}
__arena_graph[1] = {}
__arena_graph[1]["TextTransparency"] = 0
__arena_graph[1]["Position"] = UDim2.new(1, -34, 0, 9)
return __arena_graph[1]
end)()) --[[ simulated return ]]
local v35 = v34:Play() --[[ simulated return ]]
local v36 = v2:Create(v17, TweenInfo.new(0.22, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
local __arena_graph = {}
__arena_graph[1] = {}
__arena_graph[1]["Scale"] = 1
return __arena_graph[1]
end)()) --[[ simulated return ]]
local v37 = v36:Play() --[[ simulated return ]]
-- Arena Env: observed top-level return values
return true, "exfuscator", 65

-- ExFuscator Env: SYNTHETIC callback scenario 1 (registration 1, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 2 (registration 2, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 3 (registration 3, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 4 (registration 4, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 5 (registration 5, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 6 (registration 6, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 7 (registration 7, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic keyboard InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 8 (registration 8, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; unknown event, zero arguments; event did not fire
-- | v12.Active = false
-- | v13.Active = false
-- | local v38 = v2:Create(v17, TweenInfo.new(0.17999999999999999, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
-- | local __arena_graph = {}
-- | __arena_graph[1] = {}
-- | __arena_graph[1]["Scale"] = 0.94999999999999996
-- | return __arena_graph[1]
-- | end)()) --[[ simulated return ]]
-- | local v39 = v38:Play() --[[ simulated return ]]
-- | local v40 = v38.Completed:Once(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]

-- ExFuscator Env: SYNTHETIC callback scenario 9 (registration 9, keyboard); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; unknown event, zero arguments; event did not fire
-- | v12.Active = false
-- | v13.Active = false
-- | v14.Active = false
-- | local v38 = v2:Create(v17, TweenInfo.new(0.16, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), (function()
-- | local __arena_graph = {}
-- | __arena_graph[1] = {}
-- | __arena_graph[1]["Scale"] = 0.94999999999999996
-- | return __arena_graph[1]
-- | end)()) --[[ simulated return ]]
-- | local v39 = v38:Play() --[[ simulated return ]]
-- | local v40 = v38.Completed:Once(function(...) --[[ function body not captured ]] end) --[[ simulated return ]]

-- ExFuscator Env: SYNTHETIC callback scenario 10 (registration 1, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 11 (registration 2, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 12 (registration 3, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 13 (registration 4, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 14 (registration 5, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 15 (registration 6, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire

-- ExFuscator Env: SYNTHETIC callback scenario 16 (registration 7, mouse); separate sandbox and simulated arguments; NOT original source or a real event.
-- | -- Arena Env: isolated synthetic callback; synthetic mouse InputObject and gameProcessed=false; no prior input events; event did not fire
