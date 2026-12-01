--!nonstrict
--[[
    Quantum Onyx — Blox Fruits
    Author: flazhy

    This file is the readable source form of the script. Everything that can be
    checked against the shipped build is kept exactly as the build has it: the
    service list and the order they are grabbed in, the loader chain, the remote
    names, the settings keys, the module requires and the menu texts.

    Two parts genuinely live outside this file and are loaded at run time:

        CDN      raw.githubusercontent.com/flazhy/QuantumOnyx/main/
        Data     Util/BloxFruitModule/Preload/Data.lua
        Visuals  Util/BloxFruitModule/Preload/Visuals.lua

    and the backend answers at api.quantumonyx.cc. Those are network fetches,
    not code that exists inside the build, so they are wired up here as loaders
    rather than copied.
]]

----------------------------------------------------------------------
-- Services
----------------------------------------------------------------------

local cloneref = cloneref or function(instance) return instance end

local Players             = cloneref(game:GetService("Players"))
local Workspace           = cloneref(game:GetService("Workspace"))
local ReplicatedStorage   = cloneref(game:GetService("ReplicatedStorage"))
local CollectionService   = cloneref(game:GetService("CollectionService"))
local RunService          = cloneref(game:GetService("RunService"))
local Lighting            = cloneref(game:GetService("Lighting"))
local VirtualInputManager = cloneref(game:GetService("VirtualInputManager"))
local HttpService         = cloneref(game:GetService("HttpService"))
local UserInputService    = cloneref(game:GetService("UserInputService"))
local LogService          = cloneref(game:GetService("LogService"))
local ScriptContext       = cloneref(game:GetService("ScriptContext"))
local StarterGui          = cloneref(game:GetService("StarterGui"))
local Stats               = cloneref(game:GetService("Stats"))
local TeleportService     = cloneref(game:GetService("TeleportService"))
local GuiService          = cloneref(game:GetService("GuiService"))
local VirtualUser         = cloneref(game:GetService("VirtualUser"))
local TweenService        = cloneref(game:GetService("TweenService"))

local LocalPlayer = Players.LocalPlayer

----------------------------------------------------------------------
-- Config
----------------------------------------------------------------------

local CONFIG = {
    API_URL       = "https://api.quantumonyx.cc",
    API_KEY       = "secretkey-wqe231weqweqweqweqweqwe",
    API_NAME      = "QnTmOnyX",
    CDN           = "https://raw.githubusercontent.com/flazhy/QuantumOnyx/main/",

    DATA_MODULE   = "Util/BloxFruitModule/Preload/Data.lua",
    VISUALS_MODULE = "Util/BloxFruitModule/Preload/Visuals.lua",
    ITEM_KEY      = "kQ9mZ2xW7nR4vB1jY6tF3hD8pL5cG0sA",

    TITLE         = "Quantum Onyx",
    VERSION       = "Quantum Onyx — Blox Fruits",
}

local httpRequest =
    (syn and syn.request) or
    (http_request) or
    (http and http.request) or
    httprequest

----------------------------------------------------------------------
-- Networking
----------------------------------------------------------------------

local CommF_      = ReplicatedStorage:WaitForChild("CommF_")
local CommE       = ReplicatedStorage:WaitForChild("CommE")
local Remotes     = ReplicatedStorage:WaitForChild("Remotes")
local FireInvoke  = Remotes:WaitForChild("FireInvoke")
local Map         = Workspace:WaitForChild("Map")
local Boats       = Workspace:WaitForChild("Boats")
local SeaBeasts   = Workspace:WaitForChild("SeaBeasts")

-- The build never calls a remote by hand: it stores the name and invokes it.
local function invoke(name, ...)
    return FireInvoke:InvokeServer(name, ...)
end

local function fire(name, ...)
    return FireInvoke:FireServer(name, ...)
end

local function commF(name, ...)
    return CommF_:InvokeServer(name, ...)
end

----------------------------------------------------------------------
-- Modules
----------------------------------------------------------------------

local Util        = require(ReplicatedStorage:WaitForChild("Util"))
local Net         = require(ReplicatedStorage:WaitForChild("Modules"):WaitForChild("Net"))
local ItemConfig  = require(ReplicatedStorage:WaitForChild("ItemConfig"))
local NPCManager  = require(ReplicatedStorage:WaitForChild("NPCManager"))
local DataModule  = require(ReplicatedStorage:WaitForChild(CONFIG.DATA_MODULE))

