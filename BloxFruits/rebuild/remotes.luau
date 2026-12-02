local Services = require(script.Parent.services)

local Remotes = {}
Remotes.__index = Remotes

local PATHS = {
	Kitsune = "RE/Kitsune",
	RegisterAttack = "RE/RegisterAttack",
	RegisterHit = "RE/RegisterHit",
	CommF = "CommF_",
	CommE = "CommE",
	JobsRemoteFunction = "RF/JobsRemoteFunction",
	JobToolAbilities = "RF/JobToolAbilities",
	Craft = "RF/Craft",
	DragonHunter = "RF/DragonHunter",
	AccessoryMerge = "RF/AccessoryMerge",
	ChooseTeam = "ChooseTeam",
	Validator = "Validator2",
	AuraEvent = "RE/AuraEvent",
	CombatRemote = "RE/CombatRemote",
}

function Remotes.new()
	local self = setmetatable({}, Remotes)
	self.cache = {}
	self.lastFire = {}
	self.minimumInterval = 0.05
	self.resolved = {}
	return self
end

function Remotes:resolve(name)
	local cached = self.cache[name]
	if cached and cached.Parent then
		return cached
	end
	local path = PATHS[name] or name
	local instance = Services.fromReplicated(path)
	if not instance then
		instance = Services.ReplicatedStorage:FindFirstChild(name, true)
	end
	self.cache[name] = instance
	return instance
end

function Remotes:waitFor(name, timeout)
	local instance = self:resolve(name)
	if instance then
		return instance
	end
	local path = PATHS[name] or name
	local parent = Services.ReplicatedStorage
	for segment in string.gmatch(path, "[^/]+") do
		parent = parent and parent:WaitForChild(segment, timeout or 5)
	end
	self.cache[name] = parent
	return parent
end

function Remotes:throttled(name)
	local now = os.clock()
	local last = self.lastFire[name] or 0
	if now - last < self.minimumInterval then
		return true
	end
	self.lastFire[name] = now
	return false
end

function Remotes:invoke(name, ...)
	if self:throttled(name) then
		return nil
	end
	local remote = self:resolve(name)
	if not remote then
		return nil
	end
	local arguments = table.pack(...)
	local success, result = pcall(function()
		return remote:InvokeServer(table.unpack(arguments, 1, arguments.n))
	end)
	if not success then
		return nil
	end
	return result
end

function Remotes:fire(name, ...)
	if self:throttled(name) then
		return false
	end
	local remote = self:resolve(name)
	if not remote then
		return false
	end
	local arguments = table.pack(...)
	return (pcall(function()
		remote:FireServer(table.unpack(arguments, 1, arguments.n))
	end))
end

function Remotes:startQuest(questName, level)
	return self:invoke("CommF", "StartQuest", questName, level)
end

function Remotes:abandonQuest(questName)
	return self:invoke("CommF", "AbandonQuest", questName)
end

function Remotes:setSpawnPoint()
	return self:invoke("CommF", "SetSpawnPoint")
end

function Remotes:loadItem(item)
	return self:invoke("CommF", "LoadItem", item)
end

function Remotes:templeClock(action, value)
	return self:invoke("CommF", "TempleClock", action, value)
end

function Remotes:unlockables()
	return self:invoke("CommF", "GetUnlockables")
end

function Remotes:questProgress(questName)
	return self:invoke("CommF", "ProQuestProgress", questName)
end

function Remotes:teleport(target)
	return self:invoke("CommF", "teleport", target)
end

function Remotes:unlockNext()
	return self:invoke("CommF", "UnlockNext")
end

function Remotes:unlockDifficulty(mode, difficulty)
	return self:invoke("CommF", "TryUnlockDifficulty", mode or "Simulation", difficulty or "Challenge")
end

function Remotes:registerAttack()
	return self:fire("RegisterAttack")
end

function Remotes:registerHit(target)
	return self:fire("RegisterHit", target)
end

function Remotes:craft(recipe)
	return self:invoke("Craft", recipe)
end

function Remotes:jobAbility(tool, ability)
	return self:fire("JobToolAbilities", tool, ability)
end

return Remotes
