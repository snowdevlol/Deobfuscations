-- This File Deobfuscation With Arena Devs.
--
-- Recovered from PROTO 4023262 / state 5745423 — the exact order the original
-- walks the game tree. Every string below is a literal from the VM.

local character = LocalPlayer.Character or LocalPlayer.CharacterAdded:Wait()
local humanoid   = character:WaitForChild("Humanoid")
local rootPart   = character:WaitForChild("HumanoidRootPart")

-- player data
local Data   = LocalPlayer:WaitForChild("Data")
local Level  = Data:WaitForChild("Level")
local Beli   = Data:WaitForChild("Beli")
local Frags  = Data:WaitForChild("Fragments")
local Sea1   = Data:WaitForChild("Sea1")
local Sea2   = Data:WaitForChild("Sea2")
local Sea3   = Data:WaitForChild("Sea3")

-- world / remotes
local CommF_     = ReplicatedStorage:WaitForChild("CommF_")
local CommE      = ReplicatedStorage:WaitForChild("CommE")
local Remotes    = ReplicatedStorage:WaitForChild("Remotes")
local FireInvoke = Remotes:WaitForChild("FireInvoke")
local Map        = Workspace:WaitForChild("Map")
local Boats      = Workspace:WaitForChild("Boats")
local SeaBeasts  = Workspace:WaitForChild("SeaBeasts")

-- modules
local Util       = require(ReplicatedStorage:WaitForChild("Util"))
local Net        = require(ReplicatedStorage:WaitForChild("Modules"):WaitForChild("Net"))
local ItemConfig = require(ReplicatedStorage:WaitForChild("ItemConfig"))
local DataModule = require(ReplicatedStorage:WaitForChild("Util/BloxFruitModule/Preload/Data.lua"))
local NPCManager = require(ReplicatedStorage:WaitForChild("NPCManager"))

-- helpers the rest of the script uses
local Enemies      = Util.Enemies
local GuideModule  = Util.GuideModule
local DangerDistance       = Util.DangerDistance
local GetWaterHeightAtLocation = Util.GetWaterHeightAtLocation
local MAP          = Map
local WorldOrigin  = Util._WorldOrigin

LocalPlayer.CharacterAdded:Connect(function(newCharacter)
    character = newCharacter
    humanoid  = newCharacter:WaitForChild("Humanoid")
    rootPart  = newCharacter:WaitForChild("HumanoidRootPart")
end)
