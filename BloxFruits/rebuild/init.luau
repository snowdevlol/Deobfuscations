local function alert(message)
	if type(warn) == "function" then
		warn(message)
	else
		print(message)
	end
end

print("[QuantumOnyx] init")

local Config = require(script.config)
local Services = require(script.services)
local Remotes = require(script.remotes)
local State = require(script.state)
local Scheduler = require(script.scheduler)
local Movement = require(script.movement)
local Combat = require(script.combat)
local Farm = require(script.farm)
local Esp = require(script.esp)
local Trade = require(script.trade)
local Fishing = require(script.fishing)
local Raids = require(script.raids)
local Events = require(script.events)
local Shop = require(script.shop)
local Inventory = require(script.inventory)
local Quests = require(script.quests)
local Awakenings = require(script.awakenings)
local Abilities = require(script.abilities)
local AutoBuy = require(script.autobuy)
local CursedShip = require(script.cursedship)
local Humanize = require(script.humanize)
local Pvp = require(script.pvp)
local Bosses = require(script.bosses)
local Islands = require(script.islands)
local Module = require(script.module)
local Features = require(script.features)
local Ui = require(script.ui)
local OnyxLib = require(script.onyxlib)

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
	self.remotes = Remotes.new(self.state)
	self.scheduler = Scheduler.new(self.state)
	self.movement = Movement.new(self.state, self.remotes)
	self.combat = Combat.new(self.state, self.remotes, self.movement)
	self.farm = Farm.new(self.state, self.remotes, self.movement, self.combat)
	self.esp = Esp.new(self.state)
	self.trade = Trade.new(self.state, self.remotes, self.movement)
	self.fishing = Fishing.new(self.state, self.remotes, self.movement, self.combat)
	self.raids = Raids.new(self.state, self.remotes, self.movement, self.combat)
	self.events = Events.new(self.state, self.remotes, self.movement, self.combat)
	self.shop = Shop.new(self.state, self.remotes, self.movement)
	self.inventory = Inventory.new(self.state, self.remotes, self.movement, self.combat)
	self.quests = Quests.new(self.state, self.remotes, self.movement, self.combat)
	self.awakenings = Awakenings.new(self.state, self.remotes, self.movement)
	self.abilities = Abilities.new(self.state, self.remotes, self.combat, self.movement)
	self.autobuy = AutoBuy.new(self.state, self.remotes, self.movement, self.inventory)
	self.cursedShip = CursedShip.new(self.state, self.remotes, self.movement, self.combat)
	self.humanize = Humanize.new(self.state, self.movement, self.remotes)
	self.humanize.app = self
	self.pvp = Pvp.new(self.state, self.remotes, self.combat, self.movement, self.abilities)
	self.bosses = Bosses.new(self.state, self.remotes, self.movement, self.combat)
	self.islands = Islands.new(self.state, self.remotes, self.movement, self.esp)
	self.features = Features.new(self)
	self.ui = Ui.new(self.state, Config, self)
	self.antiafk = nil
	instance = self
	return self
end

function App:bindModule()
	Module.bind(self)
	Module.register("AutoFarmLevel", function()
		self.state:set("AutoFarmLevel", true)
	end, function()
		self.state:set("AutoFarmLevel", false)
	end)
	Module.register("AutoChest", function()
		self.state:set("AutoChest", true)
	end, function()
		self.state:set("AutoChest", false)
	end)
	Module.register("FastAttack", function()
		self.state:set("FastAttack", true)
	end, function()
		self.state:set("FastAttack", false)
	end)
	for _, key in ipairs({ "AutoAttack", "AutoSkill", "AutoFarmBoss", "AutoFarmPirateRaid", "AutoFindMirageIsland" }) do
		local name = key
		Module.register(name, function()
			self.state:set(name, true)
		end, function()
			self.state:set(name, false)
		end)
	end
end

