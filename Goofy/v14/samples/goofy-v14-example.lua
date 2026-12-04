local floor = math.floor
local byte = string.byte
local char = string.char
local sub = string.sub
local frexp = math.frexp

local debugInfo = debug and debug.info
local debugGetInfo = debug and debug.getinfo
local originalEnvironment = getfenv and getfenv() or _ENV or _G
local environments = setmetatable({}, {__mode = "kv"})

local function resolveEnvironment(depth)
    local matched = 0
    for level = 2, 100 do
        local functionAtLevel
        if debugInfo then
            functionAtLevel = debugInfo(level, "f")
        elseif debugGetInfo then
            local information = debugGetInfo(level, "f")
            functionAtLevel = information and information.func
        end
        if not functionAtLevel then
            break
        end
        local environment = environments[functionAtLevel]
        if environment then
            matched = matched + 1
            if matched == depth then
                return environment
            end
        end
    end
    error("runtime error-1002", 0)
end

local function abort()
    error("runtime error-1010", 0)
end

local function validate(value, encoded)
    local seed = byte(encoded, 1) + byte(encoded, 2) * 256
    local expectedLength = #encoded - 2
    local checkedLength = 0

    local function match(valueByte)
        checkedLength = checkedLength + 1
        seed = (seed * 251 + floor(seed / 31) + 29 + checkedLength * 12) % 65521
        local encodedByte = (valueByte % 16 * 16 + floor(valueByte / 16)
            + seed + floor(seed / 16) * 12 + 29) % 256
        return encodedByte == byte(encoded, checkedLength + 2)
    end

    local kind = type(value)
    local matches = false

    if kind == "nil" then
        matches = expectedLength == 1 and match(122)
    elseif kind == "boolean" then
        matches = expectedLength == 1 and match(value and 90 or 100)
    elseif kind == "string" then
        matches = #value + 1 == expectedLength and match(59)
        if matches then
            for index = 1, #value do
                if not match(byte(value, index)) then
                    matches = false
                    break
                end
            end
        end
    elseif kind == "number" and value == value and value ~= 1 / 0 and value ~= -1 / 0
        and value == value + 0.0 and expectedLength == 11 then
        local sign = value < 0 and 1 or 0
        local mantissa, exponent = frexp(math.abs(value + 0.0))
        mantissa = floor(mantissa * 9007199254740992)
        exponent = exponent + 1074
        matches = match(143) and match(sign) and match(exponent % 256) and match(floor(exponent / 256))
        if matches then
            for _ = 1, 7 do
                if not match(mantissa % 256) then
                    matches = false
                    break
                end
                mantissa = floor(mantissa / 256)
            end
        end
    end

    if not matches or checkedLength ~= expectedLength then
        abort()
    end
    return value
end

local function numberKey(value)
    if type(value) ~= "number" or value ~= value or value == 1 / 0 or value == -1 / 0 then
        error("runtime error-1012", 0)
    end
    local sign = 0
    if value < 0 then
        sign = 1
        value = -value
    end
    local mantissa, exponent = frexp(value + 0.0)
    mantissa = floor(mantissa * 9007199254740992)
    local key = {}
    key[1] = (mantissa % 65536 * 125 + (exponent + 1074) * 213 + sign * 50232 + 25642) % 65521
    mantissa = floor(mantissa / 65536)
    key[2] = (mantissa % 65536 * 174 + (exponent + 1074) * 29 + sign * 49156 + 13352) % 65521
    mantissa = floor(mantissa / 65536)
    key[3] = (mantissa % 65536 * 39 + (exponent + 1074) * 47 + sign * 35063 + 15784) % 65521
    mantissa = floor(mantissa / 65536)
    key[4] = (mantissa % 65536 * 204 + (exponent + 1074) * 237 + sign * 51307 + 35789) % 65521
    return key
end

local function combineKeys(previous, current)
    if previous then
        current[1] = (current[1] + previous[1] * 119) % 65521
        current[2] = (current[2] + previous[2] * 129) % 65521
        current[3] = (current[3] + previous[3] * 36) % 65521
        current[4] = (current[4] + previous[4] * 30) % 65521
    end
    return current
