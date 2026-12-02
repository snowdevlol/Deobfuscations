local Services = require(script.Parent.services)

local Module = {}

Module.Functions = {}
Module.Loops = {}
Module.FunctionDisplayNames = {}
Module.ActiveFunction = nil
Module.TweenManager = nil
Module._TravelToggle = nil
Module._ServerInfo = nil
Module._FindPrehistoricIsland = nil
Module._FindLeviathan = nil
Module._BlueMoonState = nil
Module._AutoTrialDracoToggle = nil
Module._AutoRaidToggle = nil
Module._ActiveIslands = nil

local app = nil

function Module.bind(instance)
	app = instance
	return Module
end

function Module.register(key, start, stop)
	Module.Functions[key] = { Start = start, Stop = stop, Running = false }
	return Module.Functions[key]
end

function Module.registerLoop(key, start, stop)
	Module.Loops[key] = { Start = start, Stop = stop, Running = false }
	return Module.Loops[key]
end

function Module.IsMultiFunction(key)
	local entry = Module.Functions[key]
	return entry ~= nil and entry.Multi == true
end

function Module.GetEnabledFunctionNames()
	local names = {}
	if not app then
		return names
	end
	for key, value in pairs(app.state.values) do
		if value == true then
			local display = Module.FunctionDisplayNames[key]
			table.insert(names, display or key)
		end
	end
	table.sort(names)
	return names
end

function Module.IsRunning(key)
	local entry = Module.Functions[key] or Module.Loops[key]
	if entry then
		return entry.Running == true
	end
	if app then
		return app.state:enabled(key)
	end
	return false
end

function Module.Set(key, value)
	if app then
		app.state:set(key, value)
	end
	local entry = Module.Functions[key] or Module.Loops[key]
	if entry then
		if value and entry.Start then
			pcall(entry.Start)
			entry.Running = true
		elseif not value and entry.Stop then
			pcall(entry.Stop)
			entry.Running = false
		end
	end
	return value
end

function Module.Get(key)
	if app then
		return app.state:get(key)
	end
	return nil
end

function Module.Toggle(key)
	return Module.Set(key, not Module.Get(key))
end

function Module.PlayerStatus()
	if not app then
		return "not loaded"
	end
	return string.format(
		"level %d | beli %d | health %d",
		Services.level(),
		Services.beli(),
		math.floor((Services.humanoid() and Services.humanoid().Health) or 0)
	)
end

function Module.ServerInfo()
	local players = Services.Players:GetPlayers()
	local count = 0
	for _ = 1, #players do
		count = count + 1
	end
	local ping = 0
	pcall(function()
		ping = math.floor(game:GetService("Stats").Network.ServerStatsItem["Data Ping"]:GetValue())
	end)
	return string.format("job %s | players %d | ping %d", tostring(game.JobId), count, ping)
end

function Module.EnabledCount()
	return #Module.GetEnabledFunctionNames()
end

return Module
