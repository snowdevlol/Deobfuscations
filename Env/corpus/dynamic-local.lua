local source = 'print("local dynamic payload") return 17'
local chunk, err = loadstring(source)
assert(chunk and err == nil)
print("dynamic result", chunk())