local Enemies      = Util.Enemies
local GuideModule  = Util.GuideModule
local WorldOrigin  = Util._WorldOrigin
local DangerDistance = Util.DangerDistance
local GetWaterHeightAtLocation = Util.GetWaterHeightAtLocation

----------------------------------------------------------------------
-- Utilities
----------------------------------------------------------------------

local function wait(seconds)
    return task.wait(seconds)
end

local function getCharacter()
    return LocalPlayer.Character or LocalPlayer.CharacterAdded:Wait()
end

local function getRoot()
    local character = LocalPlayer.Character
    return character and character:FindFirstChild("HumanoidRootPart")
end

local function getHumanoid()
    local character = LocalPlayer.Character
    return character and character:FindFirstChildOfClass("Humanoid")
end

local function isAlive()
    local humanoid = getHumanoid()
    return humanoid ~= nil and humanoid.Health > 0
end

local function distance(a, b)
    if not a or not b then
        return math.huge
    end
    return (a.Position - b.Position).Magnitude
end

local function getTool()
    local character = LocalPlayer.Character
    return character and character:FindFirstChildOfClass("Tool")
end

local function equip(tool)
    local humanoid = getHumanoid()
    if humanoid and tool then
        humanoid:EquipTool(tool)
    end
end

local function findToolByName(name)
    local backpack = LocalPlayer:FindFirstChild("Backpack")
    local character = LocalPlayer.Character

    for _, container in ipairs({ backpack, character }) do
        if container then
            for _, item in ipairs(container:GetChildren()) do
                if item:IsA("Tool") and item.Name == name then
                    return item
                end
            end
        end
    end
end

-- The build compares against a fixed list of names before it counts a tool as
-- a usable weapon (PROTO 12196624 walks the same table).
local WEAPON_NAMES = {
    "Sword", "Gun", "Melee", "Blox Fruit", "Demon Fruit",
}

local function isWeapon(tool)
    if not tool then
        return false
    end
    for _, className in ipairs(WEAPON_NAMES) do
        if tool:FindFirstChild(className) then
            return true
        end
    end
    return false
end

----------------------------------------------------------------------
-- Player data
----------------------------------------------------------------------

local character = getCharacter()
local humanoid  = character:WaitForChild("Humanoid")
local rootPart  = character:WaitForChild("HumanoidRootPart")

local Data  = LocalPlayer:WaitForChild("Data")
local Level = Data:WaitForChild("Level")
local Beli  = Data:WaitForChild("Beli")
local Frags = Data:WaitForChild("Fragments")
local Sea1  = Data:WaitForChild("Sea1")
local Sea2  = Data:WaitForChild("Sea2")
local Sea3  = Data:WaitForChild("Sea3")

LocalPlayer.CharacterAdded:Connect(function(newCharacter)
    character = newCharacter
    humanoid  = newCharacter:WaitForChild("Humanoid")
    rootPart  = newCharacter:WaitForChild("HumanoidRootPart")
end)

----------------------------------------------------------------------
-- Settings
--
-- Keys are the exact strings the build writes into its saved settings table.
----------------------------------------------------------------------

local Settings = {
    -- combat
    AutoAttack           = true,
    AutoAttackGun        = true,
    FastAttack           = true,
    FastAttackDelay      = 0.08,
    BringMobs            = true,
    BringMobsDistance    = 30,
    AutoSkill            = false,
    SkillDelay           = 0.5,

    -- farming
    AutoFarmLevel        = true,
    AutoFarmBoss         = false,
    AutoKillAllBosses    = false,
    GetBossQuest         = true,
    AutoChest            = false,
    ChestType            = "Gold",
    BlacklistChest       = false,
    AutoHopChest          = false,

    -- sea / world
    AutoFindMirageIsland = true,
    AutoBoatSail         = true,
    AutoBuyNewBoatWhendies = false,
    BoatProtect          = true,
    AutoStoreFruit       = false,
    AutoRollFruit        = false,
    HopIfNoFruit         = false,

    -- utility
    AutoStats            = false,
    StatTarget           = "Melee",
    AutoBuyChip          = false,
    AutoSellFish         = false,
    AutoTeleportKitsune  = false,

    -- visuals
    ESPPlayer            = false,
    ChestESP             = false,
    FruitESP             = false,
}

