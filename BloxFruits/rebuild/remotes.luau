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
	DungeonNPC = "RF/DungeonNPCNetworkFunction",
	AccessoryMerge = "RF/AccessoryMerge",
	ChooseTeam = "ChooseTeam",
	Validator = "Validator2",
	AuraEvent = "RE/AuraEvent",
	CombatRemote = "RE/CombatRemote",
}

function Remotes.new(state)
	local self = setmetatable({}, Remotes)
	self.cache = {}
	self.lastFire = {}
	self.minimumInterval = 0.05
	self.resolved = {}
	self.state = state or nil
	self.failures = {}
	self.throttledCalls = 0
	return self
end

function Remotes:note(name, reason)
	local entry = self.failures[name]
	if not entry then
		entry = { count = 0, reason = reason }
		self.failures[name] = entry
		if self.state then
			self.state:record(string.format("remote %s failed: %s", name, reason))
		end
	end
	entry.count = entry.count + 1
	entry.reason = reason
end

function Remotes:report()
	local lines = {}
	for name, entry in pairs(self.failures) do
		lines[#lines + 1] = string.format("%s x%d %s", name, entry.count, entry.reason)
	end
	table.sort(lines)
	if #lines == 0 then
		return "remotes ok"
	end
	return "remotes: " .. table.concat(lines, " | ")
end

function Remotes:resolve(name)
	local cached = self.cache[name]
	if cached and cached.Parent then
		return cached
	end
	local path = PATHS[name] or name
	local last = string.match(path, "([^/]+)$") or path
	local instance = Services.fromReplicated(path)
	if not instance then
		local replicated = Services.ReplicatedStorage
		local remotes = replicated and replicated:FindFirstChild("Remotes")
		if remotes then
			instance = remotes:FindFirstChild(path) or remotes:FindFirstChild(last)
			if not instance then
				local ok, found = pcall(function()
					return remotes:FindFirstChild(last, true)
				end)
				if ok and Services.isRemote(found) then
					instance = found
				end
			end
		end
	end
	if not instance then
		local replicated = Services.ReplicatedStorage
		if replicated then
			local direct = replicated:FindFirstChild(path) or replicated:FindFirstChild(last) or replicated:FindFirstChild(name)
			if Services.isRemote(direct) then
				instance = direct
			end
		end
	end
	if not instance then
		local ok, found = pcall(function()
			return Services.ReplicatedStorage:FindFirstChild(last, true)
		end)
		if ok and Services.isRemote(found) then
			instance = found
		end
	end
	if not instance then
		local net = Services.netModule()
		if net then
			for _, key in ipairs({ path, name, "_" .. last, last }) do
				local candidate = net[key]
				if Services.isRemote(candidate) then
					instance = candidate
					break
				end
			end
		end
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
		self.throttledCalls = self.throttledCalls + 1
		return nil
	end
	local remote = self:resolve(name)
	if not remote then
		self:note(name, "not found")
		return nil
	end
	local arguments = table.pack(...)
	local success, result = pcall(function()
		return remote:InvokeServer(table.unpack(arguments, 1, arguments.n))
	end)
	if not success then
		self:note(name, tostring(result))
		return nil
	end
	return result
end

function Remotes:fire(name, ...)
	if self:throttled(name) then
		self.throttledCalls = self.throttledCalls + 1
		return false
	end
	local remote = self:resolve(name)
	if not remote then
		self:note(name, "not found")
		return false
	end
	local arguments = table.pack(...)
	local ok, message = pcall(function()
		remote:FireServer(table.unpack(arguments, 1, arguments.n))
	end)
	if not ok then
		self:note(name, tostring(message))
	end
	return ok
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
	return self:fire("RegisterAttack", 0)
end

function Remotes:registerHit(target)
	if not target then
		return false
	end
	local first = self:fire("RegisterHit", target, { nil, target })
	local second = self:fire("RegisterHit", target)
	return first or second
end

function Remotes:craft(recipe)
	return self:invoke("Craft", recipe)
end

function Remotes:jobAbility(tool, ability)
	return self:fire("JobToolAbilities", tool, ability)
end

return Remotes
