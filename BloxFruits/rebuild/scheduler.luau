local Scheduler = {}
Scheduler.__index = Scheduler

function Scheduler.new()
	local self = setmetatable({}, Scheduler)
	self.tasks = {}
	self.threads = {}
	self.running = false
	return self
end

function Scheduler:every(name, interval, callback)
	self.tasks[name] = {
		name = name,
		interval = interval,
		callback = callback,
		last = 0,
		runs = 0,
		errors = 0,
		enabled = true,
	}
	return self.tasks[name]
end

function Scheduler:cancel(name)
	self.tasks[name] = nil
end

function Scheduler:pause(name)
	local task = self.tasks[name]
	if task then
		task.enabled = false
	end
end

function Scheduler:resume(name)
	local task = self.tasks[name]
	if task then
		task.enabled = true
	end
end

function Scheduler:step()
	local now = os.clock()
	for _, task in pairs(self.tasks) do
		if task.enabled and now - task.last >= task.interval then
			task.last = now
			local ok = pcall(task.callback)
			if ok then
				task.runs = task.runs + 1
			else
				task.errors = task.errors + 1
				if task.errors > 12 then
					task.enabled = false
				end
			end
		end
	end
end

function Scheduler:start()
	if self.running then
		return
	end
	self.running = true
	self.threads.heartbeat = task.spawn(function()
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
	for _, task in pairs(self.tasks) do
		task.enabled = false
	end
end

function Scheduler:report()
	local lines = {}
	for name, task in pairs(self.tasks) do
		lines[#lines + 1] = string.format("%s runs=%d errors=%d %s", name, task.runs, task.errors, task.enabled and "on" or "off")
	end
	table.sort(lines)
	return table.concat(lines, "\n")
end

return Scheduler