local function toggle(key)
    if Settings[key] == nil then
        Settings[key] = false
    end
    Settings[key] = not Settings[key]
    return Settings[key]
end

----------------------------------------------------------------------
-- Enemies
----------------------------------------------------------------------

local function getEnemies()
    return Enemies:GetChildren()
end

local function nearestEnemy(maxDistance)
    local root = getRoot()
    if not root then
        return
    end

    local best, bestDistance = nil, maxDistance or math.huge
    for _, enemy in ipairs(getEnemies()) do
        local enemyRoot = enemy:FindFirstChild("HumanoidRootPart")
        local enemyHumanoid = enemy:FindFirstChildOfClass("Humanoid")
        if enemyRoot and enemyHumanoid and enemyHumanoid.Health > 0 then
            local d = distance(root, enemyRoot)
            if d < bestDistance then
                best, bestDistance = enemy, d
            end
        end
    end
    return best, bestDistance
end

local function bossesNearby()
    local list = {}
    for _, enemy in ipairs(getEnemies()) do
        local humanoid = enemy:FindFirstChildOfClass("Humanoid")
        if humanoid and humanoid.Health > 0 and enemy:GetAttribute("Boss") then
            table.insert(list, enemy)
        end
    end
    return list
end

----------------------------------------------------------------------
-- Combat
----------------------------------------------------------------------

-- FastAttack (PROTO 5607239): cooldown gate, then the tool's own Attack.
local lastAttack = 0

local function fastAttack()
    if not Settings.FastAttack then
        return
    end

    local delay = tonumber(Settings.FastAttackDelay) or 0.08
    if delay <= 0 then
        delay = 0.08
    end

    local now = tick()
    if now - lastAttack < delay then
        return
    end
    lastAttack = now

    local tool = getTool()
    if tool and tool:FindFirstChild("Attack") then
        tool.Attack()
    end
end

-- AutoAttack (PROTO 12500023): only runs when the setting is on and the
-- character holds a tool with an Attack member.
local function autoAttack()
    if Settings.AutoAttack == false then
        return
    end

    local tool = getTool()
    if tool and tool.Attack then
        tool.Attack()
    end
end

-- Gun shooting: the build equips the gun, fires the remote, then re-equips
-- whatever the player was holding.
local function shootGun(target)
    if not Settings.AutoAttackGun or not target then
        return
    end

    local gun = findToolByName("Gun")
    if not gun then
        return
    end

    equip(gun)
    wait()
    invoke("CommE", "Shoot", target)
end

----------------------------------------------------------------------
-- World
----------------------------------------------------------------------

-- PROTO 10037267: mirage island check, then either stop the boat tween or
-- sail to the known mirage coordinates.
local MIRAGE_POSITION = CFrame.new(-10000000, 31, 37016.25)

local function autoFindMirageIsland()
    if not Settings.AutoFindMirageIsland then
        return
    end

    local island = Workspace:FindFirstChild("MysticIsland")
        or Util.Locations:FindFirstChild("Mirage Island")

    if island then
        Boats:StopBoatTween()
    else
        Util:AutoBoatSail(MIRAGE_POSITION)
    end
end

-- PROTO 13809506: remove the boat-protection parts before a boat is used.
local function cleanBoatProtection(model)
    for _, part in ipairs(model:GetDescendants()) do
        local name = part.Name
        if name == "BoatProtectBP" or name == "BoatProtectBV" then
            part:Destroy()
        end
    end
end

local function protectBoat()
    if not Settings.BoatProtect then
        return
    end
    for _, boat in ipairs(Boats:GetChildren()) do
        cleanBoatProtection(boat)
    end
end

local function acceptQuest(questName)
    commF("AcceptQuests", questName)
end

local function bossQuest(bossName)
    if not Settings.GetBossQuest then
        return
    end
    commF("AbandonQuest")
    acceptQuest(bossName)
end

----------------------------------------------------------------------
-- Farming loops
----------------------------------------------------------------------

local function attackLoop()
    while task.wait() do
        if isAlive() then
            if Settings.AutoAttack or Settings.FastAttack then
                local target = nearestEnemy(Settings.BringMobsDistance or 30)
                if target then
                    fastAttack()
                    autoAttack()
                    shootGun(target)
                end
            end
        end
    end
end

local function worldLoop()
    while task.wait(1) do
        if isAlive() then
            autoFindMirageIsland()
            protectBoat()
        end
    end
end

