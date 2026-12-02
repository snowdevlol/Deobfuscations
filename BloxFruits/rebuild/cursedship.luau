local Services = require(script.Parent.services)

local CursedShip = {}
CursedShip.__index = CursedShip

local HAUNTS = {
	{ Name = "Cursed Ship", Island = "Cursed Ship", Chests = 6 },
	{ Name = "Ice Castle", Island = "Ice Castle", Chests = 5 },
	{ Name = "Graveyard", Island = "Graveyard", Chests = 4 },
	{ Name = "Haunted Castle", Island = "Haunted Castle", Chests = 7 },
	{ Name = "Forgotten Island", Island = "Forgotten Island", Chests = 3 },
}

local DOOR_NAMES = { "SkippedDoor", "SkipDoor", "Door", "Portal" }

function CursedShip.new(state, remotes, movement, combat)
	local self = setmetatable({}, CursedShip)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.combat = combat
	self.visited = {}
	self.index = 1
	self.lastDoor = 0
	return self
end

function CursedShip:doors()
	local found = {}
	for _, object in ipairs(Services.Workspace:GetDescendants()) do
		for _, name in ipairs(DOOR_NAMES) do
			if string.find(object.Name, name, 1, true) and (object:IsA("BasePart") or object:IsA("Model")) then
				found[#found + 1] = object
				break
			end
		end
	end
	return found
end

function CursedShip:openDoor(door)
	if os.clock() - self.lastDoor < 0.8 then
		return false
	end
	self.lastDoor = os.clock()
	local origin = Services.originOf(door) or (door:IsA("BasePart") and door.Position)
	if not origin then
		return false
	end
	if Services.distanceTo(origin) > 20 then
		self.movement:tweenTo(origin, 300)
	end
	for _, descendant in ipairs(door:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") then
			pcall(function()
				fireproximityprompt(descendant)
			end)
			return true
		end
	end
	local part = door:IsA("BasePart") and door or door.PrimaryPart
	if part then
		pcall(function()
			part.CanCollide = false
		end)
	end
	self.state:record("opened " .. door.Name)
	return true
end

function CursedShip:doorLoop()
	if not self.state:enabled("AutoFarmLevel") then
		return false
	end
	local doors = self:doors()
	local root = Services.rootPart()
	if not root then
		return false
	end
	local nearest, bestDistance = nil, 160
	for _, door in ipairs(doors) do
		local origin = Services.originOf(door) or (door:IsA("BasePart") and door.Position)
		if origin then
			local distance = Services.distanceTo(origin)
			if distance < bestDistance then
				nearest, bestDistance = door, distance
			end
		end
	end
	if nearest then
		return self:openDoor(nearest)
	end
	return false
end

function CursedShip:haunt()
	local haunt = HAUNTS[self.index]
	if not haunt then
		self.index = 1
		return nil
	end
	return haunt
end

function CursedShip:sweep(haunt)
	local chestFolder = Services.Workspace:FindFirstChild("Chests")
	if not chestFolder then
		return false
	end
	local best, bestDistance = nil, math.huge
	for _, chest in ipairs(chestFolder:GetChildren()) do
		local origin = Services.originOf(chest)
		if origin then
			local distance = Services.distanceTo(origin)
			if distance < bestDistance then
				best, bestDistance = chest, distance
			end
		end
	end
	if best then
		self.movement:tweenTo(Services.originOf(best), 320)
		task.wait(0.3)
		return true
	end
	return false
end

function CursedShip:loop()
	if not (self.state:enabled("AutoChest") or self.state:enabled("AutoFarmLevel")) then
		return false
	end
	if self:doorLoop() then
		return true
	end
	local haunt = self:haunt()
	if not haunt then
		return false
	end
	if not self.visited[haunt.Name] then
		self.visited[haunt.Name] = true
		self.remotes:invoke("CommF", "teleport", haunt.Island)
		self.state:record("sweeping " .. haunt.Name)
		self.index = self.index + 1
		return true
	end
	if self:sweep(haunt) then
		return true
	end
	self.index = self.index + 1
	return false
end

function CursedShip:collectMaterials()
	local names = { "Bones", "Ectoplasm", "Archaeologist's Tablet" }
	local collected = {}
	for _, name in ipairs(names) do
		local remaining = self.remotes:invoke("CommF", "GetUnlockables", name)
		collected[name] = remaining ~= nil
	end
	return collected
end

function CursedShip:status()
	local parts = {}
	for _, haunt in ipairs(HAUNTS) do
		parts[#parts + 1] = string.format("%s:%s", haunt.Name, self.visited[haunt.Name] and "done" or "open")
	end
	return table.concat(parts, " ")
end

return CursedShip
