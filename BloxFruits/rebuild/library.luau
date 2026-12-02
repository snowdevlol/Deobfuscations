local Services = require(script.Parent.services)

local Library = {}
Library.__index = Library

local THEME = {
	background = Color3.fromRGB(16, 17, 20),
	panel = Color3.fromRGB(24, 25, 30),
	row = Color3.fromRGB(31, 33, 39),
	accent = Color3.fromRGB(126, 96, 255),
	text = Color3.fromRGB(232, 233, 240),
	muted = Color3.fromRGB(150, 152, 165),
	off = Color3.fromRGB(58, 60, 70),
	good = Color3.fromRGB(96, 218, 152),
}

local function corner(parent, radius)
	local value = Instance.new("UICorner")
	value.CornerRadius = UDim.new(0, radius or 6)
	value.Parent = parent
	return value
end

local function stroke(parent, color)
	local value = Instance.new("UIStroke")
	value.Color = color or Color3.fromRGB(48, 48, 58)
	value.Thickness = 1
	value.Parent = parent
	return value
end

local function label(parent, text, size, color, height)
	local value = Instance.new("TextLabel")
	value.BackgroundTransparency = 1
	value.Font = Enum.Font.GothamMedium
	value.TextSize = size or 13
	value.TextColor3 = color or THEME.text
	value.TextXAlignment = Enum.TextXAlignment.Left
	value.TextWrapped = true
	value.Text = text
	value.Size = UDim2.new(1, 0, 0, height or 18)
	value.Parent = parent
	return value
end

local function material(parent)
	local value = Instance.new("Frame")
	value.BackgroundColor3 = THEME.row
	value.BorderSizePixel = 0
	value.Size = UDim2.new(1, 0, 0, 32)
	value.Parent = parent
	corner(value, 6)
	return value
end

local Element = {}
Element.__index = Element

function Element:setVisible(state)
	if self.frame then
		self.frame.Visible = state
	end
	return self
end

function Element:destroy()
	if self.frame then
		self.frame:Destroy()
	end
end

local Label = setmetatable({}, { __index = Element })
Label.__index = Label

function Label:RefreshDesc(text)
	if self.value then
		self.value.Text = tostring(text)
	end
	return self
end

function Label:Refresh(text)
	return self:RefreshDesc(text)
end

local Toggle = setmetatable({}, { __index = Element })
Toggle.__index = Toggle

function Toggle:set(value)
	self.value = value and true or false
	self.pill.BackgroundColor3 = self.value and THEME.accent or THEME.off
	self.knob.Position = self.value and UDim2.new(1, -16, 0, 2) or UDim2.new(0, 2, 0, 2)
	save(self.saveKey, self.value)
	return self
end

function Toggle:get()
	return self.value
end

local Slider = setmetatable({}, { __index = Element })
Slider.__index = Slider

function Slider:set(value)
	local step = self.step or 1
	local clamped = math.clamp(value, self.min, self.max)
	clamped = math.floor(clamped / step + 0.5) * step
	self.value = clamped
	local ratio = (clamped - self.min) / (self.max - self.min)
	self.fill.Size = UDim2.new(ratio, 0, 1, 0)
	self.readout.Text = tostring(clamped)
	save(self.saveKey, clamped)
	if self.callback then
		pcall(self.callback, clamped)
	end
	return self
end

function Slider:get()
	return self.value
end

local Dropdown = setmetatable({}, { __index = Element })
Dropdown.__index = Dropdown

function Dropdown:set(value)
	self.value = value
	if self.readout then
		self.readout.Text = tostring(value)
	end
	save(self.saveKey, value)
	if self.callback then
		pcall(self.callback, value)
	end
	return self
end

function Dropdown:get()
	return self.value
end

local Textbox = setmetatable({}, { __index = Element })
Textbox.__index = Textbox

function Textbox:get()
	return self.box.Text
end

local storage = {}

local function save(key, value)
	if key and writefile then
		storage[key] = value
		pcall(function()
			writefile("QuantumOnyx_" .. key .. ".json", Services.HttpService:JSONEncode({ value = value }))
		end)
	end
end

local Menu = {}
Menu.__index = Menu