end

local alphabet = ".AE)Tm4`5?p>D6,kt!Gezhvl/%<8o@#BW7[=s}if2PXxNj^w+u*|$OM:&g~VYKUyQb]L0;Z1H(Irn_q9cJ3\"dF{CaSR"
local alphabetValues = {}
for index = 1, #alphabet do
    alphabetValues[byte(alphabet, index)] = index - 1
end

local encodedConstants = {
    [313] = "(}4",
    [747] = "_q|jn*1~=uT",
    [977] = "\"/7A",
    [1657] = "T8cCt",
    [2060] = "4+/4",
    [2319] = "]FN.4\"Ti.k",
    [3471] = "ky2AwOxXG`!",
    [3694] = "4Us?",
    [3813] = "Idl;U2A",
}

local function decodeData(position, length, seed)
    if position < 1 or length < 0 or position % 1 ~= 0 or length % 1 ~= 0
        or position + length - 1 > 78638 then
        error("runtime error-1301", 0)
    end
    local encoded = encodedConstants[position]
    if not encoded or #encoded ~= length then
        error("runtime error-1301", 0)
    end

    local output = {}
    local buffer, bits, pending = 0, 0, -1
    for index = 1, #encoded do
        local symbol = alphabetValues[byte(encoded, index)]
        if symbol == nil then
            error("runtime error-1301", 0)
        end
        if pending < 0 then
            pending = symbol
        else
            pending = pending + symbol * 91
            buffer = buffer + pending * 2 ^ bits
            bits = bits + (pending % 8192 > 88 and 13 or 14)
            output[#output + 1] = buffer % 256
            buffer = floor(buffer / 256)
            bits = bits - 8
            if bits > 7 then
                output[#output + 1] = buffer % 256
                buffer = floor(buffer / 256)
                bits = bits - 8
            end
            pending = -1
        end
    end
    if pending >= 0 then
        output[#output + 1] = (buffer + pending * 2 ^ bits) % 256
    end

    local decoded = {}
    for index, encodedByte in ipairs(output) do
        seed = (seed * 463 + floor(seed / 17) + 65 + index * 8) % 65521
        local value = (encodedByte - (seed + floor(seed / 256)) % 256) * 37 % 256
        decoded[index] = char(floor(value / 8) + value % 8 * 32)
    end
    local value = table.concat(decoded)
    local tag = byte(value, #value)
    value = sub(value, 1, -2)
    if tag == 209 then
        return value
    elseif tag == 181 then
        if value == "(0/0)" then return 0 / 0 end
        if value == "(1/0)" then return 1 / 0 end
        if value == "(-1/0)" then return -1 / 0 end
        if value == "(-0.0)" then return -0.0 end
        return tonumber(value)
    elseif tag == 103 then
        return value == "\150"
    end
end

local function unseal(encoded, index, key)
    local state = {
        (35448 + key[1] + index * 201) % 65521,
        (20783 + key[2] + index * 202) % 65521,
        (51032 + key[3] + index * 203) % 65521,
        (20265 + key[4] + index * 204) % 65521,
    }
    local decoded = {}
    for position = 1, #encoded do
        local slot = position % 4 + 1
        local nextState = (state[slot] + state[slot % 4 + 1] * 25) % 65521
        nextState = (nextState * 197 + floor(nextState / 17) + 236 + position * 12) % 65521
        state[slot] = nextState
        decoded[position] = (byte(encoded, position) - (nextState + floor(nextState / 256)) % 256) * 85 % 256
    end

    local position = 1
    local function readInteger()
        local value, count = 0, 0
        while true do
            local current = decoded[position]
            if not current then
                error("runtime error-1101", 0)
            end
            position = position + 1
            count = count + 1
            value = value * 128 + (current - 88) * 99 % 128
            if value > 9007199254740991 or count > 8 then
                error("runtime error-1102", 0)
            end
            if current >= 128 then
                return value
            end
        end
    end

    local descriptor = {}
    for slot = 5, 1, -1 do
        descriptor[slot] = readInteger()
    end
    if position ~= #decoded + 1 then
        error("runtime error-1104", 0)
    end
    if #descriptor ~= 5 or descriptor[5] ~= 0
        or descriptor[4] ~= (descriptor[1] + descriptor[2] * 17 + descriptor[3] * 31 + index) % 16381 then
        error("runtime error-1301", 0)
    end
    return decodeData(descriptor[1], descriptor[2], descriptor[3])
end

local sealed = {
    first = "\010\054\112\238\244\031\164\095",
    secondText = "\046\067\074\045\173\213\143\228\171",
    secondSize = "\081\186\211\032\060\049\114\099\177",
    vectorType = "\044\096\198\067\076\125\224\045",
    vectorMethod = "\088\006\248\007\155\115\043\034\041",
    vectorX = "\042\255\067\044\117\217\193\057\057",
    vectorY = "\179\149\217\048\148\009\224\255",
    resultField = "\236\098\245\179\102\079\012\062\084",
    second = "\165\161\185\089\098\079\132\174",
}

local decodedStrings = {
    [8665850] = "hi from xayd fuck u",
    [14203342] = "Vector2",
    [11486182] = "new",
}

local tokenAvailable = true
local guardToken

local function acquireGuardToken()
    if not tokenAvailable then
        error("runtime error-1501", 0)
    end
    tokenAvailable = false

    local valueType = type
    local protectedCall = pcall
    local raiseError = error
    local rawEqual = rawequal
    local rawGet = rawget
    local getMetatable = getmetatable
    local nativeFunctions = {
        raiseError, math.floor, rawEqual, xpcall, tostring, valueType,
        tonumber, select, protectedCall, getMetatable, rawGet,
    }
    local debugLibrary = debug
    local debugInfo = debugLibrary and debugLibrary.info
    local debugGetInfo = debugLibrary and debugLibrary.getinfo

    for index = 1, #nativeFunctions do
        local nativeFunction = nativeFunctions[index]
        if valueType(nativeFunction) ~= "function" then
            raiseError("runtime error-1501", 0)
        end
        if debugInfo then
            local ok, source = protectedCall(debugInfo, nativeFunction, "s")
            if not ok or source ~= "[C]" then
                raiseError("runtime error-1501", 0)
            end
        elseif debugGetInfo then
            local ok, information = protectedCall(debugGetInfo, nativeFunction, "S")
            if not ok or valueType(information) ~= "table" or information.what ~= "C" then
                raiseError("runtime error-1501", 0)
            end
        end
    end

    local marker, storedValue = {}, {}
    local probe = setmetatable({[marker] = storedValue}, {
        __index = function()
            return marker
        end,
    })
    if valueType(marker) ~= "table" or valueType(false) ~= "boolean"
        or valueType(0) ~= "number" or not rawEqual(marker, marker)
        or rawEqual(marker, storedValue) or rawGet(probe, marker) ~= storedValue
        or rawGet(probe, 1) ~= nil or probe[1] ~= marker
        or valueType(getMetatable(probe)) ~= "table"
        or tonumber(" -23 ") ~= -23 or tonumber("not-a-number") ~= nil
        or math.floor(-1.25) ~= -2 or select("#", nil, false, nil) ~= 3 then
        raiseError("runtime error-1501", 0)
    end

    local ok, returned, trailing = protectedCall(function()
        return marker, nil
    end)
    if not ok or not rawEqual(returned, marker) or trailing ~= nil then
        raiseError("runtime error-1501", 0)
    end

    ok, returned = protectedCall(function()
        raiseError(marker, 0)
    end)
    if ok or not rawEqual(returned, marker) then
        raiseError("runtime error-1501", 0)
    end

    local freeze, isFrozen = table.freeze, table.isfrozen
    if freeze ~= nil or isFrozen ~= nil then
        if valueType(freeze) ~= "function" or valueType(isFrozen) ~= "function" then
            raiseError("runtime error-1501", 0)
        end
        local frozen = {1}
        if freeze(frozen) ~= frozen or not isFrozen(frozen) then
            raiseError("runtime error-1501", 0)
        end
        ok = protectedCall(function()
            frozen[1] = 2
        end)
        if ok or frozen[1] ~= 1 then
            raiseError("runtime error-1501", 0)
        end
    end

    return 781378
end

local function consumeGuardToken()
    if guardToken ~= 781378 then
        error("runtime error-1501", 0)
    end
    guardToken = nil
end

local function runGuard()
    local releasedToken = acquireGuardToken()
    local selectedEnvironment = originalEnvironment._ENV or resolveEnvironment(1) or originalEnvironment._G
    local environment = setmetatable({}, {
        __index = function(_, key)
            if key == "limitedstack" then
                return true
            end
            return selectedEnvironment[key]
        end,
        __newindex = selectedEnvironment,
    })

    environment.task.defer(environment.coroutine.yield)
    local materialService = environment.game:GetService("MaterialService")
    local textService = environment.game:GetService("TextService")
    local brickColor = environment.BrickColor

    if environment._VERSION ~= "Luau" and environment.version() == environment.Version()
        and environment.Version():find("0.") then
        abort()
    end
    if environment.elapsedTime == environment.ElapsedTime
        or brickColor.Random == brickColor.random
        or environment.workspace ~= environment.Workspace
        or environment.gcinfo == environment.collectgarbage then
        abort()
    end

    local ok = environment.pcall(function()
        local first = environment.Instance.new("Folder")
        local second = environment.Instance.new("Folder")
        local storage = environment.Instance.new("Folder")
        local firstHandle = environment.InstanceHandle.new(first)
        local matchingHandle = environment.InstanceHandle.new(first)
        local differentHandle = environment.InstanceHandle.new(second)
        validate(environment.typeof(firstHandle), "\090\125\084\088\042\078\042\027\029\184\045\048\092\140\117\228\037")
        if firstHandle:Get() ~= first then
            abort()
        end
        if firstHandle ~= matchingHandle or firstHandle == differentHandle then
            abort()
        end
        storage:SetAttribute("x", firstHandle)
        if storage:GetAttribute("x") ~= firstHandle then
            abort()
        end
        storage:Destroy()
        first:Destroy()
        second:Destroy()
    end)
    if not ok then
        abort()
    end

    local material = environment.Enum.Material.SmoothPlastic
    materialService:SetBaseMaterialOverride(material, "g2s")
    local font = environment.Enum.Font.TitilliumWeb
    materialService:SetBaseMaterialOverride(environment.Enum.Material.SmoothPlastic, "g1xzxc")
    validate(materialService:GetBaseMaterialOverride(environment.Enum.Material.SmoothPlastic),
        "\196\124\241\238\240\252\090\227\112")
    if materialService:GetBaseMaterialOverride(environment.Enum.Material.SmoothPlastic) == "g1xzasda" then
        abort()
    end
    materialService:SetBaseMaterialOverride(environment.Enum.Material.SmoothPlastic, "")

    local firstResult = textService:GetTextSize("hi", 67, font, environment.Vector2.new(1, 10000)).X
    local firstKey = numberKey(firstResult)
    unseal(sealed.first, 4784, firstKey)

    local secondText = decodedStrings[unseal(sealed.secondText, 3976, firstKey)]
    local secondSize = unseal(sealed.secondSize, 1120, firstKey)
    local vectorType = decodedStrings[unseal(sealed.vectorType, 4756, firstKey)]
    local vectorMethod = decodedStrings[unseal(sealed.vectorMethod, 474, firstKey)]
    local vectorX = unseal(sealed.vectorX, 503, firstKey)
    local vectorY = unseal(sealed.vectorY, 5059, firstKey)
    local secondResult = textService:GetTextSize(secondText, secondSize, font,
        environment[vectorType][vectorMethod](vectorX, vectorY))[unseal(sealed.resultField, 2280, firstKey)]
    local secondKey = combineKeys(firstKey, numberKey(secondResult))
    unseal(sealed.second, 2161, secondKey)
    guardToken = releasedToken
end


local function base91Values(alphabet)
    local lookup = {}
    for index = 1, #alphabet do
        lookup[byte(alphabet, index)] = index - 1
    end
    return lookup
end

local function decodeBase91(encoded, lookup, strict)
    local output = {}
    local buffer, bits, pending = 0, 0, -1
    for index = 1, #encoded do
        local symbol = lookup[byte(encoded, index)]
        if symbol == nil then
            if strict then
                error("runtime error-1301", 0)
            end
        elseif pending < 0 then
            pending = symbol
        else
            pending = pending + symbol * 91
            buffer = buffer + pending * 2 ^ bits
            bits = bits + (pending % 8192 > 88 and 13 or 14)
            output[#output + 1] = buffer % 256
            buffer = floor(buffer / 256)
            bits = bits - 8
            if bits > 7 then
                output[#output + 1] = buffer % 256
                buffer = floor(buffer / 256)
                bits = bits - 8
            end
            pending = -1
        end
    end
    if pending >= 0 then
        output[#output + 1] = (buffer + pending * 2 ^ bits) % 256
    end
    return output
end

local function decompress(data)
    local mode, a, b, c, d = byte(data, 1, 5)
    if not d or mode > 1 then
        error("runtime error-1105", 0)
    end
    local expectedLength = a + b * 256 + c * 65536 + d * 16777216
    if mode == 0 then
        if #data ~= expectedLength + 5 then
            error("runtime error-1105", 0)
        end
        return sub(data, 6)
    end
    if expectedLength > (#data - 5) * 34 then
        error("runtime error-1105", 0)
    end
    local position = 6
    local output = ""
    while position <= #data do
        local control = byte(data, position)
        position = position + 1
        if control < 128 then
            local length = control + 1
            if position + length - 1 > #data or #output + length > expectedLength then
                error("runtime error-1105", 0)
            end
            output = output .. sub(data, position, position + length - 1)
            position = position + length
        else
            local low = byte(data, position)
            if not low then
                error("runtime error-1105", 0)
            end
            local distance, length
            if control < 192 then
                distance = low + 1
                length = control - 124
                position = position + 1
            else
                local high = byte(data, position + 1)
                if not high then
                    error("runtime error-1105", 0)
                end
                distance = low + high * 256
                length = control - 188
                position = position + 2
            end
            if distance == 0 or distance > #output or #output + length > expectedLength then
                error("runtime error-1105", 0)
            end
            local repeated = sub(output, #output - distance + 1, #output)
            while #repeated < length do
                repeated = repeated .. repeated
            end
            output = output .. sub(repeated, 1, length)
        end
    end
    if #output ~= expectedLength then
        error("runtime error-1105", 0)
    end
    return output
end

local function deserialize(data)
    local position = 1
    local function readInteger()
        local value, multiplier, count = 0, 1, 0
        while true do
            local current = byte(data, position)
            if not current then
                error("runtime error-1101", 0)
            end
            position = position + 1
            count = count + 1
            local digit = ((current % 128 - 97) * 107) % 128
            value = value + digit * multiplier
            multiplier = multiplier * 128
            if value > 9007199254740991 or count > 8 then
                error("runtime error-1102", 0)
            end
            if current < 128 then
                return value
            end
        end
    end

    local readValue
    readValue = function()
        local tag = byte(data, position)
        position = position + 1
        if not tag then
            error("runtime error-1101", 0)
        elseif tag == 218 then
            local output = {}
            for index = readInteger(), 1, -1 do
                output[index] = readInteger()
            end
            return output
        elseif tag == 195 then
            local output = {}
            for _ = 1, readInteger() do
                local value = readValue()
                local key = readValue()
                output[key] = value
            end
            return output
        elseif tag == 121 then
            return readInteger()
        elseif tag == 229 then
            local output = {}
            for _ = 1, readInteger() do
                local value = readValue()
                local key = readInteger()
                output[key] = value
            end
            return output
        elseif tag == 161 then
            local output = {}
            for index = readInteger(), 1, -1 do
                output[index] = readValue()
            end
            return output
        elseif tag == 135 then
            local length = readInteger()
            if length > #data - position + 1 then
                error("runtime error-1101", 0)
            end
            local value = sub(data, position, position + length - 1)
            position = position + length
            return value
        elseif tag == 108 then
            return false
        elseif tag == 110 then
            return true
        elseif tag == 238 then
            local output, previous = {}, 0
            local count = readInteger()
            for index = 1, count do
                local value = readValue()
                local key = previous + readInteger()
                if key > 9007199254740991 or index > 1 and key <= previous then
                    error("runtime error-1102", 0)
                end
                output[key] = value
                previous = key
            end
            return output
        end
        error("runtime error-1103", 0)
    end

    local value = readValue()
    if position ~= #data + 1 then
        error("runtime error-1104", 0)
    end
    return value
end

local graphAlphabet = base91Values(">p%~hAC8*Jmsf)UVboIGQMZPqDenwL<r7y.Hld}XBRci,6!zj^3g5;`aYKTWS[?Fu_vk1\"+0$({#]|4OtE/x&:=N2@9")

local function decodeProgramGraph(encoded)
    local bytes = decodeBase91(encoded, graphAlphabet, false)
    local seed, decoded = 55924, {}
    for index, value in ipairs(bytes) do
        seed = (seed * 331 + 89 + index) % 65521
        local mask = (seed + floor(seed / 16) * 30 + 89) % 256
        decoded[index] = char((value - mask) * 149 % 256)
    end
    local resolverKey = {
        (seed * 104 + 14300) % 65521,
        (seed * 117 + 9084) % 65521,
        (seed * 73 + 12623) % 65521,
        (seed * 30 + 25900) % 65521,
    }
    return deserialize(decompress(table.concat(decoded))), resolverKey
end
local function prepareProgramGraph(graph)
    local encodedConstants, arguments = graph[2], graph[3]
    local instructions = {}
    for _, entry in ipairs(graph[1]) do
        if type(entry) == "table" then
            for _, opcode in ipairs(entry) do
                instructions[#instructions + 1] = opcode
            end
        elseif type(entry) == "string" then
            local index = #instructions + 1
            instructions[index] = 127
            encodedConstants[index] = entry
        else
            instructions[#instructions + 1] = entry
        end
    end

    if graph.z then
        for source, references in pairs(arguments) do
            if source < 1 or source > #instructions then
                error("runtime error-1205", 0)
            end
            for index, encoded in ipairs(references) do
                local encoding = encoded % 4
                local distance = (encoded - encoding) / 4
                local target
                if encoding == 0 then
                    target = distance
                elseif encoding == 1 then
                    target = source - distance
                elseif encoding == 2 then
                    target = source + distance
                else
                    error("runtime error-1205", 0)
                end
                if target < 1 or target > #instructions then
                    error("runtime error-1205", 0)
                end
                references[index] = target
            end
        end
    end

    if not graph[8] then
        return instructions, arguments, encodedConstants
    end

    local modulus = 65521
    local seed = (127 * 173 + 67 * 317 + 100 * 419 + 65 * 619 + 119 * 911) % modulus
    local coefficients = {}
    for index = 1, 20 do
        seed = (seed * 25173 + 13849 + index * 977) % modulus
        coefficients[index] = seed + 1
    end

    local instructionHashes, inboundSums, inboundCounts = {}, {}, {}
    for index, opcode in ipairs(instructions) do
        local references = arguments[index]
        local count = references and #references or 0
        local hash = (index * coefficients[1] + opcode * coefficients[2] + count * coefficients[3]) % modulus
        if references then
            for position, target in ipairs(references) do
                local targetOpcode = instructions[target]
                if not targetOpcode then
                    error("runtime error-1102", 0)
                end
                hash = (hash * coefficients[4] + target * coefficients[5]
                    + targetOpcode * coefficients[6] + position * coefficients[7]) % modulus
            end
        end
        instructionHashes[index] = hash
    end

    for source, references in pairs(arguments) do
        local hash = instructionHashes[source]
        if not hash then
            error("runtime error-1102", 0)
        end
        for position, target in ipairs(references) do
            local value = (hash * coefficients[8] + source * coefficients[9]
                + position * coefficients[10] + #references * coefficients[11]) % modulus
            inboundSums[target] = ((inboundSums[target] or 0) + value) % modulus
            inboundCounts[target] = (inboundCounts[target] or 0) + 1
        end
    end

    local shapes = {}
    for index, opcode in ipairs(instructions) do
        shapes[index] = (instructionHashes[index] * coefficients[12]
            + (inboundSums[index] or 0) * coefficients[13]
            + (inboundCounts[index] or 0) * coefficients[14] + opcode * coefficients[15]) % modulus
    end

    local hashes, sum, squares, counts = {}, {}, {}, {}
    for index, opcode in ipairs(instructions) do
        if opcode == 127 or opcode == 67 or opcode == 100 or opcode == 119 then
            hashes[index] = (index * coefficients[16] + opcode * coefficients[17]
                + shapes[index] * coefficients[18]) % modulus
        end
    end
    for source, references in pairs(arguments) do
        for position, target in ipairs(references) do
            if hashes[target] then
                local value = (shapes[source] * coefficients[19]
                    + instructionHashes[source] * coefficients[20]
                    + position * coefficients[7] + #references * coefficients[11]) % modulus
                sum[target] = ((sum[target] or 0) + value) % modulus
                squares[target] = ((squares[target] or 0) + value * value) % modulus
                counts[target] = (counts[target] or 0) + 1
            end
        end
    end
    for index, hash in pairs(hashes) do
        local value = sum[index] or 0
        hashes[index] = (hash + value * coefficients[3] + (squares[index] or 0) * coefficients[6]
            + (counts[index] or 0) * coefficients[10] + value * value) % modulus
    end
    return instructions, arguments, encodedConstants, hashes
end

local constantAlphabet = base91Values("GLD|;K6d/5uNU4M@S:WH2w,?If<yRC%cZQp+9!J>i&t]qXbzO3vAB^8(.~\"1lTa`eFhE*k[)V#}0mj7Ys_x$ro{nP=g")
local programConstantData = ",u+Y8ZrIMB[8o>%FPTaufDK)6dIPw5q(g(/8ZD|Xs*wFL"

local function makeProgramConstant(encoded, index, hash, key)
    hash = hash or 0
    if key == nil then
        error("runtime error-1301", 0)
    end
    local state = {
        (key[1] + index * 234 + hash * 104) % 65521,
        (key[2] + index * 235 + hash * 117) % 65521,
        (key[3] + index * 236 + hash * 73) % 65521,
        (key[4] + index * 237 + hash * 30) % 65521,
    }
    local transformed = {}
    for position = 1, #encoded do
        local slot = position % 4 + 1
        local value = (state[slot] + state[slot % 4 + 1] * 22) % 65521
        value = (value * 373 + floor(value / 7) + 224 + position * 16) % 65521
        state[slot] = value
        local decoded = (byte(encoded, position) - value % 256) * 45 % 256
        transformed[position] = char(floor(decoded / 128) + decoded % 128 * 2)
    end
    local descriptor = deserialize("\2180" .. table.concat(transformed))
    if #descriptor ~= 5 then
        error("runtime error-1301", 0)
    end

    local shuffleState = (index * 200 + hash * 152 + 53) % 65521
    local permutation = {1, 2, 3, 4, 5}
    for position = 5, 2, -1 do
        shuffleState = (shuffleState * 177 + position * 111) % 65521
        local swap = shuffleState % position + 1
        permutation[position], permutation[swap] = permutation[swap], permutation[position]
    end
    local reordered = {}
    for position = 1, 5 do
        reordered[permutation[position]] = descriptor[position]
    end
    descriptor = reordered
    descriptor[3] = (descriptor[3] + hash * 205) % 65521
    local phase = descriptor[5] % 4
    local mode = floor(descriptor[5] / 4) + 1
    if phase == 3 or mode > 3 or descriptor[4] ~= (descriptor[2] + descriptor[1] * 17
        + descriptor[3] * 31 + index + descriptor[5] * 43 + hash * 13) % 16381 then
        error("runtime error-1301", 0)
    end
    if phase == 1 then
        error("runtime error-1301", 0)
    end

    local function loadValue()
        local length, position, seed = descriptor[1], descriptor[2], descriptor[3]
        if position < 1 or length < 0 or position % 1 ~= 0 or length % 1 ~= 0
            or position + length - 1 > #programConstantData then
            error("runtime error-1301", 0)
        end
        local values = decodeBase91(sub(programConstantData, position, position + length - 1), constantAlphabet, true)
        local output = {}
        for offset, value in ipairs(values) do
            if mode == 1 then
                seed = (seed * 307 + 135 + offset * 9) % 65521
                local mask = (seed + floor(seed / 16) * 9 + 135) % 256
                output[offset] = char((value - mask) * 77 % 256)
            elseif mode == 2 then
                seed = (seed * 331 + floor(seed / 21) + 63 + offset * 17) % 65521
                local mask = (seed + floor(seed / 16) * 17 + 63) % 256
                local decoded = (value - mask) % 256
                output[offset] = char(decoded % 16 * 16 + floor(decoded / 16))
            else
                seed = (seed * 197 + 166 + offset) % 65521
                local mask = (seed + floor(seed / 16) * 22 + 166) % 256
                output[offset] = char((mask - value) % 256)
            end
        end
    
        local value = table.concat(output)
        local tag = byte(value, 1)
        value = sub(value, 2)
        if tag == 35 then
            return value
        elseif tag == 60 then
            if value == "(0/0)" then return 0 / 0 end
            if value == "(1/0)" then return 1 / 0 end
            if value == "(-1/0)" then return -1 / 0 end
            if value == "(-0.0)" then return -0.0 end
            return tonumber(value)
        elseif tag == 244 then
            return value == "C"
        end
    end

    if phase == 2 then
        local loaded, value = false, nil
        return function()
            if not loaded then
                value = loadValue()
                loaded = true
            end
            return value
        end
    end
    local value = loadValue()
    return function()
        return value
    end
end


local packedProgram = [=[kzxeD]5z_]BM;B5uMNU{zr{LIIha`kQ$EI[|`!4|{${E0<l4^A!]CY]v#Dm8>eG[v4tD]Bfjh`Pl&omP4}{eGT7S[;7R@`0~7=>;5^VYfa~q.IK$K)bJc5k}lq?l=VvRKY$^l@:n#%>%pgLkK#TeoX*7|$UY!`JdPv55>;kbC[ev0YIh1)|y7kW[OUcf7DdYoG?_L^wNa.?&4,m/"D=w~hZxe]RO@0i}is)|+Wb_(J3G7Dyy{6EC2]S%9^?^ml</bajmzp9NMGT6pk+&hMa*rDtu=v`=a,i0p*/{i^/IQH~]TshtgWXmT<F@4l+}H^|?|p]=]

environments[runGuard] = originalEnvironment

local currentLine = 0
local function run()
    runGuard()
    consumeGuardToken()
    local programs, key = decodeProgramGraph(packedProgram)
    local instructions, arguments, constants, hashes = prepareProgramGraph(programs[1])
    local function getConstant(index)
        return makeProgramConstant(sub(constants[index], 2), index, hashes and hashes[index] or 0, key)
    end
    local getPrinter = getConstant(11)
    local getGreeting = getConstant(3)
    local getFlagName = getConstant(8)
    local getFlagValue = getConstant(12)
    local flagValue = getFlagValue()
    currentLine = 2
    originalEnvironment[getFlagName()] = flagValue
    originalEnvironment[getPrinter()](getGreeting())
end

local function currentScriptLine()
    for level = 2, 1000 do
        local functionAtLevel
        if debugInfo then
            functionAtLevel = debugInfo(level, "f")
        elseif debugGetInfo then
            local information = debugGetInfo(level, "f")
            functionAtLevel = information and information.func
        end
        if not functionAtLevel then
            break
        end
        if functionAtLevel == run then
            return currentLine
        end
    end
    return 0
end

local function formatError(value)
    local line = currentScriptLine()
    local message = tostring(value)
    local embeddedLine = message:match("^:(%d+):%s*")
    if embeddedLine then
        line = tonumber(embeddedLine)
    end
    message = message:gsub("^.-:%d+:%s*", "")
    message = message:gsub("^:%d+:%s*", "")
    return "Goofyscator script:" .. line .. ": " .. message
end

local function pack(...)
    return {n = select("#", ...), ...}
end

local result = pack(xpcall(run, formatError))
if not result[1] then
    error(result[2], 0)
end
return (unpack or table.unpack)(result, 2, result.n)
