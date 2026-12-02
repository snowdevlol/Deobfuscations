local Services = require(script.Parent.services)

local Humanize = {}
Humanize.__index = Humanize

local ADMINS = { "Admin", "Owner", "Moderator", "Mod" }
local BASE_DELAY = 0.09

function Humanize.new(state, movement, remotes)
	local self = setmetatable({}, Humanize)
	self.state = state
	self.movement = movement
	self.remotes = remotes
	self.enabled = true
	self.budget = 12
	self.calls = {}
	self.lastCamera = 0
	return self
end

function Humanize:gaussian()
	local first = math.random()
	local second = math.random()
	local value = math.sqrt(-2 * math.log(first + 1e-9)) * math.cos(2 * math.pi * second)
	return math.clamp(value / 3, -1, 1)
end

function Humanize:delay(base)
	local spread = self:gaussian() * BASE_DELAY
	return math.max(0.02, (base or 0.15) + spread)
end

function Humanize:reaction()
	local value = 0.18 + math.random() * 0.22 + self:gaussian() * 0.05
	return math.max(0.08, value)
end

function Humanize:pause(minimum, maximum)
	local low = minimum or 0.6
	local high = maximum or 2.4
	return low + math.random() * (high - low)
end

function Humanize:canCall(key)
	local now = os.clock()
	local entry = self.calls[key]
	if not entry then
		self.calls[key] = { count = 1, window = now }
		return true
	end
	if now - entry.window > 1 then
		entry.count = 0
		entry.window = now
	end
	if entry.count >= self.budget then
		return false
	end
	entry.count = entry.count + 1
	return true
end

function Humanize:smoothCamera(target)
	if not target or os.clock() - self.lastCamera < 0.05 then
		return false
	end
	self.lastCamera = os.clock()
	local camera = Services.Workspace.CurrentCamera
	if not camera then
		return false
	end
	local goal = CFrame.new(camera.CFrame.Position, target)
	camera.CFrame = camera.CFrame:Lerp(goal, 0.35)
	return true
end

function Humanize:microMove()
	if math.random() > 0.35 then
		return false
	end
	local humanoid = Services.humanoid()
	if not humanoid or not Services.alive() then
		return false
	end
	local position = Services.position()
	local offset = Vector3.new((math.random() - 0.5) * 6, 0, (math.random() - 0.5) * 6)
	humanoid:MoveTo(position + offset)
	return true
end

function Humanize:adminNearby()
	for _, player in ipairs(Services.Players:GetPlayers()) do
		if player ~= Services.LocalPlayer then
			for _, tag in ipairs(ADMINS) do
				if string.find(player.Name, tag, 1, true) or string.find(player.DisplayName, tag, 1, true) then
					return player
				end
			end
		end
	end
	return nil
end

function Humanize:safetyLoop()
	if not self.state:enabled("HopWhenAdmin") then
		return false
	end
	local admin = self:adminNearby()
	if admin then
		self.state:record("admin detected: " .. admin.Name .. ", hopping")
		self.movement:hopServer()
		return true
	end
	return false
end

function Humanize:keepAlive()
	local virtualUser = Services.VirtualUser
	pcall(function()
		virtualUser:CaptureController()
		virtualUser:ClickButton2(Vector2.new(0, 0))
	end)
end

function Humanize:loop()
	if not self.enabled then
		return false
	end
	if math.random() < 0.12 then
		self:microMove()
	end
	if self.state.flags.farming then
		self:smoothCamera(self.movement and Services.position() or nil)
	end
	return true
end

function Humanize:profile()
	return string.format("budget %d/s, delay %.2fs, reaction %.2fs", self.budget, self:delay(0.15), self:reaction())
end

return Humanize
