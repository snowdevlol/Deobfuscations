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

return Actions
