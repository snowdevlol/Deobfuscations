-- This File Deobfuscation With Arena Devs.
--
-- Hand decompiled from the VM. Registers were folded back into expressions;
-- names are ours, behaviour is the original's. Each entry names its PROTO.

-- ============================================================
-- AutoAttack            PROTO 12500023  (4 states)
-- ============================================================
-- original registers: x[1] = settings table, x[2] = tool
return function(settings, tool)
    -- B = (settings.AutoAttack ~= false)
    if settings.AutoAttack == false then
        return
    end
    -- tool and tool.Attack, then call it
    if tool and tool.Attack then
        tool.Attack()
    end
end


-- ============================================================
-- AutoFindMirageIsland  PROTO 10037267  (3 states)
-- ============================================================
-- x[1] = Workspace, x[2] = a module with .Locations, x[3] = Boat, x[4] = AutoBoatSail
return function(Workspace, util, Boat, sail)
    local island = Workspace:FindFirstChild("MysticIsland")
        or util.Locations:FindFirstChild("Mirage Island")

    if island then
        Boat:StopBoatTween()
    else
        sail:AutoBoatSail(CFrame.new(-10000000, 31, 37016.25))
    end
end


-- ============================================================
-- FastAttack / AutoAttackGun   PROTO 5607239  (73 states)
-- ============================================================
-- x[1] = settings, x[2] = state table (LastAttack), x[3] = LocalPlayer
-- first three states, decompiled exactly:
return function(settings, state, LocalPlayer)
    local delay = tonumber(settings.FastAttackDelay) or 0
    if delay <= 0 then
        delay = 0.08                       -- default 12.5 attacks / second
    end

    local now = tick()
    if now - state.LastAttack < delay then
        return                          -- still cooling down
    end
    state.LastAttack = now

    local character = LocalPlayer.Character
    -- ... 70 more states: Tool lookup (FindFirstChildOfClass "Tool"),
    -- ToolTip / DoubleAttack handling, Utilities.Checkfruit, Utilities.CheckToolName,
    -- then the actual remote swing.
end


-- ============================================================
-- BoatProtect cleaner     PROTO 13809506  (7 states)
-- ============================================================
-- x[1] = the model / folder to clean. Returns nothing.
-- The VM form was: ipairs(model:GetDescendants()), then a two-name test
-- (BoatProtectBP / BoatProtectBV) and Destroy() on a hit.
return function(model)
    for _, part in ipairs(model:GetDescendants()) do
        local name = part.Name
        if name == "BoatProtectBP" or name == "BoatProtectBV" then
            part:Destroy()
        end
    end
end
