local Services = require(script.Parent.services)

local Combat = {}
Combat.__index = Combat

local MELEE = {
	"Superhuman", "Godhuman", "Sanguine Art", "Dragon Talon", "Electric Claw",
	"Sharkman Karate", "Death Step", "Fishman Karate", "Black Leg", "Electro",
}

local SWORDS = { "Cursed Dual Katana", "Dark Blade", "True Triple Katana", "Legendary Sword", "Saber" }

function Combat.new(state, remotes, movement)
	local self = setmetatable({}, Combat)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.lastAttack = 0
	self.lastSkill = 0
	self.skillIndex = 1
	self.target = nil
	return self
end

function Combat:backpack()
	return Services.LocalPlayer and Services.LocalPlayer:FindFirstChild("Backpack")
end

function Combat:findTool(name)
	local character = Services.character()
	local container = character and character:FindFirstChildOfClass("Tool")
	if container and container.Name == name then
		return container
	end
	local backpack = self:backpack()
	if backpack then
		local tool = backpack:FindFirstChild(name)
		if tool then
			return tool
		end
	end
	if character then
		local tool = character:FindFirstChild(name)
		if tool and tool:IsA("Tool") then
			return tool
		end
	end
	return nil
end

function Combat:equip(name)
	local tool = self:findTool(name)
	if not tool then
		return nil
	end
	local humanoid = Services.humanoid()
	if humanoid then
		pcall(function()
			humanoid:EquipTool(tool)
		end)
	end
	return tool
end

function Combat:equipBestMelee()
	for _, name in ipairs(MELEE) do
		local tool = self:equip(name)
		if tool then
			return tool
		end
	end
	return nil
end

function Combat:equipBestSword()
	for _, name in ipairs(SWORDS) do
		local tool = self:equip(name)
		if tool then
			return tool
		end
	end
	return nil
end

function Combat:equipBestGun()
	local gunNames = { "Tyrant", "Serpent Bow", "Dragonstorm", "Kabucha", "Cannon" }
	if self.state:enabled("SelectGunTyrant") then
		table.insert(gunNames, 1, "Tyrant")
	end
	for _, name in ipairs(gunNames) do
		local tool = self:equip(name)
		if tool then
			return tool
		end
	end
	return nil
end

function Combat:equippedTool()
	local character = Services.character()
	return character and character:FindFirstChildOfClass("Tool")
end

function Combat:net()
	if self.netTable ~= nil then
		return self.netTable
	end
	self.netTable = false
	local net = Services.netModule()
	if type(net) == "table" then
		self.netTable = net
	end
	return self.netTable
end

function Combat:pickRemote(net, keys)
	if type(net) ~= "table" then
		return nil
	end
	for _, key in ipairs(keys) do
		local candidate = net[key]
		if Services.isRemote(candidate) then
			return candidate
		end
	end
	return nil
end

function Combat:registerRemotes()
	local net = self:net()
	if net then
		self.attackRemote = self:pickRemote(net, { "_RegisterAttack", "RegisterAttack", "RE/RegisterAttack", "RegisterAttack_", "attack" })
		self.hitRemote = self:pickRemote(net, { "_RegisterHit", "RegisterHit", "RE/RegisterHit", "RegisterHit_", "hit" })
	end
	if not self.attackRemote then
		self.attackRemote = self.remotes:resolve("RegisterAttack")
	end
	if not self.hitRemote then
		self.hitRemote = self.remotes:resolve("RegisterHit")
	end
	return self.attackRemote, self.hitRemote
end

function Combat:registerAttack()
	local attackRemote = self:registerRemotes()
	if attackRemote then
		pcall(function()
			attackRemote:FireServer(0)
		end)
		return true
	end
	return self.remotes:registerAttack()
end

function Combat:registerHit(part)
	local _, hitRemote = self:registerRemotes()
	if hitRemote and part then
		local ok = pcall(function()
			hitRemote:FireServer(part, { nil, part })
		end)
		pcall(function()
			hitRemote:FireServer(part)
		end)
		return ok
	end
	return self.remotes:registerHit(part)