function App:bindTasks()
	local scheduler = self.scheduler
	local farm = self.farm
	local combat = self.combat
	local state = self.state
	local fishing = self.fishing
	local raids = self.raids
	local events = self.events
	local shop = self.shop
	local inventory = self.inventory
	local quests = self.quests
	local awakenings = self.awakenings
	local abilities = self.abilities
	local autobuy = self.autobuy
	local cursedShip = self.cursedShip
	local humanize = self.humanize
	local pvp = self.pvp
	local bosses = self.bosses
	local islands = self.islands

	scheduler:setGuard(function()
		return state:enabled("ScriptArmed")
	end)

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

	scheduler:every("features", 0.6, function()
		self.features:step()
	end)

	scheduler:every("islands", 3, function()
		islands:loop()
	end)

	scheduler:every("boat", 4, function()
		if state:enabled("BoatProtect") or state:enabled("AutoBuyNewBoatWhendies") then
			shop:protectBoat()
		end
	end)

	scheduler:every("autobuy", 2.5, function()
		autobuy:loop()
	end)

	scheduler:every("cursedShip", 1.5, function()
		cursedShip:loop()
	end)

	scheduler:every("humanize", 0.5, function()
		humanize:loop()
	end)

	scheduler:every("safety", 5, function()
		humanize:safetyLoop()
	end)

	scheduler:every("pvp", 0.35, function()
		pvp:loop()
	end)

	scheduler:every("bosses", 1.2, function()
		bosses:loop()
	end)

	scheduler:every("quests", 1.5, function()
		quests:loop()
	end)

	scheduler:every("awakenings", 2, function()
		awakenings:loop()
	end)

	scheduler:every("abilities", 0.2, function()
		local target = combat:nearestTarget(200)
		abilities:rotation(target)
	end)

	scheduler:every("gun", 0.3, function()
		abilities:gunLoop()
	end)

	scheduler:every("haki", 1, function()
		abilities:hakiLoop()
	end)

	scheduler:every("fishing", 1.5, function()
		if state:enabled("AutoGetAnglerQuest") then
			fishing:catchLoop()
		end
		if state:enabled("AutoSeaBeast") then
			fishing:defendLoop()
		end
		if state:enabled("AutoSellFish") then
			fishing:sellAll()
		end
	end)

	scheduler:every("raids", 2, function()
		raids:loop()
	end)

	scheduler:every("events", 5, function()
		events:loop()
	end)

	scheduler:every("shop", 2.5, function()
		shop:loop()
		if state:enabled("AutoSetSpawnPoint") then
			shop:buySpawnPoint()
		end
	end)

	scheduler:every("inventory", 2, function()
		inventory:fruitLoop()
	end)

	scheduler:every("stats", 3, function()
		inventory:statsLoop()
	end)

	scheduler:every("mastery", 0.5, function()
		inventory:masteryLoop()
	end)

	scheduler:every("esp", 0.2, function()
		self.esp:update()
	end)

	scheduler:every("webhook", 2, function()
		state:flushWebhook()
	end, true)

	scheduler:every("save", 60, function()
		state:save()
	end, true)

	scheduler:every("ui", 1, function()
		self.ui:refresh()
	end, true)

	scheduler:every("uiGuard", 1, function()
		self.ui:guard()
	end, true)

	scheduler:every("antiAfk", 5, function()
		local player = Services.LocalPlayer
		local idled = player and player.Idled
		if not idled then
			return
		end
		if self.antiafk and self.antiafk.Connected then
			return
		end
		local virtualUser = Services.VirtualUser
		self.antiafk = idled:Connect(function()
			pcall(function()
				virtualUser:CaptureController()
				virtualUser:ClickButton2(Vector2.new(0, 0))
			end)
		end)
	end, true)
end

function App:start()
	if self.started then
		self.scheduler:start()
		Services.notify("Quantum Onyx already running")
		return self
	end
	self.started = true
	local cleared = self.state:resetActions()
	if cleared > 0 then
		self.state:record(string.format("reset %d action toggles to off", cleared))
	end
	self:bindModule()
	self:bindTasks()
	self.scheduler:start()
	self.ui:build()
	self.state:record("started")
	Services.notify("Quantum Onyx loaded")
	return self
end

function App:armed()
	if self.state:enabled("ScriptArmed") then
		return true
	end
	local passive = {
		Sea1 = true, Sea2 = true, Sea3 = true,
		ScriptArmed = true, UseVirtualClicks = true,
	}
	for key, value in pairs(self.state.values) do
		if value == true and not passive[key] then
			return true
		end
	end
	return false
end

