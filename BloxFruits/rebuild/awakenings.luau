local Services = require(script.Parent.services)

local Awakenings = {}
Awakenings.__index = Awakenings

local PIECES = { "Right Arm", "Left Arm", "Right Leg", "Left Leg", "Torso" }
local AWAKENER = "Awakener"

function Awakenings.new(state, remotes, movement)
	local self = setmetatable({}, Awakenings)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.unlocked = {}
	self.difficulty = nil
	self.lastAttempt = 0
	return self
end

function Awakenings:awakener()
	local npcs = Services.Workspace:FindFirstChild("NPCs")
	if not npcs then
		return nil
	end
	for _, child in ipairs(npcs:GetChildren()) do
		if string.find(child.Name, AWAKENER, 1, true) or string.find(child.Name, "Mysterious", 1, true) then
			return child
		end
	end
	return nil
end

function Awakenings:approach()
	local npc = self:awakener()
	if not npc then
		return false
	end
	local origin = Services.originOf(npc)
	if not origin then
		return false
	end
	if Services.distanceTo(origin) > 20 then
		self.movement:tweenTo(origin, 300)
		task.wait(0.4)
	end
	local prompt = npc:FindFirstChildWhichIsA("ProximityPrompt", true)
	if prompt then
		pcall(function()
			fireproximityprompt(prompt)
		end)
	end
	return true
end

function Awakenings:refreshUnlockables()
	local data = self.remotes:unlockables()
	if type(data) ~= "table" then
		return self.unlocked
	end
	for _, entry in ipairs(data) do
		local name = type(entry) == "table" and entry.Name or tostring(entry)
		if name then
			self.unlocked[name] = true
		end
	end
	return self.unlocked
end

function Awakenings:unlockPiece(piece)
	if self.unlocked[piece] then
		return false
	end
	if os.clock() - self.lastAttempt < 2 then
		return false
	end
	self.lastAttempt = os.clock()
	self:approach()
	local ok = self.remotes:invoke("CommF", "Awaken", piece)
	if ok then
		self.unlocked[piece] = true
		self.state:record("awakened " .. piece)
		return true
	end
	return false
end

function Awakenings:loop()
	if not self.state:enabled("OpenAwakenings") then
		return false
	end
	self:refreshUnlockables()
	for _, piece in ipairs(PIECES) do
		if not self.unlocked[piece] then
			return self:unlockPiece(piece)
		end
	end
	if not self.difficulty then
		self.difficulty = self.remotes:unlockDifficulty("Simulation", "Challenge")
		if self.difficulty then
			self.state:record("challenge difficulty unlocked")
			return true
		end
	end
	return false
end

function Awakenings:raiseDifficulty()
	local ok = self.remotes:invoke("CommF", "UnlockNext")
	if ok then
		self.state:record("difficulty raised")
	end
	return ok ~= nil
end

function Awakenings:progress()
	local total = 0
	for _, piece in ipairs(PIECES) do
		if self.unlocked[piece] then
			total = total + 1
		end
	end
	return string.format("%d/%d pieces", total, #PIECES)
end

function Awakenings:templeClock(action, value)
	return self.remotes:templeClock(action, value)
end

return Awakenings
