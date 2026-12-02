local Services = require(script.Parent.services)

local Ui = {}
Ui.__index = Ui

local THEME = {
	background = Color3.fromRGB(18, 18, 22),
	surface = Color3.fromRGB(26, 26, 32),
	accent = Color3.fromRGB(120, 90, 255),
	text = Color3.fromRGB(235, 235, 245),
	muted = Color3.fromRGB(150, 150, 165),
	off = Color3.fromRGB(60, 60, 70),
	good = Color3.fromRGB(90, 220, 150),
}

local function corner(parent, radius)
	local value = Instance.new("UICorner")
	value.CornerRadius = UDim.new(0, radius or 6)
	value.Parent = parent
	return value
end

local function padding(parent, amount)
	local value = Instance.new("UIPadding")
	value.PaddingTop = UDim.new(0, amount)
	value.PaddingBottom = UDim.new(0, amount)
	value.PaddingLeft = UDim.new(0, amount)
	value.PaddingRight = UDim.new(0, amount)
	value.Parent = parent
	return value
end

local function stroke(parent, color, thickness)
	local value = Instance.new("UIStroke")
	value.Color = color or Color3.fromRGB(45, 45, 55)
	value.Thickness = thickness or 1
	value.Parent = parent
	return value
end

function Ui.new(state, config)
	local self = setmetatable({}, Ui)
	self.state = state
	self.config = config
	self.tabs = {}
	self.pages = {}
	self.activeTab = nil
	self.minimized = false
	self.gui = nil
	return self
end

function Ui:screenGui()
	local playerGui = Services.LocalPlayer:WaitForChild("PlayerGui", 10)
	local gui = Instance.new("ScreenGui")
	gui.Name = "QuantumOnyx"
	gui.ResetOnSpawn = false
	gui.IgnoreGuiInset = true
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = playerGui
	return gui
end

function Ui:createLabel(parent, text, size, color, position)
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamMedium
	label.TextSize = size or 13
	label.TextColor3 = color or THEME.text
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.Text = text
	label.Size = UDim2.new(1, 0, 0, 18)
	label.Position = position or UDim2.new(0, 0, 0, 0)
	label.Parent = parent
	return label
end

function Ui:createButton(parent, text, callback)
	local button = Instance.new("TextButton")
	button.BackgroundColor3 = THEME.surface
	button.BorderSizePixel = 0
	button.AutoButtonColor = true
	button.Font = Enum.Font.GothamMedium
	button.TextSize = 13
	button.TextColor3 = THEME.text
	button.Text = text
	button.Size = UDim2.new(1, 0, 0, 30)
	button.Parent = parent
	corner(button, 6)
	button.MouseButton1Click:Connect(function()
		local ok = pcall(callback)
		if not ok then
			Services.notify("action failed")
		end
	end)
	return button
end

function Ui:toggleRow(parent, key, label)
	local row = Instance.new("TextButton")
	row.BackgroundColor3 = THEME.surface
	row.BorderSizePixel = 0
	row.AutoButtonColor = false
	row.Size = UDim2.new(1, 0, 0, 30)
	row.Text = ""
	row.Parent = parent
	corner(row, 6)

	local name = self:createLabel(row, label, 13, THEME.text, UDim2.new(0, 10, 0, 6))
	name.Size = UDim2.new(1, -70, 0, 18)

	local pill = Instance.new("Frame")
	pill.BackgroundColor3 = self.state:enabled(key) and THEME.accent or THEME.off
	pill.BorderSizePixel = 0
	pill.Size = UDim2.new(0, 38, 0, 18)
	pill.Position = UDim2.new(1, -48, 0, 6)
	pill.Parent = row
	corner(pill, 9)

	local knob = Instance.new("Frame")
	knob.BackgroundColor3 = Color3.new(1, 1, 1)
	knob.BorderSizePixel = 0
	knob.Size = UDim2.new(0, 14, 0, 14)
	knob.Position = self.state:enabled(key) and UDim2.new(1, -16, 0, 2) or UDim2.new(0, 2, 0, 2)
	knob.Parent = pill
	corner(knob, 7)

	row.MouseButton1Click:Connect(function()
		local value = not self.state:enabled(key)
		self.state:set(key, value)
		pill.BackgroundColor3 = value and THEME.accent or THEME.off
		knob.Position = value and UDim2.new(1, -16, 0, 2) or UDim2.new(0, 2, 0, 2)
		if self.onChange then
			pcall(self.onChange, key, value)
		end
	end)
	return row
