-- 25ms runtime reconstruction: recovered by executing the program under the Luau runtime.
-- This is a traced dump, not proven-equivalent source; verify behavior before use.
pcall(function()
local genv=getgenv()
genv["25ms was here :)"]=function(_2)

end
end)
local _3 =loadstring("return pcall(function()return 1/\"abc\"end)")
local _4 =loadstring("\nreturn pcall(function()return 1/\"abc\"end)")
local _callprint5 =print("fib(10) =", 55)
local _callprint6 =print("words:", "ZIGZAG, DEOBFUSCATION, 25ms")
local _callprint7 =print("total =", 15)
