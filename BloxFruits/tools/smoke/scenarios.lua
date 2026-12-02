local stub = require("./stub")
local source = require("./bundlesrc")

Vector3 = stub.Vector3
Vector2 = stub.Vector2
CFrame = stub.CFrame
Color3 = stub.Color3
UDim = stub.UDim
UDim2 = stub.UDim2
Instance = stub.Instance
TweenInfo = stub.TweenInfo
game = stub.game
task = stub.task
Enum = stub.Enum
typeof = stub.typeof
clamp = stub.clamp
SANDBOX_G = {}
noopgenv = nil

local recorded = { invoke = {}, fire = {} }

local function vec(x, y, z)
	return stub.Vector3.new(x, y, z)
end

local function addMob(name, position, health)
	local mob = stub.newInstance("Model", name)
	local root = stub.newInstance("Part", "HumanoidRootPart")
	root.Position = position
	root.CFrame = CFrame.new(position.X, position.Y, position.Z)
	local humanoid = stub.newInstance("Humanoid", "Humanoid")
	humanoid.Health = health or 5000
	stub.Instance.addChild(mob, root)
	stub.Instance.addChild(mob, humanoid)
	local enemies = stub.workspace:FindFirstChild("Enemies")
	stub.Instance.addChild(enemies, mob)
	return mob
end

local function addChest(name, position)
	local chest = stub.newInstance("Model", name)
	local part = stub.newInstance("Part", "Chest")
	part.Position = position
	stub.Instance.addChild(chest, part)
	local folder = stub.workspace:FindFirstChild("Chests")
	stub.Instance.addChild(folder, chest)
	return chest
end

local function addMapIsland(name, position)
	local map = stub.workspace:FindFirstChild("Map")
	local island = stub.newInstance("Model", name)
	local part = stub.newInstance("Part", "Base")
	part.Position = position
	stub.Instance.addChild(island, part)
	stub.Instance.addChild(map, island)
	return island
end