function Menu:addLabel(text, value)
	local frame = material(self.container)
	frame.Size = UDim2.new(1, 0, 0, 40)
	local title = label(frame, text, 12, THEME.muted, 16)
	title.Position = UDim2.new(0, 10, 0, 4)
	local body = label(frame, tostring(value or ""), 12, THEME.text, 18)
	body.Position = UDim2.new(0, 10, 0, 20)
	local element = setmetatable({ frame = frame, value = body }, Label)
	table.insert(self.elements, element)
	return element
end

function Menu:addButton(text, callback)
	local frame = Instance.new("TextButton")
	frame.BackgroundColor3 = THEME.row
	frame.BorderSizePixel = 0
	frame.AutoButtonColor = true
	frame.Text = text
	frame.Font = Enum.Font.GothamMedium
	frame.TextSize = 13
	frame.TextColor3 = THEME.text
	frame.Size = UDim2.new(1, 0, 0, 30)
	frame.Parent = self.container
	corner(frame, 6)
	frame.MouseButton1Click:Connect(function()
		local ok = pcall(callback)
		if not ok then
			Services.notify("action failed: " .. tostring(text))
		end
	end)
	local element = setmetatable({ frame = frame }, Element)
	table.insert(self.elements, element)
	return element
end

function Menu:addButtonGrid(text, grid)
	local holder = Instance.new("Frame")
	holder.BackgroundColor3 = THEME.row
	holder.BorderSizePixel = 0
	holder.Size = UDim2.new(1, 0, 0, 34)
	holder.Parent = self.container
	corner(holder, 6)
	local title = label(holder, text, 12, THEME.muted, 16)
	title.Position = UDim2.new(0, 10, 0, 4)
	local count = 0
	for name, callback in pairs(grid or {}) do
		count = count + 1
		local button = Instance.new("TextButton")
		button.BackgroundColor3 = THEME.off
		button.BorderSizePixel = 0
		button.Text = tostring(name)
		button.Font = Enum.Font.GothamMedium
		button.TextSize = 12
		button.TextColor3 = THEME.text
		button.Size = UDim2.new(0, 90, 0, 22)
		button.Position = UDim2.new(0, 10 + (count - 1) * 96, 0, 22)
		button.Parent = holder
		corner(button, 5)
		if type(callback) == "function" then
			button.MouseButton1Click:Connect(function()
				pcall(callback)
			end)
		end
	end
	local element = setmetatable({ frame = holder }, Element)
	table.insert(self.elements, element)
	return element
end

function Menu:addToggle(text, default, callback, locked, description, saveKey)
	local frame = Instance.new("TextButton")
	frame.BackgroundColor3 = locked and Color3.fromRGB(28, 28, 34) or THEME.row
	frame.BorderSizePixel = 0
	frame.AutoButtonColor = false
	frame.Text = ""
	frame.Size = UDim2.new(1, 0, 0, 30)
	frame.Parent = self.container
	corner(frame, 6)

	local title = label(frame, text, 13, locked and THEME.muted or THEME.text, 18)
	title.Position = UDim2.new(0, 10, 0, 6)
	title.Size = UDim2.new(1, -70, 0, 18)

	local pill = Instance.new("Frame")
	pill.BackgroundColor3 = default and THEME.accent or THEME.off
	pill.BorderSizePixel = 0
	pill.Size = UDim2.new(0, 38, 0, 18)
	pill.Position = UDim2.new(1, -48, 0, 6)
	pill.Parent = frame
	corner(pill, 9)

	local knob = Instance.new("Frame")
	knob.BackgroundColor3 = Color3.new(1, 1, 1)
	knob.BorderSizePixel = 0
	knob.Size = UDim2.new(0, 14, 0, 14)
	knob.Position = default and UDim2.new(1, -16, 0, 2) or UDim2.new(0, 2, 0, 2)
	knob.Parent = pill
	corner(knob, 7)

	local element = setmetatable({
		frame = frame,
		pill = pill,
		knob = knob,
		value = default and true or false,
		callback = callback,
		saveKey = saveKey,
		locked = locked,
	}, Toggle)

	frame.MouseButton1Click:Connect(function()
		if element.locked then
			return
		end
		local value = not element.value
		element:set(value)
		if element.callback then
			pcall(element.callback, value)
		end
	end)

	if description then
		title.Text = text
	end
	table.insert(self.elements, element)
	return element
