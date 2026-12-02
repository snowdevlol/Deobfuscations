local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Shop = {}
Shop.__index = Shop

local MELEE = {
	{ Name = "Black Leg", Setting = "BuyBlackLeg", Price = 1500000 },
	{ Name = "Electro", Setting = "BuyElectro", Price = 500000 },
	{ Name = "Fishman Karate", Setting = "BuyFishmanKarate", Price = 750000 },
	{ Name = "Superhuman", Setting = "BuySuperhuman", Price = 3000000 },
	{ Name = "Death Step", Setting = "BuyDeathStep", Price = 2500000 },
	{ Name = "Sharkman Karate", Setting = "BuySharkmanKarate", Price = 2500000 },
	{ Name = "Electric Claw", Setting = "BuyElectricClaw", Price = 3000000 },
	{ Name = "Dragon Talon", Setting = "BuyDragonTalon", Price = 5000000 },
	{ Name = "Sanguine Art", Setting = "BuySanguineArt", Price = 5000000 },
	{ Name = "Godhuman", Setting = "BuyGodhuman", Price = 5000000 },
}

local GEAR = {
	{ Name = "Microchip", Setting = "AutoBuyChip", Price = 100000 },
	{ Name = "Enhancement Color", Setting = "AutoBuyEnchancementColor", Price = 500000 },
	{ Name = "Trinket", Setting = "AutoBuyTrinkets", Price = 250000 },
}

local BOATS = {
	{ Name = "Speed Boat", Price = 500000 },
	{ Name = "Sloop", Price = 10000 },
	{ Name = "Fishing Boat", Price = 250000 },
	{ Name = "Pirate Ship", Price = 1000000 },
}

function Shop.new(state, remotes, movement)
	local self = setmetatable({}, Shop)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.ownedStyles = {}
	self.lastPurchase = 0
	return self
end

function Shop:beli()
	local data = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local beli = data and data:FindFirstChild("Beli")
	return beli and beli.Value or 0
end

function Shop:hasItem(name)
	local character = Services.character()
	local backpack = Services.LocalPlayer:FindFirstChild("Backpack")
	for _, container in ipairs({ character, backpack }) do
		if container then
			for _, item in ipairs(container:GetChildren()) do
				if string.find(item.Name, name, 1, true) then
					return item
				end
			end
		end
	end
	return nil
end

