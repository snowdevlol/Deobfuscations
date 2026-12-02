local Services = {}

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local HttpService = game:GetService("HttpService")
local TeleportService = game:GetService("TeleportService")
local TweenService = game:GetService("TweenService")
local VirtualUser = game:GetService("VirtualUser")
local Lighting = game:GetService("Lighting")
local StarterGui = game:GetService("StarterGui")
local GuiService = game:GetService("GuiService")

Services.Players = Players
Services.RunService = RunService
Services.Workspace = Workspace
Services.ReplicatedStorage = ReplicatedStorage
Services.HttpService = HttpService
Services.TeleportService = TeleportService
Services.TweenService = TweenService
Services.VirtualUser = VirtualUser
Services.Lighting = Lighting
Services.StarterGui = StarterGui
Services.GuiService = GuiService

Services.LocalPlayer = Players.LocalPlayer

function Services.character()
	return Services.LocalPlayer and Services.LocalPlayer.Character
end

function Services.humanoid()
	local character = Services.character()
	return character and character:FindFirstChildOfClass("Humanoid")
end

function Services.rootPart()
	local character = Services.character()
	return character and character:FindFirstChild("HumanoidRootPart")
end

function Services.alive()
	local humanoid = Services.humanoid()
	return humanoid ~= nil and humanoid.Health > 0
end

function Services.waitFor(parent, name, timeout)
	if not parent then
		return nil
	end
	local existing = parent:FindFirstChild(name)
	if existing then
		return existing
	end
	return parent:WaitForChild(name, timeout or 5)
end

function Services.position()
	local root = Services.rootPart()
	return root and root.Position or Vector3.zero
end

function Services.distanceTo(position)
	local root = Services.rootPart()
	if not root or not position then
		return math.huge
	end
	return (root.Position - position).Magnitude
end

function Services.distanceBetween(a, b)
	if not a or not b then
		return math.huge
	end
	return (a - b).Magnitude
end

function Services.isAlive(instance)
	if not instance then
		return false
	end
	local humanoid = instance:FindFirstChildOfClass("Humanoid")
	return humanoid ~= nil and humanoid.Health > 0
end

function Services.healthOf(instance)
	local humanoid = instance and instance:FindFirstChildOfClass("Humanoid")
	return humanoid and humanoid.Health or 0
end

function Services.humanoidOf(instance)
	return instance and instance:FindFirstChildOfClass("Humanoid")
end

function Services.rootOf(instance)
	if not instance then
		return nil
	end
	local root = instance:FindFirstChild("HumanoidRootPart") or instance:FindFirstChild("UpperTorso") or instance.PrimaryPart
	if root then
		return root
	end
	if instance:IsA("Model") then
		local part = instance:FindFirstChildWhichIsA("BasePart", true)
		if part then
			return part
		end
		local ok, pivot = pcall(function()
			return instance:GetPivot()
		end)
		if ok and pivot then
			return { Position = pivot.Position }
		end
	end
	if instance:IsA("BasePart") then
		return instance
	end
	return nil
end

function Services.originOf(instance)
	local root = Services.rootOf(instance)
	return root and root.Position or nil
end

function Services.level()
	local stats = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local level = stats and stats:FindFirstChild("Level")
	return level and level.Value or 0
end

function Services.beli()
	local stats = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local beli = stats and stats:FindFirstChild("Beli")
	return beli and beli.Value or 0
end

function Services.fragments()
	local stats = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local fragments = stats and stats:FindFirstChild("Fragments")
	return fragments and fragments.Value or 0
end

function Services.fromReplicated(path)
	local roots = { ReplicatedStorage }
	local remotes = ReplicatedStorage and ReplicatedStorage:FindFirstChild("Remotes")
	if remotes then
		table.insert(roots, remotes)
	end
	local modules = ReplicatedStorage and ReplicatedStorage:FindFirstChild("Modules")
	local net = modules and modules:FindFirstChild("Net")
	if net then
		table.insert(roots, net)
	end
	for _, root in ipairs(roots) do
		local node = root
		for segment in string.gmatch(path, "[^/]+") do
			node = node and node:FindFirstChild(segment)
		end
		if node then
			return node
		end
	end
	return nil
end

function Services.netModule()
	local modules = ReplicatedStorage and ReplicatedStorage:FindFirstChild("Modules")
	local net = modules and modules:FindFirstChild("Net")
	if not net then
		return nil, nil
	end
	if net:IsA("ModuleScript") then
		local ok, value = pcall(function()
			return require(net)
		end)
		if ok and type(value) == "table" then
			return value, net
		end
		return nil, net
	end
	return net, net
end

function Services.isRemote(instance)
	if not instance then
		return false
	end
	local ok, answer = pcall(function()
		return instance:IsA("RemoteEvent") or instance:IsA("RemoteFunction") or instance:IsA("UnreliableRemoteEvent") or instance:IsA("BindableEvent") or instance:IsA("BindableFunction")
	end)
	return ok and answer
end

function Services.promptAll(name)
	if type(fireproximityprompt) ~= "function" then
		return 0
	end
	local model = Workspace:FindFirstChild(name, true)
	if not model then
		return 0
	end
	local fired = 0
	local ok, descendants = pcall(function()
		return model:GetDescendants()
	end)
	if not ok or not descendants then
		return 0
	end
	for _, item in ipairs(descendants) do
		local isPrompt = false
		pcall(function()
			isPrompt = item:IsA("ProximityPrompt")
		end)
		if isPrompt then
			local firedOk = pcall(fireproximityprompt, item)
			if firedOk then
				fired = fired + 1
			end
		end
	end
	return fired
end

function Services.enemies()
	local folder = Workspace:FindFirstChild("Enemies")
	local list = {}
	if not folder then
		return list
	end
	for _, mob in ipairs(folder:GetChildren()) do
		if Services.isAlive(mob) then
			list[#list + 1] = mob
		end
	end
	return list
end

function Services.nearestEnemy(maxDistance, ignored)
	local best, bestDistance = nil, maxDistance or math.huge
	for _, mob in ipairs(Services.enemies()) do
		if not ignored or not ignored[mob] then
			local origin = Services.originOf(mob)
			if origin then
				local distance = Services.distanceTo(origin)
				if distance < bestDistance then
					best, bestDistance = mob, distance
				end
			end
		end
	end
	return best, bestDistance
end

function Services.notify(message, duration)
	pcall(function()
		StarterGui:SetCore("SendNotification", { Title = "Quantum Onyx", Text = message, Duration = duration or 4 })
	end)
end

function Services.serverHop()
	local success, result = pcall(function()
		return HttpService:JSONDecode(game:HttpGet("https://games.roblox.com/v1/games/" .. game.PlaceId .. "/servers/Public?sortOrder=Asc&limit=100"))
	end)
	if not success or not result or not result.data then
		return false
	end
	for _, server in ipairs(result.data) do
		if server.playing < server.maxPlayers and server.id ~= game.JobId then
			pcall(function()
				TeleportService:TeleportToPlaceInstance(game.PlaceId, server.id, Services.LocalPlayer)
			end)
			return true
		end
	end
	return false
end

return Services