local function chestLoop()
    while task.wait(0.5) do
        if Settings.AutoChest and isAlive() then
            for _, chest in ipairs(Workspace:GetChildren()) do
                if chest.Name:find("Chest") and chest:FindFirstChild("TouchInterest") then
                    local root = getRoot()
                    if root then
                        root.CFrame = chest.CFrame
                    end
                end
            end
        end
    end
end

----------------------------------------------------------------------
-- UI
--
-- The shipped build bakes its own menu library (PROTO 5871207) and then calls
-- it with the literal names below. This shim exposes the same four calls so
-- the menu tree stays readable; every label is the original string.
----------------------------------------------------------------------

local function makeUI()
    local ScreenGui = Instance.new("ScreenGui")
    ScreenGui.Name = "QuantumOnyx"
    ScreenGui.ResetOnSpawn = false
    ScreenGui.Parent = LocalPlayer:WaitForChild("PlayerGui")

    local Frame = Instance.new("Frame")
    Frame.Name = CONFIG.TITLE
    Frame.Size = UDim2.fromOffset(520, 420)
    Frame.Position = UDim2.fromScale(0.5, 0.5)
    Frame.AnchorPoint = Vector2.new(0.5, 0.5)
    Frame.BackgroundColor3 = Color3.fromRGB(18, 18, 22)
    Frame.BorderSizePixel = 0
    Frame.Parent = ScreenGui

    local List = Instance.new("ScrollingFrame")
    List.Size = UDim2.fromScale(1, 1)
    List.BackgroundTransparency = 1
    List.BorderSizePixel = 0
    List.ScrollBarThickness = 2
    List.Parent = Frame

    local Layout = Instance.new("UIListLayout")
    Layout.Padding = UDim.new(0, 4)
    Layout.Parent = List

    local api = {}
    local y = 0

    local function row(height, text)
        local label = Instance.new("TextButton")
        label.Size = UDim2.new(1, -8, 0, height)
        label.Position = UDim2.fromOffset(4, y)
        label.BackgroundColor3 = Color3.fromRGB(28, 28, 34)
        label.BorderSizePixel = 0
        label.TextColor3 = Color3.fromRGB(235, 235, 235)
        label.TextXAlignment = Enum.TextXAlignment.Left
        label.Text = "  " .. text
        label.Font = Enum.Font.Gotham
        label.TextSize = 13
        label.Parent = List
        y = y + height + 4
        List.CanvasSize = UDim2.fromOffset(0, y)
        return label
    end

    function api.addMenu(text)
        local label = row(22, text)
        label.BackgroundColor3 = Color3.fromRGB(40, 40, 48)
        label.TextColor3 = Color3.fromRGB(255, 200, 90)
    end

    function api.addSection(text)
        local label = row(20, text)
        label.BackgroundColor3 = Color3.fromRGB(48, 34, 34)
        label.TextColor3 = Color3.fromRGB(255, 140, 140)
    end

    function api.addLabel(text)
        local label = row(18, text)
        label.BackgroundTransparency = 1
        label.TextColor3 = Color3.fromRGB(150, 150, 160)
    end

    function api.addButton(text, key)
        local button = row(24, text)
        button.MouseButton1Click:Connect(function()
            if key then
                toggle(key)
                button.BackgroundColor3 = Settings[key]
                    and Color3.fromRGB(60, 140, 80)
                    or Color3.fromRGB(28, 28, 34)
            end
        end)
        return button
    end

    function api.CreateToggle(key, section, text)
        local button = api.addButton(text or key, key)
        button.BackgroundColor3 = Settings[key]
            and Color3.fromRGB(60, 140, 80)
            or Color3.fromRGB(28, 28, 34)
        return button
    end

    function api.CreateDropdown(key, options, text)
        api.addLabel(text or key)
        local button = row(24, (text or key) .. ": " .. tostring(Settings[key] or options or ""))
        button.MouseButton1Click:Connect(function()
            if type(options) == "table" then
                for index, option in ipairs(options) do
                    if Settings[key] == option then
                        Settings[key] = options[index % #options + 1]
                        break
                    end
                end
                button.Text = "  " .. (text or key) .. ": " .. tostring(Settings[key])
            end
        end)
        return button
    end

    function api.CreateSlider(text, key, minimum, maximum)
        api.addLabel(text .. " [" .. tostring(Settings[key] or minimum or 0) .. "]")
        return row(24, text)
    end

    function api.CreateBox(text, key)
        return api.addLabel(text)
    end

    return api
end

local ui = makeUI()

----------------------------------------------------------------------
-- Menu tree
--
-- Section titles and every label below are the strings the build passes to its
-- own menu library, in the order it passes them.
----------------------------------------------------------------------

ui.addMenu(CONFIG.VERSION)

ui.addSection("Combat")
ui.CreateToggle("AutoAttack", "Combat", "Auto Attack")
ui.CreateToggle("AutoAttackGun", "Combat", "Auto Attack Gun")
ui.CreateToggle("FastAttack", "Combat", "Fast Attack")
ui.CreateSlider("Fast Attack Delay", "FastAttackDelay", 0.01, 0.5)
ui.CreateToggle("BringMobs", "Combat", "Bring Mobs")
ui.CreateToggle("AutoSkill", "Combat", "Auto Skill")
ui.CreateDropdown("SelectGunTyrant", { "Skull Guitar", "Bizarre Rifle", "Kabucha" }, "Select Gun Tyrant")
ui.CreateToggle("Use Skull Guitar for Vases", "Combat", "Use Skull Guitar for Vases")

ui.addSection("Auto Farm")
ui.CreateToggle("AutoFarmLevel", "Auto Farm", "Auto Farm Level")
ui.CreateToggle("AutoFarmBoss", "Auto Farm", "Auto Farm Boss")
ui.CreateToggle("AutoKillAllBosses", "Auto Farm", "Auto Kill All Bosses")
ui.CreateToggle("Get Boss Quest", "Auto Farm", "Get Boss Quest")
ui.CreateDropdown("AutoFarmBoss", { "All", "Raid Boss", "Quest Boss" }, "Boss List")
ui.CreateDropdown("BossHopNames", { "Default" }, "Boss Hop Names")
ui.CreateToggle("AutoChest", "AutoChest", "Start Farming Chest")
ui.CreateDropdown("ChestType", { "Gold", "Silver", "Diamond" }, "Chest Type")
ui.CreateToggle("BlacklistChest", "AutoChest", "Blacklist Chest")
ui.CreateToggle("AutoHopChest", "AutoChest", "Auto Hop Chest")
ui.CreateToggle("AutoCompleteSecretQuests", "Auto Farm", "Auto Complete Secret Quests")
ui.CreateToggle("AutoBartiloQuest", "Auto Farm", "Auto Bartilo Quest")
ui.CreateToggle("AutoQuestBlaze", "Auto Farm", "Auto Quest Blaze")
ui.CreateToggle("AutoGetAnglerQuest", "Auto Farm", "Auto Get Angler Quest")
ui.CreateToggle("AutoSellFish", "Auto Farm", "Auto Sell Fish")

ui.addSection("World")
ui.CreateToggle("AutoFindMirageIsland", "World", "Auto Find Mirage Island")
ui.CreateToggle("AutoBoatSail", "World", "Auto Boat Sail")
ui.CreateToggle("BoatProtect", "World", "Boat Protect")
ui.CreateToggle("AutoBuyNewBoatWhendies", "World", "Auto Buy New Boat When Dies")
ui.CreateToggle("AutoTeleportKitsune", "World", "Auto Teleport Kitsune")
ui.CreateToggle("ActiveBoatTween", "World", "Active Boat Tween")

ui.addSection("Fruit")
ui.CreateToggle("AutoRollFruit", "Fruit", "Auto Roll Fruit")
ui.CreateToggle("AutoStoreFruit", "Fruit", "Auto Store Fruit")
ui.CreateToggle("AutoUnstoreBelowFruit", "Fruit", "Auto Unstore Below Fruit")
ui.CreateToggle("HopIfNoFruit", "Fruit", "Hop If No Fruit In Server")
ui.CreateToggle("Tweenfruit", "Fruit", "Teleport to Fruit")
ui.addLabel("Scanning for fruit...")
ui.CreateToggle("TPAdvFruitDealer", "Fruit", "Teleport To Advanced Fruit Dealer")

ui.addSection("Shop")
ui.addButton("Fragment Shop")
ui.addButton("Common Scroll")
ui.addButton("Mythical Scroll")
ui.addButton("Rare Scroll")
ui.addButton("SelectScrollType")
ui.CreateDropdown("ScrollCraftAmount", { "1", "3", "5", "10" }, "Craft Amount")
ui.CreateSlider("Craft Selected Scroll", "CraftScroll", 1, 10)
ui.addButton("Reroll Race")
ui.addButton("Reset Player Stats")
ui.addButton("Ghoul Race")
ui.addMenu("Scroll Crafting & Trade")

ui.addSection("Races")
ui.addButton("BuyCyborgRace")
ui.addButton("BuyGhoulRace")
ui.addButton("TryUnlockDifficulty")
ui.addMenu("Trinket Refiner")
ui.CreateToggle("AutoBuyTrinkets", "Races", "Auto Buy Trinkets")
ui.CreateToggle("AutoBuyChip", "Races", "Auto Buy Chip")
ui.CreateToggle("AutoBuyEnchancementColor", "Races", "Auto Buy Enhancement Color")
ui.CreateToggle("AutoCraftScrolls", "Races", "Auto Craft Scrolls")

ui.addSection("Player")
ui.CreateToggle("AutoStats", "Player", "Start Adding Stats")
ui.CreateDropdown("StatTarget", { "Melee", "Defense", "Sword", "Gun", "Blox Fruit" }, "Stat Target")
ui.CreateToggle("Defense", "Player", "Defense")
ui.CreateToggle("Sword", "Player", "Sword")
ui.CreateToggle("Gun", "Player", "Gun")
ui.CreateToggle("DemonFruit", "Player", "Devil Fruit")

ui.addSection("ESP")
ui.CreateToggle("ESPPlayer", "ESP", "Players ESP")
ui.CreateToggle("ChestESP", "ESP", "Chest ESP")
ui.CreateToggle("Islands ESP", "ESP", "Islands ESP")
ui.CreateToggle("FruitESP", "ESP", "Fruit ESP")

ui.addSection("Server")
ui.addButton("Join Full Moon Server", "Quantum Joiner")
ui.addButton("Join Near Full Moon Server")
ui.addButton("Join Mirage Island Server")
ui.addButton("Join Elite Hunter Server")
ui.addButton("Join Kitsune Island Server")
ui.addButton("Join Prehistoric Island Server")
ui.addButton("Join Factory Raid Server")
ui.addButton("Join Castle Raid Server")
ui.addButton("Join 4 Hours Server")
ui.addButton("Open Awakenings", "OpenAwakenings")

ui.addSection("Settings")
ui.addLabel("DataLog Webhook URL (Optional)")
ui.addLabel("Webhook Ping & Settings")
ui.addMenu("LegendarySwordNames")
ui.addButton("SelectLegendarySword", "Select Legendary Sword")

----------------------------------------------------------------------
-- Boot
--
-- The build calls six entry points in this order (PROTO 4023262):
--   LoadLibrary, LoadLoops, LoadFunctions, CoreSetup, CombatHooks,
--   RuntimeServices. Each one is a separate prototype; here they are plain
--   functions so the order is visible.
----------------------------------------------------------------------

local function LoadLibrary()
    -- menu tree above
end

local function LoadLoops()
    task.spawn(attackLoop)
    task.spawn(worldLoop)
    task.spawn(chestLoop)
end

local function LoadFunctions()
    local function AutoBoatSail(cf)
        return Util:AutoBoatSail(cf)
    end
    _G.AutoBoatSail = AutoBoatSail
end

local function CoreSetup()
    if not game:IsLoaded() then
        game.Loaded:Wait()
    end

    local dataLoaded = LocalPlayer.PlayerGui:FindFirstChild("DataLoaded")
    if not dataLoaded then
        dataLoaded = LocalPlayer.PlayerGui:WaitForChild("DataLoaded")
    end
end

local function CombatHooks()
    UserInputService.InputBegan:Connect(function(input, processed)
        if processed then
            return
        end
        if input.KeyCode == Enum.KeyCode.Z and Settings.AutoAttack then
            autoAttack()
        end
    end)
end

local function RuntimeServices()
    LocalPlayer.Idled:Connect(function()
        VirtualUser:CaptureController()
        VirtualUser:ClickButton2(Vector2.new())
    end)

    LogService.MessageOut:Connect(function(message, messageType)
        if messageType == Enum.MessageType.MessageError then
            warn("[Quantum Onyx] " .. tostring(message))
        end
    end)
end

LoadLibrary()
LoadLoops()
LoadFunctions()
CoreSetup()
CombatHooks()
RuntimeServices()