end

function Menu:addSlider(text, minimum, maximum, default, callback, locked, step, saveKey)
	local frame = material(self.container)
	frame.Size = UDim2.new(1, 0, 0, 46)

	local title = label(frame, text, 12, THEME.muted, 16)
	title.Position = UDim2.new(0, 10, 0, 4)

	local readout = label(frame, tostring(default), 12, THEME.text, 16)
	readout.Position = UDim2.new(1, -60, 0, 4)
	readout.Size = UDim2.new(0, 50, 0, 16)
	readout.TextXAlignment = Enum.TextXAlignment.Right

	local track = Instance.new("Frame")
	track.BackgroundColor3 = THEME.off
	track.BorderSizePixel = 0
	track.Size = UDim2.new(1, -20, 0, 4)
	track.Position = UDim2.new(0, 10, 0, 32)
	track.Parent = frame
	corner(track, 2)

	local fill = Instance.new("Frame")
	fill.BackgroundColor3 = THEME.accent
	fill.BorderSizePixel = 0
	fill.Size = UDim2.new(math.clamp((default - minimum) / (maximum - minimum), 0, 1), 0, 1, 0)
	fill.Parent = track
	corner(fill, 2)

	local element = setmetatable({
		frame = frame,
		fill = fill,
		readout = readout,
		min = minimum,
		max = maximum,
		step = step,
		value = default,
		callback = callback,
		saveKey = saveKey,
		locked = locked,
	}, Slider)

	local dragging = false
	local function apply(input)
		if element.locked then
			return
		end
		local ratio = math.clamp((input.Position.X - track.AbsolutePosition.X) / track.AbsoluteSize.X, 0, 1)
		element:set(minimum + (maximum - minimum) * ratio)
	end

	track.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = true
			apply(input)
		end
	end)
	track.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = false
		end
	end)
	Services.RunService.InputChanged:Connect(function(input)
		if dragging and input.UserInputType == Enum.UserInputType.MouseMovement then
			apply(input)
		end
	end)

	table.insert(self.elements, element)
	return element
end

