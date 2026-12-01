-- This File Deobfuscation With Arena Devs.
--
-- Recovered from PROTO 4023262 / state 5111712 (one VM leaf, 90 ops).
-- The literal order below is the order the original code touches each service,
-- so the declarations are exact even where the local names are our choice.

local cloneref = cloneref or function(x) return x end

local Players             = cloneref(game:GetService("Players"))
local Workspace           = cloneref(game:GetService("Workspace"))
local ReplicatedStorage   = cloneref(game:GetService("ReplicatedStorage"))
local CollectionService   = cloneref(game:GetService("CollectionService"))
local RunService          = cloneref(game:GetService("RunService"))
local Lighting            = cloneref(game:GetService("Lighting"))
local VirtualInputManager = cloneref(game:GetService("VirtualInputManager"))
local HttpService         = cloneref(game:GetService("HttpService"))
local UserInputService    = cloneref(game:GetService("UserInputService"))
local LogService          = cloneref(game:GetService("LogService"))
local ScriptContext       = cloneref(game:GetService("ScriptContext"))
local StarterGui          = cloneref(game:GetService("StarterGui"))
local Stats               = cloneref(game:GetService("Stats"))
local TeleportService     = cloneref(game:GetService("TeleportService"))
local GuiService          = cloneref(game:GetService("GuiService"))
local VirtualUser         = cloneref(game:GetService("VirtualUser"))
local TweenService        = cloneref(game:GetService("TweenService"))

local LocalPlayer = Players.LocalPlayer

-- state 2990187: read the team the UI stored in getgenv(), and the PlayerGui screen
local function getTeam()
    return getgenv().Team
end

local PlayerGui   = LocalPlayer:WaitForChild("PlayerGui")
local MainGui     = PlayerGui:FindFirstChild("Main (minimal)")

-- LocalPlayer:GetPropertyChangedSignal(...) is connected right after this block:
-- the script re-reads team / character on every property change.
