local Services = require(script.Parent.services)

local Pvp = {}
Pvp.__index = Pvp

local SAFE_ZONES = { "Kingdom of Rose", "Port Town", "Starter Island", "Marine Ford" }
local TARGET_RANGE = 260

function Pvp.new(state, remotes, combat, movement, abilities)
	local self = setmetatable({}, Pvp)
	self.state = state
	self.remotes = remotes
	self.combat = combat
	self.movement = movement
	self.abilities = abilities
	self.target = nil
	self.kills = 0
	self.deaths = 0
	self.lastSwitch = 0
	return self
end

function Pvp:bounty(player)
	local leaderstats = player:FindFirstChild("leaderstats")
	local bounty = leaderstats and leaderstats:FindFirstChild("Bounty")
	if bounty then
		return bounty.Value
	end
	local data = player:FindFirstChild("Data")
	local value = data and data:FindFirstChild("Bounty")
	return value and value.Value or 0
end

function Pvp:inSafeZone()
	local root = Services.rootPart()
	if not root then
		return false
	end
	local map = Services.Workspace:FindFirstChild("Map")
	if not map then
		return false
	end
	for _, island in ipairs(map:GetChildren()) do
		for _, name in ipairs(SAFE_ZONES) do
			if string.find(island.Name, name, 1, true) then
				local origin = Services.originOf(island) or (island:IsA("BasePart") and island.Position)
				if origin and (origin - root.Position).Magnitude < 120 then
					return true
				end
			end
		end
	end
	return false
end

function Pvp:pickTarget(minimumBounty)
	local best, bestScore = nil, -math.huge
	for _, player in ipairs(Services.Players:GetPlayers()) do
		if player ~= Services.LocalPlayer and Services.isAlive(player.Character) then
			local bounty = self:bounty(player)
			local origin = Services.originOf(player.Character)
			if origin and bounty >= (minimumBounty or 0) then
				local distance = Services.distanceTo(origin)
				if distance <= TARGET_RANGE then
					local score = bounty - distance
					if score > bestScore then
						best, bestScore = player, score
					end
				end
			end
		end
	end
	return best
end

function Pvp:engage(player)
	if not player or not player.Character then
		return false
	end
	local origin = Services.originOf(player.Character)
	if not origin then
		return false
	end
	self.target = player
	self.combat:aimAt(origin)
	if Services.distanceTo(origin) > 40 then
		self.movement:dashTo(origin)
	end
	self.combat:attackOnce(player.Character)
	self.abilities:rotation(player.Character)
	return true
end

function Pvp:combatLog()
	if os.clock() - self.lastSwitch > 3 then
		return false
	end
	local target = self:pickTarget(0)
	if not target then
		self.target = nil
		return false
	end
	return self:engage(target)
end

function Pvp:loop()
	if not self.state:enabled("AutoAttack") then
		return false
	end
	if self:inSafeZone() then
		return false
	end
	local target = self:pickTarget(100000)
	if not target then
		return false
	end
	return self:engage(target)
end

function Pvp:onDeath()
	self.deaths = self.deaths + 1
	self.target = nil
	self.state:record("died in pvp")
end

function Pvp:report()
	local target = self.target and self.target.Name or "none"
	return string.format("pvp: target %s kills %d deaths %d", target, self.kills, self.deaths)
end

return Pvp
