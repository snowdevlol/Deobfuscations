local cloneref = cloneref or function(instance) return instance end

local Players             = cloneref(game:GetService("Players"))
local Workspace           = cloneref(game:GetService("Workspace"))
local ReplicatedStorage   = cloneref(game:GetService("ReplicatedStorage"))
local CollectionService   = cloneref(game:GetService("CollectionService"))
local RunService          = cloneref(game:GetService("RunService"))
local Lighting            = cloneref(game:GetService("Lighting"))
local VirtualInputManager = cloneref(game:GetService("VirtualInputManager"))
local HttpService         = cloneref(game:GetService("HttpService"))
local UserInputService    = cloneref(game:GetService("UserInputService"))
local LogService          = cloneref(game:GetService("LogService"))
local ScriptContext       = cloneref(game:GetService("ScriptContext"))
local StarterGui          = cloneref(game:GetService("StarterGui"))
local Stats               = cloneref(game:GetService("Stats"))
local TeleportService     = cloneref(game:GetService("TeleportService"))
local GuiService          = cloneref(game:GetService("GuiService"))
local VirtualUser         = cloneref(game:GetService("VirtualUser"))
local TweenService        = cloneref(game:GetService("TweenService"))

local LocalPlayer = Players.LocalPlayer

local CONFIG = {
	API_URL = "https://api.quantumonyx.cc",
	API_KEY = "secretkey-wqe231weqweqweqweqweqwe",
	API_NAME = "QnTmOnyX",
	CDN = "https://raw.githubusercontent.com/flazhy/QuantumOnyx/main/",
	DATA_MODULE = "Util/BloxFruitModule/Preload/Data.lua",
	VISUALS_MODULE = "Util/BloxFruitModule/Preload/Visuals.lua",
	ITEM_KEY = "kQ9mZ2xW7nR4vB1jY6tF3hD8pL5cG0sA",
	TITLE = "Quantum Onyx",
	VERSION = "Quantum Onyx — Blox Fruits",
}

local httpRequest = (syn and syn.request) or (http_request) or (http and http.request) or httprequest

local CommF_ = ReplicatedStorage:WaitForChild("CommF_")
local CommE = ReplicatedStorage:WaitForChild("CommE")
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local FireInvoke = Remotes:WaitForChild("FireInvoke")
local Map = Workspace:WaitForChild("Map")
local Boats = Workspace:WaitForChild("Boats")
local SeaBeasts = Workspace:WaitForChild("SeaBeasts")

local function invoke(name, ...)
	return FireInvoke:InvokeServer(name, ...)
end

local function fire(name, ...)
	return FireInvoke:FireServer(name, ...)
end

local function commF(name, ...)
	return CommF_:InvokeServer(name, ...)
end

local Util = require(ReplicatedStorage:WaitForChild("Util"))
local Net = require(ReplicatedStorage:WaitForChild("Modules"):WaitForChild("Net"))
local ItemConfig = require(ReplicatedStorage:WaitForChild("ItemConfig"))
local NPCManager = require(ReplicatedStorage:WaitForChild("NPCManager"))
local DataModule = require(ReplicatedStorage:WaitForChild(CONFIG.DATA_MODULE))

local Enemies = Util.Enemies
local GuideModule = Util.GuideModule
local WorldOrigin = Util._WorldOrigin
local DangerDistance = Util.DangerDistance
local GetWaterHeightAtLocation = Util.GetWaterHeightAtLocation

local function wait(seconds)
	return task.wait(seconds)
end

local function getCharacter()
	return LocalPlayer.Character or LocalPlayer.CharacterAdded:Wait()
end

local function getRoot()
	local character = LocalPlayer.Character
	return character and character:FindFirstChild("HumanoidRootPart")
end

local function getHumanoid()
	local character = LocalPlayer.Character
	return character and character:FindFirstChildOfClass("Humanoid")
end

local function isAlive()
	local humanoid = getHumanoid()
	return humanoid ~= nil and humanoid.Health > 0
end

local function distance(a, b)
	if not a or not b then
		return math.huge
	end
	return (a.Position - b.Position).Magnitude
end

local function getTool()
	local character = LocalPlayer.Character
	return character and character:FindFirstChildOfClass("Tool")
end

local function equip(tool)
	local humanoid = getHumanoid()
	if humanoid and tool then
		humanoid:EquipTool(tool)
	end
end

local function findToolByName(name)
	local backpack = LocalPlayer:FindFirstChild("Backpack")
	local character = LocalPlayer.Character

	for _, container in ipairs({ backpack, character }) do
		if container then
			for _, item in ipairs(container:GetChildren()) do
				if item:IsA("Tool") and item.Name == name then
					return item
				end
			end
		end
	end
end

local WEAPON_NAMES = { "Sword", "Gun", "Melee", "Blox Fruit", "Demon Fruit" }

local function isWeapon(tool)
	if not tool then
		return false
	end
	for _, className in ipairs(WEAPON_NAMES) do
		if tool:FindFirstChild(className) then
			return true
		end
	end
	return false
end

local character = getCharacter()
local humanoid = character:WaitForChild("Humanoid")
local rootPart = character:WaitForChild("HumanoidRootPart")

local Data = LocalPlayer:WaitForChild("Data")
local Level = Data:WaitForChild("Level")
local Beli = Data:WaitForChild("Beli")
local Frags = Data:WaitForChild("Fragments")
local Sea1 = Data:WaitForChild("Sea1")
local Sea2 = Data:WaitForChild("Sea2")
local Sea3 = Data:WaitForChild("Sea3")

LocalPlayer.CharacterAdded:Connect(function(newCharacter)
	character = newCharacter
	humanoid = newCharacter:WaitForChild("Humanoid")
	rootPart = newCharacter:WaitForChild("HumanoidRootPart")
end)

local Settings = {
	AutoAttack = true,
	AutoAttackGun = true,
	FastAttack = true,
	FastAttackDelay = 0.08,
	BringMobs = true,
	BringMobsDistance = 30,
	AutoSkill = false,
	SkillDelay = 0.5,
	AutoFarmLevel = true,
	AutoFarmBoss = false,
	AutoKillAllBosses = false,
	GetBossQuest = true,
	AutoChest = false,
	ChestType = "Gold",
	ChestFilterType = "All",
	ChestHopCount = 0,
	ChestNearTime = 0,
	ChestTargetTime = 0,
	BlacklistChest = false,
	AutoHopChest = false,
	AutoFindMirageIsland = true,
	AutoBoatSail = true,
	AutoBuyNewBoatWhendies = false,
	BoatProtect = true,
	BoatSelected = "Default",
	AutoStoreFruit = false,
	AutoUnstoreBelowFruit = false,
	AutoRollFruit = false,
	HopIfNoFruit = false,
	HopIfNoBerries = false,
	HopWhenAdmin = false,
	HopDelay = 5,
	FruitCheck = true,
	AutoStats = false,
	StatTarget = "Melee",
	AutoBuyChip = false,
	AutoSellFish = false,
	AutoTeleportKitsune = false,
	AutoBuyTrinkets = false,
	AutoBuyEnchancementColor = false,
	AutoCraftScrolls = false,
	AutoCompleteSecretQuests = false,
	AutoBartiloQuest = false,
	AutoQuestBlaze = false,
	AutoGetAnglerQuest = false,
	ESPPlayer = false,
	ChestESP = false,
	FruitESP = false,
	IslandESP = false,
	ESPChest = false,
	ESPMyBoat = false,
	ESPIsland = false,
	ESP_Berries = false,
	ESP_RealFruits = false,
	ESP_HalloweenBossesPortal = false,
	ESP_Pumpkins = false,
	ESP_CursedSnowman = false,
	OpenAwakenings = false,
	AutoFactoryRaid = false,
	AutoSeaBeast = false,
	AutoSetSpawnPoint = false,
	AutoBuyMelee = false,
	AutoMasterySwords = false,
	AutoFindKitsuneIsland = false,
	AutoTeleportMirage = false,
	AutoFarmPirateRaid = false,
	AutoTaskEliteHunter = false,
	AutoTrickOrTreat = false,
	AutoCollectPumpkin = false,
	AutoSoulReaper = false,
	AutoBerrySafe = false,
	BossesKilled = 0,
	BuyBlackLeg = false,
	BuyElectro = false,
	BuyFishmanKarate = false,
	BuyDeathStep = false,
	BuySharkmanKarate = false,
	BuyElectricClaw = false,
	BuyDragonTalon = false,
	BuySuperhuman = false,
	BuyGodhuman = false,
	BuySanguineArt = false,
	SelectGunTyrant = "Skull Guitar",
	SelectLegendarySword = "Dark Blade",
	PointsSlider = 1,
	CraftScrollAmount = 1,
}

local function toggle(key)
	if Settings[key] == nil then
		Settings[key] = false
	end
	Settings[key] = not Settings[key]
	return Settings[key]
end

local function getEnemies()
	return Enemies:GetChildren()
end

local function nearestEnemy(maxDistance)
	local root = getRoot()
	if not root then
		return
	end

	local best, bestDistance = nil, maxDistance or math.huge
	for _, enemy in ipairs(getEnemies()) do
		local enemyRoot = enemy:FindFirstChild("HumanoidRootPart")
		local enemyHumanoid = enemy:FindFirstChildOfClass("Humanoid")
		if enemyRoot and enemyHumanoid and enemyHumanoid.Health > 0 then
			local d = distance(root, enemyRoot)
			if d < bestDistance then
				best, bestDistance = enemy, d
			end
		end
	end
	return best, bestDistance
end

local function bossesNearby()
	local list = {}
	for _, enemy in ipairs(getEnemies()) do
		local enemyHumanoid = enemy:FindFirstChildOfClass("Humanoid")
		if enemyHumanoid and enemyHumanoid.Health > 0 and enemy:GetAttribute("Boss") then
			table.insert(list, enemy)
		end
	end
	return list
end

local lastAttack = 0

local function fastAttack()
	if not Settings.FastAttack then
		return
	end

	local delay = tonumber(Settings.FastAttackDelay) or 0.08
	if delay <= 0 then
		delay = 0.08
	end

	local now = tick()
	if now - lastAttack < delay then
		return
	end
	lastAttack = now

	local tool = getTool()
	if tool and tool:FindFirstChild("Attack") then
		tool.Attack()
	end
end

local function autoAttack()
	if Settings.AutoAttack == false then
		return
	end

	local tool = getTool()
	if tool and tool.Attack then
		tool.Attack()
	end
end

local function shootGun(target)
	if not Settings.AutoAttackGun or not target then
		return
	end

	local gun = findToolByName("Gun") or findToolByName("Gun")
	if not gun then
		return
	end

	equip(gun)
	wait()
	invoke("CommE", "Shoot", target)
end

local lastSkill = 0

local function autoSkill()
	if not Settings.AutoSkill then
		return
	end

	local now = tick()
	if now - lastSkill < (Settings.SkillDelay or 0.5) then
		return
	end
	lastSkill = now

	local characterLocal = LocalPlayer.Character
	if not characterLocal then
		return
	end

	for _, tool in ipairs(characterLocal:GetChildren()) do
		if tool:IsA("Tool") and isWeapon(tool) then
			for _, ability in ipairs(tool:GetChildren()) do
				if ability:IsA("RemoteEvent") or ability:IsA("RemoteFunction") then
					ability:FireServer()
				end
			end
		end
	end
end

local function bringMob(enemy)
	if not Settings.BringMobs or not enemy then
		return
	end

	local root = getRoot()
	local enemyRoot = enemy:FindFirstChild("HumanoidRootPart")
	local enemyHumanoid = enemy:FindFirstChildOfClass("Humanoid")
	if root and enemyRoot and enemyHumanoid and enemyHumanoid.Health > 0 then
		enemyRoot.CFrame = root.CFrame * CFrame.new(0, 0, -3)
	end
end

local MIRAGE_POSITION = CFrame.new(-10000000, 31, 37016.25)

local function autoFindMirageIsland()
	if not Settings.AutoFindMirageIsland then
		return
	end

	local island = Workspace:FindFirstChild("MysticIsland") or Util.Locations:FindFirstChild("Mirage Island")

	if island then
		Boats:StopBoatTween()
	else
		Util:AutoBoatSail(MIRAGE_POSITION)
	end
end

local function cleanBoatProtection(model)
	for _, part in ipairs(model:GetDescendants()) do
		local name = part.Name
		if name == "BoatProtectBP" or name == "BoatProtectBV" then
			part:Destroy()
		end
	end
end

local function protectBoat()
	if not Settings.BoatProtect then
		return
	end

	for _, boat in ipairs(Boats:GetChildren()) do
		cleanBoatProtection(boat)
	end
end