end

function Ui:sliderRow(parent, key, label, minimum, maximum)
	local row = Instance.new("Frame")
	row.BackgroundColor3 = THEME.surface
	row.BorderSizePixel = 0
	row.Size = UDim2.new(1, 0, 0, 44)
	row.Parent = parent
	corner(row, 6)

	self:createLabel(row, label, 12, THEME.muted, UDim2.new(0, 10, 0, 4))
	local valueLabel = self:createLabel(row, tostring(self.state:get(key)), 12, THEME.text, UDim2.new(1, -60, 0, 4))
	valueLabel.TextXAlignment = Enum.TextXAlignment.Right
	valueLabel.Size = UDim2.new(0, 50, 0, 18)

	local track = Instance.new("Frame")
	track.BackgroundColor3 = THEME.off
	track.BorderSizePixel = 0
	track.Size = UDim2.new(1, -20, 0, 4)
	track.Position = UDim2.new(0, 10, 0, 30)
	track.Parent = row
	corner(track, 2)

	local fill = Instance.new("Frame")
	fill.BackgroundColor3 = THEME.accent
	fill.BorderSizePixel = 0
	fill.Size = UDim2.new((self.state:get(key) - minimum) / (maximum - minimum), 0, 1, 0)
	fill.Parent = track
	corner(fill, 2)

	local dragging = false
	local function apply(input)
		local ratio = math.clamp((input.Position.X - track.AbsolutePosition.X) / track.AbsoluteSize.X, 0, 1)
		local value = minimum + (maximum - minimum) * ratio
		value = math.floor(value * 10 + 0.5) / 10
		fill.Size = UDim2.new(ratio, 0, 1, 0)
		valueLabel.Text = tostring(value)
		self.state:set(key, value)
		if self.onChange then
			pcall(self.onChange, key, value)
		end
	end
	track.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = true
			apply(input)
		end
	end)
	track.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = false
		end
	end)
	Services.RunService.InputChanged:Connect(function(input)
		if dragging and input.UserInputType == Enum.UserInputType.MouseMovement then
			apply(input)
		end
	end)
end

function Ui:createTab(name)
	local button = Instance.new("TextButton")
	button.BackgroundColor3 = THEME.surface
	button.BorderSizePixel = 0
	button.Font = Enum.Font.GothamMedium
	button.TextSize = 13
	button.TextColor3 = THEME.muted
	button.Text = name
	button.Size = UDim2.new(0, 78, 0, 26)
	button.Parent = self.tabBar
	corner(button, 5)

	local page = Instance.new("ScrollingFrame")
	page.BackgroundTransparency = 1
	page.BorderSizePixel = 0
	page.CanvasSize = UDim2.new(0, 0, 0, 0)
	page.AutomaticCanvasSize = Enum.AutomaticSize.Y
	page.ScrollBarThickness = 3
	page.Size = UDim2.new(1, 0, 1, 0)
	page.Visible = false
	page.Parent = self.body
	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = page
	padding(page, 8)

	button.MouseButton1Click:Connect(function()
		self:selectTab(name)
	end)
	self.pages[name] = { button = button, page = page }
	return page
end

function Ui:selectTab(name)
	for tabName, entry in pairs(self.pages) do
		local active = tabName == name
		entry.page.Visible = active
		entry.button.TextColor3 = active and THEME.text or THEME.muted
		entry.button.BackgroundColor3 = active and THEME.accent or THEME.surface
	end
	self.activeTab = name
end

