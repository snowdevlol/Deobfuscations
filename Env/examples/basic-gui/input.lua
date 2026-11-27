local players = game:GetService("Players")
local player = players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local screen = Instance.new("ScreenGui")
screen.Name = "BlackGui"
screen.Parent = playerGui
local frame = Instance.new("Frame", screen)
frame.Name = "Panel"
frame.BackgroundColor3 = Color3.fromRGB(0, 0, 0)
print("GUI parented", playerGui:FindFirstChild("BlackGui") == screen,
    screen:FindFirstChild("Panel") == frame)
