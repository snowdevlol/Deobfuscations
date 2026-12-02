local Services = require(script.Parent.services)

local Esp = {}
Esp.__index = Esp

local COLORS = {
	player = Color3.fromRGB(90, 170, 255),
	chest = Color3.fromRGB(255, 200, 80),
	fruit = Color3.fromRGB(255, 100, 140),
	island = Color3.fromRGB(140, 255, 160),
	berry = Color3.fromRGB(200, 120, 255),
	snowman = Color3.fromRGB(120, 220, 255),
	boat = Color3.fromRGB(255, 150, 60),
}

function Esp.new(state)
	local self = setmetatable({}, Esp)
	self.state = state
	self.objects = {}
	self.camera = Services.Workspace.CurrentCamera
	return self
end

function Esp:drawing(kind, properties)
	if not Drawing then
		return nil
	end
	local object = Drawing.new(kind)
	for key, value in pairs(properties or {}) do
		object[key] = value
	end
	table.insert(self.objects, object)
	return object
end

function Esp:box(color)
	local outline = self:drawing("Square", { Thickness = 1, Color = color, Filled = false, Visible = false })
	local fill = self:drawing("Square", { Thickness = 1, Color = color, Filled = true, Transparency = 0.85, Visible = false })
	local label = self:drawing("Text", { Size = 14, Center = true, Outline = true, Color = color, Visible = false })
	return { outline = outline, fill = fill, label = label }
end

function Esp:clear()
	for _, object in ipairs(self.objects) do
		pcall(function()
			object:Remove()
		end)
	end
	self.objects = {}
end

function Esp:screenPosition(position)
	local screen, onScreen = self.camera:WorldToViewportPoint(position)
	if not onScreen then
		return nil
	end
	return Vector2.new(screen.X, screen.Y)
end

function Esp:render(entry, position, text, color, size)
	local screen = self:screenPosition(position)
	if not screen then
		entry.outline.Visible = false
		entry.fill.Visible = false
		entry.label.Visible = false
		return
	end
	local height = size or 60
	local width = height * 0.55
	entry.outline.Visible = true
	entry.outline.Size = Vector2.new(width, height)
	entry.outline.Position = Vector2.new(screen.X - width / 2, screen.Y - height / 2)
	entry.outline.Color = color
	entry.fill.Visible = true
	entry.fill.Size = entry.outline.Size
	entry.fill.Position = entry.outline.Position
	entry.fill.Color = color
	entry.label.Visible = true
	entry.label.Text = text
	entry.label.Position = Vector2.new(screen.X, screen.Y - height / 2 - 16)
	entry.label.Color = Color3.new(1, 1, 1)
end

function Esp:players()
	if not self.state:enabled("ESPPlayer") then
		return
	end
	for _, player in ipairs(Services.Players:GetPlayers()) do
		if player ~= Services.LocalPlayer then
			local character = player.Character
			local head = character and (character:FindFirstChild("Head") or Services.rootOf(character))
			if head then
				local entry = self.entries[player] or self:box(COLORS.player)
				self.entries[player] = entry
				local distance = math.floor(Services.distanceTo(head.Position))
				self:render(entry, head.Position, string.format("%s [%d]", player.Name, distance), COLORS.player, 64)
			end
		end
	end
end

function Esp:parts(folderName, enabledFlag, color, labelPrefix, size)
	if not self.state:enabled(enabledFlag) then
		return
	end
	local folder = Services.Workspace:FindFirstChild(folderName)
	if not folder then
		return
	end
	for _, item in ipairs(folder:GetChildren()) do
		local origin = Services.originOf(item) or (item:IsA("BasePart") and item.Position)
		if origin then
			local entry = self.entries[item] or self:box(color)
			self.entries[item] = entry
			local distance = math.floor(Services.distanceTo(origin))
			self:render(entry, origin, string.format("%s%s [%d]", labelPrefix or "", item.Name, distance), color, size or 40)
		end
	end
end

function Esp:islands()
	if not self.state:enabled("ESPIsland") then
		return
	end
	local map = Services.Workspace:FindFirstChild("Map")
	if not map then
		return
	end
	for _, island in ipairs(map:GetChildren()) do
		local origin = Services.originOf(island) or (island:IsA("BasePart") and island.Position)
		if origin then
			local entry = self.entries[island] or self:box(COLORS.island)
			self.entries[island] = entry
			self:render(entry, origin, island.Name, COLORS.island, 30)
		end
	end
end

function Esp:update()
	if not self.entries then
		self.entries = {}
	end
	self:players()
	self:parts("Chests", "ChestESP", COLORS.chest, "Chest ", 34)
	self:parts("Chests", "ESPChest", COLORS.chest, "Chest ", 34)
	self:parts("Pumpkins", "ESP_Pumpkins", Color3.fromRGB(255, 140, 40), "Pumpkin ", 30)
	self:parts("HalloweenPumpkin", "ESP_Pumpkins", Color3.fromRGB(255, 140, 40), "Pumpkin ", 30)
	self:parts("HalloweenBossPortal", "ESP_HalloweenBossesPortal", Color3.fromRGB(200, 60, 255), "Portal ", 60)
	self:parts("Fruits", "FruitESP", COLORS.fruit, "Fruit ", 40)
	self:parts("_Fruits", "ESP_RealFruits", COLORS.fruit, "Fruit ", 40)
	self:parts("Berries", "ESP_Berries", COLORS.berry, "Berry ", 30)
	self:parts("CursedSnowman", "ESP_CursedSnowman", COLORS.snowman, "Snowman ", 40)
	self:parts("Boat", "ESPMyBoat", COLORS.boat, "Boat ", 40)
	self:islands()
end

function Esp:destroy()
	self:clear()
	self.entries = nil
end

return Esp
