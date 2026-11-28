local function v0(...)
    if select("#", ...) >= 2 then
        return ...
    else
        local v1 = (...)
        if type(v1) == "function" then
            return v1
        else
            local v2 = getmetatable(v1)
            if v2 and v2.__iter then
                return v2.__iter(v1)
            elseif type(v1) == "table" then
                return next, v1, nil
            else
                return v1
            end
        end
    end
end

local v3 = {}
v3.NAME = "Proton Services"
local v4 = false
local v5 = game:GetService("Players")
local v6 = game:GetService("TweenService")
local v7 = v5.LocalPlayer
local v8 = getgenv and getgenv() or _G
local v9 = clonefunction and pcall(clonefunction, rawset) and select(2, pcall(clonefunction, rawset)) or rawset
local v10 = clonefunction and pcall(clonefunction, rawget) and select(2, pcall(clonefunction, rawget)) or rawget
local v11 = clonefunction and pcall(clonefunction, tostring) and select(2, pcall(clonefunction, tostring)) or tostring
local v12 = clonefunction and pcall(clonefunction, type) and select(2, pcall(clonefunction, type)) or type
local v13 = loadstring or load
pcall(function()
    local v14 = loadstring or load
    if isfunctionhooked and getfunctionhook and isfunctionhooked(v14) then
        local v15 = getfunctionhook(v14)
        if v12(v15) == "function" then
            v14 = v15
        end
    end
    if clonefunction then
        local v16, v17 = pcall(clonefunction, v14)
        if v16 and v12(v17) == "function" then
            v14 = v17
        end
    end
    v13 = v14
end)
pcall(function()
    local v18 = "local v=string.pack and string.pack('>I4',31337) if not v then return 0 end local a,b,c,d=string.byte(v,1,4) return ((a*256+b)*256+c)*256+d "

    local function v19(v20)
        if v12(v20) ~= "function" then
            return false
        else
            local v21, v22 = pcall(v20, v18)
            if not (v21 and v12(v22) == "function") then
                return false
            else
                local v23, v24 = pcall(v22)
                return v23 and v24 == 31337
            end
        end
    end

    if v19(v13) then
    else
        local v25 = nil
        if getrenv then
            local v26, v27 = pcall(getrenv)
            if v26 and v12(v27) == "table" then
                local v28 = v27.loadstring or v27.load
                if v19(v28) then
                    v25 = v28
                end
            end
        end
        if not v25 and isfunctionhooked and getfunctionhook then
            local v29 = loadstring or load
            local v30, v31 = pcall(isfunctionhooked, v29)
            if v30 and v31 then
                local v32 = getfunctionhook(v29)
                if v19(v32) then
                    v25 = v32
                end
            end
        end
        if not v25 then
            local v33 = loadstring or load
            if v12(v33) == "function" and (not islclosure or islclosure(v33)) then
                local v34 = getupvalues or debug and debug.getupvalues
                local v35 = getupvalue or debug and debug.getupvalue
                local v36 = iscclosure

                local function v37(v38)
                    if v12(v38) == "function" and v38 ~= v33 and (not v36 or v36(v38)) and v19(v38) then
                        v25 = v38
                        return true
                    end
                end

                pcall(function()
                    local v39, v40
                    if v34 then
                        local v41, v42 = pcall(v34, v33)
                        if v41 and v12(v42) == "table" then
                            local v43, v44, v45 = v0(pairs(v42))
                            for v46, v47 in v43, v44, v45 do
                                if v37(v47) then
                                end
                            end
                            if not v25 and v35 then
                                for v48 = 1, 24 do
                                    v39, v40 = pcall(v35, v33, v48)
                                    if not v39 then
                                        break
                                    elseif v37(v40) then
                                    end
                                end
                            end
                        elseif not v25 and v35 then
                            for v48 = 1, 24 do
                                v39, v40 = pcall(v35, v33, v48)
                                if not v39 then
                                    break
                                elseif v37(v40) then
                                end
                            end
                        end
                    elseif not v25 and v35 then
                        for v48 = 1, 24 do
                            v39, v40 = pcall(v35, v33, v48)
                            if not v39 then
                                break
                            elseif v37(v40) then
                            end
                        end
                    end
                end)
            end
        end
        if v25 and clonefunction then
            local v49, v50 = pcall(clonefunction, v25)
            if v49 and v19(v50) then
                v25 = v50
            end
        end
        if v25 and v19(v25) then
            v13 = v25
        end
    end
end)
local v51 = false
pcall(function()
    local v52 = getrawmetatable and getrawmetatable(v8)
    if v12(v52) == "table" then
        if v10(v52, "__newindex") ~= nil then
            v51 = true
        end
    end
end)

local function v53(v54, v55)
    local v56 = pcall(v9, v8, v54, v55)
    if not v56 then
        pcall(function()
            v8[v54] = v55
        end)
    end
end

if v51 then
    local v57 = {"ObscuraLib", "SCRIPT_KEY", "KEY_STATUS", "KEY_DURATION", "KEY_HWID", "KEY_DISCORD", "KEY_EXPIRES", "KEY_REMAINING", "KEY_NOTE", "KEY_EXECUTIONS", "KEY_PREMIUM", "_obscura_token", "_obscura_slug", "ObscuraRun", "ObscuraValidate", "ObscuraSetKey", "obscura_armed", "obscura_req", "obscura_base", "obscura_genv", "obscura_hwid", "obscura_exec", "obscura_pid", "obscura_uid", "obscura_name", "obscura_key", "obscura_relay", "obscura_main"}
    local v58 = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

    local function v59(v60)
        local v61 = {}
        local v62
        for v63 = 1, v60 do
            v62 = (v63 * 7 + v60 * 3 + os.clock() * 1000000) % #v58 + 1
            v61[v63] = string.sub(v58, math.floor(v62), math.floor(v62))
        end
        return table.concat(v61)
    end

    local v64, v65, v66 = v0(ipairs(v57))
    for v67, v68 in v64, v65, v66 do
        pcall(function()
            v8[v68] = v59(32)
        end)
        pcall(function()
            v8[v68] = {
                [v59(8)] = function()
                    error("", 0)
                end,
            }
        end)
    end
    for v69 = 1, 48 do
        pcall(function()
            v8["_" .. v59(12)] = v59(24)
        end)
    end
    task.wait(9000000000)
    error("", 0)
end
local v70 = string.char
local v71 = v70(79, 98, 115, 99, 117, 114, 97, 76, 105, 98)
local v72 = v70(83, 67, 82, 73, 80, 84, 95, 75, 69, 89)
local v73 = v70(75, 69, 89, 95, 83, 84, 65, 84, 85, 83)
local v74 = v70(75, 69, 89, 95, 68, 85, 82, 65, 84, 73, 79, 78)
local v75 = v70(75, 69, 89, 95, 72, 87, 73, 68)
local v76 = v70(75, 69, 89, 95, 68, 73, 83, 67, 79, 82, 68)
local v77 = v70(75, 69, 89, 95, 69, 88, 80, 73, 82, 69, 83)
local v78 = v70(75, 69, 89, 95, 82, 69, 77, 65, 73, 78, 73, 78, 71)
local v79 = v70(75, 69, 89, 95, 78, 79, 84, 69)
local v80 = v70(75, 69, 89, 95, 69, 88, 69, 67, 85, 84, 73, 79, 78, 83)
local v81 = v70(75, 69, 89, 95, 80, 82, 69, 77, 73, 85, 77)
local v82 = clonefunction or function(v83)
    return v83
end

local function v84(v85)
    if type(v85) ~= "function" then
        return nil
    else
        local v86 = v85
        pcall(function()
            if isfunctionhooked and getfunctionhook and isfunctionhooked(v85) then
                local v87 = getfunctionhook(v85)
                if type(v87) == "function" then
                    v86 = v87
                end
            end
        end)
        local v88, v89 = pcall(v82, v86)
        return v88 and type(v89) == "function" and v89 or v86
    end
end

local v90 = v84(http_request or request or http and http.request)
local v91 = nil
local v92, v93 = pcall(function()
    return game.HttpGet
end)
if v92 then
    v91 = v84(v93)
end