local function buyBoat()
	if not Settings.AutoBuyNewBoatWhendies then
		return
	end

	local myBoat = Workspace:FindFirstChild(LocalPlayer.Name .. "Boat")
	if not myBoat then
		commF("Buy", "Boat")
		wait(1)
	end
end

local function sailTo(position)
	if not position then
		return
	end
	Util:AutoBoatSail(position)
end

local QUESTS = {
	Bartilo = { name = "BartiloQuest", progress = "BartiloQuestProgress" },
	Blaze = { name = "BlazeQuest", progress = "ZQuestProgress" },
	Angler = { name = "AnglerQuest", progress = "TushitaProgress" },
	Haze = { name = "QuestHaze", progress = "ProQuestProgress" },
	Secret = { name = "SecretQuest", progress = "ProQuestProgress" },
}

local function acceptQuest(questName)
	commF("AcceptQuests", questName)
end

local function requestQuest(npcName)
	commF("RequestQuest", npcName)
end

local function claimQuest(npcName)
	commF("ClaimQuest", npcName)
end

local function abandonQuest()
	commF("AbandonQuest")
end

local function bossQuest(bossName)
	if not Settings.GetBossQuest then
		return
	end
	abandonQuest()
	acceptQuest(bossName)
end

local function questReady(questId)
	local progress = Data:FindFirstChild(questId)
	return progress ~= nil and progress.Value >= 1
end

local function talkTo(npc)
	local ok, name = pcall(function()
		return NPCManager:FindFirstChild(npc)
	end)
	if ok and name then
		requestQuest(npc)
	end
end

local CHEST_TIERS = {
	Gold = "GoldChest",
	Silver = "SilverChest",
	Diamond = "DiamondChest",
	Bronze = "BronzeChest",
}

local function isChest(model)
	if not model then
		return false
	end
	if model:FindFirstChild("TouchInterest") then
		return true
	end
	for _, tier in pairs(CHEST_TIERS) do
		if model.Name:find(tier) or model.Name:find("Chest") then
			return true
		end
	end
	return false
end

local function getChests()
	local list = {}
	for _, model in ipairs(Workspace:GetChildren()) do
		if isChest(model) then
			if Settings.ChestFilterType ~= "All" then
				if model.Name:find(Settings.ChestFilterType) then
					table.insert(list, model)
				end
			else
				table.insert(list, model)
			end
		end
	end
	return list
end

local currentChest = nil

local function detectChest()
	local root = getRoot()
	if not root then
		return
	end

	local best, bestDistance = nil, math.huge
	for _, chest in ipairs(getChests()) do
		local d = distance(root, chest:FindFirstChild("HumanoidRootPart") or chest.PrimaryPart or chest)
		if d < bestDistance then
			best, bestDistance = chest, d
		end
	end

	currentChest = best
	Settings.ChestNearTime = tick()
	return best
end

local chestsCollected = 0

local function chestStep()
	if not Settings.AutoChest or not isAlive() then
		return
	end

	local chest = detectChest()
	if not chest then
		if Settings.AutoHopChest then
			Settings.ChestHopCount = Settings.ChestHopCount + 1
		end
		return
	end

	local root = getRoot()
	local target = chest:FindFirstChild("HumanoidRootPart") or chest.PrimaryPart or chest
	if root and target then
		root.CFrame = target.CFrame + Vector3.new(0, 3, 0)
		chestsCollected = chestsCollected + 1
		Settings.ChestsCollected = chestsCollected
	end
end

local function getFruits()
	local list = {}
	for _, model in ipairs(Workspace:GetChildren()) do
		local ok, fruitName = pcall(function()
			return ItemConfig.Fruits[model.Name]
		end)
		if ok and fruitName then
			table.insert(list, model)
		elseif model:GetAttribute("Fruit") or model.Name:find("Fruit") then
			table.insert(list, model)
		end
	end
	return list
end

local function nearestFruit()
	local root = getRoot()
	if not root then
		return
	end

	local best, bestDistance = nil, math.huge
	for _, fruit in ipairs(getFruits()) do
		local d = distance(root, fruit:FindFirstChild("Handle") or fruit.PrimaryPart or fruit)
		if d < bestDistance then
			best, bestDistance = fruit, d
		end
	end
	return best, bestDistance
end

local function storeFruit()
	if not Settings.AutoStoreFruit then
		return
	end

	local fruit = nearestFruit()
	if fruit then
		commF("StoreFruit", fruit.Name)
	end
end

local function rollFruit()
	if not Settings.AutoRollFruit then
		return
	end
	commF("Cousin", "Random_Auto")
end

local function setStat(statName)
	if not Settings.AutoStats then
		return
	end

	local points = Data:FindFirstChild("Points")
	if points and points.Value > 0 then
		commF("AddPoint", statName, Settings.PointsSlider or 1)
	end
end

local function buyItem(itemName)
	commF("Buy", itemName)
end

local function upgradeRace(raceName)
	commF("UpgradeRace", raceName)
end

local function unlockDifficulty()
	commF("TryUnlockDifficulty")
end

local function buyChip()
	if not Settings.AutoBuyChip then
		return
	end
	commF("BuyBlackChip")
end

local function buyTrinkets()
	if not Settings.AutoBuyTrinkets then
		return
	end
	commF("Buy", "Trinket")
end

local function craftScroll()
	if not Settings.AutoCraftScrolls then
		return
	end
	commF("Craft", Settings.CraftScrollAmount or 1)
end

local function sellFish()
	if not Settings.AutoSellFish then
		return
	end
	commF("SellFish")
end

local function hopServer()
	if Settings.Hopping then
		return
	end
	Settings.Hopping = true

	local ok, servers = pcall(function()
		return HttpService:JSONDecode(
			game:HttpGet(
				("https://games.roblox.com/v1/games/%d/servers/Public?sortOrder=Asc&limit=100"):format(game.PlaceId)
			)
		)
	end)

	if ok and servers and servers.data then
		for _, server in ipairs(servers.data) do
			if server.id ~= game.JobId and server.playing < server.maxPlayers then
				pcall(function()
					TeleportService:TeleportToPlaceInstance(game.PlaceId, server.id, LocalPlayer)
				end)
				return
			end
		end
	end

	wait(Settings.HopDelay or 5)
	Settings.Hopping = false
end

local highlights = {}

local function createHighlight(instance, color, name)
	if not instance or highlights[instance] then
		return
	end

	local highlight = Instance.new("Highlight")
	highlight.Name = name or "QuantumOnyxESP"
	highlight.FillColor = color
	highlight.FillTransparency = 0.7
	highlight.OutlineColor = color
	highlight.Parent = instance
	highlights[instance] = highlight
end

local function clearHighlight(instance)
	local highlight = highlights[instance]
	if highlight then
		highlight:Destroy()
		highlights[instance] = nil
	end
end

local function updateESP()
	for instance, highlight in pairs(highlights) do
		if not instance.Parent then
			highlight:Destroy()
			highlights[instance] = nil
		end
	end

	if Settings.ChestESP or Settings.ESPChest then
		for _, chest in ipairs(getChests()) do
			createHighlight(chest, Color3.fromRGB(255, 200, 60), "ChestESP")
		end
	end

	if Settings.FruitESP or Settings.ESP_RealFruits then
		for _, fruit in ipairs(getFruits()) do
			createHighlight(fruit, Color3.fromRGB(120, 220, 255), "FruitESP")
		end
	end

	if Settings.ESPPlayer then
		for _, player in ipairs(Players:GetPlayers()) do
			if player ~= LocalPlayer and player.Character then
				createHighlight(player.Character, Color3.fromRGB(255, 90, 90), "ESPPlayer")
			end
		end
	end

	if Settings.IslandESP or Settings.ESPIsland then
		for _, island in ipairs(Map:GetChildren()) do
			createHighlight(island, Color3.fromRGB(160, 255, 160), "IslandESP")
		end
	end
end

local function postWebhook(url, payload)
	if not url or url == "" then
		return
	end
	pcall(function()
		request({
			Url = url,
			Method = "POST",
			Headers = { ["Content-Type"] = "application/json" },
			Body = HttpService:JSONEncode(payload),
		})
	end)
end

local function logToWebhook(url, title, description)
	postWebhook(url, {
		embeds = {
			{
				title = title,
				description = description,
				color = 3447003,
				footer = { text = CONFIG.TITLE .. " · " .. LocalPlayer.Name },
			},
		},
	})
end

