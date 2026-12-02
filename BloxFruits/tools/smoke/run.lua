local stub = require("./stub")
local source = require("./bundlesrc")
Vector3 = stub.Vector3
CFrame = stub.CFrame
Color3 = stub.Color3
UDim = stub.UDim
UDim2 = stub.UDim2
source = string.gsub(source, "math%.clamp%(", "clamp(")
SANDBOX_G = {}
noopgenv = nil
source = string.gsub(source, "_G%.", "SANDBOX_G.")
source = string.gsub(source, "%f[%a]getgenv%f[%A]", "noopgenv")
game = stub.game
task = stub.task
Enum = stub.Enum
typeof = stub.typeof
clamp = stub.clamp
Instance = stub.Instance
TweenInfo = stub.TweenInfo
fireproximityprompt = function() end
fireclickdetector = function() end
setclipboard = function() end
Drawing = nil
local chunk, err = loadstring(source, "bundle")
if not chunk then
	print("COMPILE FAIL: " .. tostring(err))
	error("compile failed")
end
local ok, runErr = pcall(chunk)
print("load: " .. (ok and "OK" or ("FAIL " .. tostring(runErr))))
local steps = 0
while #stub.waitQueue > 0 and steps < 200 do
	steps = steps + 1
	local entry = table.remove(stub.waitQueue, 1)
	if coroutine.status(entry.thread) == "suspended" then
		local resumeOk, resumeErr = coroutine.resume(entry.thread, table.unpack(entry.args, 1, entry.args.n))
		if not resumeOk then
			print("tick error: " .. tostring(resumeErr))
			break
		end
		if coroutine.status(entry.thread) == "suspended" then
			table.insert(stub.waitQueue, entry)
		end
	end
end
local app = SANDBOX_G.QuantumOnyx
print("api: " .. (app and "registered" or "missing"))
if app and app.App then
	local a = app.App
	print("wired: farm=" .. tostring(a.farm ~= nil) .. " combat=" .. tostring(a.combat ~= nil) .. " islands=" .. tostring(a.islands ~= nil) .. " ui=" .. tostring(a.ui ~= nil) .. " bosses=" .. tostring(a.bosses ~= nil))
	local n = 0
	for _ in pairs(a.scheduler.tasks) do n = n + 1 end
	print("tasks: " .. n)
	local reportOk, report = pcall(app.report)
	print("report: " .. (reportOk and "OK" or "FAIL " .. tostring(report)))
	if reportOk then print((string.sub(tostring(report), 1, 200))) end
end
local unarmedRuns = 0
for _, task in pairs(app.App.scheduler.tasks) do
	unarmedRuns = unarmedRuns + task.runs
end
print("unarmed runs before arming: " .. unarmedRuns .. " | armed: " .. tostring(app.App:armed()))
for key, value in pairs(app.App.state.values) do
	if type(value) == "boolean" then
		app.App.state:set(key, true)
	end
end
for _, entry in pairs(app.App.scheduler.tasks) do
	task.spawn(function()
		app.App.scheduler:runTask(entry)
	end)
end
local more = 0
while #stub.waitQueue > 0 and more < 600 do
	more = more + 1
	local entry = table.remove(stub.waitQueue, 1)
	if coroutine.status(entry.thread) == "suspended" then
		local ok2, err2 = coroutine.resume(entry.thread, table.unpack(entry.args, 1, entry.args.n))
		if not ok2 then
			print("loop error: " .. tostring(err2))
			break
		end
		if coroutine.status(entry.thread) == "suspended" then
			table.insert(stub.waitQueue, entry)
		end
	end
end
print("ticks: " .. steps .. " (+" .. more .. " with everything enabled)")
local iOk, iErr = pcall(function() return app.App.islands:loop() end)
print("islands call: " .. (iOk and "OK" or ("FAIL " .. tostring(iErr))))
local aOk, aErr = pcall(function() return app.App.bosses:loop() end)
print("bosses call: " .. (aOk and "OK" or ("FAIL " .. tostring(aErr))))
local ok3, detail = pcall(function() return app.App.scheduler:report() end)
print(ok3 and detail or ("scheduler report failed: " .. tostring(detail)))

local actionCount, actionFails = 0, {}
local actions = app.App.ui and app.App.ui.actions
if actions then
	for name, fn in pairs(actions) do
		if type(fn) == "function" then
			actionCount = actionCount + 1
			local okA, errA = pcall(fn)
			if not okA then
				actionFails[#actionFails + 1] = name .. " -> " .. tostring(errA)
			end
		end
	end
end
print("actions called: " .. actionCount .. " | failures: " .. #actionFails)
for index = 1, math.min(#actionFails, 10) do
	print("  act fail: " .. actionFails[index])
end
local fOk, fReport = pcall(function() return app.App.features:report() end)
print(fOk and fReport or ("features report failed: " .. tostring(fReport)))
local pOk, pend = pcall(function() return app.App.features:pending() end)
if pOk and #pend > 0 then print("PENDING: " .. table.concat(pend, ", ")) end
local eOk, failReport = pcall(function() return app.App.features:failureReport() end)
print(eOk and ("handler failures: " .. failReport) or ("failure report error: " .. tostring(failReport)))
local tOk, totals = pcall(function()
	local runs, errors = 0, 0
	for _, task in pairs(app.App.scheduler.tasks) do
		runs = runs + task.runs
		errors = errors + task.errors
	end
	return string.format("task totals: %d runs, %d errors", runs, errors)
end)
print(tOk and totals or ("totals failed: " .. tostring(totals)))
for name, task in pairs(app.App.scheduler.tasks) do
	if task.errors > 0 then
		print("TASK FAILS: " .. name .. " errors=" .. task.errors)
	end
end
