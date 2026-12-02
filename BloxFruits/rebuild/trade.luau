local Services = require(script.Parent.services)

local Trade = {}
Trade.__index = Trade

local TRADE_GUI = "TradeFrame"
local CONFIRM_BUTTONS = { "Accept", "Confirm", "Ready" }

function Trade.new(state, remotes, movement)
	local self = setmetatable({}, Trade)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.partner = nil
	self.offered = {}
	self.sending = false
	return self
end

function Trade:hub()
	return Services.Workspace:FindFirstChild("TradeHub") or Services.Workspace:FindFirstChild("TradingPlaza")
end

function Trade:hubPosition()
	local hub = self:hub()
	if not hub then
		return nil
	end
	return Services.originOf(hub) or (hub:IsA("BasePart") and hub.Position) or nil
end

function Trade:openHub()
	local position = self:hubPosition()
	if not position then
		return false
	end
	self.movement:tweenTo(position, 300)
	return true
end

function Trade:invite(player)
	if not player or player == Services.LocalPlayer then
		return false
	end
	self.remotes:invoke("CommF", "Trade", "Invite", player.Name)
	self.state:record("trade invite sent to " .. player.Name)
	return true
end

function Trade:findPartner(name)
	for _, player in ipairs(Services.Players:GetPlayers()) do
		if player ~= Services.LocalPlayer and (not name or string.find(player.Name, name, 1, true)) then
			return player
		end
	end
	return nil
end

function Trade:tradeGui()
	local playerGui = Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("PlayerGui")
	if not playerGui then
		return nil
	end
	for _, gui in ipairs(playerGui:GetDescendants()) do
		if gui:IsA("ScreenGui") and string.find(gui.Name, "Trade", 1, true) then
			return gui
		end
	end
	return nil
end

function Trade:offerItem(itemName)
	local gui = self:tradeGui()
	if not gui then
		return false
	end
	local backpack = Services.LocalPlayer:FindFirstChild("Backpack")
	local tool = backpack and backpack:FindFirstChild(itemName)
	if not tool then
		return false
	end
	for _, button in ipairs(gui:GetDescendants()) do
		if button:IsA("TextButton") and button.Name == "Add" then
			pcall(function()
				button:Activate()
			end)
			table.insert(self.offered, itemName)
			return true
		end
	end
	return false
end

function Trade:confirm()
	local gui = self:tradeGui()
	if not gui then
		return false
	end
	for _, button in ipairs(gui:GetDescendants()) do
		if button:IsA("TextButton") then
			for _, name in ipairs(CONFIRM_BUTTONS) do
				if string.find(button.Name, name, 1, true) then
					pcall(function()
						button:Activate()
					end)
					return true
				end
			end
		end
	end
	return false
end

function Trade:waitForGui(timeout)
	local started = os.clock()
	while os.clock() - started < (timeout or 8) do
		local gui = self:tradeGui()
		if gui then
			return gui
		end
		task.wait(0.25)
	end
	return nil
end

function Trade:run(partnerName, items)
	self.sending = true
	self.offered = {}
	local partner = self:findPartner(partnerName)
	if not partner then
		self.sending = false
		return false
	end
	self.partner = partner
	self.remotes:invoke("CommF", "Trade", "Invite", partner.Name)
	if not self:waitForGui(8) then
		self.sending = false
		return false
	end
	for _, item in ipairs(items or {}) do
		self:offerItem(item)
		task.wait(0.2)
	end
	self:confirm()
	task.wait(1)
	self:confirm()
	self.sending = false
	self.state:record(string.format("trade with %s finished (%d items)", partner.Name, #self.offered))
	return true
end

function Trade:dropTrade(name)
	self.partner = nil
	self.offered = {}
	self.sending = false
	self.state:record("trade cancelled" .. (name and (" for " .. name) or ""))
end

function Trade:valueOf(itemName)
	local values = self.remotes:invoke("CommF", "GetAllItemValues")
	if type(values) ~= "table" then
		return 0
	end
	return values[itemName] or 0
end

return Trade
