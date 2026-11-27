-- Arena Env: simulated environment; partial behavioral trace, not original source.
local v1 = game:GetService("Players")
local v2 = v1.LocalPlayer
local v3 = v2:WaitForChild("PlayerGui")
local v4 = Instance.new("ScreenGui")
v4.Name = "BlackGui"
v4.Parent = v3
local v5 = Instance.new("Frame", v4)
v5.Name = "Panel"
v5.BackgroundColor3 = Color3.new(0, 0, 0)
print("GUI parented", true, true)