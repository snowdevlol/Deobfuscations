local Services = require(script.Parent.services)

local Islands = {}
Islands.__index = Islands

local MIRAGE_MODEL = "MysticIsland"
local MIRAGE_ALIASES = { "Mirage Island", "MirageIsland", "MysticIsland" }
local KITSUNE_ALIASES = { "Kitsune Island", "Kitsune-Kitsune", "KitsuneIsland" }
local RARE_ISLANDS = {
	{ Name = "Prehistoric Island", Aliases = { "Prehistoric Island", "PrehistoricIsland" }, Setting = "AutoFindPrehistoricIsland" },
	{ Name = "Indra Island", Aliases = { "IndraIsland", "Indra Island" }, Setting = "AutoFindPrehistoricIsland" },
}

function Islands.new(state, remotes, movement, esp)
	local self = setmetatable({}, Islands)
	self.state = state
	self.remotes = remotes
	self.movement = movement
	self.esp = esp
	self.found = {}
	self.lastScan = 0
	self.lastPing = 0
	self.scan = { mirage = false, kitsune = false, rare = nil }
	return self
end

function Islands:holders()
	local holders = { Services.Workspace }
	local map = Services.Workspace:FindFirstChild("Map")
	if map then
		table.insert(holders, map)
		local active = map:FindFirstChild("ActiveIslands")
		if active then
			table.insert(holders, active)
		end
	end
	for _, name in ipairs({ "ActiveIslands", "IslandChunks" }) do
		local folder = Services.Workspace:FindFirstChild(name)
		if folder then
			table.insert(holders, folder)
		end
	end
	return holders
end

function Islands:search(aliases)
	for _, holder in ipairs(self:holders()) do
		if holder then
			for _, alias in ipairs(aliases) do
				local match = holder:FindFirstChild(alias)
				if match then
					return match
				end
			end
			for _, child in ipairs(holder:GetChildren()) do
				for _, alias in ipairs(aliases) do
					if string.find(child.Name, alias, 1, true) then
						return child
					end
				end
			end
		end
	end
	return nil
end

function Islands:originOf(instance)
	return Services.originOf(instance) or (instance:IsA("BasePart") and instance.Position) or nil
end

function Islands:scanOnce()
	self.scan.mirage = self:search(MIRAGE_ALIASES) or self:search({ MIRAGE_MODEL })
	self.scan.kitsune = self:search(KITSUNE_ALIASES)
	self.scan.rare = nil
	for _, entry in ipairs(RARE_ISLANDS) do
		local found = self:search(entry.Aliases)
		if found then
			self.scan.rare = { entry = entry, instance = found }
			break
		end
	end
	self.lastScan = os.clock()
	return self.scan
end

function Islands:ping(kind, position)
	if os.clock() - self.lastPing < 20 then
		return false
	end
	self.lastPing = os.clock()
	local message = string.format("%s spawned at %s", kind, tostring(position))
	self.state:record(message)
	Services.notify(kind .. " spawned", 8)
	if self.state:enabled("LogToWebhook") then
		self.state:enqueueWebhook(message)
	end
	return true
end

function Islands:travel(instance)
	local origin = self:originOf(instance)
	if not origin then
		return false
	end
	if Services.distanceTo(origin) > 500 then
		return self.movement:tweenTo(origin, 340)
	end
	self.movement:dashTo(origin)
	return true
end

function Islands:mirageLoop()
	if not self.state:enabled("AutoFindMirageIsland") then
		return false
	end
	local mirage = self.scan.mirage or self:scanOnce().mirage
	if not mirage then
		if self.state:enabled("AutoTeleportMirage") and self.state:enabled("HopIfNoFruit") then
			self.movement:hopServer()
		end
		return false
	end
	self.found.mirage = os.clock()
	if self.state:enabled("AutoTeleportMirage") then
		self:ping("Mirage Island", self:originOf(mirage))
		return self:travel(mirage)
	end
	self:ping("Mirage Island", self:originOf(mirage))
	return true
end

function Islands:kitsuneLoop()
	if not self.state:enabled("AutoFindKitsuneIsland") then
		return false
	end
	local kitsune = self.scan.kitsune or self:scanOnce().kitsune
	if not kitsune then
		return false
	end
	self.found.kitsune = os.clock()
	self:ping("Kitsune Island", self:originOf(kitsune))
	if self.state:enabled("AutoTeleportKitsune") then
		return self:travel(kitsune)
	end
	return true
end

function Islands:rareLoop()
	local rare = self.scan.rare or self:scanOnce().rare
	if not rare then
		return false
	end
	self:ping(rare.entry.Name, self:originOf(rare.instance))
	return self:travel(rare.instance)
end

function Islands:hopFor(kind)
	local started = os.clock()
	while os.clock() - started < 30 do
		local scan = self:scanOnce()
		local target = kind == "mirage" and scan.mirage or scan.kitsune
		if target then
			return target
		end
		if not self.movement:hopServer() then
			break
		end
		task.wait(6)
	end
	return nil
end

function Islands:loop()
	if os.clock() - self.lastScan > 3 then
		self:scanOnce()
	end
	if self:mirageLoop() then
		return true
	end
	if self:kitsuneLoop() then
		return true
	end
	return self:rareLoop()
end

function Islands:report()
	local parts = {}
	for _, kind in ipairs({ "mirage", "kitsune" }) do
		local seen = self.found[kind]
		parts[#parts + 1] = string.format("%s:%s", kind, seen and string.format("%ds ago", math.floor(os.clock() - seen)) or "not seen")
	end
	if self.scan.rare then
		parts[#parts + 1] = "rare:" .. self.scan.rare.entry.Name
	end
	return table.concat(parts, " ")
end

return Islands
