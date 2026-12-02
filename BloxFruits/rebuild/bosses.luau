local Services = require(script.Parent.services)

local Bosses = {}
Bosses.__index = Bosses

local SPAWNS = {
	{ Name = "Saber Expert", Island = "Jungle", Timer = 45, Priority = 1 },
	{ Name = "The Gorilla King", Island = "Jungle", Timer = 60, Priority = 2 },
	{ Name = "Bobby", Island = "Jungle", Timer = 60, Priority = 2 },
	{ Name = "The Saw", Island = "Pirate Village", Timer = 90, Priority = 2 },
	{ Name = "Yeti", Island = "Snow Island", Timer = 120, Priority = 3 },
	{ Name = "Mob Leader", Island = "Prison", Timer = 180, Priority = 3 },
	{ Name = "Vice Admiral", Island = "Marine Ford", Timer = 180, Priority = 3 },
	{ Name = "Warden", Island = "Prison", Timer = 240, Priority = 4 },
	{ Name = "Chief Warden", Island = "Prison", Timer = 300, Priority = 4 },
	{ Name = "Swan", Island = "Kingdom of Rose", Timer = 300, Priority = 4 },
	{ Name = "Magma Admiral", Island = "Hot and Cold", Timer = 360, Priority = 5 },
	{ Name = "Fishman Lord", Island = "Underwater City", Timer = 360, Priority = 5 },
	{ Name = "Wysper", Island = "Sky Island", Timer = 300, Priority = 4 },
	{ Name = "Thunder God", Island = "Sky Island", Timer = 420, Priority = 5 },
	{ Name = "Cursed Captain", Island = "Cursed Ship", Timer = 480, Priority = 5 },
	{ Name = "Darkbeard", Island = "Graveyard", Timer = 600, Priority = 6 },
	{ Name = "Order", Island = "Haunted Castle", Timer = 600, Priority = 6 },
	{ Name = "Tide Keeper", Island = "Forgotten Island", Timer = 660, Priority = 6 },
	{ Name = "Kitsune", Island = "Kitsune Island", Timer = 900, Priority = 7 },
	{ Name = "Dough King", Island = "Sea of Treats", Timer = 900, Priority = 7 },
	{ Name = "Rip Indra", Island = "Great Tree", Timer = 900, Priority = 7 },
	{ Name = "Longma", Island = "Hydra Island", Timer = 720, Priority = 6 },
	{ Name = "Soul Reaper", Island = "Haunted Castle", Timer = 720, Priority = 6 },
}

function Bosses.new(state, remotes, movement, combat)
	local self = setmetatable({}, Bosses)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.seen = {}
	self.killed = {}
	self.lastSweep = 0
	return self
end

function Bosses:present(name)
	for _, mob in ipairs(Services.enemies()) do
		if string.find(mob.Name, name, 1, true) then
			return mob
		end
	end
	local npcs = Services.Workspace:FindFirstChild("NPCs")
	if npcs then
		for _, npc in ipairs(npcs:GetChildren()) do
			if string.find(npc.Name, name, 1, true) and Services.isAlive(npc) then
				return npc
			end
		end
	end
	return nil
end

function Bosses:available()
	local list = {}
	for _, spawn in ipairs(SPAWNS) do
		local boss = self:present(spawn.Name)
		if boss then
			list[#list + 1] = { spawn = spawn, boss = boss }
		end
	end
	table.sort(list, function(a, b)
		return a.spawn.Priority > b.spawn.Priority
	end)
	return list
end

function Bosses:hunt(entry)
	local origin = Services.originOf(entry.boss)
	if not origin then
		return false
	end
	if Services.distanceTo(origin) > 400 then
		self.remotes:invoke("CommF", "teleport", entry.spawn.Island)
		return true
	end
	self.combat:fight(entry.boss, 120)
	if not Services.isAlive(entry.boss) then
		self.killed[entry.spawn.Name] = os.clock()
		self.state:increment("bosses")
		self.state:record("killed " .. entry.spawn.Name)
	end
	return true
end

function Bosses:loop()
	if os.clock() - self.lastSweep < 1.2 then
		return false
	end
	self.lastSweep = os.clock()
	if not (self.state:enabled("AutoFarmBoss") or self.state:enabled("AutoKillAllBosses")) then
		return false
	end
	local list = self:available()
	for _, entry in ipairs(list) do
		local killedAt = self.killed[entry.spawn.Name]
		if not killedAt or os.clock() - killedAt > entry.spawn.Timer then
			return self:hunt(entry)
		end
	end
	return false
end

function Bosses:timers()
	local parts = {}
	for _, spawn in ipairs(SPAWNS) do
		local killedAt = self.killed[spawn.Name]
		local left = killedAt and math.max(0, math.floor(spawn.Timer - (os.clock() - killedAt))) or spawn.Timer
		parts[#parts + 1] = string.format("%s:%ds", spawn.Name, left)
		if #parts >= 8 then
			break
		end
	end
	return table.concat(parts, " ")
end

function Bosses:priorityList()
	local names = {}
	for _, spawn in ipairs(SPAWNS) do
		if spawn.Priority >= 6 then
			names[#names + 1] = spawn.Name
		end
	end
	return table.concat(names, ", ")
end

return Bosses