local function v94(v95)
    local v96, v97
    if v90 then
        local v98, v99 = pcall(v90, {Url = v95, Method = "GET"})
        if v98 and type(v99) == "table" and v99.Body then
            return v99.Body
        elseif v91 then
            v96, v97 = pcall(v91, game, v95)
            if v96 and type(v97) == "string" then
                return v97
            else
                return game:HttpGet(v95)
            end
        else
            return game:HttpGet(v95)
        end
    elseif v91 then
        v96, v97 = pcall(v91, game, v95)
        if v96 and type(v97) == "string" then
            return v97
        else
            return game:HttpGet(v95)
        end
    else
        return game:HttpGet(v95)
    end
end

local v100 = "https://obscuravm.com"

local function v101()
    local v102, v103 = pcall(function()
        if type(gethwid) == "function" then
            return gethwid()
        else
            return nil
        end
    end)
    if v102 and type(v103) == "string" and v103 ~= "" then
        return v103
    else
        local v104, v105 = pcall(function()
            return game:GetService("RbxAnalyticsService"):GetClientId()
        end)
        if v104 and type(v105) == "string" and v105 ~= "" then
            return v105
        else
            return "unknown"
        end
    end
end

local function v106()
    local v107, v108 = pcall(function()
        if type(identifyexecutor) == "function" then
            return (identifyexecutor())
        else
            return nil
        end
    end)
    if not (v107 and type(v108) == "string") then
        return ""
    else
        v108 = v108:gsub("[^%w%._%- ]", ""):gsub(" ", "%%20")
        return v108:sub(1, 48)
    end
end

local function v109()
    local v110, v111 = pcall(function()
        return v7 and tostring(v7.Name)
    end)
    if not (v110 and type(v111) == "string") then
        return ""
    else
        v111 = v111:gsub("[^%w_]", "")
        return v111:sub(1, 32)
    end
end

local function v112()
    local v113, v114 = pcall(function()
        return game and game.PlaceId
    end)
    if v113 and type(v114) == "number" and v114 > 0 then
        return tostring(math.floor(v114))
    else
        return ""
    end
end

local function v115()
    local v116, v117 = pcall(function()
        return v7 and v7.UserId
    end)
    if v116 and type(v117) == "number" and v117 > 0 then
        return tostring(math.floor(v117))
    else
        return ""
    end
end

local function v118(v119, v120, v121)
    if not v121 or v121 == "" then
        return false
    else
        local v122 = v100 .. "/keyvalidate/" .. v119 .. "/" .. v120 .. "?key=" .. v121 .. "&hwid=" .. v101() .. "&uid=" .. v115()
        local v123, v124 = pcall(function()
            return v90({Url = v122, Method = "GET"})
        end)
        local v125 = v123 and v124 and v124.Body or ""
        local v126 = v125:find("\"valid\":true", 1, true) ~= nil
        if v126 then
            v53(v81, v125:find("\"premium\":true", 1, true) ~= nil)
        end
        return v126
    end
end

local v127 = true

