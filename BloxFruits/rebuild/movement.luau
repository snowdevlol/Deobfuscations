local Services = require(script.Parent.services)

local Movement = {}
Movement.__index = Movement

function Movement.new(state, remotes)
	local self = setmetatable({}, Movement)
	self.state = state
	self.remotes = remotes
	self.tween = nil
	return self
end

function Movement:isNear(position, radius)
	return Services.distanceTo(position) <= (radius or 4)
end

function Movement:stop()
	local humanoid = Services.humanoid()
	if humanoid then
		humanoid:MoveTo(Services.position())
	end
	self:cancelTween()
end

function Movement:cancelTween()
	if self.tween then
		pcall(function()
			self.tween:Cancel()
		end)
		self.tween = nil
	end
end

function Movement:walkTo(position, timeout)
	local humanoid = Services.humanoid()
	if not humanoid or not position then
		return false
	end
	self:cancelTween()
	humanoid:MoveTo(position)
	local started = os.clock()
	local limit = timeout or 8
	while os.clock() - started < limit do
		if not Services.alive() then
			return false
		end
		if self:isNear(position, 6) then
			humanoid:MoveTo(position)
			return true
		end
		task.wait(0.15)
	end
	return false
end

function Movement:tweenTo(position, speed)
	local root = Services.rootPart()
	if not root or not position then
		return false
	end
	self:cancelTween()
	local distance = (root.Position - position).Magnitude
	local duration = math.clamp(distance / (speed or 260), 0.12, 3)
	local goal = CFrame.new(position)
	self.tween = Services.TweenService:Create(root, TweenInfo.new(duration, Enum.EasingStyle.Linear), { CFrame = goal })
	self.tween:Play()
	self.tween.Completed:Wait()
	self.tween = nil
	return true
end

function Movement:dashTo(position, speed)
	local root = Services.rootPart()
	local humanoid = Services.humanoid()
	if not root or not humanoid or not position then
		return false
	end
	self:cancelTween()
	local direction = (position - root.Position)
	if direction.Magnitude < 1 then
		return true
	end
	direction = direction.Unit
	if type(humanoid.ChangeState) == "function" then
		pcall(function()
			humanoid:ChangeState(Enum.HumanoidStateType.Physics)
		end)
	end
	local started = os.clock()
	while Services.distanceTo(position) > 4 and os.clock() - started < 0.8 do
		if not Services.alive() then
			return false
		end
		root.AssemblyLinearVelocity = direction * (speed or 320)
		task.wait(0.05)
	end
	root.AssemblyLinearVelocity = Vector3.new(0, 0, 0)
	if type(humanoid.ChangeState) == "function" then
		pcall(function()
			humanoid:ChangeState(Enum.HumanoidStateType.GettingUp)
		end)
	end
	return true
end

function Movement:travelTo(position, useDash)
	if self.state:enabled("FastAttack") or useDash then
		if Services.distanceTo(position) < 420 then
			return self:dashTo(position)
		end
	end
	if Services.distanceTo(position) < 90 then
		return self:walkTo(position)
	end
	return self:tweenTo(position)
end

function Movement:teleportTo(position)
	local root = Services.rootPart()
	if not root or not position then
		return false
	end
	self:cancelTween()
	root.CFrame = CFrame.new(position)
	return true
end

function Movement:teleportToModel(model)
	local origin = Services.originOf(model)
	if origin then
		return self:teleportTo(origin + Vector3.new(0, 4, 0))
	end
	return false
end

function Movement:faceToward(position)
	local root = Services.rootPart()
	if root and position then
		local flat = Vector3.new(position.X, root.Position.Y, position.Z)
		if (flat - root.Position).Magnitude > 0.5 then
			root.CFrame = CFrame.lookAt(root.Position, flat)
		end
	end
end

function Movement:awaitRespawn(timeout)
	self.state.flags.awaitingRespawn = true
	local humanoid = Services.humanoid()
	if humanoid then
		humanoid.Died:Wait()
	end
	local started = os.clock()
	while not Services.alive() and os.clock() - started < (timeout or 12) do
		task.wait(0.4)
	end
	self.state.flags.awaitingRespawn = false
	return Services.alive()
end

function Movement:sailTo(position)
	local character = Services.character()
	local boat = character and character:FindFirstChild("Boat") or Services.Workspace:FindFirstChild("Boat")
	if boat then
		local seat = boat:FindFirstChild("VehicleSeat") or boat:FindFirstChildOfClass("VehicleSeat")
		if seat then
			return self:teleportTo(position)
		end
	end
	return self:tweenTo(position, 400)
end

function Movement:hopServer()
	if self.state.flags.hopping then
		return false
	end
	self.state.flags.hopping = true
	self.state:record("hopping to a new server")
	local ok = Services.serverHop()
	if not ok then
		self.state.flags.hopping = false
		Services.notify("no available server to hop to")
	end
	return ok
end

return Movement
