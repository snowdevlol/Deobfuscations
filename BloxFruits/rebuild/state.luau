local Services = require(script.Parent.services)

local State = {}
State.__index = State

function State.new(config)
	local self = setmetatable({}, State)
	self.config = config
	self.values = {}
	self.flags = {
		farming = false,
		chest = false,
		combat = false,
		hopping = false,
		awaitingRespawn = false,
	}
	self.counters = {
		chests = 0,
		bosses = 0,
		quests = 0,
		attacks = 0,
		sessions = 1,
		fishes = 0,
		candies = 0,
		rolls = 0,
		raids = 0,
		statPoints = 0,
	}
	self.startClock = os.clock()
	self.webhook = { queue = {}, sending = false, url = "" }
	self.log = {}
	for key, value in pairs(config.defaults) do
		self.values[key] = value
	end
	return self
end

function State:get(key)
	return self.values[key]
end

function State:set(key, value)
	self.values[key] = value
	return value
end

function State:resetActions()
	local selectors = { Sea1 = true, Sea2 = true, Sea3 = true }
	local cleared = 0
	for key, value in pairs(self.values) do
		if value == true and not selectors[key] then
			self.values[key] = false
			cleared = cleared + 1
		end
	end
	return cleared
end

function State:enabled(key)
	return self.values[key] == true
end

function State:increment(counter, amount)
	self.counters[counter] = (self.counters[counter] or 0) + (amount or 1)
end

function State:enabledCount()
	local count = 0
	for _, value in pairs(self.values) do
		if value == true then
			count = count + 1
		end
	end
	return count
end

function State:uptime()
	local seconds = math.floor(os.clock() - self.startClock)
	local hours = math.floor(seconds / 3600)
	local minutes = math.floor((seconds % 3600) / 60)
	return string.format("%02d:%02d:%02d", hours, minutes, seconds % 60)
end

function State:settingsSnapshot()
	local snapshot = {}
	for key, value in pairs(self.values) do
		local kind = type(value)
		if kind == "boolean" or kind == "number" or kind == "string" then
			snapshot[key] = value
		end
	end
	return snapshot
end

function State:save()
	if not (writefile and isfile) then
		return false
	end
	local encoded = Services.HttpService:JSONEncode(self:settingsSnapshot())
	local ok = pcall(function()
		writefile(self.config.identity.SettingsFile, encoded)
	end)
	if not ok and not self.saveWarned then
		self.saveWarned = true
		self:record("settings could not be saved (writefile blocked)")
	end
	return ok
end

function State:load()
	if not (readfile and isfile) then
		return false
	end
	local filename = self.config.identity.SettingsFile
	if select(2, pcall(isfile, filename)) ~= true then
		return false
	end
	local ok, decoded = pcall(function()
		return Services.HttpService:JSONDecode(readfile(filename))
	end)
	if not ok or type(decoded) ~= "table" then
		self:record("settings file unreadable, using defaults")
		return false
	end
	local applied, rejected = 0, 0
	for key, value in pairs(decoded) do
		local current = self.values[key]
		if current ~= nil and type(value) == type(current) then
			self.values[key] = value
			applied = applied + 1
		elseif current ~= nil then
			rejected = rejected + 1
		end
	end
	self:record(string.format("settings loaded: %d applied, %d rejected", applied, rejected))
	return true
end

function State:record(message)
	local entry = string.format("[%s] %s", self:uptime(), message)
	table.insert(self.log, entry)
	if #self.log > 200 then
		table.remove(self.log, 1)
	end
	if self.values.LogToWebhook and #self.webhook.url > 0 then
		self:enqueueWebhook(message)
	end
	return entry
end

function State:enqueueWebhook(message)
	if #self.webhook.url == 0 then
		return
	end
	table.insert(self.webhook.queue, {
		content = string.format("**Quantum Onyx** `%s` %s", self:uptime(), message),
	})
	if #self.webhook.queue > 60 then
		table.remove(self.webhook.queue, 1)
	end
end

function State:setWebhook(url)
	self.webhook.url = url or ""
end

function State:flushWebhook()
	if self.webhook.sending or #self.webhook.queue == 0 or #self.webhook.url == 0 then
		return
	end
	self.webhook.sending = true
	local payload = table.remove(self.webhook.queue, 1)
	task.spawn(function()
		pcall(function()
			Services.HttpService:PostAsync(self.webhook.url, Services.HttpService:JSONEncode(payload), Enum.HttpContentType.ApplicationJson)
		end)
		self.webhook.sending = false
	end)
end

function State:summary()
	return string.format(
		"uptime %s | level %d | beli %d | chests %d | bosses %d | quests %d | attacks %d",
		self:uptime(), Services.level(), Services.beli(), self.counters.chests,
		self.counters.bosses, self.counters.quests, self.counters.attacks
	)
end

return State
