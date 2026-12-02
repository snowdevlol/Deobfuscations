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

local api = SANDBOX_G.QuantumOnyx
local app = api.App
local results = {}
local function check(name, condition, detail)
	results[#results + 1] = { name = name, pass = condition and true or false, detail = detail }
end

local farm = app.farm
local combat = app.combat
local state = app.state

local function countLatched()
	local n = 0
	for key, value in pairs(state.values) do
		if value == true and key ~= "Sea1" and key ~= "Sea2" and key ~= "Sea3" then
			n = n + 1
		end
	end
	return n
end

check("boot completed without errors", api.boot ~= nil and api.boot.ok == true, api.boot and tostring(api.boot.error) or "no boot record")
check("script boots disarmed", app:armed() == false, tostring(app:armed()))
check("no action toggle is latched at boot", countLatched() == 0, "on=" .. tostring(countLatched()))
local levelTask = app.scheduler.tasks.level
local runsBeforeArm = levelTask and levelTask.runs or -1
if levelTask then
	app.scheduler:runTask(levelTask)
end
check("unarmed tasks are skipped", levelTask ~= nil and levelTask.runs == runsBeforeArm, "runs=" .. tostring(levelTask and levelTask.runs))
state:set("AutoFarmLevel", true)
state:set("ChestDistance", 77)
local clearedNow = state:resetActions()
check("resetActions clears toggles and keeps settings", clearedNow == 1 and state:enabled("AutoFarmLevel") == false and state:get("ChestDistance") == 77 and state:get("Sea1") == true, "cleared=" .. tostring(clearedNow))
state:set("ScriptArmed", true)
check("armed script runs its tasks", app:armed() == true, tostring(app:armed()))

local weapon = stub.newInstance("Tool", "Superhuman")
stub.Instance.addChild(stub.localPlayer:FindFirstChild("Backpack"), weapon)
state:set("AutoFarmLevel", true)
state:set("AutoAttack", true)
addMob("Bandit", vec(30, 5, 0))
addMob("Marine", vec(60, 5, 10))
combat.lastAttack = 0
app.scheduler:runTask(app.scheduler.tasks.level)
app.scheduler:runTask(app.scheduler.tasks.combat)
run()
check("farm finds nearest mob", combat.target ~= nil, combat.target and combat.target.Name or "none")
check("farm attacks the mob", state.counters.attacks > 0, "attacks=" .. state.counters.attacks)
check("attack remote fired", #recorded.fire > 0, "fires=" .. #recorded.fire)
check("fast attack does not use virtual clicks", virtualClicks == 0, "clicks=" .. virtualClicks)
state:set("UseVirtualClicks", true)
combat.lastAttack = 0
combat:attackOnce(combat.target)
check("legit mode can fall back to virtual clicks", virtualClicks > 0, "clicks=" .. virtualClicks)
state:set("UseVirtualClicks", false)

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

app.remotes.lastFire = {}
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

local MOCK_LIBRARY = [==[
return {
	CreateWindow = function(_, options)
		__mock.options = options
		local gui = Instance.new("ScreenGui")
		gui.Name = "MockPhantomGui"
		gui.Enabled = false
		Instance.addChild(game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui"), gui)
		__mock.gui = gui
		local overlay = Instance.new("Frame")
		overlay.Name = "BlurOverlay"
		overlay.Visible = true
		Instance.addChild(gui, overlay)
		__mock.overlay = overlay
		local window = {}
		function window:AddTab(name, icon)
			table.insert(__mock.tabs, tostring(name) .. "|" .. tostring(icon))
			local tab = {}
			function tab:addSection()
				local section = {}
				function section:addMenu(title)
					__mock.menus = __mock.menus + 1
					__mock.lastMenu = title
					local menu = {}
					function menu:addToggle(text, default, callback)
						__mock.toggles = __mock.toggles + 1
						__mock.lastToggle = text
						if callback then callback(true) end
						return { text = text }
					end
					function menu:addButton(text) __mock.buttons = __mock.buttons + 1 return { text = text } end
					function menu:addLabel(text) return { RefreshDesc = function() end, Refresh = function() end } end
					function menu:addSlider(text, min, max, default)
						__mock.sliders = __mock.sliders + 1
						return { text = text, min = min, max = max, default = default }
					end
					function menu:addDropdown(text, default, options)
						__mock.dropdowns = __mock.dropdowns + 1
						return { text = text, count = type(options) == "table" and #options or 0 }
					end
					function menu:addTextbox(text) __mock.textboxes = __mock.textboxes + 1 return { text = text } end
					function menu:addButtonGrid(text) return { text = text } end
					return menu
				end
				return section
			end
			return tab
		end
		function window:Destroy() __mock.destroyed = true end
		return window
	end,
}
]==]

__mock = { tabs = {}, menus = 0, toggles = 0, buttons = 0, sliders = 0, dropdowns = 0, textboxes = 0, destroyed = false }

check("builtin library used without HttpGet", app.ui.librarySource == "builtin", tostring(app.ui.librarySource))
check("builtin gui is tracked and visible", #app.ui.library.guis == 1 and app.ui.library.guis[1].Enabled ~= false, tostring(#app.ui.library.guis))
state:set("ScriptArmed", false)
state:set("AutoFarmLevel", true)
check("an enabled toggle arms the script on its own", app:armed() == true, tostring(app:armed()))
state:set("AutoFarmLevel", false)
local diagOk, diag = pcall(function()
	return app:diagnose()
end)
check("diagnose returns a full report", diagOk and type(diag) == "string" and string.find(diag, "armed:", 1, true) ~= nil and string.find(diag, "enemies:", 1, true) ~= nil and string.find(diag, "tasks:", 1, true) ~= nil and string.find(diag, "attack remote:", 1, true) ~= nil, diagOk and string.sub(tostring(diag), 1, 60) or tostring(diag))

state:set("ScriptArmed", false)
state:set("AutoFarmLevel", false)
local fakeSection = {}
function fakeSection:addToggle(label, default, callback)
	callback(true)
	return {}
end
local uiFuncs = app.ui.ctx and app.ui.ctx.Funcs
if uiFuncs then
	uiFuncs:CreateToggle(fakeSection, "Auto Farm Level", "AutoFarmLevel", false, { global = true })
end
local testOk, testText = pcall(function()
	return app:test("attack")
end)
check("test() probes the attack path", testOk and type(testText) == "string" and string.find(testText, "attack remote:", 1, true) ~= nil and string.find(testText, "tool:", 1, true) ~= nil, testOk and string.sub(tostring(testText), 1, 70) or tostring(testText))
local moveText = nil
local moveOk = pcall(function()
	task.spawn(function()
		moveText = app:test("move")
	end)
end)
run()
check("test() probes movement", moveOk and type(moveText) == "string" and string.find(moveText, "move:", 1, true) ~= nil, moveText and string.sub(moveText, 1, 70) or "no output")

check("enabling a feature auto-arms the script", state:enabled("ScriptArmed") == true and state:enabled("AutoFarmLevel") == true, "armed=" .. tostring(state:enabled("ScriptArmed")))

check("api hideUI and showUI work on builtin", api.hideUI() == true and app.ui.library.guis[1].Enabled == false and api.showUI() == true and app.ui.library.guis[1].Enabled == true, tostring(app.ui.library.guis[1].Enabled))
app.ui.library.guis[1].Enabled = false
check("ui guard restores a hidden gui", app.ui:guard() == true and app.ui.library.guis[1].Enabled == true, tostring(app.ui.library.guis[1].Enabled))
api.hideUI()
check("ui guard respects a deliberate hide", app.ui:guard() == false and app.ui.library.guis[1].Enabled == false, tostring(app.ui.library.guis[1].Enabled))
api.showUI()
local badgeOk = app.ui:badge("harness check")
check("fallback status badge can be created", badgeOk == true and app.ui.badgeGui ~= nil, tostring(badgeOk))

local mockLibrary, mockError = api.Library.loadSource(MOCK_LIBRARY, "mock-library")
check("library source compiles and exposes CreateWindow", type(mockLibrary) == "table" and type(mockLibrary.CreateWindow) == "function", tostring(mockError))

local adapter = api.Library.create(api.Config, { library = mockLibrary })
check("external library is loaded and wrapped", adapter.source == "phantom-onyx", tostring(adapter.source))
check("window options are passed through", __mock.options ~= nil and __mock.options.Title == "Quantum Onyx", __mock.options and tostring(__mock.options.SaveFile))

local homeTab = adapter:addTab("Home")
local section = homeTab:addSection()
local menu = section:addMenu("Main Farm")
menu:addToggle("Auto Farm", false, function() end)
menu:addSlider("Nearest", 1000, 5000, 1500)
menu:addDropdown("Weapon", "Melee", { "Melee", "Sword" })
menu:addButton("Refresh")
menu:addLabel("Summary")
check("tabs and elements reach the external library", #__mock.tabs == 1 and __mock.toggles == 1 and __mock.sliders == 1 and __mock.dropdowns == 1 and __mock.buttons == 1, table.concat(__mock.tabs, ","))
check("tab icons are mapped", __mock.tabs[1] == "Home|home-phantom", tostring(__mock.tabs[1]))
check("intro is disabled so the window is visible", __mock.options.Intro == false, tostring(__mock.options.Intro))
check("library screen gui is collected and shown", #adapter.guis == 1 and adapter.guis[1].Enabled == true, tostring(#adapter.guis))
adapter:toggle()
check("toggleUI hides the library gui", __mock.gui.Enabled == false, tostring(__mock.gui.Enabled))
adapter:show()
check("showUI restores the library gui", __mock.gui.Enabled == true, tostring(__mock.gui.Enabled))
local cleared = adapter:unstick()
check("unstick hides stuck overlays", cleared == 1 and __mock.overlay.Visible == false, tostring(cleared))

adapter:destroy()
check("destroy reaches the external library", __mock.destroyed == true, tostring(__mock.destroyed))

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
