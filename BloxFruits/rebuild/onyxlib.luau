local Builtin = require(script.Parent.library)
local Services = require(script.Parent.services)

local OnyxLib = {}

local HIDDEN_OVERLAYS = { "BlurOverlay", "IntroScreen", "VideoScreen", "Splash" }

local ICONS = {
	Home = "home-phantom",
	Sub = "misc-phantom",
	SeaEvents = "visual-phantom",
	Player = "user-phantom",
	Dragon = "misc-phantom",
	Raid = "home-phantom",
	Trial = "misc-phantom",
	Travel = "home-phantom",
	Shop = "home-phantom",
	Misc = "misc-phantom",
	Web = "info-phantom",
	Status = "info-phantom",
	Console = "misc-phantom",
}

function OnyxLib.iconFor(name)
	return ICONS[name] or "misc-phantom"
end

local function playerGui()
	local ok, gui = pcall(function()
		return Services.LocalPlayer:WaitForChild("PlayerGui", 10)
	end)
	if ok then
		return gui
	end
	return nil
end

local function snapshot()
	local seen = {}
	local gui = playerGui()
	if not gui then
		return seen, nil
	end
	local ok, children = pcall(function()
		return gui:GetChildren()
	end)
	if ok and children then
		for _, child in ipairs(children) do
			seen[child] = true
		end
	end
	return seen, gui
end

local function collect(seen, gui)
	local found = {}
	if not gui then
		return found
	end
	local ok, children = pcall(function()
		return gui:GetChildren()
	end)
	if not ok or not children then
		return found
	end
	for _, child in ipairs(children) do
		if not seen[child] then
			local isScreen = false
			pcall(function()
				isScreen = child:IsA("ScreenGui")
			end)
			if not isScreen then
				pcall(function()
					isScreen = tostring(child.ClassName) == "ScreenGui"
				end)
			end
			if isScreen then
				table.insert(found, child)
			end
		end
	end
	return found
end

function OnyxLib.fetch(url)
	if type(url) ~= "string" or #url == 0 then
		return nil, "no url"
	end
	if type(game) ~= "table" and type(game) ~= "userdata" then
		return nil, "no game"
	end
	local httpGet = game.HttpGet
	if type(httpGet) ~= "function" then
		return nil, "HttpGet unavailable"
	end
	local ok, source = pcall(httpGet, game, url)
	if not ok then
		return nil, tostring(source)
	end
	if type(source) ~= "string" or #source == 0 then
		return nil, "empty response"
	end
	return source
end

function OnyxLib.loadSource(source, chunkName)
	if type(source) ~= "string" then
		return nil, "no source"
	end
	local loader = loadstring or load
	if type(loader) ~= "function" then
		return nil, "no loadstring"
	end
	local chunk, compileError = loader(source, chunkName or "library")
	if not chunk then
		return nil, tostring(compileError)
	end
	local ok, result = pcall(chunk)
	if not ok then
		return nil, tostring(result)
	end
	if type(result) ~= "table" or type(result.CreateWindow) ~= "function" then
		return nil, "library did not expose CreateWindow"
	end
	return result
end

function OnyxLib.loadFromUrl(url)
	local source, fetchError = OnyxLib.fetch(url)
	if not source then
		return nil, fetchError
	end
	return OnyxLib.loadSource(source, "phantom-onyx")
end

