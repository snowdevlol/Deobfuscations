local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Bosses = {}
Bosses.__index = Bosses

local SPAWNS = {}

for seaName, list in pairs(Data.BossList) do
	for _, row in ipairs(list) do
		SPAWNS[#SPAWNS + 1] = {
			Level = row[1],
			Name = row[2],
			Quest = row[3],
			Part = row[4],
			Position = row[5] and row[5].Position or nil,
			Timer = 300,
			Priority = math.clamp(math.floor(row[1] / 150) + 1, 1, 7),
			Sea = seaName,
		}
	end
end

table.sort(SPAWNS, function(a, b)
	return a.Level < b.Level
end)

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

function Bosses:hopNames()
	local names = {}
	for _, name in ipairs(Data.BossHopNames or {}) do
		names[#names + 1] = name
	end
	if #names == 0 then
		for name in pairs(Data.BossMap or {}) do
			names[#names + 1] = name
		end
	end
	return names
end

function Bosses:knownNames()
	local names = {}
	for _, name in ipairs(Data.BossNames or {}) do
		names[#names + 1] = name
	end
	return names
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
		if entry.spawn.Quest then
			self.remotes:startQuest(entry.spawn.Quest, entry.spawn.Part)
		end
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
	for index = #SPAWNS, 1, -1 do
		local spawn = SPAWNS[index]
		if spawn.Priority >= 5 then
			names[#names + 1] = spawn.Name
			if #names >= 10 then
				break
			end
		end
	end
	return table.concat(names, ", ")
end

function Bosses:forLevel()
	local level = Services.level()
	local list = {}
	for _, spawn in ipairs(SPAWNS) do
		if spawn.Level >= level - 50 and spawn.Level <= level + 100 then
			list[#list + 1] = spawn.Name
		end
	end
	return table.concat(list, ", ")
end

function Bosses:count()
	return #SPAWNS
end

return Bosses
