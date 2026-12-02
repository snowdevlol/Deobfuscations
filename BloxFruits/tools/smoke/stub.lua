local Vec3 = {}
Vec3.__index = Vec3
local function v3(x, y, z)
	return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, Vec3)
end
function Vec3.__sub(a, b)
	return v3(a.X - b.X, a.Y - b.Y, a.Z - b.Z)
end
function Vec3.__add(a, b)
	return v3(a.X + b.X, a.Y + b.Y, a.Z + b.Z)
end
function Vec3.__mul(a, b)
	if type(b) == "number" then
		return v3(a.X * b, a.Y * b, a.Z * b)
	end
	return v3(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
end
function Vec3.__div(a, b)
	return v3(a.X / b, a.Y / b, a.Z / b)
end
function Vec3.__eq(a, b)
	return a.X == b.X and a.Y == b.Y and a.Z == b.Z
end
function Vec3.__index(self, key)
	if key == "Magnitude" then
		return math.sqrt(self.X * self.X + self.Y * self.Y + self.Z * self.Z)
	elseif key == "Unit" then
		local m = math.sqrt(self.X * self.X + self.Y * self.Y + self.Z * self.Z)
		if m == 0 then
			return v3(0, 0, 0)
		end
		return v3(self.X / m, self.Y / m, self.Z / m)
	end
	return Vec2 and nil or nil
end
Vec3.__index = function(self, key)
	if key == "Magnitude" then
		return math.sqrt(self.X * self.X + self.Y * self.Y + self.Z * self.Z)
	elseif key == "Unit" then
		local m = math.sqrt(self.X * self.X + self.Y * self.Y + self.Z * self.Z)
		if m == 0 then
			return v3(0, 0, 0)
		end
		return v3(self.X / m, self.Y / m, self.Z / m)
	end
	return rawget(Vec3, key)
end

local Vec2 = {}
local function v2(x, y)
	return setmetatable({ X = x or 0, Y = y or 0 }, { __index = Vec2, __sub = function(a, b) return v2(a.X - b.X, a.Y - b.Y) end })
end

local Color = {}
local function color(r, g, b)
	return setmetatable({ R = r or 1, G = g or 1, B = b or 1 }, { __index = { fromRGB = function(rr, gg, bb) return color(rr / 255, gg / 255, bb / 255) end } })
end
Color.fromRGB = function(r, g, b)
	return color(r / 255, g / 255, b / 255)
end
Color.new = function(r, g, b)
	return color(r, g, b)
end

local CFrame = {}
CFrame.__index = CFrame
local function cf(x, y, z)
	local position = v3(x or 0, y or 0, z or 0)
	return setmetatable({ Position = position }, {
		__index = function(self, key)
			if key == "Position" then
				return rawget(self, "Position")
			elseif key == "Lerp" then
				return function(self2, other, alpha)
					return self2
				end
			end
			return CFrame[key]
		end,
		__sub = function(a, b) return a.Position - (b.Position or b) end,
		__mul = function(a, b) return a end,
	})
end
CFrame.new = function(a, b, c)
	if type(a) == "table" then
		return cf(a.X, a.Y, a.Z)
	end
	if type(b) == "table" then
		return cf(a.X, a.Y, a.Z)
	end
	return cf(a, b, c)
end
CFrame.lookAt = function(from, to)
	return cf(from.X, from.Y, from.Z)
end

local UDim = { new = function(scale, offset) return { Scale = scale, Offset = offset } end }
local UDim2 = { new = function(xs, xo, ys, yo) return { X = { Scale = xs or 0, Offset = xo or 0 }, Y = { Scale = ys or 0, Offset = yo or 0 } } end }

local function enumGroup(names)
	local group = {}
	for _, name in ipairs(names) do
		group[name] = { Name = name, Value = name }
	end
	return setmetatable(group, { __index = function(_, key) return { Name = key, Value = key } end })
end

Enum = setmetatable({}, {
	__index = function(self, key)
		local group = enumGroup({})
		rawset(self, key, group)
		return group
	end,
})

local function newSignal()
	local signal = {}
	function signal:Connect(callback)
		rawset(signal, "callback", callback)
		return { Disconnect = function() end, Connected = true }
	end
	function signal:Once(callback)
		return self:Connect(callback)
	end
	function signal:Wait() end
	return signal
end

local Instance = {}
Instance.__index = Instance

local function newInstance(className, name)
	local self = setmetatable({
		__class = className,
		__name = name or className,
		__children = {},
		__signals = {},
	}, Instance)
	rawset(self, "Name", name or className)
	return self
end

function Instance:IsA(className)
	if self.__class == className then
		return true
	end
	local map = {
		Model = { Model = true },
		Part = { Part = true, BasePart = true },
		TextButton = { TextButton = true, GuiButton = true, GuiObject = true },
		Frame = { Frame = true, GuiObject = true },
		ScreenGui = { ScreenGui = true },
	}
	local entry = map[self.__class]
	return entry ~= nil and entry[className] == true
end

function Instance:GetChildren()
	local copy = {}
	for index, child in ipairs(self.__children) do
		copy[index] = child
	end
	return copy
end

function Instance:GetDescendants()
	local list = {}
	for _, child in ipairs(self.__children) do
		table.insert(list, child)
		for _, descendant in ipairs(child:GetDescendants()) do
			table.insert(list, descendant)
		end
	end
	return list
end

function Instance:FindFirstChild(name)
	for _, child in ipairs(self.__children) do
		if rawget(child, "Name") == name then
			return child
		end
	end
	return nil
end

function Instance:FindFirstChildOfClass(className)
	for _, child in ipairs(self.__children) do
		if child.__class == className then
			return child
		end
	end
	return nil
end

function Instance:FindFirstChildWhichIsA(className)
	for _, child in ipairs(self.__children) do
		if child:IsA(className) then
			return child
		end
	end
	return nil
end

function Instance:GetAttribute(name)
	return rawget(self, "__attributes") and rawget(self, "__attributes")[name] or nil
end

function Instance:SetAttribute(name, value)
	local attributes = rawget(self, "__attributes")
	if not attributes then
		attributes = {}
		rawset(self, "__attributes", attributes)
	end
	attributes[name] = value
	return value
end

function Instance:WaitForChild(name)
	return self:FindFirstChild(name)
end

function Instance:Destroy()
	for _, child in ipairs(self.__children) do
		child:Destroy()
	end
	self.__children = {}
end

function Instance:GetPivot()
	return cf(0, 0, 0)
end

function Instance:Activate() end
function Instance:Play() end
function Instance:Cancel() end
function Instance:Disconnect() end

Instance.__newindex = function(self, key, value)
	rawset(self, "__prop_" .. key, value)
end

Instance.__index = function(self, key)
	if key == "Name" then
		return rawget(self, "Name")
	end
	local method = rawget(Instance, key)
	if method then
		return method
	end
	local stored = rawget(self, "__prop_" .. key)
	if stored ~= nil then
		return stored
	end
	if rawequal(key, "Parent") or rawequal(key, "AbsolutePosition") or rawequal(key, "AbsoluteSize") then
		if rawequal(key, "AbsolutePosition") then
			return v2(0, 0)
		elseif rawequal(key, "AbsoluteSize") then
			return v2(100, 20)
		end
		return rawget(self, "__parent")
	end
	local classSignals = {
		MouseButton1Click = true, InputBegan = true, InputEnded = true, InputChanged = true,
		FocusLost = true, Died = true, Completed = true, Touched = true, Changed = true,
		ChildAdded = true, ChildRemoved = true, AncestryChanged = true,
	}
	if classSignals[key] then
		local signal = self.__signals[key]
		if not signal then
			signal = newSignal()
			self.__signals[key] = signal
		end
		return signal
	end
	return nil
end

Instance.addChild = function(parent, child)
	rawset(child, "__parent", parent)
	table.insert(parent.__children, child)
	return child
end

local function newPlayer(name)
	local player = newInstance("Player", name or "Tester")
	local root = newInstance("Part", "HumanoidRootPart")
	rawset(root, "__prop_Position", v3(0, 0, 0))
	root.Position = v3(0, 0, 0)
	root.CFrame = cf(0, 0, 0)
	local humanoid = newInstance("Humanoid", "Humanoid")
	humanoid.Health = 100
	local character = newInstance("Model", "Character")
	Instance.addChild(character, root)
	Instance.addChild(character, humanoid)
	local backpack = newInstance("Backpack", "Backpack")
	local data = newInstance("Folder", "Data")
	local level = newInstance("IntValue", "Level")
	level.Value = 1500
	local beli = newInstance("IntValue", "Beli")
	beli.Value = 5000000
	local points = newInstance("IntValue", "Points")
	points.Value = 0
	Instance.addChild(data, level)
	Instance.addChild(data, beli)
	Instance.addChild(data, points)
	Instance.addChild(player, character)
	Instance.addChild(player, backpack)
	Instance.addChild(player, data)
	local playerGui = newInstance("PlayerGui", "PlayerGui")
	Instance.addChild(player, playerGui)
	player.Character = character
	return player
end

local PlayersService = newInstance("Players", "Players")
local localPlayer = newPlayer("LocalTester")
table.insert(PlayersService.__children, localPlayer)
rawset(PlayersService, "LocalPlayer", localPlayer)
function PlayersService:GetPlayers()
	return { localPlayer }
end
rawset(PlayersService, "PlayerAdded", newSignal())

local workspace = newInstance("Workspace", "Workspace")
local camera = newInstance("Camera", "Camera")
camera.CFrame = cf(0, 0, 0)
function camera:WorldToViewportPoint(position)
	return v3(100, 100, 10), true, false
end
rawset(workspace, "__prop_CurrentCamera", camera)
local enemies = newInstance("Folder", "Enemies")
Instance.addChild(workspace, enemies)
Instance.addChild(workspace, newInstance("Folder", "NPCs"))
Instance.addChild(workspace, newInstance("Folder", "Chests"))
Instance.addChild(workspace, newInstance("Folder", "Map"))
Instance.addChild(workspace, newInstance("Folder", "Fruits"))

local replicated = newInstance("ReplicatedStorage", "ReplicatedStorage")
local lighting = newInstance("Lighting", "Lighting")

local services = {
	Players = PlayersService,
	Workspace = workspace,
	ReplicatedStorage = replicated,
	RunService = (function()
		local run = newInstance("RunService", "RunService")
		rawset(run, "InputChanged", newSignal())
		rawset(run, "Heartbeat", newSignal())
		return run
	end)(),
	Lighting = lighting,
	TweenService = (function()
		local tween = newInstance("TweenService", "TweenService")
		function tween:Create(object, info, goals)
			return {
				Play = function() end,
				Cancel = function() end,
				Completed = { Wait = function() end },
			}
		end
		return tween
	end)(),
	HttpService = (function()
		local http = newInstance("HttpService", "HttpService")
		function http:JSONEncode(value)
			return "{}"
		end
		function http:JSONDecode(value)
			return {}
		end
		function http:PostAsync() end
		return http
	end)(),
	TeleportService = (function()
		local teleport = newInstance("TeleportService", "TeleportService")
		function teleport:Teleport() end
		function teleport:TeleportToPlaceInstance() end
		return teleport
	end)(),
	VirtualUser = newInstance("VirtualUser", "VirtualUser"),
	VirtualInputManager = (function()
		local vim = newInstance("VirtualInputManager", "VirtualInputManager")
		function vim:SendKeyEvent() end
		return vim
	end)(),
	StarterGui = (function()
		local starter = newInstance("StarterGui", "StarterGui")
		function starter:SetCore() end
		return starter
	end)(),
	GuiService = newInstance("GuiService", "GuiService"),
	Stats = (function()
		local stats = {}
		stats.Network = { ServerStatsItem = { ["Data Ping"] = { GetValue = function() return 42 end } } }
		return stats
	end)(),
	Players_Dummy = true,
}

services.VirtualUser.CaptureController = function() end
services.VirtualUser.ClickButton1 = function() end
services.VirtualUser.ClickButton2 = function() end
services.VirtualUser.Button1Down = function() end
services.VirtualUser.Button1Up = function() end

game = {
	PlaceId = 2753915549,
	JobId = "test-job-id",
	GetService = function(_, name)
		local service = services[name]
		if not service then
			service = newInstance(name, name)
			services[name] = service
		end
		return service
	end,
	HttpGet = function() return "{}" end,
}

Instance.new = function(className, parent)
	local object = newInstance(className)
	rawset(object, "__parent", parent)
	return object
end

local waitQueue = {}

task = {
	spawn = function(fn, ...)
		local thread = coroutine.create(fn)
		table.insert(waitQueue, { thread = thread, args = table.pack(...) })
		return thread
	end,
	defer = function(fn, ...)
		return task.spawn(fn, ...)
	end,
	wait = function(seconds)
		local target = os.clock() + math.min(seconds or 0, 0.002)
		while os.clock() < target do end
		coroutine.yield(seconds or 0)
	end,
	delay = function(seconds, fn)
		return task.spawn(fn)
	end,
	cancel = function() end,
}

function fireproximityprompt() end
function fireclickdetector() end
function setclipboard() end

function typeof(value)
	if type(value) == "table" and getmetatable(value) == Vec3 then
		return "Vector3"
	end
	return type(value)
end

clamp = function(value, minimum, maximum)
	return math.max(minimum, math.min(maximum, value))
end

TweenInfo = { new = function(duration, style, direction, repeatCount, reverses, delayTime)
	return { Time = duration, EasingStyle = style, Reverses = reverses }
end }

return {
	game = game,
	TweenInfo = TweenInfo,
	task = task,
	Enum = Enum,
	typeof = typeof,
	clamp = clamp,
	Instance = Instance,
	newInstance = newInstance,
	workspace = workspace,
	services = services,
	waitQueue = waitQueue,
	Vector3 = { new = v3 },
	Vector2 = { new = v2 },
	CFrame = CFrame,
	Color3 = Color,
	UDim = UDim,
	UDim2 = UDim2,
	Players = PlayersService,
	localPlayer = localPlayer,
}
