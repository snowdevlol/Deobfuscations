local Services = require(script.Parent.services)

local AutoBuy = {}
AutoBuy.__index = AutoBuy

local STYLES = {
	{ Name = "Black Leg", Setting = "BuyBlackLeg", Price = 1500000, Npc = "Black Leg Dealer" },
	{ Name = "Electro", Setting = "BuyElectro", Price = 500000, Npc = "Electro Dealer" },
	{ Name = "Fishman Karate", Setting = "BuyFishmanKarate", Price = 750000, Npc = "Fishman Karate Teacher" },
	{ Name = "Superhuman", Setting = "BuySuperhuman", Price = 3000000, Npc = "Martial Arts Teacher" },
	{ Name = "Death Step", Setting = "BuyDeathStep", Price = 2500000, Npc = "Death Step Dealer" },
	{ Name = "Sharkman Karate", Setting = "BuySharkmanKarate", Price = 2500000, Npc = "Sharkman Karate Teacher" },
	{ Name = "Electric Claw", Setting = "BuyElectricClaw", Price = 3000000, Npc = "Electric Claw Dealer" },
	{ Name = "Dragon Talon", Setting = "BuyDragonTalon", Price = 5000000, Npc = "Dragon Talon Teacher" },
	{ Name = "Sanguine Art", Setting = "BuySanguineArt", Price = 5000000, Npc = "Sanguine Art Master" },
	{ Name = "Godhuman", Setting = "BuyGodhuman", Price = 5000000, Npc = "Ancient Monk" },
}

local SCROLLS = {
	{ Name = "Raid Scroll", Price = 100000, Requirement = "Microchip" },
	{ Name = "Race Scroll", Price = 250000, Requirement = "Awakening" },
}

local SWORDS = {
	{ Name = "Legendary Sword", Dealer = "Legendary Sword Dealer", Island = "Kingdom of Rose" },
	{ Name = "Shark Saw", Dealer = "Sword Dealer", Island = "Underwater City" },
	{ Name = "Rengoku", Dealer = "Sword Dealer", Island = "Kingdom of Rose" },
}

function AutoBuy.new(state, remotes, movement, inventory)
	local self = setmetatable({}, AutoBuy)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.inventory = inventory
	self.owned = {}
	self.lastAction = 0
	self.pending = nil
	return self
end

function AutoBuy:beli()
	local data = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Data")
	local beli = data and data:FindFirstChild("Beli")
	return beli and beli.Value or 0
end

function AutoBuy:has(name)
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

function AutoBuy:npcs()
	return Services.Workspace:FindFirstChild("NPCs")
end

function AutoBuy:findNpc(name)
	local npcs = self:npcs()
	if not npcs then
		return nil
	end
	for _, npc in ipairs(npcs:GetChildren()) do
		if string.find(npc.Name, name, 1, true) then
			return npc
		end
	end
	return nil
end

function AutoBuy:talkTo(npc)
	local origin = Services.originOf(npc)
	if origin and Services.distanceTo(origin) > 20 then
		self.movement:tweenTo(origin, 300)
		task.wait(0.3)
	end
	for _, descendant in ipairs(npc:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") then
			pcall(function()
				fireproximityprompt(descendant)
			end)
			return true
		end
		if descendant:IsA("ClickDetector") then
			pcall(function()
				fireclickdetector(descendant)
			end)
			return true
		end
	end
	return false
end

function AutoBuy:chooseOption(keyword)
	local playerGui = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("PlayerGui")
	if not playerGui then
		return false
	end
	for _, gui in ipairs(playerGui:GetDescendants()) do
		if gui:IsA("TextButton") and gui.Visible then
			if string.find(gui.Text or gui.Name, keyword, 1, true) then
				pcall(function()
					gui:Activate()
				end)
				return true
			end
		end
	end
	return false
end

function AutoBuy:buyStyle(entry)
	if self.owned[entry.Name] then
		return false
	end
	if self:beli() < entry.Price then
		return false
	end
	local npc = self:findNpc(entry.Npc) or self:findNpc("Dealer") or self:findNpc("Teacher")
	if not npc then
		return false
	end
	self:talkTo(npc)
	task.wait(0.4)
	self:chooseOption(entry.Name)
	if self.remotes:invoke("CommF", "BuyItem", entry.Name) then
		self.owned[entry.Name] = true
		self.state:record("bought " .. entry.Name)
		return true
	end
	return false
end

function AutoBuy:buyScroll(entry)
	if self:beli() < entry.Price then
		return false
	end
	if not self:has(entry.Requirement) and entry.Requirement ~= "Microchip" then
		return false
	end
	local npc = self:findNpc("Scroll") or self:findNpc("Merchant")
	if not npc then
		return self.remotes:invoke("CommF", "BuyItem", entry.Name) ~= nil
	end
	self:talkTo(npc)
	task.wait(0.3)
	self:chooseOption(entry.Name)
	self.state:record("bought " .. entry.Name)
	return true
end

function AutoBuy:buySword(entry)
	local npc = self:findNpc(entry.Dealer)
	if not npc then
		self.remotes:invoke("CommF", "teleport", entry.Island)
		return false
	end
	self:talkTo(npc)
	task.wait(0.4)
	self:chooseOption(entry.Name)
	self.state:record("checked sword dealer for " .. entry.Name)
	return true
end

function AutoBuy:loop()
	if os.clock() - self.lastAction < 2.5 then
		return false
	end
	for _, entry in ipairs(STYLES) do
		if self.state:enabled(entry.Setting) and not self.owned[entry.Name] then
			self.lastAction = os.clock()
			return self:buyStyle(entry)
		end
	end
	if self.state:enabled("AutoCraftScrolls") then
		for _, scroll in ipairs(SCROLLS) do
			if (self.state:get("CraftScrollAmount") or 0) > 0 then
				self.lastAction = os.clock()
				return self:buyScroll(scroll)
			end
		end
	end
	if self.state:enabled("SelectLegendarySword") then
		self.lastAction = os.clock()
		return self:buySword(SWORDS[1])
	end
	if self.state:enabled("AutoBuyChip") then
		if not self:has("Microchip") and self:beli() >= 100000 then
			self.lastAction = os.clock()
			return self.remotes:invoke("CommF", "BuyItem", "Microchip") ~= nil
		end
	end
	if self.state:enabled("AutoBuyTrinkets") and self:beli() >= 250000 then
		self.lastAction = os.clock()
		return self.remotes:invoke("CommF", "BuyItem", "Trinket") ~= nil
	end
	if self.state:enabled("AutoBuyEnchancementColor") and self:beli() >= 500000 then
		self.lastAction = os.clock()
		return self.remotes:invoke("CommF", "BuyItem", "Enhancement Color") ~= nil
	end
	return false
end

function AutoBuy:ownedList()
	local names = {}
	for name, value in pairs(self.owned) do
		if value then
			names[#names + 1] = name
		end
	end
	table.sort(names)
	return table.concat(names, ", ")
end

return AutoBuy
