-- Polsec / Fulcrum loader — plain Lua, no VM.
-- This is what the file does, not the script it protects: the protected program
-- is not in this file. Every value below is a string the wrapper decoded at run
-- time, quoted as it decoded it; the calls are the calls the run made.
-- A protected body would be listed here as statements; this run decoded none,
-- so there is nothing of one to list.

-- the licence the wrapper carries
local licence = "1877729079e77f27:2110b36bd2979af9"

-- the digest the wrapper carries (of something that is not this file)
local digest = "9c92e1fa3a0953b7662105606420732547aa7aa020f4d54c72d3c66ed56b4171"

-- the refusal it prints when it does not accept the client
local notice = "Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone."

-- what it reaches for
local env = getfenv()               -- its own environment
local players = game:GetService("Players")

-- the other strings it built, in the order it built them
local built = {
  "format",
  "Wait",
  "getmetatable",
  "IsLoaded",
  "game",
  "Loaded",
  "_G",
  "print",
  "PolSec",
  "getgenv",
  "getfenv",
}

-- what it did then
-- it printed nothing this run
-- it never made a request: `-- links` lists every link the file carries, and the
-- run's own host calls are listed above. There is no body here to decode.

return { licence = licence, digest = digest, notice = notice }