function Ui:build()
	self.gui = self:screenGui()

	local window = Instance.new("Frame")
	window.BackgroundColor3 = THEME.background
	window.BorderSizePixel = 0
	window.Size = UDim2.new(0, 460, 0, 400)
	window.Position = UDim2.new(0, 40, 0, 80)
	window.Parent = self.gui
	corner(window, 10)
	stroke(window, Color3.fromRGB(50, 45, 70), 1)
	self.window = window

	local header = Instance.new("Frame")
	header.BackgroundColor3 = THEME.surface
	header.BorderSizePixel = 0
	header.Size = UDim2.new(1, 0, 0, 36)
	header.Parent = window
	corner(header, 10)
	self.header = header

	self:createLabel(header, self.config.identity.Name .. "  " .. self.config.identity.Version, 14, THEME.text, UDim2.new(0, 12, 0, 9))

	local close = Instance.new("TextButton")
	close.BackgroundColor3 = Color3.fromRGB(70, 35, 40)
	close.BorderSizePixel = 0
	close.Text = "x"
	close.Font = Enum.Font.GothamBold
	close.TextSize = 13
	close.TextColor3 = THEME.text
	close.Size = UDim2.new(0, 22, 0, 22)
	close.Position = UDim2.new(1, -30, 0, 7)
	close.Parent = header
	corner(close, 5)
	close.MouseButton1Click:Connect(function()
		self.gui.Enabled = false
	end)

	local minimize = Instance.new("TextButton")
	minimize.BackgroundColor3 = Color3.fromRGB(45, 45, 55)
	minimize.BorderSizePixel = 0
	minimize.Text = "-"
	minimize.Font = Enum.Font.GothamBold
	minimize.TextSize = 13
	minimize.TextColor3 = THEME.text
	minimize.Size = UDim2.new(0, 22, 0, 22)
	minimize.Position = UDim2.new(1, -56, 0, 7)
	minimize.Parent = header
	corner(minimize, 5)
	minimize.MouseButton1Click:Connect(function()
		self.minimized = not self.minimized
		self.body.Visible = not self.minimized
		window.Size = self.minimized and UDim2.new(0, 460, 0, 36) or UDim2.new(0, 460, 0, 400)
	end)

	self.tabBar = Instance.new("Frame")
	self.tabBar.BackgroundTransparency = 1
	self.tabBar.Size = UDim2.new(1, -16, 0, 26)
	self.tabBar.Position = UDim2.new(0, 8, 0, 42)
	self.tabBar.Parent = window
	local tabLayout = Instance.new("UIListLayout")
	tabLayout.FillDirection = Enum.FillDirection.Horizontal
	tabLayout.Padding = UDim.new(0, 5)
	tabLayout.Parent = self.tabBar

	self.body = Instance.new("Frame")
	self.body.BackgroundTransparency = 1
	self.body.Size = UDim2.new(1, -16, 1, -78)
	self.body.Position = UDim2.new(0, 8, 0, 72)
	self.body.Parent = window

	self:wireTabs()
	self:makeDraggable(header)
	self:selectTab("Farm")
	return self
end

function Ui:makeDraggable(handle)
	local dragging, start, origin = false, nil, nil
	handle.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = true
			start = input.Position
			origin = self.window.Position
		end
	end)
	Services.RunService.InputChanged:Connect(function(input)
		if dragging and input.UserInputType == Enum.UserInputType.MouseMovement then
			local delta = input.Position - start
			self.window.Position = UDim2.new(origin.X.Scale, origin.X.Offset + delta.X, origin.Y.Scale, origin.Y.Offset + delta.Y)
		end
	end)
	handle.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = false
		end
	end)
end

