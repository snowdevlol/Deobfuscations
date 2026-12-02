local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Actions = {}
Actions.__index = Actions

function Actions.new(app)
	local self = setmetatable({}, Actions)
	self.app = app
	self.boatCache = nil
	return self
end

function Actions:player()
	return Services.LocalPlayer
end

function Actions:record(message)
	if self.app and self.app.state then
		self.app.state:record(message)
	end
end

function Actions:JoinAPI()
	local url = self.app.config.identity.ApiUrl
	self:record("api " .. url)
	if setclipboard then
		pcall(setclipboard, url)
	end
	return url
end

function Actions:BuyItem(name)
	if type(name) ~= "string" then
		return false
	end
	local ok = self.app.remotes:invoke("CommF", "BuyItem", name)
	self:record("buy " .. name)
	return ok ~= nil
end

function Actions:TPTrialArea(area)
	if not area then
		return false
	end
	local position = nil
	if type(area) == "table" and area.Position then
		position = area.Position
	elseif type(area) == "string" then
		for _, sea in pairs(Data.Islands) do
			if sea[area] then
				position = sea[area].Position
				break
			end
		end
	end
	if position then
		self.app.movement:teleportTo(position)
		return true
	end
	return self.app.remotes:invoke("CommF", "teleport", tostring(area)) ~= nil
end

function Actions:CraftPrehistoricItem(item)
	local ok = self.app.remotes:craft(item or "Prehistoric")
	self:record("crafted " .. tostring(item or "Prehistoric"))
	return ok ~= nil
end

