local Services = require(script.Parent.services)

local Abilities = {}
Abilities.__index = Abilities

local SKILL_KEYS = { Enum.KeyCode.Z, Enum.KeyCode.X, Enum.KeyCode.C, Enum.KeyCode.V, Enum.KeyCode.F }
local RACE_KEY = Enum.KeyCode.Y
local HAKI_KEY = Enum.KeyCode.G

local COOLDOWNS = {
	[Enum.KeyCode.Z] = 6,
	[Enum.KeyCode.X] = 8,
	[Enum.KeyCode.C] = 10,
	[Enum.KeyCode.V] = 12,
	[Enum.KeyCode.F] = 16,
	[Enum.KeyCode.Y] = 45,
	[Enum.KeyCode.G] = 6,
}

function Abilities.new(state, remotes, combat, movement)
	local self = setmetatable({}, Abilities)
	self.state = state
	self.remotes = remotes
	self.combat = combat
	self.movement = movement
	self.ready = {}
	self.index = 1
	self.lastCast = 0
	self.lastHaki = 0
	for _, key in ipairs(SKILL_KEYS) do
		self.ready[key] = 0
	end
	return self
end

function Abilities:press(key, holdTime)
	local manager = game:GetService("VirtualInputManager")
	local held = holdTime or 0.06
	local ok = pcall(function()
		manager:SendKeyEvent(true, key, false, game)
		task.wait(held)
		manager:SendKeyEvent(false, key, false, game)
	end)
	return ok
end

function Abilities:onCooldown(key)
	local ready = self.ready[key] or 0
	return os.clock() < ready
end

function Abilities:startCooldown(key)
	self.ready[key] = os.clock() + (COOLDOWNS[key] or 8)
end

function Abilities:cast(key)
	if self:onCooldown(key) then
		return false
	end
	local ok = self:press(key)
	if ok then
		self:startCooldown(key)
		self.state:increment("attacks")
	end
	return ok
end

function Abilities:rotation(target)
	if not self.state:enabled("AutoSkill") then
		return false
	end
	local delay = self.state:get("SkillDelay") or 0.35
	if os.clock() - self.lastCast < delay then
		return false
	end
	self.lastCast = os.clock()
	for _ = 1, #SKILL_KEYS do
		local key = SKILL_KEYS[self.index]
		self.index = (self.index % #SKILL_KEYS) + 1
		if not self:onCooldown(key) then
			if target then
				local origin = Services.originOf(target)
				if origin then
					self.movement:faceToward(origin)
				end
			end
			return self:cast(key)
		end
	end
	return false
end

function Abilities:haki()
	if os.clock() - self.lastHaki < 2 then
		return false
	end
	self.lastHaki = os.clock()
	return self:press(HAKI_KEY)
end

function Abilities:raceAbility()
	if self:onCooldown(RACE_KEY) then
		return false
	end
	local ok = self:press(RACE_KEY)
	if ok then
		self:startCooldown(RACE_KEY)
		self.state:record("race ability used")
	end
	return ok
end

function Abilities:shoot()
	local gun = self.combat:equipBestGun()
	if not gun then
		return false
	end
	self.remotes:fire("LeftClickRemote")
	return pcall(function()
		Services.VirtualUser:CaptureController()
		Services.VirtualUser:ClickButton1(Vector2.new(0, 0))
	end)
end

function Abilities:gunLoop()
	if not self.state:enabled("AutoAttackGun") then
		return false
	end
	local target = self.combat:nearestTarget(260)
	if not target then
		return false
	end
	local origin = Services.originOf(target)
	if origin then
		self.combat:aimAt(origin)
	end
	return self:shoot()
end

function Abilities:hakiLoop()
	if not self.state:enabled("AutoHaki") then
		return false
	end
	return self:haki()
end

function Abilities:remaining()
	local parts = {}
	for _, key in ipairs(SKILL_KEYS) do
		local left = math.max(0, math.floor((self.ready[key] or 0) - os.clock()))
		parts[#parts + 1] = string.format("%s:%ds", key.Name, left)
	end
	return table.concat(parts, " ")
end

function Abilities:reset()
	for _, key in ipairs(SKILL_KEYS) do
		self.ready[key] = 0
	end
	self.index = 1
end

return Abilities