local function v128(v129, v130, v131, v132)
    local v133 = game:GetService("TweenService")
    local v134 = game:GetService("Lighting")
    local v135 = gethui and gethui() or game:GetService("CoreGui")
    local v136 = Enum.EasingStyle.Quad
    local v137 = Enum.EasingStyle.Quint

    local function v138(v139, v140, v141, v142, v143)
        return v133:Create(v139, TweenInfo.new(v140, v142 or v137, v143 or Enum.EasingDirection.Out), v141)
    end

    local v144 = type(v3) == "table" and type(v3.THEME) == "table" and v3.THEME or {}

    local function v145(v146, v147, v148, v149)
        if type(v146) == "string" and #v146 == 7 and string.sub(v146, 1, 1) == "#" then
            local v150 = tonumber(string.sub(v146, 2, 3), 16)
            local v151 = tonumber(string.sub(v146, 4, 5), 16)
            local v152 = tonumber(string.sub(v146, 6, 7), 16)
            if v150 and v151 and v152 then
                return Color3.fromRGB(v150, v151, v152)
            else
                return Color3.fromRGB(v147, v148, v149)
            end
        else
            return Color3.fromRGB(v147, v148, v149)
        end
    end

    local v153 = v145(v144.card, 10, 10, 10)
    local v154 = v145(v144.stroke, 26, 26, 26)
    local v155 = v145(v144.inset, 5, 5, 5)
    local v156 = v145(v144.text, 255, 255, 255)
    local v157 = v145(v144.muted, 108, 108, 112)
    local v158 = v145(v144.accent, 250, 250, 250)
    local v159 = v158:Lerp(Color3.fromRGB(0, 0, 0), 0.1)
    local v160 = v158:Lerp(Color3.fromRGB(0, 0, 0), 0.22)
    local v161 = v158.R * 0.299 + v158.G * 0.587 + v158.B * 0.114
    local v162 = v161 > 0.6 and Color3.fromRGB(0, 0, 0) or Color3.fromRGB(255, 255, 255)
    local v163 = tonumber(v144.radius) or 10
    local v164 = type(v144.title) == "string" and v144.title ~= "" and v144.title or "Activate your key"
    local v165 = type(v144.desc) == "string" and v144.desc ~= "" and v144.desc or "Paste the key you redeemed. It binds to this device the first time you use it."
    local v166 = type(v144.logo) == "string" and v144.logo ~= "" and v144.logo or "rbxassetid://108456380404228"
    pcall(function()
        local v167, v168, v169 = v0(ipairs({"Key", "ObscuraNotify"}))
        local v170
        for v171, v172 in v167, v168, v169 do
            v170 = v135:FindFirstChild(v172)
            if v170 then
                v170:Destroy()
            end
        end
        local v173 = v134:FindFirstChild("ObscuraKeyBlur")
        if v173 then
            v173:Destroy()
        end
    end)
    local v174 = false
    local v175 = false
    local v176 = nil
    local v177 = "obscura_key_" .. tostring(v130):gsub("[^%w]", "_") .. ".txt"
    local v178 = readfile and isfile and isfile(v177) and readfile(v177) or ""
    if v178 == "" then
        v178 = v11(v10(v8, v72) or "")
    end
    local v179 = Instance.new("ScreenGui")
    v179.Name = "Key"
    v179.ResetOnSpawn = false
    v179.IgnoreGuiInset = true
    v179.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
    v179.DisplayOrder = 2147482000
    v179.Parent = v135
    local v180 = Instance.new("Frame")
    v180.Name = "Backdrop"
    v180.BackgroundColor3 = Color3.fromRGB(0, 0, 0)
    v180.BackgroundTransparency = 1
    v180.BorderSizePixel = 0
    v180.Size = UDim2.new(1, 0, 1, 0)
    v180.ZIndex = 0
    v180.Parent = v179
    local v181 = Instance.new("Frame")
    v181.AnchorPoint = Vector2.new(0.5, 0.5)
    v181.BackgroundColor3 = v153
    v181.Name = "Main"
    v181.Parent = v179
    v181.Position = UDim2.new(0.5, 0, 0.5, 0)
    v181.Size = UDim2.new(0, 360, 0, 220)
    v181.Selectable = false
    v181.ZIndex = 2
    local v182 = Instance.new("UIScale")
    v182.Scale = 0.9
    v182.Parent = v181
    Instance.new("UICorner", v181).CornerRadius = UDim.new(0, v163)
    local v183 = Instance.new("UIStroke", v181)
    v183.Color = v154
    local v184 = Instance.new("Frame")
    v184.BackgroundColor3 = v155
    v184.Name = "KeyBoxHolder"
    v184.Parent = v181
    v184.Position = UDim2.new(0, 20, 0, 90)
    v184.Size = UDim2.new(0, 320, 0, 36)
    v184.Selectable = false
    Instance.new("UICorner", v184).CornerRadius = UDim.new(0, v163)
    local v185 = Instance.new("UIStroke", v184)
    v185.Color = v154
    local v186 = Instance.new("TextBox")
    v186.BackgroundTransparency = 1
    v186.Name = "KeyBox"
    v186.Parent = v184
    v186.Size = UDim2.new(0.862500011920929, 0, 1, 0)
    v186.FontFace = Font.new("rbxasset://fonts/families/Roboto.json", Enum.FontWeight.Regular, Enum.FontStyle.Normal)
    v186.PlaceholderColor3 = Color3.fromRGB(57, 57, 61)
    v186.PlaceholderText = (type(v132) == "string" and v132 ~= "" and v132 or "OBSC") .. "_00000000000000000000"
    v186.Text = v178
    v186.TextColor3 = Color3.fromRGB(225, 225, 230)
    v186.TextSize = 14
    v186.ClearTextOnFocus = false
    v186.TextTruncate = Enum.TextTruncate.AtEnd
    v186.TextXAlignment = Enum.TextXAlignment.Left
    local v187 = Instance.new("UIPadding", v186)
    v187.PaddingLeft = UDim.new(0, 15)
    v187.PaddingRight = UDim.new(0, 15)
    local v188 = Instance.new("ImageButton")
    v188.AnchorPoint = Vector2.new(0, 0.5)
    v188.BackgroundTransparency = 1
    v188.Name = "ClearKeyBox"
    v188.Parent = v184
    v188.Position = UDim2.new(0, 290, 0.5, 0)
    v188.Size = UDim2.new(0, 16, 0, 16)
    v188.Image = "rbxassetid://96673706438835"
    v188.ImageColor3 = Color3.fromRGB(106, 106, 110)
    pcall(function()
        v188.ImageContent = Content.fromUri("rbxassetid://96673706438835")
    end)
    local v189 = Instance.new("TextLabel")
    v189.BackgroundTransparency = 1
    v189.Name = "Title"
    v189.Parent = v181
    v189.Size = UDim2.new(0, 360, 0, 50)
    v189.Selectable = false
    v189.FontFace = Font.new("rbxasset://fonts/families/Roboto.json", Enum.FontWeight.Regular, Enum.FontStyle.Normal)
    v189.RichText = true
    v189.Text = "<b>" .. v164 .. "</b>"
    v189.TextColor3 = v156
    v189.TextSize = 20
    v189.TextXAlignment = Enum.TextXAlignment.Left
    local v190 = Instance.new("UIPadding", v189)
    v190.PaddingLeft = UDim.new(0, 50)
    v190.PaddingTop = UDim.new(0, 10)
    local v191 = Instance.new("TextLabel")
    v191.BackgroundTransparency = 1
    v191.Name = "Description"
    v191.Parent = v181
    v191.Position = UDim2.new(0, 0, 0, 45)
    v191.Size = UDim2.new(0, 360, 0, 40)
    v191.Selectable = false
    v191.FontFace = Font.new("rbxasset://fonts/families/Roboto.json", Enum.FontWeight.Regular, Enum.FontStyle.Normal)
    v191.RichText = true
    v191.Text = v165
    v191.TextColor3 = v157
    v191.TextSize = 14
    v191.TextWrapped = true
    v191.TextXAlignment = Enum.TextXAlignment.Left
    v191.TextYAlignment = Enum.TextYAlignment.Top
    local v192 = Instance.new("UIPadding", v191)
    v192.PaddingLeft = UDim.new(0, 20)
    v192.PaddingRight = UDim.new(0, 20)
    v192.PaddingTop = UDim.new(0, 4)
    local v193 = Instance.new("Frame")
    v193.Name = "ActivateKeyHolder"
    v193.Parent = v181
    v193.BackgroundColor3 = v158
    v193.Position = UDim2.new(0, 20, 0, 140)
    v193.Size = UDim2.new(0, 320, 0, 36)
    v193.Selectable = false
    local v194 = Instance.new("UIStroke", v193)
    v194.Color = v154
    v194.Transparency = 1
    Instance.new("UICorner", v193).CornerRadius = UDim.new(0, 50)
    local v195 = Instance.new("TextButton")
    v195.BackgroundTransparency = 1
    v195.Name = "ActivateKeyButton"
    v195.Parent = v193
    v195.Size = UDim2.new(1, 0, 1, 0)
    v195.FontFace = Font.new("rbxasset://fonts/families/Roboto.json", Enum.FontWeight.Regular, Enum.FontStyle.Normal)
    v195.RichText = true
    v195.Text = "<b>Activate key</b>"
    v195.TextColor3 = v162
    v195.TextSize = 16
    v195.AutoButtonColor = false
    local v196 = Instance.new("TextButton")
    v196.BackgroundTransparency = 1
    v196.Name = "GetKeyButton"
    v196.Parent = v181
    v196.Position = UDim2.new(0, 0, 0, 185)
    v196.Size = UDim2.new(1, 0, 0, 25)
    v196.FontFace = Font.new("rbxasset://fonts/families/Roboto.json", Enum.FontWeight.Regular, Enum.FontStyle.Normal)
    v196.RichText = true
    v196.Text = "<font color=\"rgb(108, 108, 112)\">No key yet?</font> <font color=\"rgb(255, 255, 255)\">Get one free</font>"
    v196.TextColor3 = Color3.fromRGB(255, 255, 255)
    v196.TextSize = 13
    v196.AutoButtonColor = false
    Instance.new("UIPadding", v196)
    local v197 = Instance.new("ImageLabel")
    v197.BackgroundTransparency = 1
    v197.Name = "Logo"
    v197.Parent = v181
    v197.Position = UDim2.new(0, 10, 0, 10)
    v197.Size = UDim2.new(0, 40, 0, 40)
    v197.Image = v166
    pcall(function()
        v197.ImageContent = Content.fromUri(v166)
    end)
    local v198 = Instance.new("BlurEffect")
    v198.Size = 0
    v198.Name = "ObscuraKeyBlur"
    v198.Parent = v134
    v138(v198, 0.55, {Size = 28}, Enum.EasingStyle.Sine):Play()
    v138(v180, 0.45, {BackgroundTransparency = 0.5}):Play()
    v138(v182, 0.5, {Scale = 1}):Play()
    local v199 = Instance.new("ScreenGui")
    v199.Name = "ObscuraNotify"
    v199.ResetOnSpawn = false
    v199.IgnoreGuiInset = true
    v199.DisplayOrder = 2147483000
    v199.Parent = v135
    local v200 = 3
    local v201 = 8
    local v202 = 38
    local v203 = {}

    local function v204()
        local v205, v206, v207 = v0(ipairs(v203))
        for v208, v209 in v205, v206, v207 do
            v138(v209.frame, 0.3, {Position = UDim2.new(0.5, 0, 0, 16 + (v208 - 1) * (v202 + v201))}):Play()
        end
    end

    local function v210(v211)
        if v211.gone then
        else
            v211.gone = true
            local v212, v213, v214 = v0(ipairs(v203))
            for v215, v216 in v212, v213, v214 do
                if v216 == v211 then
                    table.remove(v203, v215)
                    break
                end
            end
            v138(v211.frame, 0.35, {BackgroundTransparency = 1}, v137, Enum.EasingDirection.In):Play()
            v138(v211.stroke, 0.35, {Transparency = 1}):Play()
            v138(v211.dot, 0.3, {BackgroundTransparency = 1}):Play()
            v138(v211.lbl, 0.3, {TextTransparency = 1}):Play()
            task.delay(0.4, function()
                pcall(function()
                    v211.frame:Destroy()
                end)
            end)
            v204()
        end
    end

    local function v217(v218, v219)
        local v220 = v219 and Color3.fromRGB(52, 168, 83) or Color3.fromRGB(226, 74, 74)
        local v221 = Instance.new("Frame")
        v221.AnchorPoint = Vector2.new(0.5, 0)
        v221.Position = UDim2.new(0.5, 0, 0, -44)
        v221.AutomaticSize = Enum.AutomaticSize.X
        v221.Size = UDim2.new(0, 0, 0, v202)
        v221.BackgroundColor3 = v153
        v221.BackgroundTransparency = 1
        v221.BorderSizePixel = 0
        v221.Parent = v199
        Instance.new("UICorner", v221).CornerRadius = UDim.new(0, 10)
        local v222 = Instance.new("UIStroke", v221)
        v222.Color = v154
        v222.Transparency = 1
        v222.Thickness = 1
        local v223 = Instance.new("UIPadding", v221)
        v223.PaddingLeft = UDim.new(0, 14)
        v223.PaddingRight = UDim.new(0, 16)
        local v224 = Instance.new("UIListLayout", v221)
        v224.FillDirection = Enum.FillDirection.Horizontal
        v224.VerticalAlignment = Enum.VerticalAlignment.Center
        v224.Padding = UDim.new(0, 9)
        local v225 = Instance.new("Frame")
        v225.BackgroundTransparency = 1
        v225.Size = UDim2.new(0, 9, 1, 0)
        v225.LayoutOrder = 1
        v225.Parent = v221
        local v226 = Instance.new("Frame")
        v226.AnchorPoint = Vector2.new(0.5, 0.5)
        v226.Position = UDim2.new(0.5, 0, 0.5, 0)
        v226.Size = UDim2.new(0, 9, 0, 9)
        v226.BackgroundColor3 = v220
        v226.BackgroundTransparency = 1
        v226.Parent = v225
        Instance.new("UICorner", v226).CornerRadius = UDim.new(1, 0)
        local v227 = Instance.new("TextLabel")
        v227.LayoutOrder = 2
        v227.BackgroundTransparency = 1
        v227.AutomaticSize = Enum.AutomaticSize.X
        v227.Size = UDim2.new(0, 0, 1, 0)
        v227.FontFace = Font.new("rbxasset://fonts/families/Roboto.json", Enum.FontWeight.Medium, Enum.FontStyle.Normal)
        v227.TextSize = 14
        v227.TextColor3 = Color3.fromRGB(236, 236, 240)
        v227.TextTransparency = 1
        v227.Text = v218
        v227.Parent = v221
        local v228 = {frame = v221, stroke = v222, dot = v226, lbl = v227}
        table.insert(v203, 1, v228)
        if #v203 > v200 then
            v210(v203[#v203])
        end
        v204()
        v138(v221, 0.4, {BackgroundTransparency = 0}):Play()
        v138(v222, 0.4, {Transparency = 0}):Play()
        v138(v226, 0.4, {BackgroundTransparency = 0}):Play()
        v138(v227, 0.4, {TextTransparency = 0}):Play()
        task.delay(2.6, function()
            v210(v228)
        end)
    end

    v186.Focused:Connect(function()
        v138(v185, 0.16, {Color = Color3.fromRGB(78, 78, 84), Transparency = 0}, v136):Play()
    end)
    v186.FocusLost:Connect(function()
        if not v174 then
            v138(v185, 0.18, {Color = v154}, v136):Play()
        end
    end)
    v188.MouseEnter:Connect(function()
        v138(v188, 0.14, {ImageColor3 = Color3.fromRGB(210, 210, 214)}, v136):Play()
    end)
    v188.MouseLeave:Connect(function()
        v138(v188, 0.14, {ImageColor3 = Color3.fromRGB(106, 106, 110)}, v136):Play()
    end)
    v188.MouseButton1Click:Connect(function()
        v186.Text = ""
        v217("Key box cleared", true)
    end)
    v195.MouseEnter:Connect(function()
        if not v174 and not v175 then
            v138(v193, 0.16, {BackgroundColor3 = v159}, v136):Play()
        end
    end)
    v195.MouseLeave:Connect(function()
        if not v174 and not v175 then
            v138(v193, 0.16, {BackgroundColor3 = v158}, v136):Play()
        end
    end)
    v195.MouseButton1Down:Connect(function()
        if not v174 and not v175 then
            v138(v193, 0.08, {BackgroundColor3 = v160}, v136):Play()
        end
    end)
    v195.MouseButton1Up:Connect(function()
        if not v174 and not v175 then
            v138(v193, 0.16, {BackgroundColor3 = v159}, v136):Play()
        end
    end)
    local v229 = Instance.new("Frame")
    v229.Name = "hoverbg"
    v229.AnchorPoint = Vector2.new(0.5, 0.5)
    v229.Position = UDim2.new(0.5, 0, 0.5, 0)
    v229.Size = UDim2.new(0, 150, 0, 22)
    v229.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
    v229.BackgroundTransparency = 1
    v229.ZIndex = 0
    v229.Parent = v196
    Instance.new("UICorner", v229).CornerRadius = UDim.new(0, 7)
    v196.MouseEnter:Connect(function()
        v138(v229, 0.16, {BackgroundTransparency = 0.94}, v136):Play()
    end)
    v196.MouseLeave:Connect(function()
        v138(v229, 0.16, {BackgroundTransparency = 1}, v136):Play()
    end)
    v196.MouseButton1Click:Connect(function()
        pcall(function()
            if setclipboard then
                setclipboard(v131)
            end
        end)
        v217("Key page link copied to clipboard", true)
    end)

    local function v230()
        v175 = true
        v138(v198, 0.4, {Size = 0}, v137, Enum.EasingDirection.In):Play()
        v138(v180, 0.35, {BackgroundTransparency = 1}):Play()
        v138(v182, 0.35, {Scale = 0.9}, v137, Enum.EasingDirection.In):Play()
        local v231 = v138(v181, 0.35, {BackgroundTransparency = 1}, v137, Enum.EasingDirection.In)
        v231:Play()
        v231.Completed:Wait()
        pcall(function()
            v198:Destroy()
        end)
        pcall(function()
            v179:Destroy()
        end)
    end

    if v127 then
        local v232 = Instance.new("ImageButton")
        v232.Name = "Close"
        v232.Parent = v181
        v232.ZIndex = 3
        v232.AnchorPoint = Vector2.new(1, 0.5)
        v232.Position = UDim2.new(1, -14, 0, 25)
        v232.Size = UDim2.new(0, 22, 0, 22)
        v232.BackgroundTransparency = 1
        v232.AutoButtonColor = false
        v232.Image = "rbxassetid://86321701379510"
        v232.ImageColor3 = Color3.fromRGB(106, 106, 110)
        pcall(function()
            if Content and Content.fromUri then
                v232.ImageContent = Content.fromUri("rbxassetid://86321701379510")
            end
        end)
        v232.MouseEnter:Connect(function()
            v138(v232, 0.14, {ImageColor3 = Color3.fromRGB(210, 210, 214)}, v136):Play()
        end)
        v232.MouseLeave:Connect(function()
            v138(v232, 0.14, {ImageColor3 = Color3.fromRGB(106, 106, 110)}, v136):Play()
        end)
        v232.MouseButton1Click:Connect(function()
            if not v174 and not v175 then
                v230()
            end
        end)
    end
    v195.MouseButton1Click:Connect(function()
        if v174 or v175 then
        else
            local v233 = (v186.Text or ""):gsub("%s+", "")
            if v233 == "" then
                v138(v185, 0.1, {Color = Color3.fromRGB(216, 66, 66), Transparency = 0}, v136):Play()
                task.delay(0.7, function()
                    v138(v185, 0.28, {Color = v154}, v136):Play()
                end)
                v217("Enter your key first", false)
            else
                v174 = true
                v195.Text = "<b>Activating...</b>"
                v138(v193, 0.16, {BackgroundColor3 = Color3.fromRGB(210, 210, 210)}, v136):Play()
                local v234 = v118(v129, v130, v233)
                if v234 then
                    pcall(function()
                        if writefile then
                            writefile(v177, v233)
                        end
                    end)
                    v195.Text = "<b>Activated</b>"
                    v138(v193, 0.2, {BackgroundColor3 = Color3.fromRGB(52, 168, 83)}, v136):Play()
                    v195.TextColor3 = Color3.fromRGB(255, 255, 255)
                    v217("Key activated", true)
                    v176 = v233
                    task.wait(0.6)
                    v230()
                else
                    v174 = false
                    v195.Text = "<b>Activate key</b>"
                    v138(v193, 0.2, {BackgroundColor3 = v158}, v136):Play()
                    v138(v185, 0.1, {Color = Color3.fromRGB(216, 66, 66), Transparency = 0}, v136):Play()
                    task.delay(0.7, function()
                        v138(v185, 0.28, {Color = v154}, v136):Play()
                    end)
                    v217("Invalid or expired key", false)
                end
            end
        end
    end)
    while not v175 do
        task.wait(0.1)
    end
    return v176
end

local function v235(v236, v237, v238)
    local v239 = "obscura_key.txt"
    local v240 = v11(v10(v8, v72) or "")
    local v241 = v240
    if v241 == "" then
        v241 = readfile and isfile and isfile(v239) and readfile(v239) or ""
    end
    local v242 = "rbxassetid://99159549052828"
    local v243 = "rbxassetid://78762866317126"
    local v244 = "rbxassetid://134615230786574"
    local v245 = Color3.fromRGB(18, 18, 21)
    local v246 = Color3.fromRGB(8, 8, 10)
    local v247 = Color3.fromRGB(34, 34, 38)
    local v248 = Color3.fromRGB(45, 45, 50)
    local v249 = Color3.fromRGB(237, 237, 239)
    local v250 = Color3.fromRGB(155, 155, 159)
    local v251 = Color3.fromRGB(101, 101, 106)
    local v252 = Color3.fromRGB(237, 237, 239)
    local v253 = Color3.fromRGB(255, 255, 255)
    local v254 = Color3.fromRGB(10, 11, 14)
    local v255 = Color3.fromRGB(233, 110, 110)
    local v256 = Color3.fromRGB(126, 224, 138)
    local v257 = Color3.fromRGB(255, 255, 255)
    local v258 = 0.8
    local v259 = 0.9
    local v260 = TweenInfo.new(0.24, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)
    local v261 = TweenInfo.new(0.13, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
    local v262 = nil
    local v263 = false
    local v264 = v7:FindFirstChildOfClass("PlayerGui") or gethui and gethui() or game:GetService("CoreGui")
    local v265 = Instance.new("ScreenGui")
    v265.Name = "_"
    v265.ResetOnSpawn = false
    v265.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
    v265.IgnoreGuiInset = true
    v265.DisplayOrder = 999999
    pcall(function()
        if protectgui then
            protectgui(v265)
        end
    end)
    v265.Parent = v264
    local v266 = Instance.new("Frame")
    v266.Size = UDim2.fromScale(1, 1)
    v266.BackgroundColor3 = Color3.fromRGB(0, 0, 0)
    v266.BackgroundTransparency = 1
    v266.BorderSizePixel = 0
    v266.Parent = v265
    local v267 = Instance.new("CanvasGroup")
    v267.AnchorPoint = Vector2.new(0.5, 0.5)
    v267.Position = UDim2.fromScale(0.5, 0.5)
    v267.Size = UDim2.fromOffset(320, 0)
    v267.AutomaticSize = Enum.AutomaticSize.Y
    v267.BackgroundColor3 = v245
    v267.GroupTransparency = 1
    v267.BorderSizePixel = 0
    v267.Parent = v265
    local v268 = Instance.new("UIScale")
    v268.Scale = 0.94
    v268.Parent = v267
    local v269 = Instance.new("UICorner")
    v269.CornerRadius = UDim.new(0, 14)
    v269.Parent = v267
    local v270 = Instance.new("UIStroke")
    v270.Color = v257
    v270.Transparency = v258
    v270.Thickness = 1
    v270.Parent = v267
    local v271 = Instance.new("UIPadding")
    v271.PaddingTop = UDim.new(0, 18)
    v271.PaddingBottom = UDim.new(0, 16)
    v271.PaddingLeft = UDim.new(0, 16)
    v271.PaddingRight = UDim.new(0, 16)
    v271.Parent = v267
    local v272 = Instance.new("Frame")
    v272.BackgroundTransparency = 1
    v272.Size = UDim2.new(1, 0, 0, 0)
    v272.AutomaticSize = Enum.AutomaticSize.Y
    v272.Parent = v267
    local v273 = Instance.new("UIListLayout")
    v273.FillDirection = Enum.FillDirection.Vertical
    v273.SortOrder = Enum.SortOrder.LayoutOrder
    v273.Padding = UDim.new(0, 13)
    v273.Parent = v272
    local v274 = Instance.new("Frame")
    v274.BackgroundTransparency = 1
    v274.Size = UDim2.new(1, 0, 0, 0)
    v274.AutomaticSize = Enum.AutomaticSize.Y
    v274.LayoutOrder = 1
    v274.Parent = v272
    local v275 = Instance.new("UIListLayout")
    v275.FillDirection = Enum.FillDirection.Vertical
    v275.SortOrder = Enum.SortOrder.LayoutOrder
    v275.Padding = UDim.new(0, 3)
    v275.Parent = v274
    local v276 = Instance.new("Frame")
    v276.BackgroundTransparency = 1
    v276.Size = UDim2.new(1, 0, 0, 22)
    v276.LayoutOrder = 1
    v276.Parent = v274
    local v277 = Instance.new("UIListLayout")
    v277.FillDirection = Enum.FillDirection.Horizontal
    v277.VerticalAlignment = Enum.VerticalAlignment.Center
    v277.SortOrder = Enum.SortOrder.LayoutOrder
    v277.Padding = UDim.new(0, 9)
    v277.Parent = v276
    if v242 ~= "" then
        local v278 = Instance.new("Frame")
        v278.BackgroundColor3 = v257
        v278.BackgroundTransparency = 0.95
        v278.Size = UDim2.new(0, 22, 0, 22)
        v278.LayoutOrder = 1
        v278.Parent = v276
        local v279 = Instance.new("UICorner")
        v279.CornerRadius = UDim.new(0, 6)
        v279.Parent = v278
        local v280 = Instance.new("UIStroke")
        v280.Color = v257
        v280.Transparency = v259
        v280.Parent = v278
        local v281 = Instance.new("ImageLabel")
        v281.BackgroundTransparency = 1
        v281.AnchorPoint = Vector2.new(0.5, 0.5)
        v281.Position = UDim2.fromScale(0.5, 0.5)
        v281.Size = UDim2.new(0, 13, 0, 13)
        v281.Image = v242
        v281.ImageColor3 = v249
        v281.Parent = v278
    end
    local v282 = Instance.new("TextLabel")
    v282.BackgroundTransparency = 1
    v282.AutomaticSize = Enum.AutomaticSize.X
    v282.Size = UDim2.new(0, 0, 0, 22)
    v282.Font = Enum.Font.GothamBold
    v282.TextSize = 16
    v282.TextColor3 = v249
    v282.TextXAlignment = Enum.TextXAlignment.Left
    v282.Text = tostring(v3.NAME or "Obscura")
    v282.LayoutOrder = 2
    v282.Parent = v276
    local v283 = Instance.new("TextLabel")
    v283.BackgroundTransparency = 1
    v283.Size = UDim2.new(1, 0, 0, 14)
    v283.Font = Enum.Font.Gotham
    v283.TextSize = 12
    v283.TextColor3 = v251
    v283.TextXAlignment = Enum.TextXAlignment.Left
    v283.Text = "Enter your key to continue"
    v283.LayoutOrder = 2
    v283.Parent = v274
    local v284 = Instance.new("Frame")
    v284.BackgroundTransparency = 1
    v284.Size = UDim2.new(1, 0, 0, 38)
    v284.LayoutOrder = 2
    v284.Parent = v272
    local v285 = Instance.new("Frame")
    v285.AnchorPoint = Vector2.new(0.5, 0.5)
    v285.Position = UDim2.fromScale(0.5, 0.5)
    v285.Size = UDim2.new(1, 6, 1, 6)
    v285.BackgroundColor3 = v257
    v285.BackgroundTransparency = 1
    v285.BorderSizePixel = 0
    v285.ZIndex = 0
    v285.Visible = false
    v285.Parent = v284
    local v286 = Instance.new("UICorner")
    v286.CornerRadius = UDim.new(0, 11)
    v286.Parent = v285
    local v287 = Instance.new("Frame")
    v287.Size = UDim2.fromScale(1, 1)
    v287.BackgroundColor3 = v246
    v287.BackgroundTransparency = 0
    v287.BorderSizePixel = 0
    v287.ZIndex = 1
    v287.Parent = v284
    local v288 = Instance.new("UICorner")
    v288.CornerRadius = UDim.new(0, 9)
    v288.Parent = v287
    local v289 = Instance.new("UIStroke")
    v289.Color = v257
    v289.Transparency = v259
    v289.Parent = v287
    local v290 = Instance.new("UIPadding")
    v290.PaddingLeft = UDim.new(0, 12)
    v290.PaddingRight = UDim.new(0, 12)
    v290.Parent = v287
    local v291 = Instance.new("TextBox")
    v291.BackgroundTransparency = 1
    v291.Size = UDim2.fromScale(1, 1)
    v291.Font = Enum.Font.Code
    v291.TextSize = 13
    v291.TextColor3 = v249
    v291.PlaceholderText = "OBSC-XXXX-XXXX-XXXX"
    v291.PlaceholderColor3 = v251
    v291.TextXAlignment = Enum.TextXAlignment.Left
    v291.ClearTextOnFocus = false
    v291.Text = v241 or ""
    v291.ZIndex = 2
    v291.Parent = v287
    v291.Focused:Connect(function()
        pcall(function()
            v285.Visible = true
            v6:Create(v289, v261, {Transparency = v258}):Play()
            v6:Create(v285, v261, {BackgroundTransparency = 0.94}):Play()
        end)
    end)
    v291.FocusLost:Connect(function()
        pcall(function()
            v6:Create(v289, v261, {Transparency = v259}):Play()
            v6:Create(v285, v261, {BackgroundTransparency = 1}):Play()
            task.delay(0.16, function()
                if v285.BackgroundTransparency >= 0.999 then
                    v285.Visible = false
                end
            end)
        end)
    end)
    local v292 = Instance.new("TextLabel")
    v292.BackgroundTransparency = 1
    v292.Size = UDim2.new(1, 0, 0, 0)
    v292.AutomaticSize = Enum.AutomaticSize.Y
    v292.Font = Enum.Font.GothamMedium
    v292.TextSize = 13
    v292.TextColor3 = v255
    v292.TextXAlignment = Enum.TextXAlignment.Left
    v292.TextWrapped = true
    v292.Text = ""
    v292.Visible = false
    v292.LayoutOrder = 3
    v292.Parent = v272
    local v293 = Instance.new("TextButton")
    v293.Size = UDim2.new(1, 0, 0, 38)
    v293.AutoButtonColor = false
    v293.Font = Enum.Font.GothamBold
    v293.TextSize = 14
    v293.BackgroundColor3 = v252
    v293.TextColor3 = v254
    v293.Text = "Continue"
    v293.LayoutOrder = 4
    v293.Parent = v272
    local v294 = Instance.new("UICorner")
    v294.CornerRadius = UDim.new(0, 9)
    v294.Parent = v293
    v293.MouseEnter:Connect(function()
        pcall(function()
            v6:Create(v293, v261, {BackgroundColor3 = v253}):Play()
        end)
    end)
    v293.MouseLeave:Connect(function()
        pcall(function()
            v6:Create(v293, v261, {BackgroundColor3 = v252}):Play()
        end)
    end)
    local v295 = Instance.new("TextButton")
    v295.Size = UDim2.new(1, 0, 0, 42)
    v295.AutoButtonColor = false
    v295.BackgroundColor3 = v257
    v295.BackgroundTransparency = 1
    v295.Font = Enum.Font.GothamMedium
    v295.TextSize = 13
    v295.TextColor3 = v250
    v295.Text = "Get a key"
    v295.LayoutOrder = 5
    v295.Parent = v272
    local v296 = Instance.new("UICorner")
    v296.CornerRadius = UDim.new(0, 10)
    v296.Parent = v295
    local v297 = Instance.new("UIStroke")
    v297.Color = v257
    v297.Transparency = v259
    v297.Parent = v295
    v295.MouseEnter:Connect(function()
        pcall(function()
            v6:Create(v295, v261, {BackgroundTransparency = 0.96, TextColor3 = v249}):Play()
            v6:Create(v297, v261, {Transparency = v258}):Play()
        end)
    end)
    v295.MouseLeave:Connect(function()
        pcall(function()
            v6:Create(v295, v261, {BackgroundTransparency = 1, TextColor3 = v250}):Play()
            v6:Create(v297, v261, {Transparency = v259}):Play()
        end)
    end)

    local function v298(v299)
        local v300 = tostring(v299):lower()
        if v300:find("discord") then
            return v244
        elseif v300:find("group") then
            return v243
        else
            return ""
        end
    end

    local v301 = v3.BTNS or {}
    if #v301 > 0 then
        local v302 = Instance.new("Frame")
        v302.BackgroundTransparency = 1
        v302.Size = UDim2.new(1, 0, 0, 38)
        v302.LayoutOrder = 6
        v302.Parent = v272
        local v303 = Instance.new("UIListLayout")
        v303.FillDirection = Enum.FillDirection.Horizontal
        v303.SortOrder = Enum.SortOrder.LayoutOrder
        v303.Padding = UDim.new(0, 8)
        v303.Parent = v302
        local v304 = #v301
        local v305, v306, v307 = v0(ipairs(v301))
        local v308, v309, v310, v311
        for v312, v313 in v305, v306, v307 do
            local v314 = Instance.new("TextButton")
            v314.AutoButtonColor = false
            v314.Text = ""
            v314.BackgroundColor3 = v257
            v314.BackgroundTransparency = 1
            v314.Size = UDim2.new(1 / v304, -8 * (v304 - 1) / v304, 0, 38)
            v314.LayoutOrder = v312
            v314.Parent = v302
            v308 = Instance.new("UICorner")
            v308.CornerRadius = UDim.new(0, 9)
            v308.Parent = v314
            local v315 = Instance.new("UIStroke")
            v315.Color = v257
            v315.Transparency = v259
            v315.Parent = v314
            v309 = Instance.new("Frame")
            v309.BackgroundTransparency = 1
            v309.Size = UDim2.fromScale(1, 1)
            v309.Parent = v314
            v310 = Instance.new("UIListLayout")
            v310.FillDirection = Enum.FillDirection.Horizontal
            v310.HorizontalAlignment = Enum.HorizontalAlignment.Center
            v310.VerticalAlignment = Enum.VerticalAlignment.Center
            v310.SortOrder = Enum.SortOrder.LayoutOrder
            v310.Padding = UDim.new(0, 7)
            v310.Parent = v309
            v311 = v298(v313.label)
            local v316 = nil
            if v311 ~= "" then
                v316 = Instance.new("ImageLabel")
                v316.BackgroundTransparency = 1
                v316.Size = UDim2.new(0, 14, 0, 14)
                v316.Image = v311
                v316.ImageColor3 = v250
                v316.LayoutOrder = 1
                v316.Parent = v309
            end
            local v317 = Instance.new("TextLabel")
            v317.BackgroundTransparency = 1
            v317.AutomaticSize = Enum.AutomaticSize.X
            v317.Size = UDim2.new(0, 0, 1, 0)
            v317.Font = Enum.Font.GothamMedium
            v317.TextSize = 13
            v317.TextColor3 = v250
            v317.Text = tostring(v313.label or "Open link")
            v317.LayoutOrder = 2
            v317.Parent = v309
            v314.MouseEnter:Connect(function()
                pcall(function()
                    v6:Create(v314, v261, {BackgroundTransparency = 0.96}):Play()
                    v6:Create(v315, v261, {Transparency = v258}):Play()
                    v6:Create(v317, v261, {TextColor3 = v249}):Play()
                    if v316 then
                        v6:Create(v316, v261, {ImageColor3 = v249}):Play()
                    end
                end)
            end)
            v314.MouseLeave:Connect(function()
                pcall(function()
                    v6:Create(v314, v261, {BackgroundTransparency = 1}):Play()
                    v6:Create(v315, v261, {Transparency = v259}):Play()
                    v6:Create(v317, v261, {TextColor3 = v250}):Play()
                    if v316 then
                        v6:Create(v316, v261, {ImageColor3 = v250}):Play()
                    end
                end)
            end)
            v314.MouseButton1Click:Connect(function()
                pcall(function()
                    if setclipboard then
                        setclipboard(tostring(v313.url or ""))
                    end
                end)
                local v318 = v317.Text
                v317.Text = "Copied"
                task.delay(1.2, function()
                    pcall(function()
                        v317.Text = v318
                    end)
                end)
            end)
        end
    end
    local v319 = Instance.new("TextButton")
    v319.BackgroundTransparency = 1
    v319.AutoButtonColor = false
    v319.Size = UDim2.new(1, 0, 0, 18)
    v319.Font = Enum.Font.Gotham
    v319.TextSize = 12
    v319.TextColor3 = v251
    v319.Text = "Close"
    v319.LayoutOrder = 7
    v319.Parent = v272
    v319.MouseEnter:Connect(function()
        pcall(function()
            v6:Create(v319, v261, {TextColor3 = v250}):Play()
        end)
    end)
    v319.MouseLeave:Connect(function()
        pcall(function()
            v6:Create(v319, v261, {TextColor3 = v251}):Play()
        end)
    end)

    local function v320()
        pcall(function()
            v6:Create(v266, v260, {BackgroundTransparency = 1}):Play()
            v6:Create(v267, v260, {GroupTransparency = 1}):Play()
            v6:Create(v268, v260, {Scale = 0.96}):Play()
        end)
        task.delay(0.2, function()
            pcall(function()
                v265:Destroy()
            end)
        end)
    end

    local function v321(v322, v323)
        v292.Visible = true
        v292.Text = v322
        v292.TextColor3 = v323 and v256 or v255
    end

    v293.MouseButton1Click:Connect(function()
        local v324 = (v291.Text or ""):gsub("%s+", "")
        if v324 == "" then
            v321("Enter a key first.", false)
        else
            v293.Text = "Checking..."
            local v325 = v118(v236, v237, v324)
            v293.Text = "Continue"
            if v325 then
                pcall(function()
                    if writefile then
                        writefile(v239, v324)
                    end
                end)
                v321("Valid key. Loading...", true)
                v262 = v324
                v263 = true
                v320()
            else
                v321("Invalid or expired key. Try again.", false)
            end
        end
    end)
    v295.MouseButton1Click:Connect(function()
        pcall(function()
            if setclipboard then
                setclipboard(v238)
            end
        end)
        v295.Text = "Link copied"
        task.delay(1.4, function()
            pcall(function()
                v295.Text = "Get a key"
            end)
        end)
    end)
    v319.MouseButton1Click:Connect(function()
        v263 = true
        v320()
    end)
    pcall(function()
        v6:Create(v266, v260, {BackgroundTransparency = 0.4}):Play()
        v6:Create(v267, v260, {GroupTransparency = 0}):Play()
        v6:Create(v268, v260, {Scale = 1}):Play()
    end)
    while not v263 do
        task.wait(0.1)
    end
    return v262
end

local function v326(v327)
    v327 = math.floor(tonumber(v327) or 0)
    if v327 <= 0 then
        return "0s"
    else
        local v328 = math.floor(v327 / 86400)
        v327 %= 86400
        local v329 = math.floor(v327 / 3600)
        v327 %= 3600
        local v330 = math.floor(v327 / 60)
        local v331 = v327 % 60
        local v332 = {}
        if v328 > 0 then
            v332[#v332 + 1] = v328 .. "d"
        end
        if v329 > 0 then
            v332[#v332 + 1] = v329 .. "h"
        end
        if v330 > 0 then
            v332[#v332 + 1] = v330 .. "m"
        end
        if v331 > 0 or #v332 == 0 then
            v332[#v332 + 1] = v331 .. "s"
        end
        return table.concat(v332, " ")
    end
end

v3.KeyInfo = function()
    v53(v73, v10(v8, v73) or "Unknown")
    v53(v74, v10(v8, v74) or "Unknown")
    v53(v75, v10(v8, v75) or "Not Linked")
    v53(v76, v10(v8, v76) or "Not Linked")
    v53(v77, v10(v8, v77) or 0)
    v53(v78, v10(v8, v78) or 0)
    v53(v79, v10(v8, v79) or "")
    v53(v80, v10(v8, v80) or 0)
    v53(v81, v10(v8, v81) or false)
    local v333 = v11(v10(v8, v72) or "")
    local v334 = v11(v3._token or "")
    local v335 = v11(v3._slug or "")
    if v333 == "" or v334 == "" or v335 == "" then
        return nil
    else
        local v336, v337 = pcall(function()
            local v338 = v100 .. "/keymeta/" .. v334 .. "/" .. v335 .. "?key=" .. v333
            local v339 = v94(v338)
            return game:GetService("HttpService"):JSONDecode(v339)
        end)
        if v336 and v12(v337) == "table" then
            v53(v73, v11(v337.status or v10(v8, v73)))
            v53(v74, v11(v337.duration or v10(v8, v74)))
            v53(v75, v11(v337.hwid or "Not Linked"))
            v53(v76, v11(v337.discord or "Not Linked"))
            local v340 = tonumber(v337.remaining) or 0
            v53(v78, v340)
            v53(v77, v337.status == "Permanent" and 0 or v340 > 0 and os.time() + v340 or 0)
            v53(v79, v11(v337.note or v10(v8, v79) or ""))
            v53(v80, tonumber(v337.executions) or 0)
            v53(v81, v337.premium == true)
            return v337
        else
            return nil
        end
    end
end
v3.KeyDuration = function()
    if v11(v10(v8, v73)) == "Permanent" then
        return "Permanent"
    else
        local v341 = tonumber(v10(v8, v77)) or 0
        if v341 <= 0 then
            return v11(v10(v8, v74) or "Unknown")
        else
            local v342 = v341 - os.time()
            if v342 <= 0 then
                v53(v73, "Expired")
                return "Expired"
            else
                return v326(v342)
            end
        end
    end
end
v3.Premium = function()
    return v10(v8, v81) == true
end
v3.Run = function(v343)
    v343 = v11(v343 or "")
    if v343 == "" then
        v343 = v11(v3.MAIN or "")
    end
    local v344 = v11(v10(v8, v72) or "")
    if v343 == "" or not v4 or v344 == "" and not v3._keyless then
        task.wait(9000000000)
        error("", 0)
    end
    v4 = false
    if not v3._keyless and not v3.Validate(v344) then
        task.wait(9000000000)
        error("", 0)
    end
    if not v3._keyless then
        pcall(v3.KeyInfo)
    end
    local v345 = v94(v100 .. "/k/" .. v343 .. "?key=" .. v344 .. "&hwid=" .. v101() .. "&uid=" .. v115() .. "&exec=" .. v106() .. "&plr=" .. v109() .. "&pid=" .. v112())
    local v346 = v13(v345)
    if v12(v346) == "function" then
        return v346()
    else
        task.wait(9000000000)
        error("", 0)
    end
end
local v347 = ""
local v348 = ""
v3._token = v348
v3._slug = v347
v3.MAIN = ""
v3._keyless = false
v3.SetService = function(v349, v350)
    v3._token = tostring(v349 or "")
    v3._slug = tostring(v350 or "")
end
v3.Validate = function(v351)
    return v118(v3._token, v3._slug, tostring(v351 or ""))
end
v348 = "39de3a472f8813d25bfd007f6e5e16d5b3f783407b29a7d3"

function v347(v352)
    if type(v348) ~= "string" or v348 == "" or not bit32 then
        return nil
    elseif v3._token == "" then
        return nil
    else
        local v353, v354, v355 = pcall(function()
            local v356 = bit32.lshift
            local v357 = bit32.rshift
            local v358 = bit32.bnot
            local v359 = bit32.bxor
            local v360 = bit32.bor
            local v361 = bit32.band

            local function v362(v363, v364)
                return v360(v357(v363, v364), v356(v363, 32 - v364)) % 4294967296
            end

            local v365 = {1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298}

            local function v366(v367)
                local v368 = 2773480762
                local v369 = 1013904242
                local v370 = 3144134277
                local v371 = 1779033703
                local v372 = 1541459225
                local v373 = 528734635
                local v374 = 2600822924
                local v375 = 1359893119
                local v376 = #v367
                v367 ..= string.char(128)
                while #v367 % 64 ~= 56 do
                    v367 ..= string.char(0)
                end
                local v377 = v376 * 8
                for v378 = 8, 1, -1 do
                    v367 ..= string.char(v361(v357(v377, (v378 - 1) * 8), 255))
                end
                local v379, v380, v381, v382, v383, v384, v385, v386, v387, v388, v389, v390, v391, v392, v393, v394, v395, v396, v397, v398, v399
                for v400 = 1, #v367, 64 do
                    v379 = {}
                    for v401 = 1, 16 do
                        v380, v381, v382, v383 = v367:byte(v400 + (v401 - 1) * 4, v400 + (v401 - 1) * 4 + 3)
                        v379[v401] = v360(v356(v380, 24), v356(v381, 16), v356(v382, 8), v383) % 4294967296
                    end
                    for v402 = 17, 64 do
                        v384 = v359(v362(v379[v402 - 15], 7), v362(v379[v402 - 15], 18), v357(v379[v402 - 15], 3))
                        v385 = v359(v362(v379[v402 - 2], 17), v362(v379[v402 - 2], 19), v357(v379[v402 - 2], 10))
                        v379[v402] = (v379[v402 - 16] + v384 + v379[v402 - 7] + v385) % 4294967296
                    end
                    v393 = v372
                    v392 = v373
                    v391 = v374
                    v390 = v375
                    v389 = v368
                    v388 = v369
                    v387 = v370
                    v386 = v371
                    for v403 = 1, 64 do
                        v394 = v359(v362(v390, 6), v362(v390, 11), v362(v390, 25))
                        v395 = v359(v361(v390, v391), v361(v358(v390), v392))
                        v396 = (v393 + v394 + v395 + v365[v403] + v379[v403]) % 4294967296
                        v397 = v359(v362(v386, 2), v362(v386, 13), v362(v386, 22))
                        v398 = v359(v361(v386, v387), v361(v386, v388), v361(v387, v388))
                        v399 = (v397 + v398) % 4294967296
                        v393 = v392
                        v392 = v391
                        v391 = v390
                        v390 = (v389 + v396) % 4294967296
                        v389 = v388
                        v388 = v387
                        v387 = v386
                        v386 = (v396 + v399) % 4294967296
                    end
                    v371 = (v371 + v386) % 4294967296
                    v370 = (v370 + v387) % 4294967296
                    v369 = (v369 + v388) % 4294967296
                    v368 = (v368 + v389) % 4294967296
                    v375 = (v375 + v390) % 4294967296
                    v374 = (v374 + v391) % 4294967296
                    v373 = (v373 + v392) % 4294967296
                    v372 = (v372 + v393) % 4294967296
                end

                local function v404(v405)
                    return string.format("%08x", v405)
                end

                return v404(v371) .. v404(v370) .. v404(v369) .. v404(v368) .. v404(v375) .. v404(v374) .. v404(v373) .. v404(v372)
            end

            local function v406(v407)
                return (v407:gsub("..", function(v408)
                    return string.char(tonumber(v408, 16))
                end))
            end

            local function v409(v410, v411)
                if #v410 > 64 then
                    v410 = v406(v366(v410))
                end
                v410 ..= string.rep(string.char(0), 64 - #v410)
                local v412 = ""
                local v413 = ""
                local v414
                for v415 = 1, 64 do
                    v414 = v410:byte(v415)
                    v413 ..= string.char(v359(v414, 92))
                    v412 ..= string.char(v359(v414, 54))
                end
                return v366(v413 .. v406(v366(v412 .. v411)))
            end

            local v416 = tostring(os.time())
            return v409(v348, v3._token .. "." .. tostring(v352) .. "." .. v416), v416
        end)
        if v353 and type(v354) == "string" and type(v355) == "string" then
            return v355, v354
        else
            return nil
        end
    end
end

local function v417(v418)
    local v419 = v100 .. "/r/" .. v3._token .. "/" .. tostring(v418)
    local v420, v421 = v347(v418)
    if v420 and v421 then
        v419 ..= "?ts=" .. v420 .. "&sig=" .. v421
    end
    return v419
end

v3.RelayGet = function(v422)
    return v94(v417(v422))
end
v3.RelayPost = function(v423, v424)
    local v425 = v417(v423)
    if type(v424) == "table" then
        local v426, v427 = pcall(function()
            return game:GetService("HttpService"):JSONEncode(v424)
        end)
        v424 = v426 and v427 or tostring(v424)
    else
        v424 = tostring(v424 or "")
    end
    if v90 then
        local v428, v429 = pcall(v90, {Url = v425, Method = "POST", Body = v424, Headers = {["Content-Type"] = "application/json"}})
        if v428 and type(v429) == "table" then
            return v429.Body or v429.body
        else
            return nil
        end
    else
        return nil
    end
end

local function v430()
    local function v431()
        error("", 0)
    end

    pcall(function()
        v8[v71] = {NAME = "", BTNS = {}, Run = v431, KeyInfo = v431, KeyDuration = v431, Validate = v431, SetKey = v431, SetService = v431, SavedKey = v431, Premium = v431, RelayGet = v431, RelayPost = v431, Load = v431}
    end)
    v9(v8, v71, {
        NAME = v3.NAME,
        BTNS = v3.BTNS,
        Run = function(v432)
            return v3.Run(v432)
        end,
        KeyInfo = function()
            return v3.KeyInfo()
        end,
        KeyDuration = function()
            return v3.KeyDuration()
        end,
        Validate = function(v433)
            return v3.Validate(v433)
        end,
        SetKey = function(v434)
            return v3.SetKey(v434)
        end,
        SetService = function()

        end,
        SavedKey = function()
            return v3.SavedKey()
        end,
        Premium = function()
            return v3.Premium()
        end,
        RelayGet = function(v435)
            return v3.RelayGet(v435)
        end,
        RelayPost = function(v436, v437)
            return v3.RelayPost(v436, v437)
        end,
        Load = function()

        end,
    })
end

v3.SetKey = function(v438)
    v438 = v11(v438 or "")
    v53(v72, v438)
    v430()
    pcall(function()
        if writefile then
            writefile("obscura_key.txt", v438)
        end
    end)
    v4 = v438 ~= "" and v3.Validate(v438) or false
    return v4
end
v3.SavedKey = function()
    local v439, v440 = pcall(function()
        return readfile and isfile and isfile("obscura_key.txt") and readfile("obscura_key.txt") or ""
    end)
    return v439 and v440 or ""
end
v3.GetKeyLink = function()
    local v441 = v3._slug or ""
    local v442 = v100 .. "/key/" .. v441
    if v441 == "" then
        return v442
    else
        local v443, v444 = pcall(function()
            return v94(v100 .. "/klink?s=" .. v441 .. "&hwid=" .. v101() .. "&uid=" .. v115())
        end)
        if v443 and type(v444) == "string" and v444:match("^https?://") then
            return v444
        else
            return v442
        end
    end
end
v3.Load = function(v445)
    v445 = v445 or {}
    local v446 = tostring(v445.token or "")
    local v447 = tostring(v445.slug or "")
    local v448 = tostring(v445.main or "")
    local v449 = tostring(v445.ui_sig or "")
    local v450 = v100 .. "/key/" .. v447
    v3._keyless = v445.keyless and true or false
    v3.SetService(v446, v447)
    v430()
    if v445.custom_ui then
        v3.MAIN = v448
        return v3
    else
        local v451, v452, v453, v454
        if v445.no_gui then
            local v455 = v11(v10(v8, v72) or "")
            v53(v72, v455)
            v4 = true
            v430()
            local v456 = v100 .. "/k/" .. v448 .. "?key=" .. v455 .. "&hwid=" .. v101() .. "&uid=" .. v115() .. "&exec=" .. v106() .. "&plr=" .. v109() .. "&pid=" .. v112()
            local v457 = v94(v456)
            local v458 = v13(v457)
            if v12(v458) == "function" then
                return v458()
            else
                task.wait(9000000000)
                error("", 0)
                v451 = nil
                if v3._keyless then
                    v451 = ""
                else
                    v451 = (v445.new_ui and v128 or v235)(v446, v447, v3.GetKeyLink(), v445.key_prefix)
                    if not v451 then
                        task.wait(9000000000)
                        error("", 0)
                    end
                end
                v53(v72, v451)
                v4 = true
                v430()
                v452 = v100 .. "/k/" .. v448 .. "?key=" .. v451 .. "&hwid=" .. v101() .. "&uid=" .. v115() .. "&exec=" .. v106() .. "&plr=" .. v109() .. "&pid=" .. v112()
                v453 = v94(v452)
                v454 = v13(v453)
                if v12(v454) == "function" then
                    return v454()
                else
                    task.wait(9000000000)
                    error("", 0)
                end
            end
        else
            v451 = nil
            if v3._keyless then
                v451 = ""
            else
                v451 = (v445.new_ui and v128 or v235)(v446, v447, v3.GetKeyLink(), v445.key_prefix)
                if not v451 then
                    task.wait(9000000000)
                    error("", 0)
                end
            end
            v53(v72, v451)
            v4 = true
            v430()
            v452 = v100 .. "/k/" .. v448 .. "?key=" .. v451 .. "&hwid=" .. v101() .. "&uid=" .. v115() .. "&exec=" .. v106() .. "&plr=" .. v109() .. "&pid=" .. v112()
            v453 = v94(v452)
            v454 = v13(v453)
            if v12(v454) == "function" then
                return v454()
            else
                task.wait(9000000000)
                error("", 0)
            end
        end
    end
end
return v3.Load({token = "b1c5002000be8a62b9bb015e8a5985fc", slug = "protonservices", main = "7740f176483105e1727a5d72ca024e7ba689f410d4d1aa03", custom_ui = false, keyless = false, no_gui = false, new_ui = true, key_prefix = "PRTN"})