function Shop:prompts()
	local list = {}
	for _, child in ipairs(Services.Workspace:GetDescendants()) do
		if child:IsA("ProximityPrompt") and (child.Parent:IsA("BasePart") or child.Parent:IsA("Model")) then
			list[#list + 1] = child
		end
	end
	return list
end

function Shop:interactWith(npcName)
	local npcs = Services.Workspace:FindFirstChild("NPCs")
	if not npcs then
		return false
	end
	for _, npc in ipairs(npcs:GetChildren()) do
		if string.find(npc.Name, npcName, 1, true) then
			local origin = Services.originOf(npc)
			if origin then
				self.movement:tweenTo(origin, 280)
			end
			for _, prompt in ipairs(npc:GetDescendants()) do
				if prompt:IsA("ProximityPrompt") then
					pcall(function()
						fireproximityprompt(prompt)
					end)
					return true
				end
			end
			for _, detector in ipairs(npc:GetDescendants()) do
				if detector:IsA("ClickDetector") then
					pcall(function()
						fireclickdetector(detector)
					end)
					return true
				end
			end
		end
	end
	return false
end

function Shop:buyMelee(entry)
	if self:hasItem(entry.Name) then
		self.ownedStyles[entry.Name] = true
		return false
	end
	if self:beli() < entry.Price then
		return false
	end
	if self.remotes:invoke("CommF", "BuyItem", entry.Name) then
		self.state:record("bought melee style " .. entry.Name)
		return true
	end
	local bought = self:interactWith("Fighting Style Dealer")
	if bought then
		self.state:record("requested melee style " .. entry.Name)
	end
	return bought
end

function Shop:buyFromDealer(itemName, price)
	if type(itemName) ~= "string" then
		return false
	end
	if self:hasItem(itemName) then
		return false
	end
	if price and self:beli() < price then
		return false
	end
	local ok = self.remotes:invoke("CommF", "BuyItem", itemName)
	if ok then
		self.state:record("bought " .. itemName)
	end
	return ok ~= nil
end

function Shop:itemsToBuy()
	local list = {}
	for _, entry in ipairs(Data.ItemsToBuy or {}) do
		if type(entry) == "table" then
			list[#list + 1] = { Name = entry[1] or entry.Name, Price = entry[2] or entry.Price }
		elseif type(entry) == "string" then
			list[#list + 1] = { Name = entry }
		end
	end
	return list
end

function Shop:loop()
	if os.clock() - self.lastPurchase < 2 then
		return false
	end
	for _, entry in ipairs(self:meleeList()) do
		local wanted = self.state:enabled(entry.Setting or "") or self.state:enabled("AutoBuyMelee")
		if wanted and not self.ownedStyles[entry.Name] then
			self.lastPurchase = os.clock()
			if self:buyMelee(entry) then
				return true
			end
		end
	end
	for _, entry in ipairs(GEAR) do
		if self.state:enabled(entry.Setting) then
			local owned = self:hasItem(entry.Name)
			if not owned and self:beli() >= entry.Price then
				self.lastPurchase = os.clock()
				self.remotes:invoke("CommF", "BuyItem", entry.Name)
				self.state:record("bought " .. entry.Name)
				return true
			end
		end
	end
	return false
end

function Shop:meleeList()
	local list = {}
	local bySea = Data.MeleeNames or {}
	for _, sea in ipairs({ "Sea_1", "Sea_2", "Sea_3" }) do
		for _, name in ipairs(bySea[sea] or {}) do
			local details = (Data.Melees or {})[name] or {}
			local price = 0
			for _, entry in ipairs(MELEE) do
				if entry.Name == name then
					price = entry.Price
				end
			end
			list[#list + 1] = {
				Name = name,
				Price = price,
				Npc = details.Npc or details.npc or details.Model,
				Position = details.CFrame and details.CFrame.Position or details.cframe and details.cframe.Position,
			}
		end
	end
	if #list == 0 then
		for _, entry in ipairs(MELEE) do
			list[#list + 1] = entry
		end
	end
	return list
end

function Shop:boatList()
	local list = {}
	for _, name in ipairs(Data.BoatsList or {}) do
		list[#list + 1] = { Name = name, Price = 0 }
	end
	if #list == 0 then
		for _, entry in ipairs(BOATS) do
			list[#list + 1] = entry
		end
	end
	return list
end

function Shop:buyBoat()
	local list = self:boatList()
	local index = self.state:get("BoatSelected") or 1
	local boat = list[index] or list[1]
	if not boat then
		return false
	end
	local npc = self:interactWith("Boat Dealer") or self:interactWith("Boat Seller")
	if npc then
		self.state:record("bought boat " .. boat.Name)
	end
	return npc
end

function Shop:buySpawnPoint()
	local ok = self.remotes:setSpawnPoint()
	if ok then
		self.state:record("spawn point set")
	end
	return ok
end

function Shop:protectBoat()
	local character = Services.character()
	local boat = character and (character:FindFirstChild("Boat") or Services.Workspace:FindFirstChild("Boat"))
	if not boat then
		if self.state:enabled("AutoBuyNewBoatWhendies") and Services.alive() then
			return self:buyBoat()
		end
		return false
	end
	local origin = Services.originOf(boat)
	if origin and Services.distanceTo(origin) > 60 then
		self.movement:teleportToModel(boat)
		return true
	end
	return false
end

function Shop:available()
	local list = {}
	for _, entry in ipairs(MELEE) do
		if self:beli() >= entry.Price and not self.ownedStyles[entry.Name] then
			list[#list + 1] = entry.Name
		end
	end
	return list
end

return Shop
