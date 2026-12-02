local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Farm = {}
Farm.__index = Farm

local QUEST_CATEGORIES = {
	"Bandit", "Marine", "Sky Bandit", "Desert Bandit", "Snow Bandit", "Brute",
	"Pirate", "Hill Bandit", "Raider", "Milestone",
}

function Farm.new(state, remotes, movement, combat)
	local self = setmetatable({}, Farm)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.currentChest = nil
	self.chestStarted = 0
	self.questName = nil
	return self
end

function Farm:chestFolder()
	return Services.Workspace:FindFirstChild("Chests") or Services.Workspace:FindFirstChild("_Chests")
end

function Farm:chests()
	local folder = self:chestFolder()
	if not folder then
		return {}
	end
	local list = {}
	for _, chest in ipairs(folder:GetChildren()) do
		if chest:IsA("Model") or chest:IsA("BasePart") then
			list[#list + 1] = chest
		end
	end
	return list
end

function Farm:chestTiers()
	local tiers = {}
	for _, name in ipairs(Data.ChestTiers or {}) do
		tiers[#tiers + 1] = name
	end
	return tiers
end

function Farm:chestAllowed(chest)
	local filter = self.state:get("ChestFilterType") or self.state:get("ChestType") or self.state:get("Chest")
	if (filter == nil or filter == "All") and self.state:enabled("AutoChest") then
		local tiers = self:chestTiers()
		if #tiers > 0 then
			local name = string.lower(chest.Name)
			for _, tier in ipairs(tiers) do
				if string.find(name, string.lower(tier), 1, true) then
					return true
				end
			end
			if string.find(name, "chest", 1, true) then
				return false
			end
		end
	end
	local filters = { self.state:get("ChestFilterType"), self.state:get("ChestType"), self.state:get("Chest") }
	local name = string.lower(chest.Name)
	local checked = false
	for _, filter in ipairs(filters) do
		if type(filter) == "string" and filter ~= "All" then
			checked = true
			if string.find(name, string.lower(filter), 1, true) then
				return true
			end
		end
	end
	return not checked
end

function Farm:nearestChest()
	local best, bestDistance = nil, math.huge
	local blacklist = self.state.config.chestBlacklist
	for _, chest in ipairs(self:chests()) do
		local origin = Services.originOf(chest)
		if origin and not (blacklist and blacklist[chest.Name]) and self:chestAllowed(chest) then
			local distance = Services.distanceTo(origin)
			if distance < bestDistance then
				best, bestDistance = chest, distance
			end
		end
	end
	return best, bestDistance
end

function Farm:collectChest(chest)
	if not chest then
		return false
	end
	local origin = Services.originOf(chest)
	if not origin then
		return false
	end
	self.state.flags.chest = true
	self.chestStarted = self.chestStarted or os.clock()
	self.movement:tweenTo(origin, 300)
	local started = os.clock()
	local limit = self.state:get("ChestNearTime") or 3
	while os.clock() - started < limit do
		if not chest.Parent then
			break
		end
		task.wait(0.1)
	end
	self.state.flags.chest = false
	self.chestStarted = nil
	if not chest.Parent then
		self.state:increment("chests")
		return true
	end
	self.remotes:invoke("CommF", "LoadItem", chest.Name)
	return false
end

function Farm:chestLoop()
	if not self.state:enabled("AutoChest") then
		return false
	end
	if self.chestStarted then
		local target = self.state:get("ChestTargetTime") or 12
		if os.clock() - self.chestStarted > target then
			self.chestStarted = nil
			if self.state:enabled("AutoHopChest") then
				local delay = self.state:get("HopDelay") or 6
				if os.clock() - (self.lastHop or 0) > delay then
					self.lastHop = os.clock()
					self.movement:hopServer()
				end
			end
			return true
		end
	end
	local chest, distance = self:nearestChest()
	if not chest then
		if self.state:enabled("AutoHopChest") then
			local count = self.state:get("ChestHopCount") or 8
			if self.state.counters.chests >= count then
				self.state.counters.chests = 0
				self.movement:hopServer()
				return true
			end
		end
		return false
	end
	if distance > 400 then
		self.movement:tweenTo(Services.originOf(chest), 320)
	else
		self:collectChest(chest)
	end
	return true
end

function Farm:seaIslands()
	local islands = self.state.config.islands
	local list = {}
	if self.state:enabled("Sea1") then
		for _, name in ipairs(islands.Sea1) do
			list[#list + 1] = name
		end
	end
	if self.state:enabled("Sea2") then
		for _, name in ipairs(islands.Sea2) do
			list[#list + 1] = name
		end
	end
	if self.state:enabled("Sea3") then
		for _, name in ipairs(islands.Sea3) do
			list[#list + 1] = name
		end
	end
	return list
end

function Farm:roamSea()
	local list = self:seaIslands()
	if #list == 0 then
		return false
	end
	self.seaIndex = (self.seaIndex or 0) % #list + 1
	return self.remotes:invoke("CommF", "teleport", list[self.seaIndex]) ~= nil
end

function Farm:ignoredNpc(name)
	for _, ignored in ipairs(Data.IgnoreNPC or {}) do
		if string.find(name, ignored, 1, true) then
			return true
		end
	end
	return false
end

function Farm:questFolder()
	local playerGui = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("PlayerGui")
	return playerGui and playerGui:FindFirstChild("Main") and playerGui.Main:FindFirstChild("Quest")
end

function Farm:activeQuest()
	local questFrame = self:questFolder()
	if not questFrame then
		return nil
	end
	local title = questFrame:FindFirstChild("Title", true)
	if title and title:IsA("TextLabel") and #title.Text > 0 then
		return title.Text
	end
	return self.questName
end

function Farm:questForLevel()
	local level = Services.level()
	for _, sea in ipairs({ "Sea_1", "Sea_2", "Sea_3" }) do
		for _, row in ipairs(Data.QUESTS[sea] or {}) do
			if level >= row[1] and level <= row[2] then
				return { quest = row[4], part = row[5], mob = row[3], boss = row[6], bossLevel = row[7] }
			end
		end
	end
	return nil
end

function Farm:islandPosition(name)
	for _, sea in pairs(Data.Islands) do
		local known = sea[name]
		if known then
			return known.Position
		end
	end
	return nil
end

function Farm:travelTo(name)
	local position = self:islandPosition(name)
	if position then
		return self.movement:tweenTo(position, 340)
	end
	return self.remotes:invoke("CommF", "teleport", name) ~= nil
end

function Farm:startLevelQuest()
	local entry = self:questForLevel()
	if not entry then
		return nil
	end
	local result = self.remotes:startQuest(entry.quest, entry.part)
	if result then
		self.questName = entry.quest
		self.questMob = entry.mob
		self.questEntry = entry
		self.state:increment("quests")
		return entry.quest
	end
	return nil
end

function Farm:levelLoop()
	if not self.state:enabled("AutoFarmLevel") then
		return false
	end
	if not Services.alive() then
		self.movement:awaitRespawn()
		return true
	end
	local target = self.combat:nearestTarget(220)
	if target then
		self.combat:fight(target)
		if self.state:enabled("BringMobs") then
			self.combat:bringMobs()
		end
		return true
	end
	if not self.questName then
		self:startLevelQuest()
	end
	local entry = self:questForLevel()
	if entry and entry.mob then
		for _, mob in ipairs(Services.enemies()) do
			if string.find(mob.Name, entry.mob, 1, true) then
				local origin = Services.originOf(mob)
				if origin and Services.distanceTo(origin) > 200 then
					self.movement:tweenTo(origin, 340)
					return true
				end
			end
		end
	end
	if self:roamSea() then
		return true
	end
	local npc = Services.Workspace:FindFirstChild("NPCs")
	if npc then
		for _, model in ipairs(npc:GetChildren()) do
			local origin = Services.originOf(model)
			if origin and Services.distanceTo(origin) > 40 then
				self.movement:tweenTo(origin, 300)
				break
			end
		end
	end
	return true
end

function Farm:bossLoop()
	if not self.state:enabled("AutoFarmBoss") then
		return false
	end
	local boss = self.combat:bossPresent(self.state.config.bosses)
	if boss then
		self.combat:fight(boss, 60)
		return true
	end
	if self.state:enabled("AutoKillAllBosses") then
		local origin = Services.position()
		for _, name in ipairs(self.state.config.bosses) do
			local result = self.remotes:invoke("CommF", "teleport", name)
			if result then
				break
			end
		end
		if origin then
			self.movement:tweenTo(origin, 320)
		end
	end
	return false
end

function Farm:nearbyFruit(radius)
	local folder = Services.Workspace:FindFirstChild("Fruits") or Services.Workspace:FindFirstChild("_Fruits")
	if not folder then
		return nil
	end
	local limit = radius or 300
	for _, fruit in ipairs(folder:GetChildren()) do
		local origin = Services.originOf(fruit) or (fruit:IsA("BasePart") and fruit.Position)
		if origin and Services.distanceTo(origin) <= limit then
			return fruit
		end
	end
	return nil
end

function Farm:berriesNearby()
	local folder = Services.Workspace:FindFirstChild("Berries")
	if not folder then
		return 0
	end
	local count = 0
	for _, berry in ipairs(folder:GetChildren()) do
		local origin = Services.originOf(berry) or (berry:IsA("BasePart") and berry.Position)
		if origin and Services.distanceTo(origin) <= 400 then
			count = count + 1
		end
	end
	return count
end

function Farm:firstChest()
	return self:nearestChest()
end

function Farm:fruitLoop()
	if self.state:enabled("HopIfNoBerries") and self:berriesNearby() == 0 then
		local delay = self.state:get("HopDelay") or 6
		if os.clock() - (self.lastBerryHop or 0) > delay then
			self.lastBerryHop = os.clock()
			self.movement:hopServer()
		end
		return true
	end
	local fruit = self:nearbyFruit(400)
	if not fruit then
		if self.state:enabled("HopIfNoFruit") then
			self.movement:hopServer()
		end
		return false
	end
	local origin = Services.originOf(fruit) or fruit.Position
	self.movement:tweenTo(origin, 320)
	self.remotes:invoke("CommF", "LoadItem", fruit.Name)
	return true
end

function Farm:seaBeastLoop()
	if not self.state:enabled("AutoSeaBeast") then
		return false
	end
	local beasts = Services.Workspace:FindFirstChild("SeaBeasts")
	if not beasts then
		return false
	end
	for _, beast in ipairs(beasts:GetChildren()) do
		local origin = Services.originOf(beast)
		if origin and Services.isAlive(beast) then
			self.combat:fight(beast, 120)
			return true
		end
	end
	return false
end

function Farm:raidLoop()
	local places = { "Castle on the Sea", "Sea of Treats", "Great Tree" }
	if not (self.state:enabled("AutoFarmPirateRaid") or self.state:enabled("AutoFactoryRaid")) then
		return false
	end
	local chest, distance = self:nearestChest()
	if chest and distance < 600 then
		self:collectChest(chest)
		return true
	end
	local target = self.combat:nearestTarget(200)
	if target then
		self.combat:fight(target)
		return true
	end
	for _, place in ipairs(places) do
		if self.remotes:invoke("CommF", "teleport", place) then
			return true
		end
	end
	return false
end

function Farm:sellFish()
	self.remotes:invoke("CommF", "FishingNPC", "Sell")
	self.state:record("sold fish")
end

function Farm:secretQuestLoop()
	if not self.state:enabled("AutoCompleteSecretQuests") then
		return false
	end
	for _, quest in ipairs(self.state.config.secretQuests) do
		local reached = self.remotes:invoke("CommF", "teleport", quest.Island)
		if reached then
			self.state:record("running secret quest " .. quest.Name)
			return true
		end
	end
	return false
end

return Farm
