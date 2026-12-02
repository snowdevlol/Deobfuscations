local Scheduler = {}
Scheduler.__index = Scheduler

local spawn = task.spawn

function Scheduler.new(state)
	local self = setmetatable({}, Scheduler)
	self.tasks = {}
	self.threads = {}
	self.running = false
	self.state = state or nil
	return self
end

function Scheduler:log(message)
	if self.state then
		self.state:record(message)
	end
end

function Scheduler:setGuard(predicate)
	self.isArmed = predicate
	return self
end

function Scheduler:every(name, interval, callback, always)
	self.tasks[name] = {
		name = name,
		interval = interval,
		callback = callback,
		last = 0,
		runs = 0,
		errors = 0,
		enabled = true,
		running = false,
		always = always == true,
	}
	return self.tasks[name]
end

function Scheduler:count()
	local total = 0
	for _ in pairs(self.tasks) do
		total = total + 1
	end
	return total
end

function Scheduler:cancel(name)
	self.tasks[name] = nil
end

function Scheduler:pause(name)
	local entry = self.tasks[name]
	if entry then
		entry.enabled = false
	end
end

function Scheduler:resume(name)
	local entry = self.tasks[name]
	if entry then
		entry.enabled = true
	end
end

function Scheduler:runTask(entry)
	if not entry.always and self.isArmed and not self.isArmed() then
		entry.skipped = (entry.skipped or 0) + 1
		return false
	end
	entry.running = true
	local ok, message = pcall(entry.callback)
	entry.running = false
	if ok then
		entry.runs = entry.runs + 1
		entry.lastError = nil
		return true
	end
	entry.errors = entry.errors + 1
	entry.lastError = tostring(message)
	if entry.errors == 3 then
		self:log(string.format("task %s failing: %s", entry.name, tostring(message)))
	end
	if entry.errors > 12 then
		entry.enabled = false
		self:log(string.format("task %s disabled after %d errors: %s", entry.name, entry.errors, tostring(message)))
	end
	return false
end

function Scheduler:step()
	local now = os.clock()
	local due = {}
	for _, entry in pairs(self.tasks) do
		if entry.enabled and not entry.running and now - entry.last >= entry.interval then
			entry.last = now
			entry.running = true
			due[#due + 1] = entry
		end
	end
	for _, entry in ipairs(due) do
		spawn(function()
			self:runTask(entry)
		end)
	end
	return #due
end

function Scheduler:start()
	if self.running then
		return
	end
	self.running = true
	self.threads.heartbeat = spawn(function()
		while self.running do
			self:step()
			task.wait(0.03)
		end
	end)
end

function Scheduler:stop()
	self.running = false
	if self.threads.heartbeat then
		pcall(task.cancel, self.threads.heartbeat)
		self.threads.heartbeat = nil
	end
	for _, entry in pairs(self.tasks) do
		entry.enabled = false
	end
end

function Scheduler:report()
	local lines = {}
	for name, entry in pairs(self.tasks) do
		lines[#lines + 1] = string.format(
			"%s runs=%d errors=%d %s",
			name,
			entry.runs,
			entry.errors,
			entry.enabled and "on" or "off"
		)
	end
	table.sort(lines)
	return table.concat(lines, "\n")
end

return Scheduler