function Ui:wireTabs()
	local groups = {
		{
			name = "Home",
			items = {
				{ "AutoFarmLevel", "Auto Farm Level" },
				{ "AutoChest", "Auto Chest" },
				{ "AutoFarmBoss", "Auto Boss" },
				{ "AutoKillAllBosses", "Kill All Bosses" },
				{ "AutoStats", "Auto Stats" },
				{ "AutoMasterySwords", "Sword Mastery" },
				{ "BringMobs", "Bring Mobs" },
			},
		},
		{
			name = "Sub",
			items = {
				{ "AutoHopChest", "Hop After Chests" },
				{ "HopWhenAdmin", "Hop on Admin" },
				{ "HopIfNoFruit", "Hop if No Fruit" },
				{ "HopIfNoBerries", "Hop if No Berries" },
			},
		},
		{
			name = "SeaEvents",
			items = {
				{ "AutoFindMirageIsland", "Find Mirage Island" },
				{ "AutoTeleportMirage", "Teleport to Mirage" },
				{ "AutoFindKitsuneIsland", "Find Kitsune Island" },
				{ "AutoTeleportKitsune", "Teleport to Kitsune" },
				{ "AutoSeaBeast", "Sea Beast" },
				{ "AutoCollectPumpkin", "Collect Pumpkins" },
				{ "AutoTrickOrTreat", "Trick or Treat" },
			},
		},
		{
			name = "Player",
			items = {
				{ "AutoAttack", "Auto Attack" },
				{ "FastAttack", "Fast Attack" },
				{ "AutoSkill", "Auto Skill" },
				{ "AutoAttackGun", "Auto Gun" },
				{ "AutoHaki", "Auto Haki" },
			},
		},
		{
			name = "Dragon",
			items = {
				{ "OpenAwakenings", "Open Awakenings" },
				{ "AutoTaskEliteHunter", "Elite Hunter" },
				{ "AutoCompleteSecretQuests", "Secret Quests" },
			},
		},
		{
			name = "Raid",
			items = {
				{ "AutoFarmPirateRaid", "Pirate Raid" },
				{ "AutoFactoryRaid", "Factory Raid" },
				{ "AutoBuyChip", "Buy Microchip" },
				{ "AutoCraftScrolls", "Craft Scrolls" },
			},
		},
		{
			name = "Trial",
			items = {
				{ "AutoBartiloQuest", "Bartilo Quest" },
				{ "AutoQuestBlaze", "Blaze Quest" },
				{ "AutoSoulReaper", "Soul Reaper" },
				{ "AutoSetSpawnPoint", "Set Spawn Point" },
			},
		},
		{
			name = "Travel",
			items = {
				{ "AutoBoatSail", "Auto Sail" },
				{ "BoatProtect", "Boat Protect" },
				{ "AutoBuyNewBoatWhendies", "Buy Boat on Death" },
				{ "AutoTeleportKitsune", "Sail to Kitsune" },
			},
		},
		{
			name = "Shop",
			items = {
				{ "AutoBuyMelee", "Buy Any Melee" },
				{ "BuyGodhuman", "Buy Godhuman" },
				{ "BuySanguineArt", "Buy Sanguine Art" },
				{ "AutoBuyTrinkets", "Buy Trinkets" },
				{ "AutoBuyEnchancementColor", "Buy Colours" },
				{ "SelectLegendarySword", "Legendary Sword" },
			},
		},
		{
			name = "Misc",
			items = {
				{ "AutoRollFruit", "Roll Fruit" },
				{ "AutoStoreFruit", "Store Fruit" },
				{ "AutoUnstoreBelowFruit", "Unstore Low Fruit" },
				{ "AutoGetAnglerQuest", "Auto Fishing" },
				{ "AutoSellFish", "Sell Fish" },
			},
		},
		{
			name = "Web",
			items = {
				{ "ESPPlayer", "Player ESP" },
				{ "ChestESP", "Chest ESP" },
				{ "FruitESP", "Fruit ESP" },
				{ "ESPIsland", "Island ESP" },
				{ "ESPMyBoat", "My Boat ESP" },
				{ "ESP_Pumpkins", "Pumpkin ESP" },
				{ "ESP_HalloweenBossesPortal", "Portal ESP" },
				{ "LogToWebhook", "Log to Webhook" },
			},
		},
	}

	for _, group in ipairs(groups) do
		local page = self:createTab(group.name)
		for _, entry in ipairs(group.items) do
			self:toggleRow(page, entry[1], entry[2])
		end
	end

	local settings = self:createTab("Settings")
	self:sliderRow(settings, "FastAttackDelay", "Attack Delay", 0.05, 0.6)
	self:sliderRow(settings, "SkillDelay", "Skill Delay", 0.1, 1.0)
	self:sliderRow(settings, "BringMobsDistance", "Bring Radius", 5, 80)
	self:sliderRow(settings, "HopDelay", "Hop Delay", 2, 20)
	self:createButton(settings, "Save Settings", function()
		self.state:save()
		Services.notify("settings saved")
	end)
	self:createButton(settings, "Hop Server", function()
		Services.serverHop()
	end)
	self:createButton(settings, "Stop Everything", function()
		if self.onStop then
			self.onStop()
		end
	end)

	local status = self:createTab("Status")
	self.statusLabel = self:createLabel(status, "", 12, THEME.muted, UDim2.new(0, 0, 0, 0))
	self.statusLabel.TextWrapped = true
	self.statusLabel.Size = UDim2.new(1, 0, 0, 160)
end

function Ui:refresh()
	if not self.statusLabel then
		return
	end
	self.statusLabel.Text = table.concat({
		self.state:summary(),
		"tasks: " .. tostring(self.state.counters.attacks),
		"level: " .. tostring(Services.level()),
		"beli: " .. tostring(Services.beli()),
	}, "\n")
end

return Ui
