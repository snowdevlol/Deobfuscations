do
	local d = debug.info
	local il = islclosure or function(f) return d(f, "s") ~= "[C]" end

	local function spam()
		if setclipboard then pcall(setclipboard, "larp > skid") end
		while task.wait() do
			for _ = 1, 100 do
				print("larp > skid")
				warn("larp > skid")
				if rconsoleprint then rconsoleprint("larp > skid\n") end
			end
		end
	end

	-- 1. Anti-Env Logger & Constant Dumper
	for name, f in {
		info = d, rawequal = rawequal,
		getfenv = getfenv, setfenv = setfenv,
		char = string.char, byte = string.byte,
		sub = string.sub, concat = table.concat
	} do
		local s, n, l = d(f, "snl")
		if s ~= "[C]" or l ~= -1 or n ~= name or il(f) then
			spam()
		end
	end

	-- 2. Anti-HttpSpy & Executor Env Hook
	for _, f in {loadstring, request or http_request, getgenv, getrenv} do
		if f and (d(f, "s") ~= "[C]" or d(f, "l") ~= -1 or il(f)) then
			spam()
		end
	end

	-- 3. Detect Proxy Environment Tables (Used by Env Loggers to log variables)
	local mt = getmetatable(getfenv())
	if type(mt) == "table" and (type(rawget(mt, "__index")) == "function" or type(rawget(mt, "__newindex")) == "function") then
		spam()
	end

	-- 4. Block Common Spy Globals
	local g = getgenv and getgenv() or _G
	if g.HttpSpy or g.SimpleSpyExecuted or g.Ohoka or g.Hydroxide then
		spam()
	end
end

-- Your main script below:
print("Clean execution!")