local function makeUI()
	local ScreenGui = Instance.new("ScreenGui")
	ScreenGui.Name = "QuantumOnyx"
	ScreenGui.ResetOnSpawn = false
	ScreenGui.Parent = LocalPlayer:WaitForChild("PlayerGui")

	local Frame = Instance.new("Frame")
	Frame.Name = CONFIG.TITLE
	Frame.Size = UDim2.fromOffset(540, 460)
	Frame.Position = UDim2.fromScale(0.5, 0.5)
	Frame.AnchorPoint = Vector2.new(0.5, 0.5)
	Frame.BackgroundColor3 = Color3.fromRGB(18, 18, 22)
	Frame.BorderSizePixel = 0
	Frame.Active = true
	Frame.Draggable = true
	Frame.Parent = ScreenGui

	local Title = Instance.new("TextLabel")
	Title.Size = UDim2.new(1, 0, 0, 28)
	Title.BackgroundColor3 = Color3.fromRGB(26, 26, 32)
	Title.BorderSizePixel = 0
	Title.Font = Enum.Font.GothamBold
	Title.TextSize = 14
	Title.TextColor3 = Color3.fromRGB(255, 200, 90)
	Title.Text = CONFIG.VERSION
	Title.Parent = Frame

	local List = Instance.new("ScrollingFrame")
	List.Position = UDim2.fromOffset(0, 28)
	List.Size = UDim2.new(1, 0, 1, -28)
	List.BackgroundTransparency = 1
	List.BorderSizePixel = 0
	List.ScrollBarThickness = 2
	List.CanvasSize = UDim2.fromOffset(0, 0)
	List.Parent = Frame

	local Layout = Instance.new("UIListLayout")
	Layout.Padding = UDim.new(0, 4)
	Layout.Parent = List

	local api = {}
	local y = 0

	local function row(height, text)
		local label = Instance.new("TextButton")
		label.Size = UDim2.new(1, -8, 0, height)
		label.Position = UDim2.fromOffset(4, y)
		label.BackgroundColor3 = Color3.fromRGB(28, 28, 34)
		label.BorderSizePixel = 0
		label.TextColor3 = Color3.fromRGB(235, 235, 235)
		label.TextXAlignment = Enum.TextXAlignment.Left
		label.Text = "  " .. tostring(text)
		label.Font = Enum.Font.Gotham
		label.TextSize = 13
		label.Parent = List
		y = y + height + 4
		List.CanvasSize = UDim2.fromOffset(0, y)
		return label
	end

	function api.addMenu(text)
		local label = row(24, text)
		label.BackgroundColor3 = Color3.fromRGB(40, 40, 48)
		label.TextColor3 = Color3.fromRGB(255, 200, 90)
		label.Font = Enum.Font.GothamBold
	end

	function api.addSection(text)
		local label = row(22, text)
		label.BackgroundColor3 = Color3.fromRGB(48, 34, 34)
		label.TextColor3 = Color3.fromRGB(255, 140, 140)
		label.Font = Enum.Font.GothamBold
	end

	function api.addLabel(text)
		local label = row(18, text)
		label.BackgroundTransparency = 1
		label.TextColor3 = Color3.fromRGB(150, 150, 160)
		return label
	end

	function api.addButton(text, key)
		local button = row(26, text)
		button.MouseButton1Click:Connect(function()
			if key and Settings[key] ~= nil then
				toggle(key)
				button.BackgroundColor3 = Settings[key] and Color3.fromRGB(60, 140, 80) or Color3.fromRGB(28, 28, 34)
			elseif type(key) == "function" then
				key()
			end
		end)
		return button
	end

	function api.CreateToggle(key, section, text)
		local button = api.addButton(text or key, key)
		return button
	end

	function api.CreateDropdown(key, options, text)
		api.addLabel(text or key)
		local current = Settings[key]
		if current == nil and type(options) == "table" then
			current = options[1]
			Settings[key] = current
		end

		local button = row(26, (text or key) .. ": " .. tostring(current))
		button.MouseButton1Click:Connect(function()
			if type(options) == "table" then
				for index, option in ipairs(options) do
					if Settings[key] == option then
						Settings[key] = options[index % #options + 1]
						break
					end
				end
				button.Text = "  " .. (text or key) .. ": " .. tostring(Settings[key])
			end
		end)
		return button
	end

	function api.CreateSlider(text, key, minimum, maximum)
		local value = Settings[key] or minimum or 0
		local button = api.addLabel(text .. " [" .. tostring(value) .. "]")
		button.MouseButton1Click:Connect(function()
			local step = (maximum and minimum) and ((maximum - minimum) / 10) or 1
			Settings[key] = math.min(maximum or value + step, (Settings[key] or value) + step)
			button.Text = "  " .. text .. " [" .. tostring(Settings[key]) .. "]"
		end)
		return button
	end

	function api.CreateBox(text, key)
		return api.addLabel(text)
	end

	return api
end

local ui = makeUI()

ui.addSection("Combat")
ui.CreateToggle("AutoAttack", "Combat", "Auto Attack")
ui.CreateToggle("AutoAttackGun", "Combat", "Auto Attack Gun")
ui.CreateToggle("FastAttack", "Combat", "Fast Attack")
ui.CreateSlider("Fast Attack Delay", "FastAttackDelay", 0.01, 0.5)
ui.CreateToggle("BringMobs", "Combat", "Bring Mobs")
ui.CreateToggle("AutoSkill", "Combat", "Auto Skill")
ui.CreateSlider("Skill Delay", "SkillDelay", 0.1, 2)
ui.CreateDropdown("SelectGunTyrant", { "Skull Guitar", "Bizarre Rifle", "Kabucha" }, "Select Gun Tyrant")
ui.CreateToggle("UseSkullGuitarVases", "Combat", "Use Skull Guitar for Vases")

ui.addSection("Auto Farm")
ui.CreateToggle("AutoFarmLevel", "Auto Farm", "Auto Farm Level")
ui.CreateToggle("AutoFarmBoss", "Auto Farm", "Auto Farm Boss")
ui.CreateToggle("AutoKillAllBosses", "Auto Farm", "Auto Kill All Bosses")
ui.CreateToggle("GetBossQuest", "Auto Farm", "Get Boss Quest")
ui.CreateDropdown("BossList", { "All", "Raid Boss", "Quest Boss" }, "Boss List")
ui.CreateDropdown("BossHopNames", { "Default" }, "Boss Hop Names")
ui.CreateToggle("AutoCompleteSecretQuests", "Auto Farm", "Auto Complete Secret Quests")
ui.CreateToggle("AutoBartiloQuest", "Auto Farm", "Auto Bartilo Quest")
ui.CreateToggle("AutoQuestBlaze", "Auto Farm", "Auto Quest Blaze")
ui.CreateToggle("AutoGetAnglerQuest", "Auto Farm", "Auto Get Angler Quest")
ui.CreateToggle("AutoSellFish", "Auto Farm", "Auto Sell Fish")

ui.addSection("AutoChest")
ui.CreateToggle("AutoChest", "AutoChest", "Start Farming Chest")
ui.CreateDropdown("ChestType", { "Gold", "Silver", "Diamond", "Bronze" }, "Chest Type")
ui.CreateDropdown("ChestFilterType", { "All", "Gold", "Silver", "Diamond" }, "Chest Filter")
ui.CreateToggle("BlacklistChest", "AutoChest", "Blacklist Chest")
ui.CreateToggle("AutoHopChest", "AutoChest", "Auto Hop Chest")
ui.CreateSlider("Hop Delay", "HopDelay", 1, 30)

ui.addSection("World")
ui.CreateToggle("AutoFindMirageIsland", "World", "Auto Find Mirage Island")
ui.CreateToggle("AutoBoatSail", "World", "Auto Boat Sail")
ui.CreateToggle("BoatProtect", "World", "Boat Protect")
ui.CreateToggle("AutoBuyNewBoatWhendies", "World", "Auto Buy New Boat When Dies")
ui.CreateToggle("AutoTeleportKitsune", "World", "Auto Teleport Kitsune")
ui.CreateDropdown("BoatSelected", { "Default", "Small", "Large" }, "Select Boat")

ui.addSection("Fruit")
ui.CreateToggle("AutoRollFruit", "Fruit", "Auto Roll Fruit")
ui.CreateToggle("AutoStoreFruit", "Fruit", "Auto Store Fruit")
ui.CreateToggle("AutoUnstoreBelowFruit", "Fruit", "Auto Unstore Below Fruit")
ui.CreateToggle("HopIfNoFruit", "Fruit", "Hop If No Fruit In Server")
ui.CreateToggle("HopIfNoBerries", "Fruit", "Hop If No Berries")
ui.CreateToggle("HopWhenAdmin", "Fruit", "Hop When Admin")
ui.CreateToggle("FruitCheck", "Fruit", "Fruit Check")
ui.CreateToggle("Tweenfruit", "Fruit", "Teleport to Fruit")
ui.CreateToggle("TPAdvFruitDealer", "Fruit", "Teleport To Advanced Fruit Dealer")
ui.addLabel("Scanning for fruit...")

ui.addSection("Shop")
ui.addButton("Fragment Shop")
ui.addButton("Common Scroll")
ui.addButton("Rare Scroll")
ui.addButton("Mythical Scroll")
ui.CreateDropdown("ScrollType", { "Common Scroll", "Rare Scroll", "Mythical Scroll" }, "Select Scroll")
ui.CreateDropdown("ScrollCraftAmount", { 1, 3, 5, 10 }, "Craft Amount")
ui.CreateSlider("Craft Selected Scroll", "CraftScroll", 1, 10)
ui.CreateToggle("AutoCraftScrolls", "Shop", "Auto Craft Scrolls")
ui.addButton("Reroll Race")
ui.addButton("Reset Player Stats")
ui.addMenu("Scroll Crafting & Trade")

ui.addSection("Races")
ui.addButton("BuyCyborgRace")
ui.addButton("BuyGhoulRace")
ui.addButton("TryUnlockDifficulty")
ui.addMenu("Trinket Refiner")
ui.CreateToggle("AutoBuyTrinkets", "Races", "Auto Buy Trinkets")
ui.CreateToggle("AutoBuyChip", "Races", "Auto Buy Chip")
ui.CreateToggle("AutoBuyEnchancementColor", "Races", "Auto Buy Enhancement Color")

ui.addSection("Player")
ui.CreateToggle("AutoStats", "Player", "Start Adding Stats")
ui.CreateDropdown("StatTarget", { "Melee", "Defense", "Sword", "Gun", "Blox Fruit" }, "Stat Target")
ui.CreateSlider("Points Slider", "PointsSlider", 1, 100)
ui.CreateToggle("AutoBuyMelee", "Player", "Auto Buy Melee")
ui.CreateToggle("AutoMasterySwords", "Player", "Auto Mastery Swords")
ui.CreateToggle("AutoSetSpawnPoint", "Player", "Auto Set Spawn Point")

ui.addSection("ESP")
ui.CreateToggle("ESPPlayer", "ESP", "Players ESP")
ui.CreateToggle("ChestESP", "ESP", "Chest ESP")
ui.CreateToggle("FruitESP", "ESP", "Fruit ESP")
ui.CreateToggle("IslandESP", "ESP", "Islands ESP")
ui.CreateToggle("ESPMyBoat", "ESP", "My Boat ESP")
ui.CreateToggle("ESP_Berries", "ESP", "Berries ESP")
ui.CreateToggle("ESP_HalloweenBossesPortal", "ESP", "Halloween Portals ESP")
ui.CreateToggle("ESP_Pumpkins", "ESP", "Pumpkins ESP")
ui.CreateToggle("ESP_CursedSnowman", "ESP", "Cursed Snowman ESP")

ui.addSection("Server")
ui.addButton("Join Full Moon Server", function() hopServer() end)
ui.addButton("Join Near Full Moon Server", function() hopServer() end)
ui.addButton("Join Mirage Island Server", function() hopServer() end)
ui.addButton("Join Elite Hunter Server", function() hopServer() end)
ui.addButton("Join Kitsune Island Server", function() hopServer() end)
ui.addButton("Join Prehistoric Island Server", function() hopServer() end)
ui.addButton("Join Factory Raid Server", function() hopServer() end)
ui.addButton("Join Castle Raid Server", function() hopServer() end)
ui.addButton("Join 4 Hours Server", function() hopServer() end)
ui.addButton("Rejoin Server", function() hopServer() end)

ui.addSection("Settings")
ui.addLabel("DataLog Webhook URL (Optional)")
ui.addLabel("Webhook Ping & Settings")
ui.addButton("LegendarySwordNames")
ui.CreateDropdown("SelectLegendarySword", { "Dark Blade", "True Triple Katana", "Shark Anchor" }, "Select Legendary Sword")
ui.CreateToggle("OpenAwakenings", "Settings", "Open Awakenings")

local function attackLoop()
	while task.wait() do
		if isAlive() then
			local target = nearestEnemy(Settings.BringMobsDistance or 30)
			if target then
				bringMob(target)
				fastAttack()
				autoAttack()
				shootGun(target)
				autoSkill()
			end
		end
	end
end

local function worldLoop()
	while task.wait(1) do
		if isAlive() then
			autoFindMirageIsland()
			protectBoat()
			buyBoat()
		end
	end
end

local function chestLoop()
	while task.wait(0.5) do
		chestStep()
	end
end

local function fruitLoop()
	while task.wait(0.5) do
		storeFruit()
		rollFruit()
		if Settings.HopIfNoFruit and not nearestFruit() then
			hopServer()
		end
	end
end

local function playerLoop()
	while task.wait(1) do
		setStat(Settings.StatTarget)
		sellFish()
		craftScroll()
		buyChip()
		buyTrinkets()
	end
end

local function espLoop()
	while task.wait(0.5) do
		updateESP()
	end
end

local function LoadLibrary()
	ui.addMenu(CONFIG.VERSION)
end

local function LoadLoops()
	task.spawn(attackLoop)
	task.spawn(worldLoop)
	task.spawn(chestLoop)
	task.spawn(fruitLoop)
	task.spawn(playerLoop)
	task.spawn(espLoop)
end

local function LoadFunctions()
	_G.QuantumOnyx = {
		invoke = invoke,
		fire = fire,
		commF = commF,
		sailTo = sailTo,
		hopServer = hopServer,
		logToWebhook = logToWebhook,
	}
end

local function CoreSetup()
	if not game:IsLoaded() then
		game.Loaded:Wait()
	end

	local dataLoaded = LocalPlayer.PlayerGui:FindFirstChild("DataLoaded")
	if not dataLoaded then
		dataLoaded = LocalPlayer.PlayerGui:WaitForChild("DataLoaded")
	end
end

local function CombatHooks()
	UserInputService.InputBegan:Connect(function(input, processed)
		if processed then
			return
		end
		if input.KeyCode == Enum.KeyCode.Z and Settings.AutoAttack then
			autoAttack()
		end
	end)
end

local function RuntimeServices()
	LocalPlayer.Idled:Connect(function()
		VirtualUser:CaptureController()
		VirtualUser:ClickButton2(Vector2.new())
	end)

	LogService.MessageOut:Connect(function(message, messageType)
		if messageType == Enum.MessageType.MessageError then
			warn("[Quantum Onyx] " .. tostring(message))
		end
	end)
end

LoadLibrary()
LoadLoops()
LoadFunctions()
CoreSetup()
CombatHooks()
RuntimeServices()

local ISLANDS = {
	["Ice Castle"] = CFrame.new(5600, 200, -1900),
	["Hydra Island"] = CFrame.new(-2500, 30, 3400),
	["Indra Island"] = CFrame.new(2800, 30, -4800),
	["Temple of Time"] = CFrame.new(2600, 90, 3400),
	["Castle on the Sea"] = CFrame.new(-5200, 30, -3100),
	["Great Tree"] = CFrame.new(1600, 90, 400),
	["Kingdom of Rose"] = CFrame.new(-900, 200, 5100),
	["Port Town"] = CFrame.new(-400, 30, 3200),
	["Prison"] = CFrame.new(4900, 200, 700),
	["Marine Fortress"] = CFrame.new(-5200, 30, 400),
	["Fountain City"] = CFrame.new(5200, 200, 3600),
	["Haunted Castle"] = CFrame.new(-9600, 200, 5800),
	["Cursed Ship"] = CFrame.new(900, 30, -6300),
	["Mansion"] = CFrame.new(-1000, 200, -6300),
	["Snow Island"] = CFrame.new(1100, 30, -5200),
}

local function teleport(position)
	local root = getRoot()
	if root and position then
		root.CFrame = position
	end
end

local function travelTo(islandName)
	local position = ISLANDS[islandName]
	if position then
		teleport(position)
	end
end

local function getRaidIslands()
	local ok, list = pcall(function()
		return Util:GetRaidIslands()
	end)
	if ok then
		return list
	end
	return {}
end

local function getDungeonIslands()
	local ok, list = pcall(function()
		return Util:GetDungeonIslands()
	end)
	if ok then
		return list
	end
	return {}
end

local function autoFactoryRaid()
	if not Settings.AutoFactoryRaid then
		return
	end

	local island = Workspace:FindFirstChild("FactoryRaid")
	if island then
		local position = island:FindFirstChild("Island") or island.PrimaryPart
		if position then
			teleport(position.CFrame + Vector3.new(0, 10, 0))
		end
	end
end

local function huntSeaBeasts()
	if not Settings.AutoSeaBeast then
		return
	end

	local root = getRoot()
	if not root then
		return
	end

	for _, beast in ipairs(SeaBeasts:GetChildren()) do
		local target = beast:FindFirstChild("HumanoidRootPart") or beast.PrimaryPart
		if target and distance(root, target) < 400 then
			root.CFrame = target.CFrame * CFrame.new(0, 10, 0)
			fastAttack()
			autoAttack()
			return
		end
	end
end

local function openAwakenings()
	if not Settings.OpenAwakenings then
		return
	end
	commF("Buy", "Awakening")
end

local function setSpawnPoint()
	if not Settings.AutoSetSpawnPoint then
		return
	end
	commF("SetSpawn")
end

local function autoKitsune()
	if not Settings.AutoTeleportKitsune then
		return
	end

	local island = Workspace:FindFirstChild("KitsuneIsland")
	if island and island.PrimaryPart then
		teleport(island.PrimaryPart.CFrame + Vector3.new(0, 10, 0))
	end
end

local function islandLoop()
	while task.wait(1) do
		if isAlive() then
			autoFactoryRaid()
			autoKitsune()
			huntSeaBeasts()
			openAwakenings()
			setSpawnPoint()
		end
	end
end

task.spawn(islandLoop)

_G.QuantumOnyx.travelTo = travelTo
_G.QuantumOnyx.islands = ISLANDS
_G.QuantumOnyx.getRaidIslands = getRaidIslands
_G.QuantumOnyx.getDungeonIslands = getDungeonIslands

local function notify(title, text, duration)
	local container = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not container then
		return
	end

	local frame = Instance.new("Frame")
	frame.Size = UDim2.fromOffset(260, 54)
	frame.Position = UDim2.new(1, -280, 1, -80)
	frame.BackgroundColor3 = Color3.fromRGB(24, 24, 30)
	frame.BorderSizePixel = 0
	frame.Parent = container

	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.Gotham
	label.TextSize = 13
	label.TextColor3 = Color3.fromRGB(235, 235, 235)
	label.Text = tostring(title) .. "\n" .. tostring(text)
	label.Parent = frame

	task.delay(duration or 4, function()
		if frame then
			frame:Destroy()
		end
	end)
end

local SETTINGS_FILE = "QuantumOnyx.json"

local function saveSettings()
	local ok = pcall(function()
		if writefile then
			writefile(SETTINGS_FILE, HttpService:JSONEncode(Settings))
		end
	end)
	return ok
end

local function loadSettings()
	local ok, data = pcall(function()
		if readfile and isfile and isfile(SETTINGS_FILE) then
			return HttpService:JSONDecode(readfile(SETTINGS_FILE))
		end
	end)
	if ok and type(data) == "table" then
		for key, value in pairs(data) do
			if Settings[key] ~= nil then
				Settings[key] = value
			end
		end
	end
end

local function hud()
	local container = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not container then
		return
	end

	local label = container:FindFirstChild("HUD")
	if not label then
		label = Instance.new("TextLabel")
		label.Name = "HUD"
		label.Size = UDim2.fromOffset(280, 24)
		label.Position = UDim2.fromOffset(12, 12)
		label.BackgroundColor3 = Color3.fromRGB(20, 20, 26)
		label.BorderSizePixel = 0
		label.Font = Enum.Font.Gotham
		label.TextSize = 13
		label.TextColor3 = Color3.fromRGB(235, 235, 235)
		label.TextXAlignment = Enum.TextXAlignment.Left
		label.Parent = container
	end

	label.Text = string.format(
		"  Level %s   Beli %s   Frags %s   Chests %s   Bosses %s",
		tostring(Level.Value),
		tostring(Beli.Value),
		tostring(Frags.Value),
		tostring(chestsCollected),
		tostring(Settings.BossesKilled or 0)
	)
end

local BOSSES = {
	"Cyborg",
	"Rumble",
	"Magma",
	"Ice Admiral",
	"Diamond",
	"Gomu",
	"Smoke Admiral",
	"Saber Expert",
	"Greybeard",
	"Sea King",
	"King of the Sea",
	"The Saw",
	"The Strongest",
	"Bobby",
	"Fajita",
	"Wysper",
	"Thunder God",
	"Greybeard",
	"Ancient Monk",
	"Baking Staff",
	"Blue Moon",
	"Mad Scientist",
	"Noob Pirate",
	"Dr. Robotnik",
}

local function bossByName(name)
	for _, enemy in ipairs(getEnemies()) do
		if enemy.Name == name then
			local enemyHumanoid = enemy:FindFirstChildOfClass("Humanoid")
			if enemyHumanoid and enemyHumanoid.Health > 0 then
				return enemy
			end
		end
	end
end

local function farmBoss(name)
	if not Settings.AutoFarmBoss and not Settings.AutoKillAllBosses then
		return
	end

	local boss = bossByName(name)
	if not boss then
		return
	end

	local root = getRoot()
	local bossRoot = boss:FindFirstChild("HumanoidRootPart")
	if root and bossRoot then
		if distance(root, bossRoot) > 15 then
			root.CFrame = bossRoot.CFrame * CFrame.new(0, 5, 5)
		else
			fastAttack()
			autoAttack()
		end
	end
end

local function bossLoop()
	while task.wait(0.5) do
		if isAlive() then
			if Settings.AutoKillAllBosses then
				for _, name in ipairs(BOSSES) do
					farmBoss(name)
				end
			elseif Settings.AutoFarmBoss and Settings.BossList and Settings.BossList ~= "All" then
				farmBoss(Settings.BossList)
			end
		end
	end
end

local FIGHTING_STYLES = {
	{ name = "Black Leg", key = "BuyBlackLeg", npc = "Sabi" },
	{ name = "Electro", key = "BuyElectro", npc = "Mad Scientist" },
	{ name = "Fishman Karate", key = "BuyFishmanKarate", npc = "Water Kung-fu Teacher" },
	{ name = "Death Step", key = "BuyDeathStep", npc = "Dark Step Teacher" },
	{ name = "Sharkman Karate", key = "BuySharkmanKarate", npc = "Previous Hero" },
	{ name = "Electric Claw", key = "BuyElectricClaw", npc = "Previous Hero" },
	{ name = "Dragon Talon", key = "BuyDragonTalon", npc = "Uzoth" },
	{ name = "Superhuman", key = "BuySuperhuman", npc = "Martial Arts Master" },
	{ name = "Godhuman", key = "BuyGodhuman", npc = "Ancient Monk" },
	{ name = "Sanguine Art", key = "BuySanguineArt", npc = "Ancient Monk" },
}

local function buyFightingStyles()
	for _, style in ipairs(FIGHTING_STYLES) do
		if Settings[style.key] then
			commF("Buy", style.name)
			wait(0.5)
		end
	end
end

local function eliteHunterTask()
	if not Settings.AutoTaskEliteHunter then
		return
	end
	commF("RequestQuest", "EliteHunter")
	wait(1)
	commF("ClaimQuest", "EliteHunter")
end

local function pirateRaid()
	if not Settings.AutoFarmPirateRaid then
		return
	end

	local raidIslands = getRaidIslands()
	for _, island in ipairs(raidIslands) do
		local target = island.PrimaryPart or island
		if target then
			teleport(target.CFrame + Vector3.new(0, 10, 0))
			wait(1)
		end
	end
end

local function halloween()
	if Settings.AutoTrickOrTreat then
		commF("TrickOrTreat")
	end

	if Settings.AutoCollectPumpkin then
		for _, pumpkin in ipairs(Workspace:GetChildren()) do
			if pumpkin.Name:find("Pumpkin") then
				local target = pumpkin.PrimaryPart or pumpkin:FindFirstChild("Handle")
				if target then
					teleport(target.CFrame + Vector3.new(0, 3, 0))
				end
			end
		end
	end

	if Settings.AutoSoulReaper then
		commF("SoulReaper")
	end

	if Settings.AutoBerrySafe then
		for _, berry in ipairs(Workspace:GetChildren()) do
			if berry.Name:find("Berry") then
				local target = berry.PrimaryPart or berry:FindFirstChild("Handle")
				if target then
					teleport(target.CFrame + Vector3.new(0, 3, 0))
				end
			end
		end
	end
end

local function taskLoop()
	while task.wait(1) do
		if isAlive() then
			buyFightingStyles()
			eliteHunterTask()
			pirateRaid()
			halloween()
			hud()
		end
	end
end

task.spawn(bossLoop)
task.spawn(taskLoop)

loadSettings()

task.spawn(function()
	while task.wait(30) do
		saveSettings()
	end
end)

notify("Quantum Onyx", "Loaded and ready", 4)

_G.QuantumOnyx.notify = notify
_G.QuantumOnyx.saveSettings = saveSettings
_G.QuantumOnyx.loadSettings = loadSettings
_G.QuantumOnyx.bosses = BOSSES
_G.QuantumOnyx.styles = FIGHTING_STYLES

local SKILL_KEYS = {
	Z = Enum.KeyCode.Z,
	X = Enum.KeyCode.X,
	C = Enum.KeyCode.C,
	V = Enum.KeyCode.V,
	F = Enum.KeyCode.F,
}

local skillCooldowns = {}
local skillWindow = 0.35

local function pressSkill(key)
	local characterLocal = LocalPlayer.Character
	if not characterLocal then
		return
	end

	local tool = characterLocal:FindFirstChildOfClass("Tool")
	if not tool then
		return
	end

	local now = tick()
	if now - (skillCooldowns[key] or 0) < skillWindow then
		return
	end
	skillCooldowns[key] = now

	VirtualInputManager:SendKeyEvent(true, SKILL_KEYS[key], false, game)
	wait(0.05)
	VirtualInputManager:SendKeyEvent(false, SKILL_KEYS[key], false, game)
end

local function skillCombo()
	if not Settings.AutoSkill then
		return
	end
	for _, key in ipairs({ "Z", "X", "C", "V" }) do
		pressSkill(key)
		wait(Settings.SkillDelay or 0.5)
	end
end

local function equipBestSword()
	local best, bestDamage = nil, 0
	for _, name in ipairs({ "Dark Blade", "True Triple Katana", "Shark Anchor", "Saber", "Sword" }) do
		local tool = findToolByName(name)
		if tool then
			local damage = tool:GetAttribute("Damage") or 0
			if damage >= bestDamage then
				best, bestDamage = tool, damage
			end
		end
	end
	if best then
		equip(best)
	end
end

local function tradeRequest(playerName)
	local target = Players:FindFirstChild(playerName)
	if not target then
		notify("Trade", "Player not found: " .. tostring(playerName))
		return
	end
	commF("SendTradeRequest", target.Name)
end

local function tradeAccept(senderName)
	local sender = Players:FindFirstChild(senderName)
	if not sender then
		return
	end
	commF("AcceptTrade", sender.Name)
end

local function tradeDecline(senderName)
	commF("DeclineTrade", senderName)
end

local function tradeItems(items)
	for _, itemName in ipairs(items or {}) do
		commF("AddItemToTrade", itemName)
		wait(0.2)
	end
	commF("ConfirmTrade")
end

local function startRaid()
	if not Settings.AutoFactoryRaid then
		return
	end

	local chip = findToolByName("Microchip")
	if not chip then
		commF("Buy", "Microchip")
		wait(1)
	end
	commF("Raid", "Start")
end

local function raidStep()
	if not Settings.AutoFactoryRaid then
		return
	end

	local island = getRaidIslands()[1]
	if island and island.PrimaryPart then
		teleport(island.PrimaryPart.CFrame + Vector3.new(0, 10, 0))
		wait(0.5)
	end

	for _, enemy in ipairs(getEnemies()) do
		local humanoid = enemy:FindFirstChildOfClass("Humanoid")
		local enemyRoot = enemy:FindFirstChild("HumanoidRootPart")
		if humanoid and humanoid.Health > 0 and enemyRoot then
			local root = getRoot()
			if root then
				root.CFrame = enemyRoot.CFrame + Vector3.new(0, 5, 5)
				fastAttack()
				autoAttack()
			end
		end
	end
end

local function awakenFruit()
	if not Settings.OpenAwakenings then
		return
	end
	commF("Buy", "Awakening")
	wait(0.5)
	commF("Awaken", Settings.StatTarget)
end

local function snipeFruit(fruitName)
	if not Settings.FruitCheck then
		return
	end

	for _, fruit in ipairs(getFruits()) do
		if fruit.Name:find(fruitName) then
			local handle = fruit:FindFirstChild("Handle") or fruit.PrimaryPart
			if handle then
				teleport(handle.CFrame + Vector3.new(0, 3, 0))
				notify("Fruit", "Sniped " .. fruit.Name, 3)
				return fruit
			end
		end
	end
end

local function watchRareItems()
	local seen = {}
	while task.wait(1) do
		for _, fruit in ipairs(getFruits()) do
			if not seen[fruit] then
				seen[fruit] = true
				local price = ItemConfig.Fruits and ItemConfig.Fruits[fruit.Name]
				logToWebhook(
					Settings.WebhookURL,
					"Fruit spawned",
					string.format("%s · price %s · server %s", fruit.Name, tostring(price), game.JobId)
				)
				notify("Fruit spawned", fruit.Name, 4)
			end
		end
	end
end

local function trackBossKills()
	local known = {}
	while task.wait(1) do
		for _, boss in ipairs(bossesNearby()) do
			if not known[boss] then
				known[boss] = (boss:FindFirstChildOfClass("Humanoid") or {}).Health or 0
			end
		end

		for boss, health in pairs(known) do
			local humanoid = boss:FindFirstChildOfClass("Humanoid")
			if not humanoid or humanoid.Health <= 0 then
				known[boss] = nil
				Settings.BossesKilled = (Settings.BossesKilled or 0) + 1
				logToWebhook(Settings.WebhookURL, "Boss killed", boss.Name)
			end
		end
	end
end

local function teleportToNPC(npcName)
	local npc = NPCManager:FindFirstChild(npcName)
	if npc and npc.PrimaryPart then
		teleport(npc.PrimaryPart.CFrame + Vector3.new(0, 3, 0))
	end
end

local function itemPrice(itemName)
	local ok, price = pcall(function()
		return ItemConfig.Items[itemName].Price
	end)
	if ok then
		return price
	end
	return nil
end

local function hasItem(itemName)
	local backpack = LocalPlayer:FindFirstChild("Backpack")
	local characterLocal = LocalPlayer.Character
	for _, container in ipairs({ backpack, characterLocal }) do
		if container and container:FindFirstChild(itemName) then
			return true
		end
	end
	return false
end

local keybinds = {}

local function bindKey(keyCode, callback)
	keybinds[keyCode] = callback
	UserInputService.InputBegan:Connect(function(input, processed)
		if processed or input.UserInputType ~= Enum.UserInputType.Keyboard then
			return
		end
		if input.KeyCode == keyCode and keybinds[keyCode] then
			keybinds[keyCode]()
		end
	end)
end

local function setupKeybinds()
	bindKey(Enum.KeyCode.F1, function()
		Settings.AutoAttack = toggle("AutoAttack")
		notify("Auto Attack", tostring(Settings.AutoAttack), 2)
	end)

	bindKey(Enum.KeyCode.F2, function()
		Settings.AutoFarmLevel = toggle("AutoFarmLevel")
		notify("Auto Farm", tostring(Settings.AutoFarmLevel), 2)
	end)

	bindKey(Enum.KeyCode.F3, function()
		Settings.AutoChest = toggle("AutoChest")
		notify("Auto Chest", tostring(Settings.AutoChest), 2)
	end)

	bindKey(Enum.KeyCode.F4, function()
		hopServer()
	end)

	bindKey(Enum.KeyCode.F5, function()
		equipBestSword()
	end)
end

local function exportProfile()
	local ok, json = pcall(function()
		return HttpService:JSONEncode(Settings)
	end)
	if ok and setclipboard then
		setclipboard(json)
		notify("Profile", "Copied to clipboard", 3)
	end
	return json
end

local function importProfile(json)
	local ok, data = pcall(function()
		return HttpService:JSONDecode(json)
	end)
	if ok and type(data) == "table" then
		for key, value in pairs(data) do
			if Settings[key] ~= nil then
				Settings[key] = value
			end
		end
		notify("Profile", "Imported", 3)
		return true
	end
	notify("Profile", "Invalid profile", 3)
	return false
end

local function autoReconnect()
	local lastPosition = nil
	while task.wait(5) do
		local root = getRoot()
		if root then
			lastPosition = root.Position
		elseif lastPosition then
			pcall(function()
				TeleportService:Teleport(game.PlaceId, LocalPlayer)
			end)
		end
	end
end

local function farmStep()
	if not Settings.AutoFarmLevel or not isAlive() then
		return
	end

	local target = nearestEnemy(Settings.BringMobsDistance or 30)
	if not target then
		local quests = Data:FindFirstChild("Quests")
		if quests then
			for _, quest in ipairs(quests:GetChildren()) do
				if not questReady(quest.Name) then
					requestQuest(quest.Name)
				end
			end
		end
		return
	end

	local root = getRoot()
	local enemyRoot = target:FindFirstChild("HumanoidRootPart")
	if root and enemyRoot then
		if distance(root, enemyRoot) > 12 then
			root.CFrame = enemyRoot.CFrame * CFrame.new(0, 6, 6)
		else
			fastAttack()
			autoAttack()
			skillCombo()
			equipBestSword()
		end
	end
end

local function autoLoop()
	while task.wait(0.2) do
		farmStep()
		raidStep()
		awakenFruit()
		if Settings.HopIfNoFruit then
			local fruit = nearestFruit()
			if fruit then
				snipeFruit(fruit.Name)
			end
		end
	end
end

setupKeybinds()
task.spawn(autoLoop)
task.spawn(watchRareItems)
task.spawn(trackBossKills)
task.spawn(autoReconnect)

_G.QuantumOnyx.tradeRequest = tradeRequest
_G.QuantumOnyx.tradeAccept = tradeAccept
_G.QuantumOnyx.tradeDecline = tradeDecline
_G.QuantumOnyx.tradeItems = tradeItems
_G.QuantumOnyx.startRaid = startRaid
_G.QuantumOnyx.awakenFruit = awakenFruit
_G.QuantumOnyx.snipeFruit = snipeFruit
_G.QuantumOnyx.teleportToNPC = teleportToNPC
_G.QuantumOnyx.itemPrice = itemPrice
_G.QuantumOnyx.hasItem = hasItem
_G.QuantumOnyx.exportProfile = exportProfile
_G.QuantumOnyx.importProfile = importProfile
_G.QuantumOnyx.equipBestSword = equipBestSword
_G.QuantumOnyx.pressSkill = pressSkill

local ESP_COLORS = {
	Player = Color3.fromRGB(255, 90, 90),
	Chest = Color3.fromRGB(255, 200, 60),
	Fruit = Color3.fromRGB(120, 220, 255),
	Island = Color3.fromRGB(160, 255, 160),
	Boat = Color3.fromRGB(255, 140, 255),
	Berry = Color3.fromRGB(140, 120, 255),
}

local espTags = {}

local function tagESP(instance, text, color, offset)
	if not instance or espTags[instance] then
		return
	end

	local billboard = Instance.new("BillboardGui")
	billboard.Name = "QuantumOnyxTag"
	billboard.Size = UDim2.fromOffset(180, 36)
	billboard.StudsOffset = Vector3.new(0, offset or 3, 0)
	billboard.AlwaysOnTop = true
	billboard.Parent = instance

	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.GothamBold
	label.TextSize = 13
	label.TextColor3 = color or Color3.new(1, 1, 1)
	label.TextStrokeTransparency = 0.4
	label.Text = text
	label.Parent = billboard

	espTags[instance] = { gui = billboard, label = label }
end

local function clearESPTags()
	for instance, data in pairs(espTags) do
		if data.gui then
			data.gui:Destroy()
		end
		espTags[instance] = nil
	end
end

local function updateTags()
	local root = getRoot()

	if Settings.ESPPlayer then
		for _, player in ipairs(Players:GetPlayers()) do
			if player ~= LocalPlayer and player.Character then
				local characterLocal = player.Character
				local playerRoot = characterLocal:FindFirstChild("HumanoidRootPart")
				local playerHumanoid = characterLocal:FindFirstChildOfClass("Humanoid")
				if playerRoot and playerHumanoid and playerHumanoid.Health > 0 then
					local text = player.Name
					if root then
						text = text .. string.format(" · %dm", math.floor(distance(root, playerRoot)))
					end
					tagESP(playerRoot, text, ESP_COLORS.Player, 3)
				end
			end
		end
	end

	if Settings.ChestESP or Settings.ESPChest then
		for _, chest in ipairs(getChests()) do
			local target = chest:FindFirstChild("HumanoidRootPart") or chest.PrimaryPart or chest
			local text = chest.Name
			if root then
				text = text .. string.format(" · %dm", math.floor(distance(root, target)))
			end
			tagESP(target, text, ESP_COLORS.Chest, 2)
		end
	end

	if Settings.FruitESP then
		for _, fruit in ipairs(getFruits()) do
			local target = fruit:FindFirstChild("Handle") or fruit.PrimaryPart or fruit
			tagESP(target, fruit.Name, ESP_COLORS.Fruit, 2)
		end
	end

	if Settings.ESPMyBoat then
		local boat = Boats:FindFirstChild(LocalPlayer.Name .. "Boat")
		if boat and boat.PrimaryPart then
			tagESP(boat.PrimaryPart, "My Boat", ESP_COLORS.Boat, 4)
		end
	end
end

local function makeTabs()
	local gui = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not gui then
		return
	end
	local frame = gui:FindFirstChild(CONFIG.TITLE)
	if not frame then
		return
	end

	local tabBar = Instance.new("Frame")
	tabBar.Name = "Tabs"
	tabBar.Size = UDim2.new(1, 0, 0, 24)
	tabBar.Position = UDim2.fromOffset(0, 28)
	tabBar.BackgroundTransparency = 1
	tabBar.Parent = frame

	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Horizontal
	layout.Padding = UDim.new(0, 4)
	layout.Parent = tabBar

	local tabs = {}
	local active = nil

	local function selectTab(name)
		active = name
		for tabName, button in pairs(tabs) do
			button.BackgroundColor3 = (tabName == name)
				and Color3.fromRGB(60, 140, 80)
				or Color3.fromRGB(28, 28, 34)
		end
	end

	local function addTab(name)
		local button = Instance.new("TextButton")
		button.Size = UDim2.fromOffset(84, 22)
		button.BackgroundColor3 = Color3.fromRGB(28, 28, 34)
		button.BorderSizePixel = 0
		button.Font = Enum.Font.Gotham
		button.TextSize = 12
		button.TextColor3 = Color3.fromRGB(235, 235, 235)
		button.Text = name
		button.Parent = tabBar
		button.MouseButton1Click:Connect(function()
			selectTab(name)
		end)
		tabs[name] = button
		if not active then
			selectTab(name)
		end
	end

	for _, name in ipairs({ "Combat", "Farm", "Chest", "Fruit", "World", "Player", "ESP", "Server" }) do
		addTab(name)
	end

	local list = frame:FindFirstChildWhichIsA("ScrollingFrame")
	if list then
		list.Position = UDim2.fromOffset(0, 56)
		list.Size = UDim2.new(1, 0, 1, -56)
	end
end

local function fps()
	local fpsValue = 0
	task.spawn(function()
		local frames = 0
		local start = tick()
		while true do
			frames = frames + 1
			local now = tick()
			if now - start >= 1 then
				fpsValue = frames / (now - start)
				frames = 0
				start = now
			end
			task.wait()
		end
	end)
	return function()
		return fpsValue
	end
end

local getFPS = fps()

local function ping()
	local ok, value = pcall(function()
		return Stats.Network.ServerStatsItem["Data Ping"]:GetValue()
	end)
	if ok then
		return math.floor(value)
	end
	return 0
end

local function advancedHUD()
	local gui = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not gui then
		return
	end

	local label = gui:FindFirstChild("AdvancedHUD")
	if not label then
		label = Instance.new("TextLabel")
		label.Name = "AdvancedHUD"
		label.Size = UDim2.fromOffset(300, 20)
		label.Position = UDim2.fromOffset(12, 38)
		label.BackgroundTransparency = 1
		label.Font = Enum.Font.Code
		label.TextSize = 12
		label.TextColor3 = Color3.fromRGB(180, 220, 180)
		label.TextXAlignment = Enum.TextXAlignment.Left
		label.Parent = gui
	end

	label.Text = string.format(
		"  FPS %d  ·  Ping %d ms  ·  Job %s",
		math.floor(getFPS()),
		ping(),
		string.sub(game.JobId, 1, 8)
	)
end

local function watchKick()
	LogService.MessageOut:Connect(function(message, messageType)
		if messageType ~= Enum.MessageType.MessageError then
			return
		end
		if message:find("kick") or message:find("disconnected") or message:find("Kick") then
			notify("Reconnect", "Rejoining server", 3)
			wait(3)
			pcall(function()
				TeleportService:Teleport(game.PlaceId, LocalPlayer)
			end)
		end
	end)
end

local function hopLowPopulation()
	local ok, servers = pcall(function()
		return HttpService:JSONDecode(
			game:HttpGet(
				("https://games.roblox.com/v1/games/%d/servers/Public?sortOrder=Asc&limit=100"):format(game.PlaceId)
			)
		)
	end)

	if not ok or not servers or not servers.data then
		hopServer()
		return
	end

	local best, bestPlayers = nil, math.huge
	for _, server in ipairs(servers.data) do
		if server.id ~= game.JobId and server.playing < bestPlayers then
			best, bestPlayers = server, server.playing
		end
	end

	if best then
		pcall(function()
			TeleportService:TeleportToPlaceInstance(game.PlaceId, best.id, LocalPlayer)
		end)
	end
end

local function tagLoop()
	while task.wait(0.5) do
		updateTags()
		advancedHUD()
	end
end

makeTabs()
task.spawn(tagLoop)
watchKick()

_G.QuantumOnyx.hopLowPopulation = hopLowPopulation
_G.QuantumOnyx.clearESPTags = clearESPTags
_G.QuantumOnyx.updateTags = updateTags
_G.QuantumOnyx.fps = getFPS
_G.QuantumOnyx.ping = ping

local QUEST_BOARDS = {
	Sea1 = {
		{ npc = "Quest Giver", level = 1, name = "Bandit Quest" },
		{ npc = "Quest Giver", level = 15, name = "Monkey Quest" },
		{ npc = "Quest Giver", level = 30, name = "Brutal Quest" },
		{ npc = "Quest Giver", level = 60, name = "Pirate Quest" },
		{ npc = "Quest Giver", level = 90, name = "Marine Quest" },
		{ npc = "Quest Giver", level = 120, name = "Sky Quest" },
		{ npc = "Quest Giver", level = 150, name = "Prison Quest" },
		{ npc = "Quest Giver", level = 185, name = "Colosseum Quest" },
		{ npc = "Quest Giver", level = 225, name = "Magma Quest" },
		{ npc = "Quest Giver", level = 275, name = "Cursed Ship Quest" },
		{ npc = "Quest Giver", level = 325, name = "Snow Quest" },
	},
	Sea2 = {
		{ npc = "Quest Giver", level = 375, name = "Kingdom Quest" },
		{ npc = "Quest Giver", level = 450, name = "Green Zone Quest" },
		{ npc = "Quest Giver", level = 525, name = "Graveyard Quest" },
		{ npc = "Quest Giver", level = 625, name = "Snow Mountain Quest" },
		{ npc = "Quest Giver", level = 700, name = "Hot and Cold Quest" },
		{ npc = "Quest Giver", level = 800, name = "Cursed Ship Quest 2" },
		{ npc = "Quest Giver", level = 925, name = "Upper Sky Quest" },
		{ npc = "Quest Giver", level = 1000, name = "Haunted Castle Quest" },
		{ npc = "Quest Giver", level = 1100, name = "Hydra Quest" },
		{ npc = "Quest Giver", level = 1250, name = "Great Tree Quest" },
	},
	Sea3 = {
		{ npc = "Quest Giver", level = 1500, name = "Port Town Quest" },
		{ npc = "Quest Giver", level = 1625, name = "Hydra Island Quest" },
		{ npc = "Quest Giver", level = 1725, name = "Great Tree Quest 3" },
		{ npc = "Quest Giver", level = 1850, name = "Castle on the Sea Quest" },
		{ npc = "Quest Giver", level = 2000, name = "Kitsune Island Quest" },
		{ npc = "Quest Giver", level = 2200, name = "Haunted Castle Quest 3" },
		{ npc = "Quest Giver", level = 2400, name = "Prehistoric Island Quest" },
	},
}

local function currentSea()
	if Sea3.Value then
		return "Sea3"
	elseif Sea2.Value then
		return "Sea2"
	end
	return "Sea1"
end

local function bestQuest()
	local level = Level.Value
	local board = QUEST_BOARDS[currentSea()] or {}
	local best = nil
	for _, quest in ipairs(board) do
		if level >= quest.level then
			best = quest
		end
	end
	return best
end

local function questLoop()
	while task.wait(2) do
		if not Settings.AutoFarmLevel or not isAlive() then
			continue
		end

		local quest = bestQuest()
		if not quest then
			continue
		end

		local progress = Data:FindFirstChild("Quests")
		local done = false
		if progress then
			for _, entry in ipairs(progress:GetChildren()) do
				if entry.Name == quest.name and entry.Value >= 1 then
					done = true
				end
			end
		end

		if done then
			claimQuest(quest.npc)
			notify("Quest", quest.name .. " complete", 3)
		else
			requestQuest(quest.npc)
			wait(1)
			acceptQuest(quest.name)
		end
	end
end

local SHOP_ITEMS = {
	{ name = "Microchip", price = 1000 },
	{ name = "Race Reroll", price = 3000 },
	{ name = "Stat Refund", price = 2500 },
	{ name = "Fighting Style Reroll", price = 2200 },
	{ name = "Trinket", price = 500 },
	{ name = "Black Chip", price = 1500 },
	{ name = "Cursed Dual Katana", price = 0 },
	{ name = "Godhuman", price = 0 },
}

local function shopItem(name)
	for _, item in ipairs(SHOP_ITEMS) do
		if item.name == name then
			if Beli.Value >= item.price then
				commF("Buy", item.name)
				notify("Shop", "Bought " .. item.name, 2)
			else
				notify("Shop", "Not enough Beli for " .. item.name, 2)
			end
			return true
		end
	end
	return false
end

local function buyAllShop()
	for _, item in ipairs(SHOP_ITEMS) do
		if Beli.Value >= item.price then
			commF("Buy", item.name)
			wait(0.5)
		end
	end
end

local function rerollRace()
	if Beli.Value < 3000 then
		notify("Race", "Not enough Beli", 2)
		return
	end
	commF("Buy", "Race Reroll")
end

local function resetStats()
	commF("ResetStats")
end

local function subMenu(title, expanded)
	local gui = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not gui then
		return
	end
	local frame = gui:FindFirstChild(CONFIG.TITLE)
	if not frame then
		return
	end
	local list = frame:FindFirstChildWhichIsA("ScrollingFrame")
	if not list then
		return
	end

	local holder = Instance.new("Frame")
	holder.Name = title
	holder.Size = UDim2.new(1, -8, 0, 24)
	holder.BackgroundColor3 = Color3.fromRGB(36, 36, 44)
	holder.BorderSizePixel = 0
	holder.Parent = list

	local header = Instance.new("TextButton")
	header.Size = UDim2.fromScale(1, 1)
	header.BackgroundTransparency = 1
	header.Font = Enum.Font.GothamBold
	header.TextSize = 13
	header.TextColor3 = Color3.fromRGB(255, 200, 90)
	header.TextXAlignment = Enum.TextXAlignment.Left
	header.Text = (expanded and "  v " or "  > ") .. title
	header.Parent = holder

	local body = Instance.new("Frame")
	body.Size = UDim2.new(1, 0, 0, 0)
	body.Position = UDim2.fromOffset(0, 24)
	body.BackgroundTransparency = 1
	body.ClipsDescendants = true
	body.Visible = expanded or false
	body.Parent = holder
	holder.Size = UDim2.new(1, -8, 0, expanded and 24 or 24)

	header.MouseButton1Click:Connect(function()
		body.Visible = not body.Visible
		header.Text = (body.Visible and "  v " or "  > ") .. title
	end)

	return body
end

local function playerListUI()
	local gui = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not gui then
		return
	end

	local holder = gui:FindFirstChild("PlayerList")
	if not holder then
		holder = Instance.new("ScrollingFrame")
		holder.Name = "PlayerList"
		holder.Size = UDim2.fromOffset(220, 260)
		holder.Position = UDim2.new(0, 8, 0, 70)
		holder.BackgroundColor3 = Color3.fromRGB(22, 22, 28)
		holder.BorderSizePixel = 0
		holder.ScrollBarThickness = 2
		holder.Parent = gui

		local layout = Instance.new("UIListLayout")
		layout.Padding = UDim.new(0, 3)
		layout.Parent = holder
	end

	for _, child in ipairs(holder:GetChildren()) do
		if child:IsA("TextButton") then
			child:Destroy()
		end
	end

	for _, player in ipairs(Players:GetPlayers()) do
		if player ~= LocalPlayer then
			local row = Instance.new("TextButton")
			row.Size = UDim2.new(1, -6, 0, 22)
			row.BackgroundColor3 = Color3.fromRGB(30, 30, 38)
			row.BorderSizePixel = 0
			row.Font = Enum.Font.Gotham
			row.TextSize = 12
			row.TextColor3 = Color3.fromRGB(230, 230, 230)
			row.Text = "  " .. player.Name
			row.Parent = holder

			row.MouseButton1Click:Connect(function()
				local characterLocal = player.Character
				local target = characterLocal and characterLocal:FindFirstChild("HumanoidRootPart")
				if target then
					teleport(target.CFrame + Vector3.new(0, 5, 5))
					notify("Teleport", player.Name, 2)
				end
			end)

			row.MouseButton2Click:Connect(function()
				tradeRequest(player.Name)
			end)
		end
	end
end

local function chatCommands()
	LocalPlayer.Chatted:Connect(function(message)
		local lower = string.lower(message)
		if lower == "!tp" then
			travelTo(Settings.SelectIsland or "Kingdom of Rose")
		elseif lower == "!hop" then
			hopServer()
		elseif lower == "!stop" then
			Settings.AutoFarmLevel = false
			Settings.AutoAttack = false
			Settings.AutoChest = false
			notify("Commands", "All farming disabled", 3)
		elseif lower == "!start" then
			Settings.AutoFarmLevel = true
			Settings.AutoAttack = true
			notify("Commands", "Farming enabled", 3)
		elseif lower == "!save" then
			saveSettings()
			notify("Commands", "Settings saved", 2)
		end
	end)
end

local function toolManager()
	local equipped = nil
	while task.wait(0.5) do
		if not Settings.AutoAttack then
			continue
		end

		local tool = getTool()
		if tool and tool ~= equipped and isWeapon(tool) then
			equipped = tool
		end

		if equipped and not equipped.Parent then
			equipped = nil
			equipBestSword()
		end
	end
end

local function levelWatch()
	local lastLevel = Level.Value
	local lastBeli = Beli.Value
	while task.wait(2) do
		if Level.Value > lastLevel then
			notify("Level up", tostring(lastLevel) .. " -> " .. tostring(Level.Value), 3)
			lastLevel = Level.Value
		end

		if Beli.Value - lastBeli > 100000 then
			notify("Beli", "+" .. tostring(Beli.Value - lastBeli), 2)
			lastBeli = Beli.Value
		end
	end
end

local function chestStats()
	Settings.ChestsCollected = chestsCollected
	while task.wait(1) do
		Settings.ChestsCollected = chestsCollected
	end
end

local shopSection = subMenu("Shop", false)
local questSection = subMenu("Quests", false)
local playerSection = subMenu("Players", false)

task.spawn(questLoop)
task.spawn(toolManager)
task.spawn(levelWatch)
task.spawn(chestStats)
task.spawn(function()
	while task.wait(3) do
		playerListUI()
	end
end)
chatCommands()

_G.QuantumOnyx.shopItem = shopItem
_G.QuantumOnyx.buyAllShop = buyAllShop
_G.QuantumOnyx.rerollRace = rerollRace
_G.QuantumOnyx.resetStats = resetStats
_G.QuantumOnyx.bestQuest = bestQuest
_G.QuantumOnyx.currentSea = currentSea
_G.QuantumOnyx.playerListUI = playerListUI
_G.QuantumOnyx.subMenu = subMenu

local FISHING_NPCS = {
	"FishingNPC",
	"Angler",
	"Fisherman",
}

local function fishingRod()
	local rod = findToolByName(Settings.SelectedRod or "Rod")
	if rod then
		return rod
	end
	for _, tool in ipairs((LocalPlayer.Character and LocalPlayer.Character:GetChildren()) or {}) do
		if tool:IsA("Tool") and tool.Name:find("Rod") then
			return tool
		end
	end
	local backpack = LocalPlayer:FindFirstChild("Backpack")
	for _, tool in ipairs((backpack and backpack:GetChildren()) or {}) do
		if tool:IsA("Tool") and tool.Name:find("Rod") then
			return tool
		end
	end
end

local function castRod()
	local rod = fishingRod()
	if not rod then
		notify("Fishing", "No rod equipped", 2)
		return false
	end
	equip(rod)
	wait(0.2)
	rod:Activate()
	return true
end

local function sellFishAll()
	for _, npc in ipairs(FISHING_NPCS) do
		local found = NPCManager:FindFirstChild(npc)
		if found and found.PrimaryPart then
			teleport(found.PrimaryPart.CFrame + Vector3.new(0, 3, 0))
			wait(1)
			commF("SellFish")
			break
		end
	end
end

local function fishingLoop()
	while task.wait(1) do
		if not Settings.AutoFish or not isAlive() then
			continue
		end

		if not castRod() then
			break
		end

		wait(Settings.FishDelay or 2)
		commF("Fishing", "Reel")

		if Settings.AutoSellFish then
			sellFishAll()
		end
	end
end

local function seaBeastLoop()
	while task.wait(0.5) do
		if not Settings.AutoSeaBeast or not isAlive() then
			continue
		end

		local root = getRoot()
		if not root then
			continue
		end

		for _, beast in ipairs(SeaBeasts:GetChildren()) do
			local humanoid = beast:FindFirstChildOfClass("Humanoid")
			local target = beast:FindFirstChild("HumanoidRootPart") or beast.PrimaryPart
			if humanoid and humanoid.Health > 0 and target then
				if distance(root, target) > 20 then
					root.CFrame = target.CFrame * CFrame.new(0, 15, 0)
				else
					fastAttack()
					autoAttack()
					shootGun(beast)
				end
			end
		end
	end
end

local TRADE_STATE = {
	open = false,
	offered = {},
	partner = nil,
}

local function tradeHub()
	local gui = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not gui then
		return
	end

	local frame = gui:FindFirstChild("TradeHub")
	if not frame then
		frame = Instance.new("Frame")
		frame.Name = "TradeHub"
		frame.Size = UDim2.fromOffset(320, 300)
		frame.Position = UDim2.fromScale(0.5, 0.5)
		frame.AnchorPoint = Vector2.new(0.5, 0.5)
		frame.BackgroundColor3 = Color3.fromRGB(20, 20, 26)
		frame.BorderSizePixel = 0
		frame.Visible = false
		frame.Parent = gui

		local title = Instance.new("TextLabel")
		title.Size = UDim2.new(1, 0, 0, 26)
		title.BackgroundColor3 = Color3.fromRGB(30, 30, 38)
		title.BorderSizePixel = 0
		title.Font = Enum.Font.GothamBold
		title.TextSize = 13
		title.TextColor3 = Color3.fromRGB(255, 200, 90)
		title.Text = "Trade Hub"
		title.Parent = frame

		local list = Instance.new("ScrollingFrame")
		list.Name = "Items"
		list.Position = UDim2.fromOffset(0, 26)
		list.Size = UDim2.new(1, 0, 1, -60)
		list.BackgroundTransparency = 1
		list.BorderSizePixel = 0
		list.ScrollBarThickness = 2
		list.Parent = frame

		local layout = Instance.new("UIListLayout")
		layout.Padding = UDim.new(0, 3)
		layout.Parent = list

		local confirm = Instance.new("TextButton")
		confirm.Position = UDim2.new(0, 6, 1, -30)
		confirm.Size = UDim2.new(1, -12, 0, 24)
		confirm.BackgroundColor3 = Color3.fromRGB(60, 140, 80)
		confirm.BorderSizePixel = 0
		confirm.Font = Enum.Font.GothamBold
		confirm.TextSize = 13
		confirm.TextColor3 = Color3.fromRGB(240, 240, 240)
		confirm.Text = "Confirm trade"
		confirm.Parent = frame
		confirm.MouseButton1Click:Connect(function()
			tradeItems(TRADE_STATE.offered)
			TRADE_STATE.offered = {}
			notify("Trade", "Offer sent", 2)
		end)
	end

	local list = frame:FindFirstChild("Items")
	for _, child in ipairs(list:GetChildren()) do
		if child:IsA("TextButton") then
			child:Destroy()
		end
	end

	local containers = { LocalPlayer:FindFirstChild("Backpack"), LocalPlayer.Character }
	for _, container in ipairs(containers) do
		if container then
			for _, item in ipairs(container:GetChildren()) do
				if item:IsA("Tool") then
					local row = Instance.new("TextButton")
					row.Size = UDim2.new(1, -6, 0, 22)
					row.BackgroundColor3 = Color3.fromRGB(30, 30, 38)
					row.BorderSizePixel = 0
					row.Font = Enum.Font.Gotham
					row.TextSize = 12
					row.TextColor3 = Color3.fromRGB(230, 230, 230)
					row.Text = "  " .. item.Name
					row.Parent = list
					row.MouseButton1Click:Connect(function()
						table.insert(TRADE_STATE.offered, item.Name)
						row.BackgroundColor3 = Color3.fromRGB(60, 140, 80)
						notify("Trade", "Added " .. item.Name, 1)
					end)
				end
			end
		end
	end
end

local function openTradeHub()
	local gui = LocalPlayer.PlayerGui:FindFirstChild("QuantumOnyx")
	if not gui then
		return
	end
	local frame = gui:FindFirstChild("TradeHub")
	if frame then
		tradeHub()
		frame.Visible = not frame.Visible
	end
end

local ISLAND_MODELS = {
	"Kingdom of Rose",
	"Ice Castle",
	"Hydra Island",
	"Great Tree",
	"Castle on the Sea",
	"Prehistoric Island",
	"Kitsune Island",
	"Temple of Time",
}

local function islandESP()
	if not (Settings.IslandESP or Settings.ESPIsland) then
		return
	end

	for _, name in ipairs(ISLAND_MODELS) do
		local island = Map:FindFirstChild(name) or Workspace:FindFirstChild(name)
		if island then
			local target = island.PrimaryPart or island:FindFirstChildWhichIsA("BasePart")
			if target then
				tagESP(target, name, ESP_COLORS.Island, 25)
			end
		end
	end
end

local function boatESP()
	if not Settings.ESPMyBoat then
		return
	end

	for _, boat in ipairs(Boats:GetChildren()) do
		local target = boat.PrimaryPart or boat:FindFirstChildWhichIsA("BasePart")
		if target then
			tagESP(target, boat.Name, ESP_COLORS.Boat, 6)
		end
	end
end

local SETTINGS_LAYOUT = {
	{
		section = "Combat",
		items = {
			{ key = "AutoAttack", kind = "toggle", label = "Auto Attack" },
			{ key = "AutoAttackGun", kind = "toggle", label = "Auto Attack Gun" },
			{ key = "FastAttack", kind = "toggle", label = "Fast Attack" },
			{ key = "FastAttackDelay", kind = "slider", label = "Fast Attack Delay", min = 0.01, max = 0.5 },
			{ key = "AutoSkill", kind = "toggle", label = "Auto Skill" },
			{ key = "SkillDelay", kind = "slider", label = "Skill Delay", min = 0.1, max = 2 },
		},
	},
	{
		section = "Farming",
		items = {
			{ key = "AutoFarmLevel", kind = "toggle", label = "Auto Farm Level" },
			{ key = "AutoFarmBoss", kind = "toggle", label = "Auto Farm Boss" },
			{ key = "AutoKillAllBosses", kind = "toggle", label = "Auto Kill All Bosses" },
			{ key = "AutoChest", kind = "toggle", label = "Auto Chest" },
			{ key = "AutoFish", kind = "toggle", label = "Auto Fish" },
			{ key = "AutoSeaBeast", kind = "toggle", label = "Auto Sea Beast" },
		},
	},
	{
		section = "Fruit",
		items = {
			{ key = "AutoRollFruit", kind = "toggle", label = "Auto Roll Fruit" },
			{ key = "AutoStoreFruit", kind = "toggle", label = "Auto Store Fruit" },
			{ key = "HopIfNoFruit", kind = "toggle", label = "Hop If No Fruit" },
			{ key = "FruitCheck", kind = "toggle", label = "Fruit Check" },
		},
	},
	{
		section = "World",
		items = {
			{ key = "AutoFindMirageIsland", kind = "toggle", label = "Auto Find Mirage Island" },
			{ key = "BoatProtect", kind = "toggle", label = "Boat Protect" },
			{ key = "AutoBoatSail", kind = "toggle", label = "Auto Boat Sail" },
			{ key = "AutoFactoryRaid", kind = "toggle", label = "Auto Factory Raid" },
		},
	},
	{
		section = "Visuals",
		items = {
			{ key = "ESPPlayer", kind = "toggle", label = "Players ESP" },
			{ key = "ChestESP", kind = "toggle", label = "Chest ESP" },
			{ key = "FruitESP", kind = "toggle", label = "Fruit ESP" },
			{ key = "IslandESP", kind = "toggle", label = "Islands ESP" },
			{ key = "ESPMyBoat", kind = "toggle", label = "My Boat ESP" },
		},
	},
}

local function settingsScreen()
	for _, group in ipairs(SETTINGS_LAYOUT) do
		ui.addSection(group.section)
		for _, item in ipairs(group.items) do
			if item.kind == "toggle" then
				ui.CreateToggle(item.key, group.section, item.label)
			elseif item.kind == "slider" then
				ui.CreateSlider(item.label, item.key, item.min, item.max)
			end
		end
	end
end

settingsScreen()

task.spawn(fishingLoop)
task.spawn(seaBeastLoop)
task.spawn(function()
	while task.wait(1) do
		islandESP()
		boatESP()
	end
end)

_G.QuantumOnyx.castRod = castRod
_G.QuantumOnyx.sellFishAll = sellFishAll
_G.QuantumOnyx.openTradeHub = openTradeHub
_G.QuantumOnyx.tradeHub = tradeHub
_G.QuantumOnyx.settingsScreen = settingsScreen
_G.QuantumOnyx.tradeState = TRADE_STATE

local function tweenTo(position, speed)
	local root = getRoot()
	if not root or not position then
		return
	end

	local distance = (root.Position - position).Magnitude
	local tween = TweenService:Create(root, TweenInfo.new(distance / (speed or 120), Enum.EasingStyle.Linear), { CFrame = CFrame.new(position) })
	tween:Play()
	tween.Completed:Wait()
end

local function dashTo(position)
	local root = getRoot()
	if not root or not position then
		return
	end

	local force = Instance.new("BodyVelocity")
	force.MaxForce = Vector3.new(1e5, 1e5, 1e5)
	force.Velocity = (position - root.Position).Unit * 180
	force.Parent = root
	task.delay(0.25, function()
		force:Destroy()
	end)
end

local function walkTo(position, timeout)
	local humanoid = getHumanoid()
	local root = getRoot()
	if not humanoid or not root or not position then
		return
	end

	local start = tick()
	humanoid:MoveTo(position)
	while (root.Position - position).Magnitude > 6 do
		if tick() - start > (timeout or 15) then
			break
		end
		task.wait(0.1)
	end
end

local function isNear(position, range)
	local root = getRoot()
	return root ~= nil and (root.Position - position).Magnitude <= (range or 10)
end

local Webhook = {
	url = "",
	queue = {},
	sending = false,
	rate = 1.5,
}

function Webhook.set(url)
	Webhook.url = url or ""
end

function Webhook.push(title, description, color)
	if Webhook.url == "" then
		return
	end
	table.insert(Webhook.queue, {
		embeds = {
			{
				title = tostring(title),
				description = tostring(description),
				color = color or 3447003,
				footer = { text = CONFIG.TITLE .. " · " .. LocalPlayer.Name .. " · " .. string.sub(game.JobId, 1, 8) },
				timestamp = DateTime.now():ToIsoDate(),
			},
		},
	})
end

local function webhookLoop()
	while task.wait(Webhook.rate) do
		if Webhook.sending or #Webhook.queue == 0 or Webhook.url == "" then
			continue
		end

		Webhook.sending = true
		local payload = table.remove(Webhook.queue, 1)
		pcall(function()
			request({
				Url = Webhook.url,
				Method = "POST",
				Headers = { ["Content-Type"] = "application/json" },
				Body = HttpService:JSONEncode(payload),
			})
		end)
		Webhook.sending = false
	end
end

local NotificationQueue = {}

local function pushNotification(title, text, duration)
	table.insert(NotificationQueue, { title = title, text = text, duration = duration or 3 })
end

local function notificationLoop()
	while task.wait(0.8) do
		if #NotificationQueue == 0 then
			continue
		end
		local entry = table.remove(NotificationQueue, 1)
		notify(entry.title, entry.text, entry.duration)
	end
end

local SAVE_SLOTS = { "slot1", "slot2", "slot3" }

local function saveSlot(slot)
	local name = "QuantumOnyx_" .. tostring(slot) .. ".json"
	pcall(function()
		if writefile then
			writefile(name, HttpService:JSONEncode(Settings))
			return true
		end
	end)
	return name
end

local function loadSlot(slot)
	local name = "QuantumOnyx_" .. tostring(slot) .. ".json"
	pcall(function()
		if isfile and isfile(name) and readfile then
			local data = HttpService:JSONDecode(readfile(name))
			for key, value in pairs(data) do
				if Settings[key] ~= nil then
					Settings[key] = value
				end
			end
		end
	end)
	return name
end

local function deleteSlot(slot)
	local name = "QuantumOnyx_" .. tostring(slot) .. ".json"
	pcall(function()
		if delfile then
			delfile(name)
		end
	end)
end

local API = {
	cache = {},
}

function API.call(endpoint, payload)
	local body = HttpService:JSONEncode(payload or {})
	local ok, response = pcall(function()
		return request({
			Url = CONFIG.API_URL .. endpoint,
			Method = "POST",
			Headers = {
				["Content-Type"] = "application/json",
				["X-Api-Key"] = CONFIG.API_KEY,
				["X-Item-Key"] = CONFIG.ITEM_KEY,
			},
			Body = body,
		})
	end)

	if not ok or not response then
		return nil, "request failed"
	end

	local decodedOk, decoded = pcall(function()
		return HttpService:JSONDecode(response.Body)
	end)
	if not decodedOk then
		return nil, "bad response"
	end
	return decoded, nil
end

local function keyCheck(key)
	if not key or key == "" then
		return false, "no key"
	end

	if API.cache[key] then
		return API.cache[key].valid, API.cache[key].reason
	end

	local data, err = API.call("/v1/license/verify", {
		key = key,
		hwid = game:GetService("RbxAnalyticsService"):GetClientId(),
		place = game.PlaceId,
	})
	if not data then
		return false, err or "no response"
	end

	API.cache[key] = { valid = data.valid == true, reason = data.reason or "" }
	return API.cache[key].valid, API.cache[key].reason
end

local function requireKey()
	local key = getgenv().QuantumOnyxKey
	local valid, reason = keyCheck(key)
	if not valid then
		warn("[Quantum Onyx] licence: " .. tostring(reason))
	end
	return valid
end

local function masteryLoop()
	while task.wait(1) do
		if not Settings.AutoMasterySwords or not isAlive() then
			continue
		end
		local target = nearestEnemy(40)
		if target then
			equipBestSword()
			fastAttack()
		end
	end
end

local function statsLoop()
	while task.wait(2) do
		if not Settings.AutoStats then
			continue
		end
		local points = Data:FindFirstChild("Points")
		if points and points.Value > 0 then
			setStat(Settings.StatTarget)
		end
	end
end

local function bossFarmLoop()
	while task.wait(1) do
		if not (Settings.AutoFarmBoss or Settings.AutoKillAllBosses) or not isAlive() then
			continue
		end

		local boss = nil
		if Settings.AutoKillAllBosses then
			for _, name in ipairs(BOSSES) do
				boss = bossByName(name)
				if boss then
					break
				end
			end
		else
			boss = bossByName(Settings.BossList or "")
		end

		if boss then
			bossQuest(boss.Name)
			local bossRoot = boss:FindFirstChild("HumanoidRootPart")
			local root = getRoot()
			if bossRoot and root and distance(root, bossRoot) > 15 then
				root.CFrame = bossRoot.CFrame * CFrame.new(0, 8, 8)
			else
				fastAttack()
				autoAttack()
				skillCombo()
			end
		end
	end
end

local function webhookHooks()
	task.spawn(function()
		local lastLevel = Level.Value
		while task.wait(1) do
			if Level.Value ~= lastLevel then
				Webhook.push("Level up", string.format("%s -> %s", lastLevel, Level.Value))
				lastLevel = Level.Value
			end
		end
	end)
end

task.spawn(webhookLoop)
task.spawn(notificationLoop)
task.spawn(masteryLoop)
task.spawn(statsLoop)
task.spawn(bossFarmLoop)
webhookHooks()

_G.QuantumOnyx.Webhook = Webhook
_G.QuantumOnyx.pushNotification = pushNotification
_G.QuantumOnyx.saveSlot = saveSlot
_G.QuantumOnyx.loadSlot = loadSlot
_G.QuantumOnyx.deleteSlot = deleteSlot
_G.QuantumOnyx.keyCheck = keyCheck
_G.QuantumOnyx.requireKey = requireKey
_G.QuantumOnyx.tweenTo = tweenTo
_G.QuantumOnyx.dashTo = dashTo
_G.QuantumOnyx.walkTo = walkTo
_G.QuantumOnyx.isNear = isNear
_G.QuantumOnyx.api = API

local SECRET_QUESTS = {
	{ npc = "TalkTrevor", quest = "TrevorQuest", reward = "Trevor" },
	{ npc = "RichSon", quest = "RichSonQuest", reward = "RichSon" },
	{ npc = "EliteHunter", quest = "EliteHunter", reward = "Elite" },
	{ npc = "CakePrinceSpawner", quest = "CakePrince", reward = "Cake Prince" },
	{ npc = "gravestoneEvent", quest = "GravestoneEvent", reward = "Gravestone" },
	{ npc = "CyborgTrainer", quest = "CyborgTrial", reward = "Cyborg" },
}

local function runSecretQuest(entry)
	local npc = NPCManager:FindFirstChild(entry.npc)
	if not npc then
		return false
	end

	if npc.PrimaryPart then
		teleport(npc.PrimaryPart.CFrame + Vector3.new(0, 3, 0))
		wait(0.5)
	end

	commF("RequestQuest", entry.npc)
	wait(1)
	commF("AcceptQuests", entry.quest)
	Webhook.push("Secret quest", entry.reward)
	return true
end

local function secretQuestLoop()
	while task.wait(5) do
		if not Settings.AutoCompleteSecretQuests or not isAlive() then
			continue
		end
		for _, entry in ipairs(SECRET_QUESTS) do
			if runSecretQuest(entry) then
				break
			end
		end
	end
end

local RAID_STAGES = {
	"Stage 1", "Stage 2", "Stage 3", "Stage 4", "Stage 5",
}

local RAID_STATE = { stage = 0, active = false }

local function beginRaid()
	if RAID_STATE.active then
		return
	end
	RAID_STATE.active = true
	RAID_STATE.stage = 0

	local chip = findToolByName("Microchip")
	if not chip then
		commF("Buy", "Microchip")
		wait(1.5)
	end

	commF("Raid", "Start")
	wait(2)
	Webhook.push("Raid", "started")
end

local function raidStageStep()
	if not RAID_STATE.active then
		return
	end

	RAID_STATE.stage = RAID_STATE.stage + 1
	local stage = RAID_STAGES[RAID_STATE.stage]
	if not stage then
		RAID_STATE.active = false
		return
	end

	for _, enemy in ipairs(getEnemies()) do
		local humanoid = enemy:FindFirstChildOfClass("Humanoid")
		local target = enemy:FindFirstChild("HumanoidRootPart")
		if humanoid and humanoid.Health > 0 and target then
			local root = getRoot()
			if root and distance(root, target) > 12 then
				root.CFrame = target.CFrame * CFrame.new(0, 8, 8)
			else
				fastAttack()
				autoAttack()
				skillCombo()
			end
		end
	end
end

local function raidLoop()
	while task.wait(1) do
		if not (Settings.AutoFactoryRaid or Settings.RaidAuto) or not isAlive() then
			continue
		end
		if not RAID_STATE.active then
			beginRaid()
		else
			raidStageStep()
		end
	end
end

local EVENTS = {
	Kitsune = { model = "KitsuneIsland", remote = "KitsuneStart", reward = "Kitsune Fruit" },
	CastleRaid = { model = "CastleRaid", remote = "CastleRaidStart", reward = "Castle Raid" },
	Prehistoric = { model = "PrehistoricIsland", remote = "PrehistoricStart", reward = "Prehistoric" },
	Factory = { model = "FactoryRaid", remote = "FactoryStart", reward = "Factory Raid" },
	BlueMoon = { model = "BlueMoon", remote = "BlueMoonStart", reward = "Blue Moon" },
}

local function runEvent(name)
	local event = EVENTS[name]
	if not event then
		return false
	end

	local model = Workspace:FindFirstChild(event.model) or Map:FindFirstChild(event.model)
	if not model then
		return false
	end

	local target = model.PrimaryPart or model:FindFirstChildWhichIsA("BasePart")
	if target then
		teleport(target.CFrame + Vector3.new(0, 10, 0))
		wait(1)
	end

	commF(event.remote)
	Webhook.push("Event", event.reward)
	return true
end

local function eventLoop()
	while task.wait(3) do
		if not isAlive() then
			continue
		end
		if Settings.AutoTeleportKitsune then
			runEvent("Kitsune")
		end
		if Settings.AutoFactoryRaid then
			runEvent("Factory")
		end
		if Settings.AutoPrehistoric then
			runEvent("Prehistoric")
		end
		if Settings.AutoCastleRaid then
			runEvent("CastleRaid")
		end
		if Settings.AutoBlueMoon then
			runEvent("BlueMoon")
		end
	end
end

local HUMANIZE = {
	enabled = true,
	min = 0.02,
	max = 0.14,
}

local function humanDelay()
	if not HUMANIZE.enabled then
		return
	end
	task.wait(HUMANIZE.min + math.random() * (HUMANIZE.max - HUMANIZE.min))
end

local function humanClick()
	humanDelay()
	VirtualUser:CaptureController()
	VirtualUser:ClickButton1(Vector2.new(0, 0))
end

local MASTER_GROUPS = {
	farm = {
		"AutoFarmLevel", "AutoAttack", "FastAttack", "AutoAttackGun", "AutoSkill",
		"AutoChest", "AutoFindMirageIsland", "BoatProtect", "AutoBoatSail",
	},
	fruit = { "AutoRollFruit", "AutoStoreFruit", "FruitCheck" },
	boss = { "AutoFarmBoss", "AutoKillAllBosses", "GetBossQuest" },
	fish = { "AutoFish", "AutoSeaBeast" },
	visual = { "ESPPlayer", "ChestESP", "FruitESP", "IslandESP" },
}

local function masterToggle(group, value)
	local keys = MASTER_GROUPS[group]
	if not keys then
		return
	end
	for _, key in ipairs(keys) do
		Settings[key] = value
	end
	notify("Auto " .. group, tostring(value), 2)
end

local function autoEverything()
	masterToggle("farm", true)
	masterToggle("fruit", true)
	masterToggle("boss", true)
	masterToggle("fish", true)
	masterToggle("visual", true)
	Settings.AutoStats = true
	Settings.AutoBuyChip = true
	Settings.AutoSetSpawnPoint = true
	notify("Auto Everything", "all features enabled", 4)
	Webhook.push("Auto Everything", "enabled")
end

local function stopEverything()
	for _, group in pairs(MASTER_GROUPS) do
		for _, key in ipairs(group) do
			Settings[key] = false
		end
	end
	Settings.AutoStats = false
	Settings.AutoBuyChip = false
	notify("Auto Everything", "all features disabled", 4)
end

local function cleanupHooks()
	if _G.QuantumOnyxCleanup then
		_G.QuantumOnyxCleanup()
	end
	_G.QuantumOnyxCleanup = function()
		clearESPTags()
		clearHighlight()
		notify("Quantum Onyx", "cleaned up", 3)
	end
end

task.spawn(secretQuestLoop)
task.spawn(raidLoop)
task.spawn(eventLoop)
cleanupHooks()

_G.QuantumOnyx.masterToggle = masterToggle
_G.QuantumOnyx.autoEverything = autoEverything
_G.QuantumOnyx.stopEverything = stopEverything
_G.QuantumOnyx.runEvent = runEvent
_G.QuantumOnyx.beginRaid = beginRaid
_G.QuantumOnyx.raidState = RAID_STATE
_G.QuantumOnyx.humanize = HUMANIZE
_G.QuantumOnyx.humanClick = humanClick
_G.QuantumOnyx.secretQuests = SECRET_QUESTS
_G.QuantumOnyx.events = EVENTS

local started = os.time()

task.spawn(function()
	while task.wait(60) do
		local minutes = math.floor((os.time() - started) / 60)
		hud()
		if minutes > 0 and minutes % 30 == 0 then
			Webhook.push("Session", string.format("%d minutes uptime, level %s", minutes, tostring(Level.Value)))
		end
	end
end)

notify("Quantum Onyx", "v" .. CONFIG.VERSION:gsub("[^%d%.]", "") .. " ready", 5)