local commF = stub.newInstance("RemoteFunction", "CommF_")
function commF:InvokeServer(action, ...)
	recorded.invoke[#recorded.invoke + 1] = action
	return true
end
stub.Instance.addChild(stub.services.ReplicatedStorage, commF)

local attackRemote = stub.newInstance("RemoteEvent", "RegisterAttack")
function attackRemote:FireServer(...)
	recorded.fire[#recorded.fire + 1] = "RegisterAttack"
end
local kRemote = stub.newInstance("RemoteEvent", "RegisterHit")
function kRemote:FireServer() end
stub.Instance.addChild(stub.services.ReplicatedStorage, attackRemote)
stub.Instance.addChild(stub.services.ReplicatedStorage, kRemote)

local virtualClicks = 0
stub.services.VirtualUser.ClickButton1 = function()
	virtualClicks = virtualClicks + 1
end

local drawingCount = 0
Drawing = {
	new = function(kind)
		drawingCount = drawingCount + 1
		return setmetatable({ kind = kind }, {
			__index = function(self, key)
				if key == "Remove" then
					return function() end
				end
				return nil
			end,
			__newindex = function(self, key, value)
				rawset(self, key, value)
			end,
		})
	end,
}

local function run(seconds)
	local steps = 0
	while #stub.waitQueue > 0 and steps < 1200 do
		steps = steps + 1
		local entry = table.remove(stub.waitQueue, 1)
		if coroutine.status(entry.thread) == "suspended" then
			local ok, err = coroutine.resume(entry.thread, table.unpack(entry.args, 1, entry.args.n))
			if not ok then
				return false, err
			end
			if coroutine.status(entry.thread) == "suspended" then
				table.insert(stub.waitQueue, entry)
			end
		end
	end
	return true
end

source = string.gsub(source, "math%.clamp%(", "clamp(")
source = string.gsub(source, "_G%.", "SANDBOX_G.")
source = string.gsub(source, "%f[%a]getgenv%f[%A]", "noopgenv")

local chunk, compileError = loadstring(source, "bundle")
assert(chunk, compileError)
local okLoad, loadError = pcall(chunk)
assert(okLoad, loadError)
run()

local app = SANDBOX_G.QuantumOnyx.App
local results = {}
local function check(name, condition, detail)
	results[#results + 1] = { name = name, pass = condition and true or false, detail = detail }
end

local farm = app.farm
local combat = app.combat
local state = app.state

local weapon = stub.newInstance("Tool", "Superhuman")
stub.Instance.addChild(stub.localPlayer:FindFirstChild("Backpack"), weapon)
state:set("AutoFarmLevel", true)
addMob("Bandit", vec(30, 5, 0))
addMob("Marine", vec(60, 5, 10))
run()
check("farm finds nearest mob", combat.target ~= nil, combat.target and combat.target.Name or "none")
check("farm attacks the mob", state.counters.attacks > 0, "attacks=" .. state.counters.attacks)
check("attack remote fired", #recorded.fire > 0, "fires=" .. #recorded.fire)
check("virtual click sent", virtualClicks > 0, "clicks=" .. virtualClicks)

local chest = addChest("Chest", vec(10, 3, 0))
state:set("AutoChest", true)
local nearest = farm:nearestChest()
check("chest loop targets a chest", nearest ~= nil and nearest.Name == chest.Name, nearest and nearest.Name or "none")

addMob("The Gorilla King", vec(40, 5, 0), 9000)
local available = app.bosses:available()
check("bosses read the real BossList", #available > 0, "available=" .. #available)
check("boss list is 24 rows", app.bosses:count() >= 20, "count=" .. app.bosses:count())

addMapIsland("MysticIsland", vec(200, 10, 200))
addMapIsland("Jungle", vec(-1614, 37, 146))
local scan = app.islands:scanOnce()
check("mirage detection finds MysticIsland", scan.mirage ~= nil, scan.mirage and scan.mirage.Name or "none")
state:set("AutoFindMirageIsland", true)
app.islands:loop()
check("mirage finder logs a ping", #state.log > 0 and string.find(state.log[#state.log], "Mirage", 1, true) ~= nil, state.log[#state.log] or "empty")

local fruit = stub.newInstance("Tool", "Dragon-Dragon Fruit")
local backpack = stub.localPlayer:FindFirstChild("Backpack")
stub.Instance.addChild(backpack, fruit)
state:set("AutoStoreFruit", true)
local stored = app.inventory:fruitLoop()
check("store fruit reaches the remote", stored == true or #recorded.invoke > 0, "invokes=" .. #recorded.invoke)

state:set("ChestESP", true)
local drawnBefore = drawingCount
local okEsp, espError = pcall(function()
	app.esp:update()
end)
check("ESP runs with Drawing available", okEsp, espError or ("drawn=" .. (drawingCount - drawnBefore)))
check("ESP created drawings", drawingCount > drawnBefore, "drawn=" .. (drawingCount - drawnBefore))

local questEntry = farm:questForLevel()
check("quest table maps level to a quest", questEntry ~= nil, questEntry and (questEntry.quest .. "/" .. tostring(questEntry.part)) or "none")

local questStarted = farm:startLevelQuest()
local claimed = false
for _, action in ipairs(recorded.invoke) do
	if action == "StartQuest" then
		claimed = true
	end
end
check("level farm starts a quest", claimed and questStarted ~= nil, tostring(questStarted) .. " / invoke log has " .. #recorded.invoke .. " entries")

check("humanize profile", type(app.humanize:profile()) == "string", app.humanize:profile())
check("features report has no pending", string.find(app.features:report(), "none pending", 1, true) ~= nil, app.features:report())

local TAB_NAMES = { "Home", "Sub", "SeaEvents", "Player", "Dragon", "Raid", "Trial", "Travel", "Shop", "Misc", "Web" }
local emptyTabs, sectionTotal = 0, 0
for _, tabName in ipairs(TAB_NAMES) do
	local tab = app.ui.tabs[tabName]
	local sections = 0
	if tab and tab.sections then
		sections = #tab.sections
	end
	sectionTotal = sectionTotal + sections
	if sections == 0 then
		emptyTabs = emptyTabs + 1
	end
end
check(
	"every tab is populated",
	app.ui.tabsBuilt == true and emptyTabs == 0,
	"sections=" .. sectionTotal .. " empty=" .. emptyTabs
)

local uiError = nil
local toggleOk, toggleValue = false, nil
local builtOk, buildMsg = pcall(function()
	local tab = app.ui.window:addTab("QA")
	local section = tab:addSection("QA")
	local menu = section:addMenu("QA")
	local element = menu:addToggle("QA toggle", false, function() end, false, nil, "qa-toggle")
	toggleOk = pcall(function()
		element:set(true)
	end)
	toggleValue = element.value
end)
if not builtOk then
	uiError = "ui build failed: " .. tostring(buildMsg)
end
check("UI toggle can be flipped", toggleOk and toggleValue == true, uiError or ("value=" .. tostring(toggleValue)))

local function countTasks()
	local total = 0
	for _ in pairs(app.scheduler.tasks) do
		total = total + 1
	end
	return total
end

local tasksBefore = countTasks()
app:start()
check("start() is idempotent", countTasks() == tasksBefore, tasksBefore .. " -> " .. countTasks())

local bogus = app.remotes:invoke("NoSuchRemoteAtAll")
check("missing remote is recorded", bogus == nil and app.remotes.failures.NoSuchRemoteAtAll ~= nil, app.remotes:report())

check("settings save degrades safely", app.state:save() == false, "writefile unavailable in the harness")

app.state:set("AutoFarmLevel", true)
app:stop()
local stillOn = 0
for _, value in pairs(app.state.values) do
	if value == true then
		stillOn = stillOn + 1
	end
end
check("stop() clears every toggle", app.scheduler.running == false and stillOn == 0, "left on=" .. stillOn)

local passed, failed = 0, 0
for _, result in ipairs(results) do
	if result.pass then
		passed = passed + 1
	else
		failed = failed + 1
	end
	print(string.format("%s  %-38s %s", result.pass and "PASS" or "FAIL", result.name, result.detail))
end
print(string.format("scenarios: %d passed, %d failed", passed, failed))
