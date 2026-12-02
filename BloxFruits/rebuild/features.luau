local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Features = {}
Features.__index = Features

local TARGETS = {
	AutoUnlockSaber = { Island = "Jungle", Npc = "Saber Expert", Quest = "SaberExpert" },
	AutoTushita = { Island = "Castle on the Sea", Npc = "Tushita", Quest = "TushitaQuest" },
	AutoYama = { Island = "Haunted Castle", Npc = "Yama", Quest = "YamaQuest" },
	AutoTTK = { Island = "Hydra Island", Npc = "True Triple Katana", Quest = "TTKQuest" },
	AutoCDKQuest = { Island = "Castle on the Sea", Npc = "Cursed Dual Katana", Quest = "CDKQuest" },
	AutoKenV2 = { Island = "Kingdom of Rose", Npc = "Ken", Quest = "KenTalk2" },
	AutoGetDBV2 = { Island = "Haunted Castle", Npc = "Dragon Ball", Quest = "DBV2" },
	AutoGetSkullGuitar = { Island = "Haunted Castle", Npc = "Skull Guitar", Item = "Skull Guitar" },
	AutoRengoku = { Island = "Kingdom of Rose", Npc = "Sword Dealer", Item = "Rengoku" },
	AutoGetChest = { Island = "Prison", Npc = "Chest", Item = "Chest" },
	AutoCollectBones = { Island = "Graveyard", Npc = "Bones", Item = "Bones" },
	AutoMaterialFarm = { Island = "Haunted Castle", Npc = "Ectoplasm", Item = "Ectoplasm" },
	AutoFarmBones = { Island = "Graveyard", Npc = "Bones", Item = "Bones" },
	AutoMaterial = { Island = "Haunted Castle", Npc = "Ectoplasm", Item = "Ectoplasm" },
	AutoCollectEctoplasm = { Island = "Haunted Castle", Npc = "Ectoplasm", Item = "Ectoplasm" },
	AutoCollectEgg = { Island = "Sea of Treats", Npc = "Egg", Item = "Egg" },
	AutoCollectFireFlowers = { Island = "Haunted Castle", Npc = "Fire Flower", Item = "Fire Flower" },
	AutoDoughKing = { Island = "Sea of Treats", Npc = "Dough King", Quest = "DoughKing" },
	AutoDeathStep = { Island = "Kingdom of Rose", Npc = "Death Step Dealer", Item = "Death Step" },
	AutoDragonTalon = { Island = "Great Tree", Npc = "Dragon Talon Teacher", Item = "Dragon Talon" },
	AutoElectricClaw = { Island = "Great Tree", Npc = "Electric Claw Dealer", Item = "Electric Claw" },
	AutoSharkmanKarate = { Island = "Underwater City", Npc = "Sharkman Karate Teacher", Item = "Sharkman Karate" },
	AutoFarmPrince = { Island = "Sea of Treats", Npc = "Cake Prince", Quest = "CakePrinceSpawner" },
	AutoDarkbeard = { Island = "Graveyard", Npc = "Darkbeard", Quest = "Darkbeard" },
	AutoCursedCaptain = { Island = "Cursed Ship", Npc = "Cursed Captain", Quest = "CursedCaptain" },
	AutoGreybeard = { Island = "Haunted Castle", Npc = "Greybeard", Quest = "Greybeard" },
	AutoRipIndra = { Island = "Great Tree", Npc = "Rip Indra", Quest = "RipIndra" },
	AutoTyrantOfTheSkies = { Island = "Sky Island", Npc = "Tyrant", Quest = "TyrantOfTheSkies" },
	AutoGetCyborgRace = { Island = "Prison", Npc = "Cyborg", Quest = "UpgradeRace" },
	AutoGetGhoulRace = { Island = "Graveyard", Npc = "Ghoul", Quest = "UpgradeRace" },
	AutoStartRaceV2 = { Island = "Kingdom of Rose", Npc = "Race Dealer", Quest = "UpgradeRace" },
	AutoStartRaceV3 = { Island = "Kingdom of Rose", Npc = "Race Dealer", Quest = "UpgradeRace" },
	AutoPray = { Island = "Haunted Castle", Npc = "Pray", Quest = "Pray" },
	AutoSlap = { Island = "Sea of Treats", Npc = "Slap", Quest = "Slap" },
	CompleteCitizenQuest = { Island = "Kingdom of Rose", Npc = "Citizen", Quest = "CitizenQuestProgress" },
	GetBossQuest = { Island = "Kingdom of Rose", Npc = "Boss Quest", Quest = "BossQuest" },
	AutoFindPrehistoricIsland = { Island = "Prehistoric Island", Npc = "Prehistoric", Quest = "Prehistoric" },
	AutoTeleportPrehistoric = { Island = "Prehistoric Island", Npc = "Prehistoric", Quest = "Prehistoric" },
	AutoLawRaid = { Island = "Castle on the Sea", Npc = "Law", Quest = "LawRaid" },
	AutoDungeonShrine = { Island = "Castle on the Sea", Npc = "Shrine", Quest = "DungeonShrine" },
	AutoFuseTrinkets = { Island = "Hydra Island", Npc = "Trinket", Item = "Fuse" },
	AutoRefineTrinkets = { Island = "Hydra Island", Npc = "Trinket", Item = "Refine" },
	AutoScrapTrinkets = { Island = "Hydra Island", Npc = "Trinket", Item = "Scrap" },
	AutoTrainGear = { Island = "Hydra Island", Npc = "Gear", Item = "Train" },
	AutoFarmMaterials = { Island = "Haunted Castle", Npc = "Material", Item = "Bones" },
	AutoCraftBait = { Island = "Port Town", Npc = "Bait", Item = "Craft" },
	AutoBuyFruitDealer = { Island = "Kingdom of Rose", Npc = "Fruit Dealer", Item = "Fruit" },
	AutoChooseGear = { Island = "Hydra Island", Npc = "Gear", Item = "Gear" },
	SetAzureEmber = { Island = "Castle on the Sea", Npc = "Azure Ember", Item = "Azure Ember" },
	CollectAzure = { Island = "Castle on the Sea", Npc = "Azure Ember", Item = "Azure Ember" },
	TradeAzureEmber = { Island = "Castle on the Sea", Npc = "Azure Ember", Item = "Azure Ember" },
	AutoTryLuck = { Island = "Haunted Castle", Npc = "Luck", Item = "Luck" },
	AutoGetChest_Unused = { Island = "Prison", Npc = "Chest", Item = "Chest" },
}

