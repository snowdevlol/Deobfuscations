local Services = require(script.Parent.services)

local Raids = {}
Raids.__index = Raids

local STAGES = {
	{ Name = "Microchip", Kind = "buy" },
	{ Name = "Head to Raid", Kind = "travel" },
	{ Name = "Open the dungeon", Kind = "interact" },
	{ Name = "Fight the waves", Kind = "combat" },
	{ Name = "Defeat the boss", Kind = "boss" },
	{ Name = "Claim reward", Kind = "claim" },
}

local RAID_ISLANDS = { "Castle on the Sea", "Sea of Treats", "Great Tree", "Haunted Castle" }
local MICROCHIP_PRICE = 100000

function Raids.new(state, remotes, movement, combat)
	local self = setmetatable({}, Raids)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.stage = 1
	self.startedAt = 0
	self.microchip = false
	return self
end

function Raids:beli()
	local data = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local beli = data and data:FindFirstChild("Beli")
	return beli and beli.Value or 0
end

function Raids:ownMicrochip()
	local backpack = Services.LocalPlayer:FindFirstChild("Backpack")
	local character = Services.character()
	for _, container in ipairs({ character, backpack }) do
		if container then
			for _, item in ipairs(container:GetChildren()) do
				if string.find(item.Name, "Microchip", 1, true) then
					return item
				end
			end
		end
	end
	return nil
end

function Raids:buyMicrochip()
	if self:ownMicrochip() then
		return true
	end
	if self:beli() < MICROCHIP_PRICE then
		self.state:record("not enough beli for a microchip")
		return false
	end
	local shop = Services.Workspace:FindFirstChild("Raids") or Services.Workspace:FindFirstChild("Dungeon")
	if shop then
		for _, child in ipairs(shop:GetDescendants()) do
			if child:IsA("ProximityPrompt") and string.find(child.ActionText or "", "Buy", 1, true) then
				pcall(function()
					fireproximityprompt(child)
				end)
				self.microchip = true
				return true
			end
		end
	end
	self.remotes:invoke("CommF", "BuyItem", "Microchip")
	self.microchip = true
	return true
end

function Raids:travelToRaid()
	for _, island in ipairs(RAID_ISLANDS) do
		if self.remotes:invoke("CommF", "teleport", island) then
			self.state:record("sailed to raid island " .. island)
			return true
		end
	end
	return false
end

function Raids:openDungeon()
	local root = Services.rootPart()
	if not root then
		return false
	end
	for _, child in ipairs(Services.Workspace:GetDescendants()) do
		if child:IsA("ProximityPrompt") and string.find(string.lower(child.ActionText or ""), "open", 1, true) then
			if (child.Parent.Position - root.Position).Magnitude < 40 then
				pcall(function()
					fireproximityprompt(child)
				end)
				return true
			end
		end
	end
	self.microchip = false
	return false
end

function Raids:claim()
	for _, pattern in ipairs({ "Claim", "Reward", "Collect" }) do
		for _, child in ipairs(Services.Workspace:GetDescendants()) do
			if child:IsA("ProximityPrompt") and string.find(child.ActionText or "", pattern, 1, true) then
				pcall(function()
					fireproximityprompt(child)
				end)
				self.state:record("claimed the raid reward")
				return true
			end
		end
	end
	self.remotes:invoke("CommF", "ClaimReward")
	return true
end

function Raids:stageStep()
	local stage = STAGES[self.stage]
	if not stage then
		self.stage = 1
		return true
	end
	if stage.Kind == "buy" then
		if self:buyMicrochip() then
			self.stage = self.stage + 1
		end
	elseif stage.Kind == "travel" then
		if self:travelToRaid() then
			self.stage = self.stage + 1
		end
	elseif stage.Kind == "interact" then
		if self:openDungeon() then
			self.stage = self.stage + 1
		end
	elseif stage.Kind == "combat" then
		local target = self.combat:nearestTarget(220)
		if target then
			self.combat:fight(target)
		else
			self.stage = self.stage + 1
		end
	elseif stage.Kind == "boss" then
		local boss = self.comfortBoss()
		if boss then
			self.combat:fight(boss, 120)
		else
			self.stage = self.stage + 1
		end
	elseif stage.Kind == "claim" then
		if self:claim() then
			self.state:increment("raids")
			self.stage = 1
			self.startedAt = os.clock()
		end
	end
	return true
end

function Raids:comfortBoss()
	for _, mob in ipairs(Services.enemies()) do
		local health = Services.healthOf(mob)
		if health > 2000 then
			return mob
		end
	end
	return nil
end

function Raids:loop()
	if not self.state:enabled("AutoFarmPirateRaid") then
		return false
	end
	if not Services.alive() then
		self.movement:awaitRespawn()
		return true
	end
	if self.startedAt == 0 then
		self.startedAt = os.clock()
	end
	if os.clock() - self.startedAt > 600 then
		self.stage = 1
		self.startedAt = os.clock()
	end
	return self:stageStep()
end

function Raids:remaining()
	local stage = STAGES[self.stage]
	return stage and stage.Name or "idle"
end

return Raids
