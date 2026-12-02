local Services = require(script.Parent.services)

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

function Farm:nearestChest()
	local best, bestDistance = nil, math.huge
	local blacklist = self.state.config.chestBlacklist
	for _, chest in ipairs(self:chests()) do
		local origin = Services.originOf(chest)
		if origin and not (blacklist and blacklist[chest.Name]) then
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
	self.movement:tweenTo(origin, 300)
	local started = os.clock()
	while os.clock() - started < 3 do
		if not chest.Parent then
			break
		end
		task.wait(0.1)
	end
	self.state.flags.chest = false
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

function Farm:startLevelQuest()
	for _, category in ipairs(QUEST_CATEGORIES) do
		local quest = category .. "Quest"
		local result = self.remotes:startQuest(quest, Services.level())
		if result then
			self.questName = quest
			self.state:increment("quests")
			return quest
		end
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

function Farm:fruitLoop()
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
