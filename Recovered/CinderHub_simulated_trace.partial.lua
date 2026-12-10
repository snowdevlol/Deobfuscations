-- PARTIAL SIMULATED TRACE — NOT RECOVERED SOURCE AND NOT VERIFIED EXECUTABLE.
-- For this observation only, the VM constant GameId was replaced with PlaceId,
-- and PlaceId was set to 10090256806 to exercise a supported synthetic path.
-- The environment is simulated, has no network, and cannot recover callbacks.
-- This trace is a record of one path, not the script's full control flow.
-- Arena Env: Luau VM; Roblox values and proxy returns are simulated. Trace is partial.
-- Arena Env: the executor surface answers as "Delta" "1.0.0"; this is a simulated profile for observing the file, not the client that name belongs to
local v1 = game:GetService("HttpService") --[[ simulated return ]]
local v2 = game:GetService("Players") --[[ simulated return ]]
local v3 = v2.LocalPlayer:GetAttribute("CinderSkipAutoUnlockOnce") --[[ simulated return ]]
local v4 = v2.LocalPlayer:WaitForChild("PlayerGui") --[[ simulated return ]]
-- Arena Env: simulated PlayerGui lookup; not a real Roblox child or wait
local v5 = v2.LocalPlayer.PlayerGui:FindFirstChild("CinderSpinCleanup") --[[ simulated return ]]
local v6 = v5:IsA("BindableEvent") --[[ simulated return ]]
local v7 = v5:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v8 = v2.LocalPlayer.PlayerGui:FindFirstChild("CinderShippingCleanup") --[[ simulated return ]]
local v9 = v8:IsA("BindableEvent") --[[ simulated return ]]
local v10 = v8:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v11 = v2.LocalPlayer.PlayerGui:FindFirstChild("CinderSoccerCleanup") --[[ simulated return ]]
local v12 = v11:IsA("BindableEvent") --[[ simulated return ]]
local v13 = v11:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v14 = v2.LocalPlayer.PlayerGui:FindFirstChild("CinderRSECleanup") --[[ simulated return ]]
local v15 = v2.LocalPlayer.PlayerGui:FindFirstChild("CinderBoxingCleanup") --[[ simulated return ]]
local v16 = v15:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v17 = v15:Destroy() --[[ simulated return ]]
local v18 = v14:IsA("BindableEvent") --[[ simulated return ]]
local v19 = v14:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v20 = v2.LocalPlayer.PlayerGui:FindFirstChild("OllieFarmCleanup") --[[ simulated return ]]
local v21 = v20:IsA("BindableEvent") --[[ simulated return ]]
local v22 = v20:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v23 = v2.LocalPlayer:FindFirstChild("CinderEntrenchedCleanup") --[[ simulated return ]]
local v24 = v23:IsA("BindableEvent") --[[ simulated return ]]
local v25 = v23:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v26 = v2.LocalPlayer:FindFirstChild("CinderColdWarCleanup") --[[ simulated return ]]
local v27 = v26:IsA("BindableEvent") --[[ simulated return ]]
local v28 = v26:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v29 = v2.LocalPlayer.PlayerGui:FindFirstChild("CinderKeyCleanup") --[[ simulated return ]]
local v30 = v29:IsA("BindableEvent") --[[ simulated return ]]
local v31 = v29:Fire() --[[ simulated return ]]
-- Arena Env: simulated task.wait returns zero immediately
local v32 = Instance.new("BindableEvent") --[[ simulated instance ]]
v32.Name = "CinderKeyCleanup"
v32.Parent = v2.LocalPlayer.PlayerGui
local v33 = v32.Event:Connect(function(...) --[[ function body not captured ]]
end) --[[ simulated return ]]
local v34 = game:HttpGet("https://sirius.menu/gen2") --[[ simulated response; not fetched ]]
local v35 = loadstring(v34) --[[ remote source not fetched ]]
local v36 = v35() --[[ simulated loaded result ]]
local v37 = game:GetService("UserInputService") --[[ simulated return ]]
local v38 = v36:CreateWindow((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["subtitle"] = "Key access"
	__arena_graph[1]["name"] = "TTK Testing | Cinder HUB"
	__arena_graph[1]["sidebarLayout"] = false
	__arena_graph[1]["theme"] = "cobalt"
	__arena_graph[1]["showName"] = "Cinder HUB"
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v39 = game:GetService("UserInputService") --[[ simulated return ]]
local v40 = v38:CreateTab((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Access"
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v41 = v38:CreateTab((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Discord"
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v42 = v41:CreateText((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Join the Cinder community"
	__arena_graph[1]["text"] = "Updates, support and announcements\nhttps://discord.com/invite/Cn5GwjJd7s"
	return __arena_graph[1]
end)()) --[[ simulated return ]]
v42.body.RichText = false
local v43 = v41:CreateButton((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["callback"] = function(...) --[[ function body not captured ]]
	end
	__arena_graph[1]["description"] = "Open the copied invite in Discord or your browser."
	__arena_graph[1]["name"] = "Copy Discord invite"
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v44 = v40:CreateInput((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["value"] = ""
	__arena_graph[1]["placeholder"] = "CINDER-..."
	__arena_graph[1]["name"] = "Access key"
	__arena_graph[1]["forgetState"] = true
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v45 = v40:CreateText((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Status"
	__arena_graph[1]["text"] = "Enter your key to unlock the hub."
	return __arena_graph[1]
end)()) --[[ simulated return ]]
v45.body.RichText = false
local v46 = v40:CreateButton((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Unlock hub"
	__arena_graph[1]["callback"] = function(...) --[[ function body not captured ]]
	end
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v47 = v40:CreateButton((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Get key"
	__arena_graph[1]["callback"] = function(...) --[[ function body not captured ]]
	end
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v48 = v40:CreateButton((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Clear saved key"
	__arena_graph[1]["callback"] = function(...) --[[ function body not captured ]]
	end
	return __arena_graph[1]
end)()) --[[ simulated return ]]
local v49 = v40:CreateButton((function()
	local __arena_graph = {}
	__arena_graph[1] = {}
	__arena_graph[1]["name"] = "Close"
	__arena_graph[1]["callback"] = function(...) --[[ function body not captured ]]
	end
	return __arena_graph[1]
end)()) --[[ simulated return ]]