function Menu:addDropdown(text, default, options, callback, locked, multi, saveKey)
	local frame = material(self.container)
	frame.Size = UDim2.new(1, 0, 0, 48)

	local title = label(frame, text, 12, THEME.muted, 16)
	title.Position = UDim2.new(0, 10, 0, 4)

	local readout = Instance.new("TextButton")
	readout.BackgroundColor3 = THEME.off
	readout.BorderSizePixel = 0
	readout.Text = tostring(default)
	readout.Font = Enum.Font.GothamMedium
	readout.TextSize = 12
	readout.TextColor3 = THEME.text
	readout.Size = UDim2.new(1, -20, 0, 22)
	readout.Position = UDim2.new(0, 10, 0, 20)
	readout.Parent = frame
	corner(readout, 5)

	local element = setmetatable({
		frame = frame,
		readout = readout,
		value = default,
		callback = callback,
		saveKey = saveKey,
		locked = locked,
		options = options,
	}, Dropdown)

	local index = 1
	readout.MouseButton1Click:Connect(function()
		if element.locked or type(options) ~= "table" or #options == 0 then
			return
		end
		index = (index % #options) + 1
		element:set(options[index])
	end)

	table.insert(self.elements, element)
	return element
end

function Menu:addTextbox(text, callback, confirmText, saveKey)
	local frame = material(self.container)
	frame.Size = UDim2.new(1, 0, 0, 48)

	local title = label(frame, text, 12, THEME.muted, 16)
	title.Position = UDim2.new(0, 10, 0, 4)

	local box = Instance.new("TextBox")
	box.BackgroundColor3 = THEME.off
	box.BorderSizePixel = 0
	box.ClearTextOnFocus = false
	box.PlaceholderText = confirmText or text
	box.Font = Enum.Font.GothamMedium
	box.TextSize = 12
	box.TextColor3 = THEME.text
	box.Text = ""
	box.Size = UDim2.new(1, -20, 0, 22)
	box.Position = UDim2.new(0, 10, 0, 20)
	box.Parent = frame
	corner(box, 5)

	box.FocusLost:Connect(function()
		if callback then
			pcall(callback, box.Text)
		end
		if saveKey then
			save(saveKey, box.Text)
		end
	end)

	local element = setmetatable({ frame = frame, box = box, saveKey = saveKey }, Textbox)
	table.insert(self.elements, element)
	return element
end

local Section = {}
Section.__index = Section

function Section:addMenu(name)
	local holder = Instance.new("Frame")
	holder.BackgroundColor3 = THEME.panel
	holder.BorderSizePixel = 0
	holder.Size = UDim2.new(1, 0, 0, 34)
	holder.AutomaticSize = Enum.AutomaticSize.Y
	holder.Parent = self.container
	corner(holder, 8)
	stroke(holder)

	local header = Instance.new("TextButton")
	header.BackgroundColor3 = Color3.fromRGB(34, 36, 44)
	header.BorderSizePixel = 0
	header.Text = "  " .. name
	header.Font = Enum.Font.GothamBold
	header.TextSize = 13
	header.TextColor3 = THEME.text
	header.TextXAlignment = Enum.TextXAlignment.Left
	header.Size = UDim2.new(1, 0, 0, 30)
	header.Parent = holder
	corner(header, 8)

	local body = Instance.new("Frame")
	body.BackgroundTransparency = 1
	body.Size = UDim2.new(1, -16, 0, 0)
	body.Position = UDim2.new(0, 8, 0, 36)
	body.AutomaticSize = Enum.AutomaticSize.Y
	body.Parent = holder

	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = body

	local padding = Instance.new("UIPadding")
	padding.PaddingBottom = UDim.new(0, 8)
	padding.Parent = body

	local menu = setmetatable({ container = body, elements = {} }, Menu)

	header.MouseButton1Click:Connect(function()
		body.Visible = not body.Visible
	end)

	table.insert(self.menus, menu)
	return menu
end

function Section:addLabel(text, value)
	return self:addMenu("Info"):addLabel(text, value)
end

function Section:addButton(text, callback)
	return self:addMenu("Action"):addButton(text, callback)
end

local Tab = {}
Tab.__index = Tab

function Tab:addSection()
	local holder = Instance.new("ScrollingFrame")
	holder.BackgroundColor3 = THEME.background
	holder.BorderSizePixel = 0
	holder.Size = UDim2.new(0, 0, 1, 0)
	holder.AutomaticCanvasSize = Enum.AutomaticSize.Y
	holder.CanvasSize = UDim2.new(0, 0, 0, 0)
	holder.ScrollBarThickness = 3
	holder.Parent = self.page

	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 8)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = holder

	local padding = Instance.new("UIPadding")
	padding.PaddingTop = UDim.new(0, 8)
	padding.PaddingLeft = UDim.new(0, 8)
	padding.PaddingRight = UDim.new(0, 8)
	padding.Parent = holder

	local count = #self.sections + 1
	self.sections[count] = holder
	local width = 1
	if count > 1 then
		width = 0.5
		for index, section in ipairs(self.sections) do
			section.Size = UDim2.new(0.5, -4, 1, 0)
			section.Position = UDim2.new((index - 1) * 0.5, (index == 1 and 0 or 4), 0, 0)
		end
	else
		holder.Size = UDim2.new(1, 0, 1, 0)
	end

	local section = setmetatable({ container = holder, menus = {} }, Section)
	return section
end