local function wrap(window, source, guis)
	local wrapper = {
		raw = window,
		source = source,
		tabs = {},
		guis = guis or {},
		hidden = false,
	}

	function wrapper:addTab(name)
		local tab = window:AddTab(name, OnyxLib.iconFor(name))
		self.tabs[name] = tab
		return tab
	end

	function wrapper:notify(title, description, duration)
		local notification = window.Notification
		if type(notification) ~= "table" or type(notification.Notify) ~= "function" then
			return false
		end
		local ok = pcall(notification.Notify, notification, {
			Title = tostring(title),
			Description = tostring(description or ""),
		}, { Time = duration or 3 })
		return ok
	end

	function wrapper:show()
		for _, gui in ipairs(self.guis) do
			pcall(function()
				gui.Enabled = true
				if gui.DisplayOrder and gui.DisplayOrder < 10 then
					gui.DisplayOrder = 10
				end
			end)
		end
		self.hidden = false
		return true
	end

	function wrapper:hide()
		for _, gui in ipairs(self.guis) do
			pcall(function()
				gui.Enabled = false
			end)
		end
		self.hidden = true
		return true
	end

	function wrapper:toggle()
		if self.hidden then
			return self:show()
		end
		return self:hide()
	end

	function wrapper:unstick()
		local cleared = 0
		for _, gui in ipairs(self.guis) do
			local ok, descendants = pcall(function()
				return gui:GetDescendants()
			end)
			if ok and descendants then
				for _, item in ipairs(descendants) do
					local name = nil
					pcall(function()
						name = tostring(item.Name)
					end)
					if name then
						for _, overlay in ipairs(HIDDEN_OVERLAYS) do
							if name == overlay then
								pcall(function()
									item.Visible = false
								end)
								cleared = cleared + 1
							end
						end
					end
				end
			end
		end
		self:show()
		return cleared
	end

	function wrapper:destroy()
		local ok = pcall(function()
			window:Destroy()
		end)
		return ok
	end

	return wrapper
end

function OnyxLib.create(config, options)
	options = options or {}
	local identity = (config and config.identity) or {}
	local title = identity.Name or "Quantum Onyx"
	local version = identity.Version or "3.0.0"
	local request = {
		Title = title,
		Subtitle = options.subtitle or "Blox Fruits",
		Version = version,
		Theme = options.theme or identity.Theme or "Purple",
		SaveFile = options.saveFile or "QuantumOnyx",
		Intro = options.intro == true,
		Credits = options.credits or {
			{ Name = "MooNard Dev", Role = "Deobfuscation" },
			{ Name = "Arena Team", Role = "Rebuild" },
		},
	}
	local library = options.library
	local failure = nil
	local seen, gui = snapshot()
	if not library and options.useExternal ~= false and identity.UseExternalLibrary then
		print("[QuantumOnyx] fetching UI library: " .. tostring(options.url or identity.LibraryUrl))
		library, failure = OnyxLib.loadFromUrl(options.url or identity.LibraryUrl)
		if library then
			print("[QuantumOnyx] UI library loaded")
		else
			local message = "[QuantumOnyx] UI library failed: " .. tostring(failure) .. " - using builtin"
			if type(warn) == "function" then
				warn(message)
			else
				print(message)
			end
		end
	end
	if library then
		local ok, window = pcall(library.CreateWindow, library, request)
		if ok and window and type(window.AddTab) == "function" then
			local wrapper = wrap(window, "phantom-onyx", collect(seen, gui))
			wrapper:show()
			return wrapper
		end
		failure = failure or tostring(window)
	end
	print("[QuantumOnyx] building builtin UI")
	local builtin = Builtin.new(title, version)
	local guis = {}
	if builtin.gui then
		table.insert(guis, builtin.gui)
	end
	local wrapper = {
		raw = builtin,
		source = "builtin",
		failure = failure,
		guis = guis,
		hidden = false,
	}
	function wrapper:addTab(name)
		return builtin:addTab(name)
	end
	function wrapper:notify()
		return false
	end
	function wrapper:show()
		for _, item in ipairs(self.guis) do
			pcall(function()
				item.Enabled = true
			end)
		end
		self.hidden = false
		return true
	end
	function wrapper:hide()
		for _, item in ipairs(self.guis) do
			pcall(function()
				item.Enabled = false
			end)
		end
		self.hidden = true
		return true
	end
	function wrapper:toggle()
		if self.hidden then
			return self:show()
		end
		return self:hide()
	end
	function wrapper:unstick()
		self:show()
		return 0
	end
	function wrapper:destroy()
		local ok = pcall(function()
			builtin:destroy()
		end)
		return ok
	end
	return wrapper
end

return OnyxLib
