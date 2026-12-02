local Services = require(script.Parent.services)
local Data = require(script.Parent.data)

local Fishing = {}
Fishing.__index = Fishing

local SEA_BEASTS = { "Sea Beast", "Terror Shark", "Sea King", "Island Empress" }

function Fishing.new(state, remotes, movement, combat)
	local self = setmetatable({}, Fishing)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.rodName = "Fishing Rod"
	self.casting = false
	return self
end

function Fishing:npcFolder()
	local npcs = Services.Workspace:FindFirstChild("NPCs")
	if not npcs then
		return nil
	end
	for _, child in ipairs(npcs:GetChildren()) do
		if string.find(child.Name, "Fishing", 1, true) or string.find(child.Name, "Angler", 1, true) then
			return child
		end
	end
	return nil
end

function Fishing:npcPosition()
	local npc = self:npcFolder()
	if not npc then
		return nil
	end
	return Services.originOf(npc) or (npc:IsA("BasePart") and npc.Position) or nil
end

function Fishing:bestRod()
	local list = Data.RodsList or {}
	local chosen = self.state:get("SelectedRod")
	if type(chosen) == "string" then
		return chosen
	end
	return list[#list] or self.rodName
end

function Fishing:bestBait()
	local list = Data.BaitsList or {}
	local chosen = self.state:get("SelectedBait")
	if type(chosen) == "string" then
		return chosen
	end
	return list[#list]
end

function Fishing:craftBait()
	local bait = self:bestBait()
	if not bait then
		return false
	end
	self.remotes:invoke("CommF", "Craft", bait)
	self.state:record("crafted bait " .. bait)
	return true
end

function Fishing:equipRod()
	local character = Services.character()
	local backpack = Services.LocalPlayer:FindFirstChild("Backpack")
	local rodName = self:bestRod()
	local rod = (character and character:FindFirstChild(rodName))
		or (backpack and backpack:FindFirstChild(rodName))
	if not rod then
		for _, tool in ipairs((backpack and backpack:GetChildren()) or {}) do
			if tool:IsA("Tool") and string.find(tool.Name, "Rod", 1, true) then
				rod = tool
				break
			end
		end
	end
	if not rod then
		return nil
	end
	local humanoid = Services.humanoid()
	if humanoid then
		pcall(function()
			humanoid:EquipTool(rod)
		end)
	end
	return rod
end

function Fishing:waterNearby(radius)
	local root = Services.rootPart()
	if not root then
		return nil
	end
	local limit = radius or 70
	for _, child in ipairs(Services.Workspace:GetChildren()) do
		if child:IsA("BasePart") and (string.find(child.Name, "Water", 1, true) or string.find(child.Name, "Sea", 1, true)) then
			local distance = (child.Position - root.Position).Magnitude
			if distance <= limit then
				return child
			end
		end
	end
	return nil
end

function Fishing:cast()
	if self.casting then
		return false
	end
	self.casting = true
	local rod = self:equipRod()
	if not rod then
		self.casting = false
		return false
	end
	local water = self:waterNearby()
	if water then
		self.movement:tweenTo(water.Position + Vector3.new(0, 12, 0), 240)
	end
	local activated = false
	for _, descendant in ipairs(rod:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") or descendant:IsA("ClickDetector") then
			pcall(function()
				if descendant:IsA("ProximityPrompt") then
					fireproximityprompt(descendant)
				else
					fireclickdetector(descendant)
				end
			end)
			activated = true
			break
		end
	end
	if not activated then
		self.remotes:fire("CommF", "Fishing", "Cast")
	end
	self.state:record("cast the fishing rod")
	self.casting = false
	return true
end

function Fishing:waitForBite(timeout)
	local started = os.clock()
	local limit = timeout or 20
	local character = Services.character()
	while os.clock() - started < limit do
		local tool = character and character:FindFirstChildOfClass("Tool")
		if tool and string.find(tool.Name, "Rod", 1, true) then
			for _, track in ipairs(tool:GetChildren()) do
				if track:IsA("StringValue") and string.find(track.Name, "Bite", 1, true) then
					return true
				end
			end
		end
		if not Services.alive() then
			return false
		end
		task.wait(0.3)
	end
	return false
end

function Fishing:reel()
	local rod = self:equipRod()
	if not rod then
		return false
	end
	local virtualUser = Services.VirtualUser
	return pcall(function()
		virtualUser:CaptureController()
		virtualUser:ClickButton1(Vector2.new(0, 0))
	end)
end

function Fishing:catchLoop()
	if not self.state:enabled("AutoGetAnglerQuest") then
		return false
	end
	self:cast()
	if self:waitForBite() then
		self:reel()
		self.state:increment("fishes")
		return true
	end
	return false
end

function Fishing:sellAll()
	local position = self:npcPosition()
	if position then
		self.movement:tweenTo(position, 280)
		task.wait(0.6)
	end
	self.remotes:invoke("CommF", "FishingNPC", "Sell")
	self.state:record("sold the fishing haul")
	return true
end

function Fishing:seaBeasts()
	local found = {}
	for _, child in ipairs(Services.Workspace:GetChildren()) do
		if child:IsA("Model") and Services.isAlive(child) then
			for _, name in ipairs(SEA_BEASTS) do
				if string.find(child.Name, name, 1, true) then
					found[#found + 1] = child
					break
				end
			end
		end
	end
	return found
end

function Fishing:defendLoop()
	local beasts = self:seaBeasts()
	if #beasts == 0 then
		return false
	end
	local root = Services.rootPart()
	for _, beast in ipairs(beasts) do
		local origin = Services.originOf(beast)
		if origin and Services.distanceTo(origin) < 220 then
			self.combat:fight(beast, 120)
			if root then
				self.state:record("fighting " .. beast.Name)
			end
			return true
		end
	end
	return false
end

return Fishing