function Library.new(title, version)
	local self = setmetatable({}, Library)
	self.tabs = {}
	self.buttons = {}

	local playerGui = Services.LocalPlayer:WaitForChild("PlayerGui", 10)
	local gui = Instance.new("ScreenGui")
	gui.Name = "QuantumOnyxLibrary"
	gui.ResetOnSpawn = false
	gui.IgnoreGuiInset = true
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = playerGui
	self.gui = gui

	local window = Instance.new("Frame")
	window.BackgroundColor3 = THEME.background
	window.BorderSizePixel = 0
	window.Size = UDim2.new(0, 720, 0, 460)
	window.Position = UDim2.new(0, 60, 0, 70)
	window.Parent = gui
	corner(window, 10)
	stroke(window, Color3.fromRGB(56, 50, 78))
	self.window = window

	local header = Instance.new("Frame")
	header.BackgroundColor3 = THEME.panel
	header.BorderSizePixel = 0
	header.Size = UDim2.new(1, 0, 0, 36)
	header.Parent = window
	corner(header, 10)

	local name = label(header, title .. "  " .. version, 14, THEME.text, 20)
	name.Position = UDim2.new(0, 12, 0, 8)
	name.Size = UDim2.new(1, -80, 0, 20)

	local close = Instance.new("TextButton")
	close.BackgroundColor3 = Color3.fromRGB(72, 36, 42)
	close.BorderSizePixel = 0
	close.Text = "x"
	close.Font = Enum.Font.GothamBold
	close.TextSize = 13
	close.TextColor3 = THEME.text
	close.Size = UDim2.new(0, 22, 0, 22)
	close.Position = UDim2.new(1, -30, 0, 7)
	close.Parent = header
	corner(close, 5)
	close.MouseButton1Click:Connect(function()
		gui.Enabled = false
	end)

	local minimize = Instance.new("TextButton")
	minimize.BackgroundColor3 = Color3.fromRGB(46, 46, 56)
	minimize.BorderSizePixel = 0
	minimize.Text = "-"
	minimize.Font = Enum.Font.GothamBold
	minimize.TextSize = 13
	minimize.TextColor3 = THEME.text
	minimize.Size = UDim2.new(0, 22, 0, 22)
	minimize.Position = UDim2.new(1, -56, 0, 7)
	minimize.Parent = header
	corner(minimize, 5)
	minimize.MouseButton1Click:Connect(function()
		self.body.Visible = not self.body.Visible
		window.Size = self.body.Visible and UDim2.new(0, 720, 0, 460) or UDim2.new(0, 720, 0, 36)
	end)

	local bar = Instance.new("Frame")
	bar.BackgroundTransparency = 1
	bar.Size = UDim2.new(1, -16, 0, 26)
	bar.Position = UDim2.new(0, 8, 0, 42)
	bar.Parent = window
	local barLayout = Instance.new("UIListLayout")
	barLayout.FillDirection = Enum.FillDirection.Horizontal
	barLayout.Padding = UDim.new(0, 5)
	barLayout.Parent = bar
	self.tabBar = bar

	self.body = Instance.new("Frame")
	self.body.BackgroundTransparency = 1
	self.body.Size = UDim2.new(1, -16, 1, -78)
	self.body.Position = UDim2.new(0, 8, 0, 72)
	self.body.Parent = window

	local dragging, start, origin = false, nil, nil
	header.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = true
			start = input.Position
			origin = window.Position
		end
	end)
	Services.RunService.InputChanged:Connect(function(input)
		if dragging and input.UserInputType == Enum.UserInputType.MouseMovement then
			local delta = input.Position - start
			window.Position = UDim2.new(origin.X.Scale, origin.X.Offset + delta.X, origin.Y.Scale, origin.Y.Offset + delta.Y)
		end
	end)
	header.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			dragging = false
		end
	end)

	return self
end

function Library:addTab(name)
	local button = Instance.new("TextButton")
	button.BackgroundColor3 = THEME.panel
	button.BorderSizePixel = 0
	button.Font = Enum.Font.GothamMedium
	button.TextSize = 13
	button.TextColor3 = THEME.muted
	button.Text = name
	button.Size = UDim2.new(0, 78, 0, 26)
	button.Parent = self.tabBar
	corner(button, 5)

	local page = Instance.new("Frame")
	page.BackgroundTransparency = 1
	page.Size = UDim2.new(1, 0, 1, 0)
	page.Visible = false
	page.Parent = self.body

	local tab = setmetatable({ button = button, page = page, sections = {} }, Tab)
	self.tabs[name] = tab

	button.MouseButton1Click:Connect(function()
		self:selectTab(name)
	end)

	if #self.buttons == 0 then
		self:selectTab(name)
	end

	table.insert(self.buttons, button)
	return tab
end

function Library:selectTab(name)
	for tabName, tab in pairs(self.tabs) do
		local active = tabName == name
		tab.page.Visible = active
		tab.button.TextColor3 = active and THEME.text or THEME.muted
		tab.button.BackgroundColor3 = active and THEME.accent or THEME.panel
	end
	self.active = name
end

function Library:destroy()
	if self.gui then
		self.gui:Destroy()
	end
end

return Library
