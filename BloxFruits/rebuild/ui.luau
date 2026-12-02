local Services = require(script.Parent.services)
local Data = require(script.Parent.data)
local OnyxLib = require(script.Parent.onyxlib)
local FuncsModule = require(script.Parent.funcs)
local UITabs = require(script.Parent.ui_tabs)
local Module = require(script.Parent.module)
local ActionsModule = require(script.Parent.actions)

local Ui = {}
Ui.__index = Ui

local TAB_ORDER = { "Home", "Sub", "SeaEvents", "Player", "Dragon", "Raid", "Trial", "Travel", "Shop", "Misc", "Web" }

local TAB_ALIASES = { Sevent = "SeaEvents" }

local ACTION_NAMES = {
	"AutoStats",
	"BribeLeviathan",
	"BuyCyborgRace",
	"BuyGhoulRace",
	"BuyItem",
	"BuyNewBoat",
	"BuySelectedFruit",
	"BuyTrinket",
	"ChangeDracoRace",
	"CleanMemory",
	"CraftPrehistoricItem",
	"CraftScroll",
	"ForceFPSBoost",
	"FuseTrinket",
	"GetAllBoats",
	"GetFruitSpawnStatus",
	"GetFruitStock",
	"GetPlayerHunterQuest",
	"GetPlayerList",
	"GetStatsInfo",
	"HopToFruit",
	"InitTempleOfTime",
	"JoinAPI",
	"JoinRaidBossServer",
	"OnAutoHop30Mins",
	"OnAutoLoadScript",
	"OnCamLockToggle",
	"OnFastModeToggle",
	"OnSpectateToggle",
	"OnTPPlayerToggle",
	"OpenAdvFruitShop",
	"OpenAwakenings",
	"OpenDevConsole",
	"OpenFishIndex",
	"OpenHakiColors",
	"OpenNormalFruitShop",
	"OpenTitleNames",
	"OpenTrinketMergeGUI",
	"OpenTrinketRefineGUI",
	"OpenTrinketScrapGUI",
	"PlayerStatus",
	"RedeemAllCodes",
	"RefineTrinket",
	"RejoinServer",
	"RemoveEffects",
	"ResetCharHead",
	"SendDataLogNow",
	"SendTestWebhook",
	"ServerHop",
	"SetJumpPower",
	"SetWalkSpeed",
	"StatusServer",
	"StopAll",
	"TPAdvFruitDealer",
	"TPDojoTrainer",
	"TPDragonHunter",
	"TPDragonWizard",
	"TPDungeonBack",
	"TPDungeonHub",
	"TPRaceDoor",
	"TPTrialArea",
	"TeleportJobID",
	"TeleportQuantumPremium",
	"ToggleAntiAFK",
	"ToggleBlackScreen",
	"ToggleDamageCounter",
	"ToggleHopAdmin",
	"ToggleInfiniteZoom",
	"ToggleNotifications",
	"ToggleUpgradeDragonTalon",
	"ToggleWalkInWater",
	"ToggleWhiteScreen",
	"ToggleXray",
	"UnlockDungeonDifficulty",
}

function Ui.new(state, config, app)
	local self = setmetatable({}, Ui)
	self.state = state
	self.config = config
	self.app = app
	self.window = nil
	self.tabs = {}
	self.status = nil
	self.actions = nil
	self.extraTabs = {}
	return self
end

function Ui:bindActions()
	local actions = ActionsModule.new(self.app)
	local bound = {}
	for _, name in ipairs(ACTION_NAMES) do
		bound[name] = function(...)
			return actions[name](actions, ...)
		end
	end
	self.actions = bound
	return bound
end

