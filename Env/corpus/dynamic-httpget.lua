local response = game:HttpGet("https://example.invalid/arena-env-fixture.lua")
local chunk, err = loadstring(response)
assert(chunk and err == nil)
print("http placeholder result", chunk())
