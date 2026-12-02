local Builtin = require(script.Parent.library)

local OnyxLib = {}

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

function OnyxLib.wrap(window, source)
	local wrapper = {
		raw = window,
		source = source,
		tabs = {},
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
		Credits = options.credits or {
			{ Name = "MooNard Dev", Role = "Deobfuscation" },
			{ Name = "Arena Team", Role = "Rebuild" },
		},
	}
	local library = options.library
	local failure = nil
	if not library and options.useExternal ~= false and identity.UseExternalLibrary then
		library, failure = OnyxLib.loadFromUrl(options.url or identity.LibraryUrl)
	end
	if library then
		local ok, window = pcall(library.CreateWindow, library, request)
		if ok and window and type(window.AddTab) == "function" then
			return OnyxLib.wrap(window, "phantom-onyx")
		end
		failure = failure or tostring(window)
	end
	local builtin = Builtin.new(title, version)
	local wrapper = {
		raw = builtin,
		source = "builtin",
		failure = failure,
	}
	function wrapper:addTab(name)
		return builtin:addTab(name)
	end
	function wrapper:notify()
		return false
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
