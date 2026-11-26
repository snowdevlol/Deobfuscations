return (("File generated using [Zartha]") and (function() return(function(Env,Constants,shiftKey,decrypt) -- Vars
local char,byte,sub,ttostring,pcall,unpack,concat,tonumber,setmeta,__metatable,__index,proxy,pnt,EncryptedConstants,pairs,__newindex,next,dot,gsub,stringv,find,tfind,bxor = Env["string"]["char"],Env["string"]["byte"],Env["string"]["sub"],Env["tostring"],Env["pcall"],Env["table"]["unpack"] or Env["unpack"],Env["table"]["concat"],Env["tonumber"],Env["setmetatable"],"__metatable","__index",Env["newproxy"],Env["print"],{(decrypt("\028\063", "2484")),(decrypt("\092\111\095\109\092\090\105\093\001\019\016", "560")),(decrypt("\013\105\083\087\084\034\109\093\084\081\039\101\106\092\091\107\106", "2504")),(decrypt("\083\088\081\081\090", "411")),(decrypt("\089\109\094\083\020\110\090\092\081", "2118")),(decrypt("\114\105\093\080\087\081", "614")),(decrypt("\030\062", "2541")),(decrypt("\114\093\090\105\091\085\105\086", "2815")),(decrypt("\100\112\013\008\126\124\014\013\121\010\015", "2645")),},Env["pairs"],"__newindex",Env["next"],".",Env["string"]["gsub"],"string",Env["string"]["find"],Env["table"]["find"] or function(targetTable, value)
	for i,v in pairs(targetTable) do
		if v == value then
			return i
		end
	end
	
	return nil
end,Env["bit32"] and Env["bit32"]["bxor"] or function(a, b)
		local r, p = 0, 1
		for _ = 1, 8 do
			if a % 2 ~= b % 2 then r = r + p end
			a, b, p = (a - a % 2) / 2, (b - b % 2) / 2, p * 2
		end
		return r
	end

		-- VM function
		return (function()
			local Stack,Temp,Upvalues,Constants,ProtosConstants,vmEnv,pointer,top = {},{},{},{},{},{},1,0

			local Checks,ConstantsDecode = (function() -- Env log detection
	local function ooptest(...)
		local a = true and #{ -- troll
			...
		}
		return a
	end
	local _, err = pcall(function() 
		Env[__newindex](1) 
	end)
	local Tamper = false
	Env[__index] = function() 
		Tamper = true
	end
	if find(err,stringv) then
		pointer = 5^5
	end
	Env[4] = 11
	
	if Tamper then
		pointer = 10^5
	else
		local Checked = nil
		local _,er = pcall(function()
			Checked = (proxy(pnt)) 
		end)
		if Checked then
			pointer = 50^5
		else
			pointer = 1^5
		end
	end
	local counter = ooptest(1, 2, 3)
	
	if counter <2 then
		pointer = 5^5
	end
end)()
,(function() -- Constants decode
				for i, v in pairs(EncryptedConstants) do
					v = gsub(v, dot, function(bb)
						if tfind({11,4,7,6},byte(bb)) then
							return bb 
						end
						return char(byte(bb) +9) 
					end)
					Constants[i] = (function(toSend)
						local len = #toSend
						local lastByte = byte(toSend, len)
						if lastByte == 11 then
							return tonumber(sub(toSend, pointer, len - pointer))
						elseif lastByte == 4 then
							local removedByte = sub(toSend, pointer, len - pointer)
							local decrypted = {}
							local n = 0
							for i = 1, #removedByte do
								n = n + 1
								decrypted[n] = char(byte(removedByte, i) - 0)
							end
							return concat(decrypted)
						elseif lastByte == 7 then
							return byte(toSend, 1) == 116
						elseif lastByte == 6 then
							return nil
						end
						return toSend
					end)(v)
				end
			end)()

			-- VM STARTS HERE
			while true do
				if pointer == 1 then -- 2 [LOADBOOL] 
 Temp[16] = 0
Temp[15] = ttostring ~= __metatable
Stack[Temp[16]] = Temp[7] 
elseif pointer == 2 then -- 7 [SETGLOBAL] 
 Temp[10] = vmEnv
Temp[16] = 9
Temp[7] = Constants[Temp[16]]
Temp[3] = 0
Temp[10][Temp[7]] = Temp[7] 
elseif pointer == 3 then -- 36 [CLOSURE] 
 	local prevStack = Stack
	local prevUpvalues = Upvalues
	local C1

	if not ProtosConstants[1] then
		C1 = {}
		local encoded = {(decrypt("\015\092\096\106\090\100\104", "398")),(decrypt("\123\091\104\111\083\039\091\092\105\106\108", "1005")),(decrypt("\109\095\092\082\088\005\017\019\105\084\093\111\084\093\108\016\104\082\083\019\106\083\087\019\092\104\110\106\084\082\085\095\020\028\031\027\024\024\025\005\028\030\029\019\095\014\125\024\126\126\029\082\094\120\086\116\012\081\011\108\015\107\025\109\009\105\088\115\067\087\094\026\028\090\071\094\099\107\080\116\099\084\102\084\024\027\124", "2475")),(decrypt("\015\090\073\083\087\103", "2993")),}

		for i, v in pairs(encoded) do
			v = gsub(v, dot, function(bb)
				if tfind({11,4,7,6},byte(bb)) then
					return bb
				end
				return char(byte(bb) +9)
			end)
			local len = #v
			local lastByte = byte(v, len)
			if lastByte == 11 then
				C1[i] = tonumber(sub(v, 1, #v-1))
			elseif lastByte == 7 then
				C1[i] = byte(v, 1) == 116
			elseif lastByte == 6 then
				C1[i] = nil
			else
				C1[i] = v
			end
		end
		ProtosConstants[1] = C1
	else
		C1 = ProtosConstants[1]
	end
	
	Stack[0] = function(...) -- PROTOTYPE 1
		local Varargs, Stack, Temp, Upvalues, pointer, top, Map = {}, {}, {}, {}, 1, 0, {}
		local Args = {...}
		local Constants = C1

		-- fix upvalues
		if next(Map) then
			setmeta(Upvalues, {
			    [__index] = function(self, Key)
			        local map = Map[Key]
			        if not map then return nil end
			        
			        if map[1] == 0 then -- Type 0: Parent Stack
			            return prevStack[map[2]]
			        else -- Type 1: Parent Upvalue
			            return prevUpvalues[map[2]]
			        end
			    end,
			    [__newindex] = function(self, Key, Value)
			        local map = Map[Key]
			        if not map then return end
			        
			        if map[1] == 0 then
			            prevStack[map[2]] = Value
			        else
			            prevUpvalues[map[2]] = Value
			        end
			    end,
			    [__metatable] = {}
			})
		end
		-- Args
		local argCount = #Args
		for i = 1, argCount do
			Stack[i - 1] = Args[i]
			Varargs[i] = Args[i]
		end
		
		while true do
		if pointer == 1 then -- 12 [ADD] 
 	Stack[2] = Stack[0] + Stack[1] 
elseif pointer == 2 then -- 30 [RETURN] 
 	return Stack[2] 
elseif pointer == 3 then -- 30 [RETURN] 
 	return 
end
		pointer = pointer+1
		end
	end
 
elseif pointer == 4 then -- 5 [GETGLOBAL] 
 Temp[6] = 1
Temp[4] = 4
Temp[10] = Constants[Temp[4]]
Stack[Temp[6]] = vmEnv[Temp[10]] or Env[Temp[10]] 
elseif pointer == 5 then -- 1 [LOADK] 
 Temp[15] = 2
Temp[3] = Constants
Temp[5] = 3
Stack[Temp[15]] = Temp[3][Temp[5]] 
elseif pointer == 6 then -- 0 [MOVE] 
 Temp[2] = 3
Temp[1] = 0
Stack[Temp[2]] = Stack[Temp[1]] 
elseif pointer == 7 then -- 1 [LOADK] 
 Temp[7] = 4
Temp[2] = Constants
Temp[9] = 1
Stack[Temp[7]] = Temp[2][Temp[9]] 
elseif pointer == 8 then -- 1 [LOADK] 
 Temp[12] = 5
Temp[2] = Constants
Temp[5] = 7
Stack[Temp[12]] = Temp[2][Temp[5]]
	Temp[2] = {Stack[3](Stack[4], Stack[5])}
	Temp[3] = #Temp[2]
	if Temp[3] == 0 then
		Stack[3] = nil
		top = 3
	else
		top = 3 + Temp[3] - 1
		for i = 1, Temp[3] do
			Stack[3 + i - 1] = Temp[2][i]
		end
	end
	
	pointer = pointer + 1 
elseif pointer == 10 then -- 28 [CALL] 
 	Temp[1] = {}
	for i = 1 + 1, top do
		Temp[1][i - 1] = Stack[i]
	end
	Temp[2] = {Stack[1](unpack(Temp[1], 1, top - 1))}
		for i = 1, 0 do
		Stack[1 + i - 1] = Temp[2][i]
	end
	
	 
elseif pointer == 11 then -- 30 [RETURN] 
 	return 
end
				pointer = pointer + 1
			end
		end)()

 end)((_ENV or getfenv()),{},0,function(str, key) -- Decrypt vars
	local result = {}
	local keyLen = #key
	local sbyte = string.byte
	local schar = string.char
	local bxor = bit32 and bit32.bxor or function(a, b)
		local r, p = 0, 1
		for _ = 1, 8 do
			if a % 2 ~= b % 2 then r = r + p end
			a, b, p = (a - a % 2) / 2, (b - b % 2) / 2, p * 2
		end
		return r
	end
	for i = 1, #str do
		result[i] = schar(bxor(sbyte(str, i), sbyte(key, (i - 1) % keyLen + 1)))
	end
	return table.concat(result)
end
) end)())