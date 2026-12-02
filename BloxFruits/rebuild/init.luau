local Config = require(script.config)
local Services = require(script.services)
local Remotes = require(script.remotes)
local State = require(script.state)
local Scheduler = require(script.scheduler)
local Movement = require(script.movement)
local Combat = require(script.combat)
local Farm = require(script.farm)
local Esp = require(script.esp)
local Ui = require(script.ui)

local App = {}
App.__index = App

local instance = nil

function App.new()
	if instance then
		return instance
	end
	local self = setmetatable({}, App)
	self.config = Config
	self.state = State.new(Config)
	self.state:load()
	self.remotes = Remotes.new()
	self.scheduler = Scheduler.new()
	self.movement = Movement.new(self.state, self.remotes)
	self.combat = Combat.new(self.state, self.remotes, self.movement)
	self.farm = Farm.new(self.state, self.remotes, self.movement, self.combat)
	self.esp = Esp.new(self.state)
	self.ui = Ui.new(self.state, Config)
	self.antiafk = nil
	instance = self
	return self
end

function App:bindTasks()
	local scheduler = self.scheduler
	local farm = self.farm
	local combat = self.combat
	local state = self.state

	scheduler:every("level", 0.2, function()
		farm:levelLoop()
	end)

	scheduler:every("chest", 0.25, function()
		farm:chestLoop()
	end)

	scheduler:every("boss", 0.5, function()
		farm:bossLoop()
	end)

	scheduler:every("combat", 0.1, function()
		if not state:enabled("AutoAttack") then
			return
		end
		if not Services.alive() then
			return
		end
		local target = combat:nearestTarget(200)
		if target then
			combat:fight(target)
		end
	end)

	scheduler:every("fruit", 1, function()
		if state:enabled("AutoRollFruit") or state:enabled("AutoStoreFruit") then
			farm:fruitLoop()
		end
	end)

	scheduler:every("seaBeast", 1, function()
		farm:seaBeastLoop()
	end)

	scheduler:every("raid", 1.5, function()
		farm:raidLoop()
	end)

	scheduler:every("secret", 4, function()
		farm:secretQuestLoop()
	end)

	scheduler:every("esp", 0.2, function()
		self.esp:update()
	end)

	scheduler:every("webhook", 2, function()
		state:flushWebhook()
	end)

	scheduler:every("save", 60, function()
		state:save()
	end)

	scheduler:every("ui", 1, function()
		self.ui:refresh()
	end)

	scheduler:every("antiAfk", 20, function()
		if self.antiafk then
			self.antiafk:Disconnect()
		end
		local virtualUser = Services.VirtualUser
		self.antiafk = Services.LocalPlayer.Idled:Connect(function()
			virtualUser:CaptureController()
			virtualUser:ClickButton2(Vector2.new(0, 0))
		end)
	end)
end

function App:start()
	self:bindTasks()
	self.scheduler:start()
	self.ui.onChange = function(key, value)
		self.state:record(string.format("%s = %s", key, tostring(value)))
	end
	self.ui.onStop = function()
		self:stop()
	end
	self.ui:build()
	self.state:record("started")
	Services.notify("Quantum Onyx loaded")
	return self
end

function App:stop()
	self.scheduler:stop()
	if self.antiafk then
		pcall(function()
			self.antiafk:Disconnect()
		end)
		self.antiafk = nil
	end
	self.esp:destroy()
	for key, value in pairs(self.state.values) do
		if type(value) == "boolean" then
			self.state.values[key] = false
		end
	end
	self.state:record("stopped")
	Services.notify("Quantum Onyx stopped")
end

function App:toggle(key)
	local value = not self.state:enabled(key)
	self.state:set(key, value)
	self.state:record(string.format("%s = %s", key, tostring(value)))
	return value
end

function App:report()
	return table.concat({
		self.state:summary(),
		self.scheduler:report(),
	}, "\n")
end

local app = App.new()
app:start()

_G.QuantumOnyx = {
	App = app,
	Config = Config,
	start = function()
		return app:start()
	end,
	stop = function()
		return app:stop()
	end,
	toggle = function(key)
		return app:toggle(key)
	end,
	report = function()
		return app:report()
	end,
}

return _G.QuantumOnyx
