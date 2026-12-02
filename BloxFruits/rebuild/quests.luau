local Services = require(script.Parent.services)

local Quests = {}
Quests.__index = Quests

local CHAINS = {
	{
		Name = "Bartilo",
		Setting = "AutoBartiloQuest",
		Actions = { "BartiloQuestProgress", "TalkTrevor", "StartQuest" },
		Islands = { "Kingdom of Rose", "Green Zone" },
		Npcs = { "Bartilo", "Trevor" },
	},
	{
		Name = "EliteHunter",
		Setting = "AutoTaskEliteHunter",
		Actions = { "EliteHunter", "ProQuestProgress" },
		Islands = { "Great Tree", "Haunted Castle" },
		Npcs = { "Elite Hunter", "Hunter" },
	},
	{
		Name = "Blaze",
		Setting = "AutoQuestBlaze",
		Actions = { "StartQuest", "ProQuestProgress", "ClaimReward" },
		Islands = { "Haunted Castle", "Sea of Treats" },
		Npcs = { "Blaze", "Fire Spirit" },
	},
	{
		Name = "SoulReaper",
		Setting = "AutoSoulReaper",
		Actions = { "StartQuest", "gravestoneEvent", "ClaimReward" },
		Islands = { "Haunted Castle", "Graveyard" },
		Npcs = { "Soul Reaper", "Reaper" },
	},
	{
		Name = "Citizen",
		Setting = "AutoCraftScrolls",
		Actions = { "CitizenQuestProgress", "StartQuest" },
		Islands = { "Kingdom of Rose", "Port Town" },
		Npcs = { "Citizen", "Mayor" },
	},
	{
		Name = "Zipline",
		Setting = "AutoBoatSail",
		Actions = { "Zipline Repair", "ZQuestProgress" },
		Islands = { "Green Zone", "Great Tree" },
		Npcs = { "Zipline", "Mechanic" },
	},
	{
		Name = "Alcatraz",
		Setting = "AutoFarmLevel",
		Actions = { "Escape from Alcatraz", "Rescue Hasan" },
		Islands = { "Prison", "Underwater City" },
		Npcs = { "Hasan", "Prisoner" },
	},
	{
		Name = "Race",
		Setting = "AutoTaskEliteHunter",
		Actions = { "UpgradeRace" },
		Islands = { "Colosseum", "Kingdom of Rose" },
		Npcs = { "Race Dealer", "Race Master" },
	},
	{
		Name = "Dressrosa",
		Setting = "AutoFarmLevel",
		Actions = { "TravelDressrosa", "DressrosaQuestProgress" },
		Islands = { "Green Zone", "Dressrosa" },
		Npcs = { "Dressrosa", "King Riku" },
	},
	{
		Name = "Zou",
		Setting = "AutoFarmLevel",
		Actions = { "TravelZou" },
		Islands = { "Zou", "Great Tree" },
		Npcs = { "Zou", "Carrot" },
	},
	{
		Name = "CakePrince",
		Setting = "AutoFarmBoss",
		Actions = { "CakePrinceSpawner", "ClaimReward" },
		Islands = { "Sea of Treats", "Whole Cake" },
		Npcs = { "Cake Prince", "Big Mom" },
	},
	{
		Name = "Blackbeard",
		Setting = "AutoFarmBoss",
		Actions = { "BlackbeardReward", "ClaimReward" },
		Islands = { "Haunted Castle", "Marine Ford" },
		Npcs = { "Blackbeard", "Mysterious Man" },
	},
}

function Quests.new(state, remotes, movement, combat)
	local self = setmetatable({}, Quests)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.progress = {}
	self.current = nil
	self.lastStep = 0
	return self
end

function Quests:npc(name)
	local npcs = Services.Workspace:FindFirstChild("NPCs")
	if not npcs then
		return nil
	end
	for _, child in ipairs(npcs:GetChildren()) do
		if string.find(child.Name, name, 1, true) then
			return child
		end
	end
	return nil
end

function Quests:goToNpc(name)
	local npc = self:npc(name)
	if not npc then
		return false
	end
	local origin = Services.originOf(npc)
	if not origin then
		return false
	end
	if Services.distanceTo(origin) > 25 then
		self.movement:tweenTo(origin, 300)
		task.wait(0.4)
	end
	local prompt = npc:FindFirstChildWhichIsA("ProximityPrompt", true)
	if prompt then
		pcall(function()
			fireproximityprompt(prompt)
		end)
	end
	local detector = npc:FindFirstChildWhichIsA("ClickDetector", true)
	if detector then
		pcall(function()
			fireclickdetector(detector)
		end)
	end
	return true
end

function Quests:island(name)
	return self.remotes:invoke("CommF", "teleport", name) ~= nil
end

function Quests:tryActions(chain)
	for _, action in ipairs(chain.Actions) do
		local result = self.remotes:invoke("CommF", action)
		if result ~= nil then
			self.progress[chain.Name] = action
			return true
		end
	end
	return false
end

function Quests:step(chain)
	if os.clock() - self.lastStep < 1.5 then
		return false
	end
	self.lastStep = os.clock()
	for _, npcName in ipairs(chain.Npcs) do
		if self:goToNpc(npcName) then
			self.state:record(string.format("%s: talked to %s", chain.Name, npcName))
			return self:tryActions()
		end
	end
	if self:tryActions(chain) then
		return true
	end
	for _, island in ipairs(chain.Islands) do
		if self:island(island) then
			self.state:record(string.format("%s: travelled to %s", chain.Name, island))
			return true
		end
	end
	return false
end

function Quests:fightAlongTheWay()
	local target = self.combat:nearestTarget(160)
	if target then
		self.combat:fight(target)
		return true
	end
	return false
end

function Quests:loop()
	for _, chain in ipairs(CHAINS) do
		if self.state:enabled(chain.Setting) then
			self.current = chain.Name
			if self:step(chain) then
				return true
			end
			if self:fightAlongTheWay() then
				return true
			end
		end
	end
	self.current = nil
	return false
end

function Quests:reward(npcName)
	local ok = self:goToNpc(npcName)
	if ok then
		self.remotes:invoke("CommF", "ClaimReward")
		self.state:record("claimed reward from " .. npcName)
	end
	return ok
end

function Quests:status()
	if not self.current then
		return "no quest chain running"
	end
	return string.format("%s: %s", self.current, self.progress[self.current] or "searching")
end

function Quests:list()
	local names = {}
	for _, chain in ipairs(CHAINS) do
		names[#names + 1] = string.format("%s(%s)", chain.Name, self.state:enabled(chain.Setting) and "on" or "off")
	end
	return table.concat(names, " ")
end

return Quests