end

function Combat:activate(tool, key)
	if not tool then
		return false
	end
	local activated = false
	if type(tool.Activate) == "function" then
		activated = pcall(function()
			tool:Activate()
		end)
	end
	if self.state:get("UseVirtualClicks") ~= true then
		return activated
	end
	local virtualUser = Services.VirtualUser
	return pcall(function()
		virtualUser:CaptureController()
		virtualUser:ClickButton1(Vector2.new(0, 0))
		key = key or Enum.KeyCode.E
		virtualUser:Button1Down(Vector2.new(0, 0))
		virtualUser:Button1Up(Vector2.new(0, 0))
	end)
end

function Combat:attackOnce(target)
	local delay = self.state:get("FastAttackDelay") or 0.12
	local now = os.clock()
	if now - self.lastAttack < delay then
		return false
	end
	self.lastAttack = now
	local tool = self:equippedTool() or self:equipBestMelee()
	self:activate(tool, Enum.KeyCode.E)
	self:registerAttack()
	if target then
		self.target = target
		local part = Services.rootOf(target)
		self:registerHit(part)
		self.state:increment("attacks")
		local origin = Services.originOf(target)
		if origin then
			self.movement:faceToward(origin)
			if Services.distanceTo(origin) > 40 then
				self.movement:dashTo(origin)
			end
		end
	end
	return true
end

function Combat:useSkill()
	local delay = self.state:get("SkillDelay") or 0.35
	local now = os.clock()
	if now - self.lastSkill < delay then
		return false
	end
	self.lastSkill = now
	local keycodes = { Enum.KeyCode.Z, Enum.KeyCode.X, Enum.KeyCode.C, Enum.KeyCode.V }
	local key = keycodes[self.skillIndex]
	self.skillIndex = (self.skillIndex % #keycodes) + 1
	local virtualUser = Services.VirtualUser
	return pcall(function()
		virtualUser:CaptureController()
		game:GetService("VirtualInputManager"):SendKeyEvent(true, key, false, game)
		task.wait(0.05)
		game:GetService("VirtualInputManager"):SendKeyEvent(false, key, false, game)
	end)
end

function Combat:aimAt(position)
	local camera = Services.Workspace.CurrentCamera
	if camera and position then
		camera.CFrame = CFrame.new(camera.CFrame.Position, position)
	end
end

function Combat:nearestTarget(maxDistance)
	local best, bestDistance = nil, maxDistance or 200
	for _, mob in ipairs(Services.enemies()) do
		local origin = Services.originOf(mob)
		if origin then
			local distance = Services.distanceTo(origin)
			if distance < bestDistance then
				best, bestDistance = mob, distance
			end
		end
	end
	return best, bestDistance
end

function Combat:fight(target, maxDistance)
	if not target or not Services.isAlive(target) then
		return false
	end
	local origin = Services.originOf(target)
	if not origin then
		return false
	end
	self.target = target
	self:aimAt(origin)
	if Services.distanceTo(origin) > (maxDistance or 40) then
		self.movement:dashTo(origin)
	end
	self:attackOnce(target)
	if self.state:enabled("AutoSkill") then
		self:useSkill()
	end
	return true
end

function Combat:bringMobs(radius)
	local root = Services.rootPart()
	if not root then
		return 0
	end
	local limit = self.state:get("BringMobsDistance") or 30
	local pulled = 0
	for _, mob in ipairs(Services.enemies()) do
		local origin = Services.originOf(mob)
		if origin and Services.distanceTo(origin) > limit then
			local direction = (root.Position - origin).Unit
			local mobRoot = Services.rootOf(mob)
			if mobRoot then
				pcall(function()
					mobRoot.CFrame = CFrame.new(origin + direction * math.max(limit - 2, 2))
				end)
				pulled = pulled + 1
			end
		end
	end
	return pulled
end

function Combat:bossPresent(names)
	for _, mob in ipairs(Services.enemies()) do
		for _, name in ipairs(names) do
			if string.find(mob.Name, name, 1, true) then
				return mob
			end
		end
	end
	return nil
end

return Combat
