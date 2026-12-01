-- This File Deobfuscation With Arena Devs.
--
-- Recovered from PROTO 4023262 / state 5745423 (tail of the leaf) and 5837296 / 5952214 / 5914904.

local CONFIG = {
    -- backend
    API_URL      = "https://api.quantumonyx.cc",
    API_KEY      = "secretkey-wqe231weqweqweqweqweqwe",
    API_NAME     = "QnTmOnyX",
    CDN          = "https://raw.githubusercontent.com/flazhy/QuantumOnyx/main/",

    -- data shipped with the game client (required from ReplicatedStorage)
    DATA_MODULE  = "Util/BloxFruitModule/Preload/Data.lua",
    VISUAL_MODULE= "Util/BloxFruitModule/Preload/Visuals.lua",
    ITEM_KEY     = "kQ9mZ2xW7nR4vB1jY6tF3hD8pL5cG0sA",   -- ItemConfig lookup key
}

-- HTTP wrapper (state 5837296 / 5952214): picks whichever executor function exists.
local httpRequest =
    (syn and syn.request) or
    (http_request) or
    (http and http.request) or
    httprequest

-- Anti-skid guard (state 5914904): the author refuses to run a re-uploaded copy.
task.wait()
warn("stop skidding - flazhy")