function Actions:StatusServer()
	return string.format("%s | %d players", tostring(game.JobId), #Services.Players:GetPlayers())
end

function Actions:GetAllBoats()
	if self.boatCache then
		return self.boatCache
	end
	local list = {}
	for _, name in ipairs(Data.BoatsList or {}) do
		list[#list + 1] = name
	end
	if #list == 0 then
		for _, boat in ipairs({ "Sloop", "Speed Boat", "Fishing Boat", "Pirate Ship" }) do
			list[#list + 1] = boat
		end
	end
	self.boatCache = list
	return list
end

function Actions:RemoveEffects()
	for _, child in ipairs(Services.Lighting:GetChildren()) do
		if child:IsA("BlurEffect") or child:IsA("ColorCorrectionEffect") or child:IsA("SunRaysEffect") then
			child.Enabled = false
		end
	end
	self:record("effects removed")
	return true
end

function Actions:PlayerStatus()
	return self.app.state:summary()
end

function Actions:InitTempleOfTime()
	local ok = self.app.awakenings:templeClock("Start", 1)
	self:record("temple of time initialised")
	return ok ~= nil
end

function Actions:GetStatsInfo()
	return string.format("level %d points %d", Services.level(), self.app.inventory:statPoints())
end

function Actions:GetPlayerList()
	local names = {}
	for _, player in ipairs(Services.Players:GetPlayers()) do
		if player ~= Services.LocalPlayer then
			names[#names + 1] = string.format("%s (%d)", player.Name, Services.distanceTo(Services.originOf(player.Character) or Services.position()))
		end
	end
	return table.concat(names, "\n")
end

function Actions:GetFruitStock()
	local stock = self.app.remotes:invoke("CommF", "GetFruitStock")
	if type(stock) == "table" then
		local names = {}
		for _, entry in ipairs(stock) do
			names[#names + 1] = type(entry) == "table" and tostring(entry.Name) or tostring(entry)
		end
		return table.concat(names, ", ")
	end
	return "stock unavailable"
end

function Actions:GetFruitSpawnStatus()
	local fruit = self.app.farm:nearbyFruit(2000)
	if fruit then
		return string.format("%s at %d studs", fruit.Name, Services.distanceTo(Services.originOf(fruit) or Services.position()))
	end
	return "no fruit nearby"
end

function Actions:AutoStats()
	return self.app.inventory:statsLoop()
end

function Actions:BribeLeviathan()
	local ok = self.app.remotes:invoke("CommF", "Leviathan", "Bribe")
	self:record("leviathan bribe")
	return ok ~= nil
end

function Actions:TeleportJobID(jobId)
	if type(jobId) ~= "string" or #jobId < 8 then
		return false
	end
	pcall(function()
		Services.TeleportService:TeleportToPlaceInstance(game.PlaceId, jobId, Services.LocalPlayer)
	end)
	self:record("teleport to job " .. jobId)
	return true
end

function Actions:TeleportQuantumPremium()
	local url = self.app.config.identity.Cdn .. "QuantumPremium.json"
	local ok, payload = pcall(function()
		return Services.HttpService:JSONDecode(game:HttpGet(url))
	end)
	if not ok or type(payload) ~= "table" or not payload.jobId then
		Services.notify("premium server list unavailable")
		return false
	end
	return self:TeleportJobID(payload.jobId)
end

function Actions:HopToFruit()
	local fruit = self.app.farm:nearbyFruit(2000)
	if fruit then
		self.app.movement:tweenTo(Services.originOf(fruit) or Services.position(), 320)
		return true
	end
	return self.app.movement:hopServer()
end

function Actions:StopAll()
	self.app:stop()
	return true
end

function Actions:ServerHop()
	return Services.serverHop()
end

function Actions:RejoinServer()
	pcall(function()
		Services.TeleportService:Teleport(game.PlaceId, Services.LocalPlayer)
	end)
	return true
end

function Actions:CleanMemory()
	pcall(collectgarbage)
	self:record("memory cleaned")
	return true
end

function Actions:ForceFPSBoost()
	if self.app.fx then
		self.app.fx:boost()
	end
	for _, child in ipairs(Services.Lighting:GetChildren()) do
		if child:IsA("BlurEffect") or child:IsA("DepthOfFieldEffect") or child:IsA("SunRaysEffect") then
			child.Enabled = false
		end
	end
	self:record("fps boost applied")
	return true
end

function Actions:SetWalkSpeed()
	local value = self.app.state:get("WalkSpeed") or 32
	local humanoid = Services.humanoid()
	if humanoid then
		humanoid.WalkSpeed = value
	end
	return value
end

function Actions:SetJumpPower()
	local value = self.app.state:get("JumpPower") or 50
	local humanoid = Services.humanoid()
	if humanoid then
		humanoid.JumpPower = value
		humanoid.UseJumpPower = true
	end
	return value
end

function Actions:ResetCharHead()
	local humanoid = Services.humanoid()
	if humanoid then
		pcall(function()
			humanoid.Health = 0
		end)
	end
	self:record("character reset")
	return true
end

local TOGGLE_ACTIONS = {
	ToggleAntiAFK = "AntiAFK",
	ToggleBlackScreen = "BlackScreen",
	ToggleWhiteScreen = "White_Screen",
	ToggleXray = "XrayVision",
	ToggleInfiniteZoom = "InfiniteZoom",
	ToggleDamageCounter = "DisableDamageCounter",
	ToggleNotifications = "DisableNotifications",
	ToggleHopAdmin = "HopWhenAdmin",
	ToggleWalkInWater = "WalkInWater",
	ToggleUpgradeDragonTalon = "AutoUpgradeDragonTalon",
}

function Actions:Toggle(key)
	local toggle = TOGGLE_ACTIONS[key]
	if not toggle then
		return false
	end
	local value = not self.app.state:enabled(toggle)
	self.app.state:set(toggle, value)
	return value
end

function Actions:ToggleAntiAFK()
	return self:Toggle("ToggleAntiAFK")
end

function Actions:ToggleBlackScreen()
	return self:Toggle("ToggleBlackScreen")
end

function Actions:ToggleWhiteScreen()
	return self:Toggle("ToggleWhiteScreen")
end

function Actions:ToggleXray()
	return self:Toggle("ToggleXray")
end

function Actions:ToggleInfiniteZoom()
	return self:Toggle("ToggleInfiniteZoom")
end

function Actions:ToggleDamageCounter()
	return self:Toggle("ToggleDamageCounter")
end

function Actions:ToggleNotifications()
	return self:Toggle("ToggleNotifications")
end

function Actions:ToggleHopAdmin()
	return self:Toggle("ToggleHopAdmin")
end

function Actions:ToggleWalkInWater()
	return self:Toggle("ToggleWalkInWater")
end

function Actions:ToggleUpgradeDragonTalon()
	return self:Toggle("ToggleUpgradeDragonTalon")
end

function Actions:OnCamLockToggle(value)
	self.app.state:set("CamLock", value ~= false)
	return true
end

function Actions:OnFastModeToggle(value)
	self.app.state:set("AutoFastMode", value ~= false)
	return true
end

function Actions:OnSpectateToggle(value)
	self.app.state:set("SpectatePlayer", value ~= false)
	return true
end

function Actions:OnTPPlayerToggle(value)
	self.app.state:set("TeleporttoPlayer", value ~= false)
	return true
end

function Actions:OnAutoHop30Mins(value)
	self.app.state:set("AutoHopwhen30mins", value ~= false)
	return true
end

function Actions:OnAutoLoadScript(value)
	self:record("auto load " .. tostring(value))
	return true
end

function Actions:SendDataLogNow()
	local url = self.app.state:get("DataLogWebhookUrl")
	if type(url) == "string" and #url > 8 then
		self.app.state:setWebhook(url)
	end
	self.app.state:enqueueWebhook(self.app.state:summary())
	self.app.state:flushWebhook()
	return true
end

function Actions:SendTestWebhook()
	local url = self.app.state:get("Webhook") or ""
	if #url > 8 then
		self.app.state:setWebhook(url)
	end
	self.app.state:enqueueWebhook("test webhook from Quantum Onyx")
	self.app.state:flushWebhook()
	self:record("test webhook queued")
	return true
end

function Actions:BuyCyborgRace()
	return self:BuyItem("Cyborg")
end

function Actions:BuyGhoulRace()
	return self:BuyItem("Ghoul")
end

function Actions:BuyNewBoat()
	return self.app.shop:buyBoat()
end

function Actions:BuyTrinket()
	return self:BuyItem("Trinket")
end

function Actions:BuySelectedFruit()
	local choice = self.app.state:get("SelectFruitDealerFruit")
	local list = Data.DealerFruitList or {}
	local name = type(choice) == "string" and choice or list[1]
	if not name then
		return false
	end
	return self:BuyItem(name)
end

function Actions:CraftScroll()
	local choice = self.app.state:get("SelectScrollType")
	local list = Data.ScrollList or {}
	local name = type(choice) == "string" and choice or list[1]
	if not name then
		return false
	end
	return self:CraftPrehistoricItem(name)
end

function Actions:FuseTrinket()
	self.app.remotes:invoke("CommF", "Trinket", "Fuse")
	self:record("trinket fused")
	return true
end

function Actions:FuseTrinkets()
	return self:FuseTrinket()
end

function Actions:RefineTrinket()
	self.app.remotes:invoke("CommF", "Trinket", "Refine")
	self:record("trinket refined")
	return true
end

function Actions:ChangeDracoRace()
	self.app.remotes:invoke("CommF", "ChangeRace", "Draco")
	self:record("draco race change requested")
	return true
end

function Actions:GetPlayerHunterQuest()
	self.app.remotes:invoke("CommF", "EliteHunter")
	return true
end

function Actions:JoinRaidBossServer()
	return Services.serverHop()
end

function Actions:UnlockDungeonDifficulty()
	return self.app.awakenings:raiseDifficulty()
end

function Actions:OpenAwakenings()
	return self.app.awakenings:loop()
end

function Actions:RedeemAllCodes()
	local codes = { "Sub2Flame", "Sub2Daigrock", "Sub2Fer999", "Enyu_is_Pro", "Magicbus", "THECLOWN" }
	for _, code in ipairs(codes) do
		self.app.remotes:invoke("CommF", "RedeemCode", code)
	end
	self:record("codes redeemed")
	return true
end

function Actions:OpenDevConsole()
	self.app.state:record("dev console requested")
	Services.notify("dev console: check Status tab")
	return true
end

local PLACES = {
	TPDojoTrainer = { Island = "Kingdom of Rose", Npc = "Dojo" },
	TPDragonHunter = { Island = "Haunted Castle", Npc = "Dragon Hunter" },
	TPDragonWizard = { Island = "Haunted Castle", Npc = "Dragon Wizard" },
	TPRaceDoor = { Island = "Kingdom of Rose", Npc = "Race" },
	TPDungeonBack = { Island = "Castle on the Sea", Npc = "Dungeon" },
	TPDungeonHub = { Island = "Castle on the Sea", Npc = "Dungeon" },
	TPAdvFruitDealer = { Island = "Kingdom of Rose", Npc = "Fruit" },
	OpenFishIndex = { Island = "Port Town", Npc = "Fishing" },
	OpenHakiColors = { Island = "Kingdom of Rose", Npc = "Haki" },
	OpenTitleNames = { Island = "Kingdom of Rose", Npc = "Title" },
	OpenNormalFruitShop = { Island = "Kingdom of Rose", Npc = "Fruit" },
	OpenAdvFruitShop = { Island = "Castle on the Sea", Npc = "Fruit" },
	OpenTrinketMergeGUI = { Island = "Hydra Island", Npc = "Trinket" },
	OpenTrinketRefineGUI = { Island = "Hydra Island", Npc = "Trinket" },
	OpenTrinketScrapGUI = { Island = "Hydra Island", Npc = "Trinket" },
}

for actionName, place in pairs(PLACES) do
	Actions[actionName] = function(self)
		local position = self.app.farm:islandPosition(place.Island)
		if position then
			self.app.movement:tweenTo(position, 340)
		end
		local npcs = Services.Workspace:FindFirstChild("NPCs")
		if npcs then
			for _, npc in ipairs(npcs:GetChildren()) do
				if string.find(npc.Name, place.Npc, 1, true) then
					local origin = Services.originOf(npc)
					if origin then
						self.app.movement:tweenTo(origin, 300)
					end
					for _, prompt in ipairs(npc:GetDescendants()) do
						if prompt:IsA("ProximityPrompt") then
							pcall(function()
								fireproximityprompt(prompt)
							end)
							break
						end
					end
					break
				end
			end
		end
		self:record(actionName .. " -> " .. place.Npc)
		return true
	end
end

return Actions
