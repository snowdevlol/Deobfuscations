-- This File Deobfuscation With Arena Devs.
--
-- Recovered from PROTO 4023262 / state 4799811. This is the "main()" of the script:
-- six libraries are baked as separate VM prototypes, and this leaf calls them in order.

local LoadLibrary     = <PROTO 5871207>  -- the whole UI tree
local LoadLoops       = <PROTO 1839109>  -- per-frame loops / ESP drawing
local LoadFunctions   = <PROTO 297450>   -- feature implementations
local CoreSetup       = <PROTO 891364>
local CombatHooks     = <PROTO 4896052>  -- CombatRemotes / attack hooks
local RuntimeServices = <PROTO 10914328> -- services, remotes, cleanup

LoadLibrary()
LoadLoops()
LoadFunctions()
CoreSetup()
CombatHooks()
RuntimeServices()

-- state 2044334: the boot waits for the game to finish loading, then starts.
task.wait()
if not game:IsLoaded() then
    game.Loaded:Wait()
end

-- state 9219887: waits for DataLoaded before touching player data
local dataLoaded = LocalPlayer.PlayerGui:FindFirstChild("DataLoaded")
if not dataLoaded then
    dataLoaded = LocalPlayer.PlayerGui:WaitForChild("DataLoaded")
end