function App:diagnose()
	local lines = {}
	local function add(format, ...)
		lines[#lines + 1] = string.format(format, ...)
	end
	add("version: %s", tostring(self.config.identity.Version))
	add("library: %s", tostring(self.ui and self.ui.librarySource))
	add("armed: %s | started: %s", tostring(self:armed()), tostring(self.started))
	add("tabs built: %s | enabled toggles: %d", tostring(self.ui and self.ui.tabsBuilt), self.state:enabledCount())
	local character = Services.character()
	add("character: %s", character and character.Name or "missing")
	add("humanoid: %s | root: %s", tostring(Services.humanoid() ~= nil), tostring(Services.rootPart() ~= nil))
	local backpack = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Backpack")
	local tools = {}
	if backpack then
		for _, item in ipairs(backpack:GetChildren()) do
			if item:IsA("Tool") then
				tools[#tools + 1] = item.Name
			end
		end
	end
	add("backpack tools: %d (%s)", #tools, table.concat(tools, ", ", 1, math.min(#tools, 6)))
	add("enemies: %d | bosses: %d", #Services.enemies(), self.bosses:count())
	local replicated = Services.ReplicatedStorage
	local remotes = replicated and replicated:FindFirstChild("Remotes")
	local modules = replicated and replicated:FindFirstChild("Modules")
	local net = modules and modules:FindFirstChild("Net")
	add("Remotes folder: %s | Modules/Net: %s", tostring(remotes ~= nil), tostring(net ~= nil))
	local unresolved = {}
	for key in pairs({ RegisterAttack = true, RegisterHit = true, CommF = true, CommE = true, Validator = true, Craft = true, Kitsune = true }) do
		local instance = self.remotes:resolve(key)
		if instance then
			local name = instance.Name
			if type(instance.GetFullName) == "function" then
				local ok, full = pcall(instance.GetFullName, instance)
				if ok and full then
					name = full
				end
			end
			add("remote %s: %s", key, tostring(name))
		else
			unresolved[#unresolved + 1] = key
		end
	end
	add("unresolved remotes: %s", #unresolved > 0 and table.concat(unresolved, ", ") or "none")
	local attack, hit = self.combat:registerRemotes()
	add("attack remote: %s | hit remote: %s", tostring(attack ~= nil), tostring(hit ~= nil))
	local netTable, netInstance = Services.netModule()
	if type(netTable) == "table" then
		local keys = {}
		for key, value in pairs(netTable) do
			keys[#keys + 1] = string.format("%s(%s)", tostring(key), typeof and typeof(value) or type(value))
			if #keys >= 14 then
				break
			end
		end
		table.sort(keys)
		add("Net keys: %s", table.concat(keys, ", "))
	elseif netInstance then
		add("Net instance: %s (%s)", tostring(netInstance:GetFullName()), tostring(netInstance.ClassName))
	end
	if remotes then
		local names = {}
		for _, child in ipairs(remotes:GetChildren()) do
			names[#names + 1] = child.Name .. "(" .. tostring(child.ClassName) .. ")"
			if #names >= 14 then
				break
			end
		end
		table.sort(names)
		add("Remotes children: %s", table.concat(names, ", "))
	end
	local nearest, distance = self.combat:nearestTarget(400)
	add("nearest enemy: %s at %s", nearest and nearest.Name or "none", distance and string.format("%.0f", distance) or "-")
	local runs, errors, skipped = 0, 0, 0
	local failing = {}
	for name, task in pairs(self.scheduler.tasks) do
		runs = runs + task.runs
		errors = errors + task.errors
		skipped = skipped + (task.skipped or 0)
		if task.errors > 0 then
			failing[#failing + 1] = string.format("%s(%d)", name, task.errors)
		end
	end
	add("tasks: %d | runs: %d | errors: %d | skipped: %d", self.scheduler:count(), runs, errors, skipped)
	add("failing tasks: %s", #failing > 0 and table.concat(failing, ", ") or "none")
	add("remotes: %s", self.remotes:report())
	local recent = {}
	for index = math.max(1, #self.state.log - 4), #self.state.log do
		recent[#recent + 1] = self.state.log[index]
	end
	add("log: %s", table.concat(recent, " | "))
	return table.concat(lines, "\n")
end

function App:stop()
	self.scheduler:stop()
	if self.antiafk then
		pcall(function()
			self.antiafk:Disconnect()
		end)
		self.antiafk = nil
	end
	for key, entry in pairs(Module.Functions) do
		if entry.Running and entry.Stop then
			pcall(entry.Stop)
			entry.Running = false
		end
	end
	for key, entry in pairs(Module.Loops) do
		if entry.Running and entry.Stop then
			pcall(entry.Stop)
			entry.Running = false
		end
	end
	self.esp:destroy()
	for key, value in pairs(self.state.values) do
		if type(value) == "boolean" then
			self.state.values[key] = false
		end
	end
	self.state:save()
	self.state:record("stopped")
	Services.notify("Quantum Onyx stopped")
end

function App:toggle(key)
	local value = not self.state:enabled(key)
	self.state:set(key, value)
	self.state:record(string.format("%s = %s", key, tostring(value)))
	return value
end

function App:test(action)
	action = tostring(action or "attack")
	local out = {}
	local function add(format, ...)
		out[#out + 1] = string.format(format, ...)
	end
	if action == "attack" then
		local target, distance = self.combat:nearestTarget(400)
		add("target: %s at %s", target and target.Name or "none", distance and string.format("%.0f", distance) or "-")
		local attack, hit = self.combat:registerRemotes()
		add("attack remote: %s | hit remote: %s", tostring(attack ~= nil), tostring(hit ~= nil))
		local tool = self.combat:equippedTool() or self.combat:equipBestMelee()
		add("tool: %s", tool and tool.Name or "none")
		add("activate: %s", tostring(self.combat:activate(tool)))
		if target then
			local ok, err = pcall(function()
				return self.combat:fight(target, 60)
			end)
			add("fight: %s (%s) attacks=%d", tostring(ok), tostring(ok and "ok" or err), self.state.counters.attacks)
		end
	elseif action == "move" then
		local root = Services.rootPart()
		local before = root and root.Position
		local moved = self.movement:dashTo((before or Vector3.new()) + Vector3.new(0, 0, 25))
		add("move: %s", tostring(moved))
		add("before: %s", tostring(before))
		add("after: %s", tostring(root and root.Position))
	elseif action == "farm" then
		add("level loop: %s", tostring(self.farm:levelLoop()))
		add("chest loop: %s", tostring(self.farm:chestLoop()))
		add("armed: %s", tostring(self:armed()))
	else
		add("unknown action: %s", action)
	end
	local text = table.concat(out, "\n")
	self.state:record("test " .. action)
	print("[QuantumOnyx] test " .. action)
	print(text)
	return text
end

function App:report()
	return table.concat({
		self.state:summary(),
		self.inventory:report(),
		self.events:summary(),
		"raid stage: " .. self.raids:remaining(),
		"quest: " .. self.quests:status(),
		"awakening: " .. self.awakenings:progress(),
		"skills: " .. self.abilities:remaining(),
		self.pvp:report(),
		"bosses: " .. self.bosses:timers(),
		"haunts: " .. self.cursedShip:status(),
		"humanize: " .. self.humanize:profile(),
		"islands: " .. self.islands:report(),
		self.features:report(),
		self.scheduler:report(),
	}, "\n")
end

local app = App.new()
local bootOk, bootError = pcall(function()
	return app:start()
end)
if not bootOk then
	pcall(function()
		app.state:record("boot failed: " .. tostring(bootError))
	end)
	alert("[QuantumOnyx] boot failed: " .. tostring(bootError))
else
	print(string.format(
		"[QuantumOnyx] ready | library=%s | armed=%s | tabs=%s | toggles=%d",
		tostring(app.ui and app.ui.librarySource),
		tostring(app:armed()),
		tostring(app.ui and app.ui.tabsBuilt),
		app.state:enabledCount()
	))
	pcall(function()
		print(app:diagnose())
	end)
end

_G.QuantumOnyx = {
	App = app,
	Config = Config,
	Library = OnyxLib,
	librarySource = function()
		return app.ui.librarySource
	end,
	showUI = function()
		return app.ui:show()
	end,
	hideUI = function()
		return app.ui:hide()
	end,
	toggleUI = function()
		return app.ui:toggleUI()
	end,
	unstickUI = function()
		return app.ui:unstick()
	end,
	diagnose = function()
		return app:diagnose()
	end,
	test = function(action)
		return app:test(action)
	end,
	boot = { ok = bootOk, error = bootError },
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
