local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Inventory = {}
Inventory.__index = Inventory

local RARITY_ORDER = {
	"Common", "Uncommon", "Rare", "Legendary", "Mythical", "Mythical Fruit", "Secret",
}

function Inventory.new(state, remotes, movement, combat)
	local self = setmetatable({}, Inventory)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.fruits = {}
	self.lastCheck = 0
	return self
end

function Inventory:backpack()
	return Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Backpack")
end

function Inventory:tools()
	local list = {}
	local backpack = self:backpack()
	if not backpack then
		return list
	end
	for _, item in ipairs(backpack:GetChildren()) do
		if item:IsA("Tool") then
			list[#list + 1] = item
		end
	end
	return list
end

function Inventory:fruitsInBackpack()
	local list = {}
	for _, tool in ipairs(self:tools()) do
		if string.find(tool.Name, "Fruit", 1, true) or tool:GetAttribute("Fruit") then
			list[#list + 1] = tool
		end
	end
	return list
end

function Inventory:rarityOf(fruitName)
	local data = self.remotes:invoke("CommF", "GetAllItemValues")
	if type(data) ~= "table" then
		return "Common"
	end
	local value = data[fruitName]
	if type(value) ~= "number" then
		return "Common"
	end
	if value >= 1000000 then
		return "Secret"
	elseif value >= 250000 then
		return "Mythical"
	elseif value >= 100000 then
		return "Legendary"
	elseif value >= 25000 then
		return "Rare"
	elseif value >= 5000 then
		return "Uncommon"
	end
	return "Common"
end

function Inventory:storeFruit(fruitTool)
	if not fruitTool then
		return false
	end
	local check = self.state:get("FruitCheck")
	if type(check) == "string" and check ~= "All" then
		local rarity = tostring(self:rarityOf(fruitTool.Name))
		if string.lower(rarity) ~= string.lower(tostring(check)) then
			return false
		end
	end
	local ok = self.remotes:invoke("CommF", "StoreFruit", fruitTool.Name)
	if ok then
		self.state:record("stored fruit " .. fruitTool.Name)
	end
	return ok ~= nil
end

function Inventory:unstoreBelow(threshold)
	local data = self.remotes:invoke("CommF", "GetAllItemValues")
	if type(data) ~= "table" then
		return false
	end
	for _, fruit in ipairs(self:fruitsInBackpack()) do
		local value = data[fruit.Name] or 0
		if value < threshold then
			return self:storeFruit(fruit)
		end
	end
	return false
end

function Inventory:rollFruit()
	local ok = self.remotes:invoke("CommF", "RollFruit")
	if ok then
		self.state:increment("rolls")
		self.state:record("rolled a fruit")
	end
	return ok ~= nil
end

function Inventory:fruitLoop()
	if os.clock() - self.lastCheck < 2 then
		return false
	end
	self.lastCheck = os.clock()
	if self.state:enabled("AutoRollFruit") then
		return self:rollFruit()
	end
	if self.state:enabled("AutoStoreFruit") then
		local fruits = self:fruitsInBackpack()
		if #fruits > 0 then
			return self:storeFruit(fruits[1])
		end
	end
	if self.state:enabled("AutoUnstoreBelowFruit") then
		return self:unstoreBelow(100000)
	end
	return false
end

function Inventory:statPoints()
	local data = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local points = data and data:FindFirstChild("Points")
	return points and points.Value or 0
end

function Inventory:spendStat(stat, amount)
	if self:statPoints() <= 0 then
		return false
	end
	local ok = self.remotes:invoke("CommF", "SpendPoint", stat, amount or 1)
	if ok then
		self.state:increment("statPoints", amount or 1)
	end
	return ok ~= nil
end

function Inventory:statsLoop()
	if not self.state:enabled("AutoStats") then
		return false
	end
	local order = self.state.config.statOrder
	local target = self.state:get("StatTarget") or order[1]
	local amount = 1
	local cap = self.state:get("PointsSlider") or 100
	while self:statPoints() > 0 and amount <= cap do
		if not self:spendStat(target, amount) then
			break
		end
		amount = amount + 1
	end
	return true
end

function Inventory:swordTargets()
	local names = {}
	for _, name in ipairs(Data.LegendarySwordNames or {}) do
		names[#names + 1] = name
	end
	for _, name in ipairs(Data.SwordList or {}) do
		names[#names + 1] = name
	end
	if #names == 0 then
		for name in pairs(Data.SwordData or {}) do
			names[#names + 1] = name
		end
	end
	return names
end

function Inventory:equipSwordForMastery()
	for _, name in ipairs(self:swordTargets()) do
		local tool = self.combat:equip(name)
		if tool then
			return tool
		end
	end
	return self.combat:equipBestSword()
end

function Inventory:masteryLoop()
	if not self.state:enabled("AutoMasterySwords") then
		return false
	end
	local target = self.combat:nearestTarget(120)
	if not target then
		return false
	end
	local tool = self:equipSwordForMastery() or self.combat:equipBestMelee()
	if not tool then
		return false
	end
	self.combat:fight(target, 40)
	return true
end

function Inventory:report()
	local counts = {}
	for _, fruit in ipairs(self:fruitsInBackpack()) do
		local rarity = self:rarityOf(fruit.Name)
		counts[rarity] = (counts[rarity] or 0) + 1
	end
	local parts = {}
	for _, rarity in ipairs(RARITY_ORDER) do
		if counts[rarity] then
			parts[#parts + 1] = string.format("%s=%d", rarity, counts[rarity])
		end
	end
	if #parts == 0 then
		return "inventory: no fruits"
	end
	return "inventory: " .. table.concat(parts, " ")
end

return Inventory