local SELF_HANDLERS = {
	AntiAFK = function(self)
		self.app.state.flags.antiAfk = true
		if self.app.ui and self.app.ui.keepAlive then
			self.app.ui:keepAlive()
		end
	end,
	AutoCleanMemory = function(self)
		pcall(collectgarbage)
	end,
	NoFog = function(self)
		local fog = Services.Lighting:FindFirstChildOfClass("Atmosphere")
		if fog then
			fog.Density = 0
			fog.Haze = 0
		end
	end,
	BlackScreen = function(self)
		self:tint(Color3.new(0, 0, 0), "BlackScreen")
	end,
	White_Screen = function(self)
		self:tint(Color3.new(1, 1, 1), "WhiteScreen")
	end,
	XrayVision = function(self)
		local map = Services.Workspace:FindFirstChild("Map")
		if not map then
			return
		end
		for _, part in ipairs(map:GetDescendants()) do
			if part:IsA("BasePart") then
				part.LocalTransparencyModifier = 0.92
			end
		end
	end,
	InfiniteZoom = function(self)
		local camera = Services.Workspace.CurrentCamera
		if camera then
			camera.FieldOfView = self.app.state:get("FovValue") or 70
		end
	end,
	CamLock = function(self)
		local target = self.app.combat.target
		if target then
			local origin = Services.originOf(target)
			if origin then
				Services.Workspace.CurrentCamera.CFrame = CFrame.new(Services.position(), origin)
			end
		end
	end,
	WalkSpeed = function(self)
		local humanoid = Services.humanoid()
		if humanoid then
			humanoid.WalkSpeed = self.app.state:get("WalkSpeed") or 32
		end
	end,
	JumpPower = function(self)
		local humanoid = Services.humanoid()
		if humanoid then
			humanoid.JumpPower = self.app.state:get("JumpPower") or 50
		end
	end,
	AutoHopwhen30mins = function(self)
		self.hopAt = self.hopAt or (os.clock() + 1800)
		if os.clock() >= self.hopAt then
			self.hopAt = os.clock() + 1800
			self.app.movement:hopServer()
		end
	end,
	AcceptQuests = function(self)
		local playerGui = Services.LocalPlayer:FindFirstChild("PlayerGui")
		if not playerGui then
			return
		end
		for _, button in ipairs(playerGui:GetDescendants()) do
			if button:IsA("TextButton") and (button.Text == "Accept" or button.Name == "Accept") then
				pcall(function()
					button:Activate()
				end)
				return
			end
		end
	end,
	AutoSail = function(self)
		local target = self.app.state:get("SailTarget")
		if type(target) == "string" then
			local position = self.app.farm:islandPosition(target)
			if position then
				self.app.movement:tweenTo(position, 400)
				return
			end
		end
		local zones = self:zones()
		if #zones > 0 then
			local position = self.app.farm:islandPosition(zones[1])
			if position then
				self.app.movement:tweenTo(position, 400)
			end
		end
	end,
	AutoSailbacktoTiki = function(self)
		local position = self.app.farm:islandPosition("Tiki Outpost") or self.app.farm:islandPosition("Floating Turtle")
		if position then
			self.app.movement:tweenTo(position, 400)
		end
	end,
	AutoSharkAnchor = function(self)
		local character = Services.character()
		if character then
			local boat = character:FindFirstChild("Boat")
			if boat then
				local part = boat:IsA("BasePart") and boat or boat.PrimaryPart
				if part then
					part.Anchored = true
				end
			end
		end
	end,
	AutoFindLeviatan = function(self)
		for _, model in ipairs(Services.Workspace:GetChildren()) do
			if model:IsA("Model") and string.find(model.Name, "Leviatan", 1, true) then
				local origin = Services.originOf(model)
				if origin then
					self.app.movement:tweenTo(origin, 380)
					return
				end
			end
		end
	end,
	AutoKillLeviathan = function(self)
		local target = self.app.combat:bossPresent({ "Leviatan", "Leviathan" })
		if target then
			self.app.combat:fight(target, 200)
		end
	end,
	AutoFarmSeaEvents = function(self)
		local targets = Data.SeaEventTargets or {}
		for _, name in ipairs(targets) do
			local model = Services.Workspace:FindFirstChild(name, true)
			if model then
				local origin = Services.originOf(model)
				if origin and Services.distanceTo(origin) > 60 then
					self.app.movement:tweenTo(origin, 380)
					return
				end
			end
		end
	end,
	AutoVolcanicEvent = function(self)
		local model = Services.Workspace:FindFirstChild("Volcano", true)
		if model then
			local origin = Services.originOf(model)
			if origin then
				self.app.movement:tweenTo(origin, 400)
			end
		end
	end,
	AutoBlueMoonFarm = function(self)
		for _, target in ipairs({ "Blue Moon", "BlueMoon" }) do
			local model = Services.Workspace:FindFirstChild(target, true)
			if model then
				local origin = Services.originOf(model)
				if origin then
					self.app.movement:tweenTo(origin, 380)
					return
				end
			end
		end
	end,
	AutoDungeonFull = function(self)
		self.app.raids.stage = 6
	end,
	AutoRaidFull = function(self)
		self.app.raids.stage = 4
	end,
	Autostopraid = function(self)
		self.app.raids.stage = 1
		self.app.state:set("AutoFarmPirateRaid", false)
	end,
	AutoCardsDungeon = function(self)
		local cards = Data.DungeonCards or {}
		self.app.remotes:invoke("DungeonNPC", "UnlockNext")
		self:record("dungeon card step requested, " .. tostring(#cards) .. " known cards")
	end,
	AutoCompleteDracoTrial = function(self)
		return self:dracoStep()
	end,
	AutoFinishTrial = function(self)
		self.app.remotes:invoke("CommF", "CheckQuest")
	end,
	AutoTrialDracoTP = function(self)
		local position = self.app.farm:islandPosition("Haunted Castle")
		if position then
			self.app.movement:teleportTo(position)
		end
	end,
	AutoKillPlayerinTrial = function(self)
		local target = self.app.pvp:pickTarget(0)
		if target then
			self.app.pvp:engage(target)
		end
	end,
	AutoUnlockDifficulties = function(self)
		self.app.awakenings:loop()
	end,
	AutoActiveRaceV4 = function(self)
		self.app.abilities:raceAbility()
	end,
	AutoActiveRacenear = function(self)
		local target = self.app.combat:nearestTarget(120)
		if target then
			self.app.abilities:raceAbility()
		end
	end,
	AutoAgility = function(self)
		local humanoid = Services.humanoid()
		if humanoid then
			humanoid.WalkSpeed = 60
		end
	end,
	QuantumAttack = function(self)
		local target = self.app.combat:nearestTarget(220)
		if target then
			self.app.combat:fight(target)
		end
	end,
	attackmobs = function(self)
		local target = self.app.combat:nearestTarget(200)
		if target then
			self.app.combat:fight(target)
		end
	end,
	attackplayers = function(self)
		self.app.pvp:loop()
	end,
	EnableAimbot = function(self)
		local target = self.app.combat:nearestTarget(300)
		if target then
			local origin = Services.originOf(target)
			if origin then
				self.app.combat:aimAt(origin)
			end
		end
	end,
	DragonstormMode = function(self)
		self.app.abilities:shoot()
	end,
	ShootGunTyrant = function(self)
		self.app.combat:equip("Tyrant")
		self.app.abilities:shoot()
	end,
	ShootGunBlaze = function(self)
		self.app.combat:equip("Blaze")
		self.app.abilities:shoot()
	end,
	ShootGunVolcano = function(self)
		self.app.combat:equip("Volcano")
		self.app.abilities:shoot()
	end,
	DodgeTerror = function(self)
		self:dodge({ "Terror", "Terror Shark" })
	end,
	DodgefSeabeast = function(self)
		self:dodge({ "Sea Beast", "Sea King" })
	end,
	UseDragonSforSeabeasts = function(self)
		self.app.abilities:rotation(self.app.combat:nearestTarget(200))
	end,
	InstantKillLateIslands = function(self)
		local target = self.app.combat:nearestTarget(160)
		if target then
			self.app.combat:fight(target, 160)
		end
	end,
	TrainMethod = function(self)
		local methods = Data.TrainMethods or {}
		local chosen = self.app.state:get("TrainMethod")
		local needle = type(chosen) == "string" and chosen or ""
		if #needle > 0 then
			for _, method in ipairs(methods) do
				if string.find(tostring(method), needle, 1, true) then
					self.app.inventory:masteryLoop()
					return
				end
			end
		end
		self.app.inventory:masteryLoop()
	end,
	TPtoNPC = function(self)
		local npcs = Services.Workspace:FindFirstChild("NPCs")
		if not npcs then
			return
		end
		for _, npc in ipairs(npcs:GetChildren()) do
			local origin = Services.originOf(npc)
			if origin then
				self.app.movement:teleportToModel(npc)
				return
			end
		end
	end,
	TeleportToIsland = function(self)
		local name = self.app.state:get("TeleportIslandSelect")
		local position = type(name) == "string" and self.app.farm:islandPosition(name)
		if position then
			self.app.movement:teleportTo(position)
		end
	end,
	TeleporttoPlayer = function(self)
		local name = self.app.state:get("SelectPlayer")
		if type(name) ~= "string" then
			return
		end
		for _, player in ipairs(Services.Players:GetPlayers()) do
			if player.Name == name and player.Character then
				self.app.movement:teleportToModel(player.Character)
				return
			end
		end
	end,
	SpectatePlayer = function(self)
		local name = self.app.state:get("SelectPlayer")
		if type(name) ~= "string" then
			return
		end
		for _, player in ipairs(Services.Players:GetPlayers()) do
			if player.Name == name and player.Character then
				local origin = Services.originOf(player.Character)
				if origin then
					Services.Workspace.CurrentCamera.CFrame = CFrame.new(origin + Vector3.new(0, 12, 24), origin)
				end
				return
			end
		end
	end,
	AutoSecondSea = function(self)
		self.app.farm:travelTo("Kingdom of Rose")
	end,
	AutoThirdSea = function(self)
		self.app.farm:travelTo("Port Town")
	end,
	BypassGetQuest = function(self)
		local entry = self.app.farm:questForLevel()
		if entry then
			self.app.remotes:startQuest(entry.quest, entry.part)
		end
	end,
	BypassTP = function(self)
		local entry = self.app.farm:questForLevel()
		if entry and entry.mob then
			for _, mob in ipairs(Services.enemies()) do
				if string.find(mob.Name, entry.mob, 1, true) then
					local origin = Services.originOf(mob)
					if origin then
						self.app.movement:teleportTo(origin + Vector3.new(0, 4, 0))
					end
					return
				end
			end
		end
	end,
	AutoAfkJoinBossRaid = function(self)
		self.app.raids:loop()
	end,
	AutoAfkJoinCastleRaid = function(self)
		self.app.remotes:invoke("CommF", "teleport", "Castle on the Sea")
	end,
	AutoAfkJoinEliteHunter = function(self)
		self.app.remotes:invoke("CommF", "EliteHunter")
	end,
	AutoAfkJoinFactoryRaid = function(self)
		self.app.remotes:invoke("CommF", "teleport", "Factory")
	end,
	AutoLoadScriptonLoad = function(self)
		self.app.state:record("loaded hook acknowledged")
	end,
	DisableNotifications = function(self)
		self.app.state.flags.muteNotifications = true
	end,
	RemoveAnimationFast = function(self)
		local character = Services.character()
		if not character then
			return
		end
		local humanoid = Services.humanoid()
		local animator = character:FindFirstChildOfClass("Animator")
		if not animator and humanoid then
			animator = humanoid:FindFirstChildOfClass("Animator")
		end
		if animator then
			local ok, tracks = pcall(function()
				return animator:GetPlayingAnimationTracks()
			end)
			if ok and type(tracks) == "table" then
				for _, track in ipairs(tracks) do
					pcall(function()
						track:Stop(0)
					end)
				end
			end
		end
	end,
	StopHopChestIfChalice = function(self)
		local inventory = self.app.inventory
		local found = inventory.hasItem and inventory:hasItem("Chalice")
		if found then
			self.app.state:set("AutoHopChest", false)
		end
	end,
	BringMonster = function(self)
		self.app.combat:bringMobs()
	end,
	AutoAwaken = function(self)
		return self.app.awakenings:loop()
	end,
	AutoActivateObservationHaki = function(self)
		return self.app.abilities:haki()
	end,
	AutoFarmObservation = function(self)
		local entry = self.app.farm:questForLevel()
		if entry and entry.mob then
			for _, mob in ipairs(Services.enemies()) do
				if string.find(mob.Name, entry.mob, 1, true) then
					self.app.combat:fight(mob)
					return
				end
			end
		end
	end,
	AutoBerrySafe = function(self)
		local berries = self.app.farm:berriesNearby()
		if berries > 0 then
			for _, berry in ipairs((Services.Workspace:FindFirstChild("Berries") or { GetChildren = function() return {} end }):GetChildren()) do
				local origin = Services.originOf(berry) or (berry:IsA("BasePart") and berry.Position)
				if origin and Services.distanceTo(origin) < 500 then
					self.app.movement:tweenTo(origin, 320)
					return
				end
			end
		end
	end,
	AutoFullyPullLever = function(self)
		for _, model in ipairs(Services.Workspace:GetDescendants()) do
			if model:IsA("ProximityPrompt") and string.find(string.lower(model.ActionText or ""), "pull", 1, true) then
				pcall(function()
					fireproximityprompt(model)
				end)
				return
			end
		end
		local fired = Services.promptAll("Lever")
		self:record("lever prompt x" .. tostring(fired))
	end,
	AutoLookMoon = function(self)
		local moon = Services.Lighting:FindFirstChild("Moon") or Services.Workspace:FindFirstChild("Moon")
		local position = moon and (Services.originOf(moon) or (moon:IsA("BasePart") and moon.Position))
		if position then
			self.app.combat:aimAt(position)
		end
	end,
	AutoOpenColorsTask = function(self)
		local fired = Services.promptAll("Haki")
		self:record("haki colour prompt x" .. tostring(fired))
	end,
	FruitCheck = function(self)
		self:checkFruitSpawns()
	end,
	AutoPurpleBelt = function(self)
		self.app.remotes:invoke("CommF", "BuyItem", "Purple Belt")
	end,
	AutoWhiteBelt = function(self)
		self.app.remotes:invoke("CommF", "BuyItem", "White Belt")
	end,
	AutoUpgradeDragonTalon = function(self)
		self.app.remotes:invoke("CommF", "Upgrade", "Dragon Talon")
	end,
	AutoUseRodSkill = function(self)
		local rod = self.app.fishing:equipRod()
		if rod then
			self.app.abilities:press(Enum.KeyCode.Z)
		end
	end,
	Auto_Random_Surprise = function(self)
		self:buyRandomMaterial()
	end,
	AutoRandomSurprise = function(self)
		self:buyRandomMaterial()
	end,
	Random_Auto = function(self)
		self.app.state:set("AutoRandomSurprise", true)
		self:buyRandomMaterial()
		self:record("random surprise armed")
	end,
	GetRainbowHaki = function(self)
		local fired = Services.promptAll("Haki")
		self:record("rainbow haki prompt x" .. tostring(fired))
	end,
	RemoveObservationEffect = function(self)
		pcall(function()
			for _, child in ipairs(Services.Lighting:GetChildren()) do
				if child:IsA("ColorCorrectionEffect") then
					child.Enabled = false
				end
			end
		end)
	end,
	ResetPlayerdestroyboat = function(self)
		local character = Services.character()
		local boat = character and character:FindFirstChild("Boat")
		if boat then
			pcall(function()
				boat:Destroy()
			end)
		end
		self.app.shop:buyBoat()
	end,
	StartObsHop = function(self)
		if self.app.farm:berriesNearby() == 0 then
			self.app.movement:hopServer()
		end
	end,
	StopChest = function(self)
		self.app.state:set("AutoChest", false)
	end,
	StopHopEliteIfChalice = function(self)
		local inventory = self.app.inventory
		if inventory.hasItem and inventory:hasItem("Chalice") then
			self.app.state:set("AutoTaskEliteHunter", false)
		end
	end,
	TweenMGear = function(self)
		local position = self.app.state:get("GearPosition")
		if type(position) == "table" and position.Position then
			self.app.movement:tweenTo(position.Position, 320)
		end
	end,
	Tweenfruit = function(self)
		local fruit = self.app.farm:nearbyFruit(600)
		local origin = fruit and (Services.originOf(fruit) or (fruit:IsA("BasePart") and fruit.Position))
		if origin then
			self.app.movement:tweenTo(origin, 320)
		end
	end,
	DummyTraining = function(self)
		local dummy = Services.Workspace:FindFirstChild("Dummy", true)
		if dummy and Services.isAlive(dummy) then
			self.app.combat:fight(dummy, 60)
		end
	end,
	BuyGear = function(self)
		self.app.remotes:invoke("CommF", "BuyItem", self.app.state:get("SelectGear") or "Gear")
	end,
	BuyLegendSword = function(self)
		for _, name in ipairs(Data.LegendarySwordNames or {}) do
			self.app.remotes:invoke("CommF", "BuyItem", name)
			return
		end
	end,
	BuyTTK = function(self)
		self.app.remotes:invoke("CommF", "BuyItem", "True Triple Katana")
	end,
	ReduceEffects = function(self)
		self.app.state.flags.reduceEffects = true
	end,
}

function Features.new(app)
	local self = setmetatable({}, Features)
	self.app = app
	self.lastStep = {}
	self.unhandled = {}
	self.runs = 0
	return self
end

function Features:checkFruitSpawns()
	local folder = Services.Workspace:FindFirstChild("Fruits") or Services.Workspace:FindFirstChild("_Fruits")
	if not folder then
		return false
	end
	local current = {}
	local fresh = {}
	for _, child in ipairs(folder:GetChildren()) do
		local position = child.Position
		local key = child.Name .. "@" .. tostring(math.floor(position and position.X or 0))
		current[key] = true
		if not (self.seenFruits and self.seenFruits[key]) then
			fresh[#fresh + 1] = child.Name
		end
	end
	self.seenFruits = current
	if #fresh == 0 then
		return false
	end
	Services.notify("fruit spawned: " .. table.concat(fresh, ", "))
	self:record("fruit spawned: " .. table.concat(fresh, ", "))
	return true
end

function Features:buyRandomMaterial()
	local targets = self:materialTargets()
	if #targets == 0 then
		return false
	end
	local choice = targets[math.random(1, #targets)]
	local ok = self.app.remotes:invoke("CommF", "BuyItem", choice)
	self:record("bought random material " .. tostring(choice))
	return ok ~= nil
end

function Features:materialTargets()
	local names = {}
	for _, entry in ipairs(Data.Materials or {}) do
		if type(entry) == "table" then
			names[#names + 1] = entry[1] or entry.Name or entry.Material
		elseif type(entry) == "string" then
			names[#names + 1] = entry
		end
	end
	for _, entry in ipairs(Data.MaterialEnemies or {}) do
		local name = type(entry) == "table" and (entry[1] or entry.Name) or entry
		if name then
			names[#names + 1] = name
		end
	end
	return names
end

function Features:zones()
	local names = {}
	for _, entry in ipairs(Data.ZoneList or {}) do
		names[#names + 1] = type(entry) == "table" and entry[1] or entry
	end
	for name in pairs(Data.PortalLocations or {}) do
		names[#names + 1] = name
	end
	return names
end

function Features:dracoStep()
	local sequence = Data.DracoSequence or {}
	local index = self.dracoIndex or 1
	local step = sequence[index]
	if not step then
		self.dracoIndex = 1
		return false
	end
	if type(step) == "table" and step[1] then
		self.app.remotes:invoke("CommF", step[1], step[2])
	elseif type(step) == "string" then
		self.app.remotes:invoke("CommF", step)
	end
	self.dracoIndex = index + 1
	return true
end

function Features:record(message)
	if self.app and self.app.state then
		self.app.state:record(message)
	end
	return message
end

function Features:tint(color, name)
	local existing = Services.Lighting:FindFirstChild(name)
	if not existing then
		existing = Instance.new("ColorCorrectionEffect")
		existing.Name = name
		existing.Parent = Services.Lighting
	end
	existing.TintColor = color
end

function Features:dodge(names)
	local root = Services.rootPart()
	if not root then
		return
	end
	for _, name in ipairs(names) do
		local model = Services.Workspace:FindFirstChild(name, true)
		if model and Services.isAlive(model) then
			local origin = Services.originOf(model)
			if origin and Services.distanceTo(origin) < 60 then
				self.app.movement:dashTo(root.Position + (root.Position - origin).Unit * 80)
				return
			end
		end
	end
end

function Features:runTarget(key, entry)
	if entry.Island and not self.movedToIsland then
		local position = self.app.farm:islandPosition(entry.Island)
		if position and Services.distanceTo(position) > 150 then
			self.app.movement:tweenTo(position, 360)
			return true
		end
	end
	if entry.Quest then
		local result = self.app.remotes:invoke("CommF", entry.Quest)
		if result ~= nil then
			return true
		end
	end
	if entry.Item then
		local position = entry.Island and self.app.farm:islandPosition(entry.Island)
		if position then
			for _, model in ipairs(Services.Workspace:GetDescendants()) do
				if string.find(model.Name, entry.Item, 1, true) then
					local origin = Services.originOf(model) or (model:IsA("BasePart") and model.Position)
					if origin and Services.distanceTo(origin) < 400 then
						self.app.movement:tweenTo(origin, 320)
						local prompt = model:FindFirstChildWhichIsA("ProximityPrompt", true)
						if prompt then
							pcall(function()
								fireproximityprompt(prompt)
							end)
						end
						return true
					end
				end
			end
		end
	end
	return false
end

function Features:step()
	self.runs = self.runs + 1
	local values = self.app.state.values
	local now = os.clock()
	for key, value in pairs(values) do
		if value == true then
			local handler = SELF_HANDLERS[key]
			local target = TARGETS[key]
			if handler or target then
				local last = self.lastStep[key] or 0
				local interval = (key == "AntiAFK" or key == "AutoCleanMemory") and 30 or 0.6
				if now - last >= interval then
					self.lastStep[key] = now
					local fn = handler and function()
						return handler(self)
					end or function()
						return self:runTarget(key, target)
					end
					local ok = pcall(fn)
					if not ok then
						self.failures = self.failures or {}
						self.failures[key] = (self.failures[key] or 0) + 1
					end
				end
			elseif self:isFeatureKey(key) then
				self.unhandled[key] = true
			end
		end
	end
	return true
end

local HANDLED_ELSEWHERE = {
	ScriptArmed = true,
	UseVirtualClicks = true,
	AutoAttack = true, AutoAttackGun = true, AutoFarmLevel = true, AutoChest = true,
	AutoFarmBoss = true, AutoSkill = true, AutoHaki = true, AutoStats = true,
	AutoMasterySwords = true, AutoFarmPirateRaid = true, AutoFactoryRaid = true,
	AutoFindMirageIsland = true, AutoTeleportMirage = true, AutoFindKitsuneIsland = true,
	AutoTeleportKitsune = true, AutoCollectPumpkin = true, AutoTrickOrTreat = true,
	AutoSeaBeast = true, AutoGetAnglerQuest = true, AutoSellFish = true,
	AutoRollFruit = true, AutoStoreFruit = true, AutoUnstoreBelowFruit = true,
	AutoBuyMelee = true, AutoBuyChip = true, AutoBuyTrinkets = true,
	AutoBuyEnchancementColor = true, SelectLegendarySword = true, OpenAwakenings = true,
	HopIfNoFruit = true, HopIfNoBerries = true, HopWhenAdmin = true, HopAfterChests = true,
	AutoSetSpawnPoint = true, AutoCompleteSecretQuests = true, AutoBartiloQuest = true,
	AutoTaskEliteHunter = true, AutoQuestBlaze = true, AutoSoulReaper = true,
	AutoCraftScrolls = true, AutoBoatSail = true, BoatProtect = true,
	AutoBuyNewBoatWhendies = true, LogToWebhook = true,
	ESPPlayer = true, ChestESP = true, FruitESP = true, ESPIsland = true,
	ESPMyBoat = true, ESP_Pumpkins = true, ESP_HalloweenBossesPortal = true,
	FastAttack = true, BringMobs = true, Sea1 = true, Sea2 = true, Sea3 = true,
	BuyBlackLeg = true, BuyDeathStep = true, BuyDragonTalon = true, BuyElectricClaw = true,
	BuyElectro = true, BuyFishmanKarate = true, BuyGodhuman = true, BuySanguineArt = true,
	BuySharkmanKarate = true, BuySuperhuman = true,
	ESPChest = true, ESP_Berries = true, ESP_CursedSnowman = true, ESP_RealFruits = true,
	AutoFarm = true, AutoSkills = true, MasteryFarm = true, AutoKillAllBosses = true,
	AutoHopChest = true, ProtectBoat = true, Auto_Fishing = true, QuestDebounce = true,
	Melee = true, Sword = true, Gun = true, Water = true, DemonFruit = true, Defense = true,
}

function Features:isFeatureKey(key)
	if HANDLED_ELSEWHERE[key] then
		return false
	end
	local parameters = {
		Delay = true, Time = true, Radius = true, Distance = true, Speed = true,
		Select = true, Selected = true, Mode = true, Webhook = true, JobID = true,
		Amount = true, Count = true, Level = true, Value = true, Keys = true,
		Pos = true, Y = true, PosY = true, BoatPosY = true, Team = true,
		Interval = true, Cap = true, Slider = true, Pid = true, Url = true,
	}
	for pattern in pairs(parameters) do
		if string.find(key, pattern, 1, true) then
			return false
		end
	end
	if string.find(key, "Disable", 1, true) or string.find(key, "Ignore", 1, true) then
		return false
	end
	return true
end

function Features:implemented()
	local list = {}
	for key in pairs(SELF_HANDLERS) do
		list[#list + 1] = key
	end
	for key in pairs(TARGETS) do
		list[#list + 1] = key
	end
	table.sort(list)
	return list
end

function Features:pending()
	local list = {}
	for key in pairs(self.unhandled) do
		list[#list + 1] = key
	end
	table.sort(list)
	return list
end

function Features:coverage()
	local enabled = self.app.state:enabledCount()
	return string.format("%d handlers, %d pending, %d enabled", #self:implemented(), #self:pending(), enabled)
end

function Features:report()
	local pending = self:pending()
	if #pending == 0 then
		return string.format("features: %d implemented, none pending", #self:implemented())
	end
	return string.format("features: %d implemented, %d pending (%s)", #self:implemented(), #pending, table.concat(pending, ", ", 1, math.min(#pending, 6)))
end

function Features:failureReport()
	local parts = {}
	for key, count in pairs(self.failures or {}) do
		parts[#parts + 1] = string.format("%s x%d", key, count)
	end
	table.sort(parts)
	return #parts == 0 and "no handler failures" or table.concat(parts, ", ")
end

return Features