function Ui:build()
	if self.window then
		return self.window
	end
	self.library = OnyxLib.create(self.config, {
		saveFile = "QuantumOnyx",
		subtitle = "Blox Fruits",
		useExternal = self.config.identity.UseExternalLibrary,
		url = self.config.identity.LibraryUrl,
	})
	self.librarySource = self.library.source
	self.window = self.library
	if self.state then
		self.state:record("ui library: " .. tostring(self.librarySource))
	end

	for _, name in ipairs(TAB_ORDER) do
		self.tabs[name] = self.window:addTab(name)
	end
	for alias, target in pairs(TAB_ALIASES) do
		self.tabs[alias] = self.tabs[target]
	end

	local actions = self:bindActions()
	local funcs = FuncsModule.Init({
		Settings = self.state.values,
		Module = Module,
		Tween = nil,
	})

	local ctx = {
		Funcs = funcs,
		Settings = self.state.values,
		Module = Module,
		Data = Data,
		Actions = actions,
	}
	self.ctx = ctx

	local ok, err = pcall(UITabs.BuildAll, self.tabs, ctx)
	self.tabsBuilt = ok
	if not ok then
		self.state:record("UI tabs failed: " .. tostring(err))
		Services.notify("UI tabs failed: " .. tostring(err))
	end

	local masterSection = self.tabs.Home:addSection()
	local masterMenu = masterSection:addMenu("Master Switch")
	self.armedLabel = masterMenu:addLabel("Armed", "off")
	masterMenu:addToggle("Arm All Functions", false, function(value)
		self.state:set("ScriptArmed", value)
		self.state:record("master switch: " .. (value and "armed" or "disarmed"))
		if self.armedLabel then
			self.armedLabel:RefreshDesc(value and "on" or "off")
		end
	end, false)

	local statusTab = self.window:addTab("Status")
	local section = statusTab:addSection()
	local menu = section:addMenu("Runtime")
	self.status = menu:addLabel("Summary", self.state:summary())
	self.coverage = menu:addLabel("Coverage", self.app.features:report())
	menu:addLabel("Server", self.actions.StatusServer())
	menu:addLabel("Player", self.actions.PlayerStatus())
	menu:addLabel("Fruits", self.actions.GetFruitSpawnStatus())
	self.extraTabs.Status = statusTab

	local settingsTab = self.window:addTab("Console")
	local consoleSection = settingsTab:addSection()
	local consoleMenu = consoleSection:addMenu("Control")
	consoleMenu:addButton("Run Diagnostics", function()
		local report = self.app:diagnose()
		if self.diagnostics then
			self.diagnostics:RefreshDesc(report)
		end
		self.state:record("diagnostics requested")
		print(report)
		if setclipboard then
			pcall(setclipboard, report)
		end
	end)
	consoleMenu:addButton("Save Settings", function()
		self.state:save()
		Services.notify("settings saved")
	end)
	consoleMenu:addButton("Hop Server", function()
		self.state:record("manual hop")
		Services.serverHop()
	end)
	consoleMenu:addButton("Rejoin", function()
		pcall(function()
			Services.TeleportService:Teleport(game.PlaceId, Services.LocalPlayer)
		end)
	end)
	consoleMenu:addButton("Stop Everything", function()
		self.app:stop()
	end)
	self.log = consoleMenu:addLabel("Log", "ready")
	self.diagnostics = consoleMenu:addLabel("Diagnostics", "collecting")
	pcall(function()
		self.diagnostics:RefreshDesc(self.app:diagnose())
	end)
	self.extraTabs.Console = settingsTab

	self.library:show()
	self:bindVisibilityKey()
	return self
end

function Ui:bindVisibilityKey()
	local ok = pcall(function()
		local input = game:GetService("UserInputService")
		if not input or not input.InputBegan then
			return
		end
		self.inputConnection = input.InputBegan:Connect(function(event)
			if event.KeyCode == Enum.KeyCode.RightShift then
				self:toggleUI()
			end
		end)
	end)
	return ok
end

function Ui:guard()
	if not self.library or self.userHidden then
		return false
	end
	local shown = false
	for _, gui in ipairs(self.library.guis or {}) do
		local disabled = false
		pcall(function()
			disabled = gui.Enabled == false
		end)
		if disabled then
			pcall(function()
				gui.Enabled = true
			end)
			shown = true
		end
	end
	return shown
end

function Ui:show()
	self.userHidden = false
	if self.library then
		return self.library:show()
	end
	return false
end

function Ui:hide()
	self.userHidden = true
	if self.library then
		return self.library:hide()
	end
	return false
end

function Ui:toggleUI()
	if self.userHidden then
		return self:show()
	end
	return self:hide()
end

function Ui:unstick()
	if self.library then
		return self.library:unstick()
	end
	return 0
end

function Ui:refresh()
	if not self.status then
		return
	end
	self.status:RefreshDesc(self.state:summary())
	if self.coverage then
		self.coverage:RefreshDesc(self.app.features:report())
	end
	if self.log and #self.state.log > 0 then
		self.log:RefreshDesc(self.state.log[#self.state.log])
	end
	if self.app and self.app.islands then
		local serverInfo = Module._ServerInfo
		if serverInfo then
			serverInfo:RefreshDesc(self.actions.StatusServer())
		end
	end
end

function Ui:destroy()
	if self.inputConnection then
		pcall(function()
			self.inputConnection:Disconnect()
		end)
		self.inputConnection = nil
	end
	if self.window then
		self.window:destroy()
	end
end

return Ui
