-- PARTIAL EXPERIMENTAL RECOVERY: not equivalent or runnable as the original.
-- Contains an explicit devirtualization error; do not execute untrusted output.
-- deobfuscated by kfc
-- Detected obfuscation: Luraph v14.7
-- Local names are inferred from use (the original names are not in the bytecode)
return function()
	if getgenv().OnionVirtualEggUI then
		local onionVirtualEggUI = getgenv().OnionVirtualEggUI
		onionVirtualEggUI:Destroy()
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local v = game
		local n = 9205 + 22 + string.byte("`\248eSC", 2, nil) - 285
		v:GetService("CoreGui")
		game:GetService("Players")
		local net = ReplicatedStorage:WaitForChild("Modules", 5):WaitForChild("Net", 5)

		if net then
			net:FindFirstChild("RE/EasterServiceRE")
		end
	else
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		game:GetService("CoreGui")
		game:GetService("Players")
		local net = ReplicatedStorage:WaitForChild("Modules", 5):WaitForChild("Net", 5)

		if net then
			net:FindFirstChild("RE/EasterServiceRE")
		end
	end

	getgenv().AutoVirtualEgg = false

	local function fn(arg, arg2, arg3)
		local instance = Instance.new(arg)
		local v, v2, v3 = pairs(arg2 or {})
		local lshift = bit32.lshift
		local n = -3263143625 + lshift(string.packsize("  <i1== <h ==") - 249, 22) + -24883
		local v4 = ipairs
		local v5 = arg3

		if v5 then
			local v6, v7, v8 = v4(v5)
		else
			local v6, v7, v8 = v4({})
		end

		return instance
	end

	local function fn2(arg, arg2, arg3)
		local instance = Instance.new(arg)
		local v, v2, v3 = pairs(arg2 or {})
		local lshift = bit32.lshift
		local n = -3263143625 + lshift(string.packsize("  <i1== <h ==") - 249, 22) + -24883
		local v4 = ipairs
		local v5 = arg3

		if v5 then
			local v6, v7, v8 = v4(v5)
		else
			local v6, v7, v8 = v4({})
		end

		return instance
	end

	error("devirt: symbolic table key on a concrete table: <Reg {'n': 32}> (at 0:120)")
end
