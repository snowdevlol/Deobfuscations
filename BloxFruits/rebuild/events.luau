local Services = require(script.Parent.services)

local Events = {}
Events.__index = Events

local KINDS = {
	{
		Name = "Kitsune",
		Setting = "AutoFindKitsuneIsland",
		Islands = { "Kitsune Island", "Great Tree" },
		Targets = { "Kitsune", "Kitsune Shrine" },
	},
	{
		Name = "CastleRaid",
		Setting = "CastleRaid",
		Islands = { "Castle on the Sea" },
		Targets = { "Castle", "Raid" },
	},
	{
		Name = "Prehistoric",
		Setting = "Prehistoric",
		Islands = { "Prehistoric Island", "Ancient Island" },
		Targets = { "Prehistoric", "Dinosaur" },
	},
	{
		Name = "Factory",
		Setting = "Factory",
		Islands = { "Factory", "Prison" },
		Targets = { "Factory", "Core" },
	},
	{
		Name = "BlueMoon",
		Setting = "BlueMoon",
		Islands = { "Great Tree", "Haunted Castle" },
		Targets = { "Blue Moon", "Moon" },
	},
	{
		Name = "Halloween",
		Setting = "AutoCollectPumpkin",
		Islands = { "Sea of Treats", "Haunted Castle" },
		Targets = { "HalloweenPumpkin", "PumpkinPatch", "HalloweenBossPortal" },
	},
	{
		Name = "DapperJack",
		Setting = "AutoTrickOrTreat",
		Islands = { "Sea of Treats" },
		Targets = { "DapperJackGateway", "Dapper Jack" },
	},
}

function Events.new(state, remotes, movement, combat)
	local self = setmetatable({}, Events)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.active = nil
	self.lastCheck = 0
	return self
end

function Events:findTarget(names)
	for _, name in ipairs(names) do
		for _, instance in ipairs(Services.Workspace:GetDescendants()) do
			if string.find(instance.Name, name, 1, true) then
				local origin = Services.originOf(instance) or (instance:IsA("BasePart") and instance.Position)
				if origin and Services.distanceTo(origin) < 900 then
					return instance, origin
				end
			end
		end
	end
	return nil
end

function Events:detect()
	local found = {}
	for _, kind in ipairs(KINDS) do
		local target = self:findTarget(kind.Targets)
		if target then
			found[#found + 1] = { kind = kind, target = target }
		end
	end
	return found
end

function Events:attend(kind)
	local target, origin = self:findTarget(kind.Targets)
	if not target or not origin then
		for _, island in ipairs(kind.Islands) do
			if self.remotes:invoke("CommF", "teleport", island) then
				return true
			end
		end
		return false
	end
	self.movement:tweenTo(origin, 320)
	local prompt = target:FindFirstChildWhichIsA("ProximityPrompt", true)
	if prompt then
		pcall(function()
			fireproximityprompt(prompt)
		end)
	end
	for _, descendant in ipairs(target:GetDescendants()) do
		if descendant:IsA("ClickDetector") then
			pcall(function()
				fireclickdetector(descendant)
			end)
			break
		end
	end
	self.state:record("attended the " .. kind.Name .. " event")
	return true
end

function Events:fightEventBosses()
	local boss = self.combat:bossPresent({ "Kitsune", "Dough King", "Order", "Longma", "Soul Reaper" })
	if boss then
		self.combat:fight(boss, 140)
		return true
	end
	return false
end

function Events:trickOrTreat()
	local houses = Services.Workspace:FindFirstChild("Houses") or Services.Workspace:FindFirstChild("TrickOrTreat")
	if not houses then
		return false
	end
	for _, house in ipairs(houses:GetChildren()) do
		local origin = Services.originOf(house)
		if origin and Services.distanceTo(origin) > 30 then
			self.movement:tweenTo(origin, 300)
		end
		for _, prompt in ipairs(house:GetDescendants()) do
			if prompt:IsA("ProximityPrompt") then
				pcall(function()
					fireproximityprompt(prompt)
				end)
				self.state:increment("candies")
				return true
			end
		end
	end
	return false
end

function Events:loop()
	if os.clock() - self.lastCheck < 5 then
		return false
	end
	self.lastCheck = os.clock()
	if self.state:enabled("AutoTrickOrTreat") then
		if self:trickOrTreat() then
			return true
		end
	end
	for _, kind in ipairs(KINDS) do
		if self.state:enabled(kind.Setting) then
			if self:findTarget(kind.Targets) then
				return self:attend(kind)
			end
			if self:fightEventBosses() then
				return true
			end
		end
	end
	return false
end

function Events:summary()
	local lines = {}
	for _, found in ipairs(self:detect()) do
		lines[#lines + 1] = found.kind.Name
	end
	if #lines == 0 then
		return "no active events"
	end
	return "active: " .. table.concat(lines, ", ")
end

return Events
