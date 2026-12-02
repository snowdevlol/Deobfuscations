-- Polsec / Fulcrum recovery report
-- Produced by: .flc (Arena)
-- Method: the input was executed in a simulated Luau state with a bounded loop
--         budget; literals, environment reads, dynamic loads and host calls were
--         recorded as the protection built them.
-- Not original source. The VM is not devirtualised, and a licence gate stops a
-- protected body before it is ever decoded.

return {
  kind = "polsec-recovery",
  engine = "Fulcrum (polsec.net)",
  family = "Polsec",
  confidence = "high",
  status = "budget",
  bodySeen = false,
  stop = {
    reason = "budget",
    detail = "POLSEC_LOOP_BUDGET",
    steps = 200001,
    budgetSteps = 200000,
    wallMs = 20000,
    loopInstrumented = true,
    loopsInstrumented = 273,
    loopsSkipped = 17,
    guardNote = nil,
    truncated = false
  },
  evidence = {
    banner = true,
    vendor = true,
    numericSweep = true,
    registerTriples = true,
    decoderCalls = true,
    fenvProbe = true,
    numericConstants = 4047,
    bytes = 454643
  },
  anatomy = {
    registerCells = 222,
    localDeclarations = 1423,
    functions = 140,
    loops = 273,
    branchTests = 4752,
    stringCalls = 35,
    concatCalls = 4,
    bitCalls = 44,
    numericConstants = 4047,
    sourceLines = 2
  },
  literals = 14,
  strings = { "format", "_G", "PolSec", "1877729079e77f27:dced58f1da1e6b93", "getgenv", "Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.", "getmetatable", "1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e", "game", "print", "Loaded", "Wait", "getfenv", "IsLoaded" },
  globals = { "getfenv", "print" },
  setGlobals = {},
  host = { "Players" },
  network = {},
  dynamicLoads = {},
  output = {},
  mocks = {},
  executor = {},
  gate = {
    required = true,
    notice = "Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.",
    subscription = "1877729079e77f27:dced58f1da1e6b93",
    digest = "1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e",
    needsRuntime = true
  },
  trapSuspected = true,
  note = "The wrapper built its own refusal notice and then stopped calling the host. Everything it decoded is listed above; no protected body was ever decoded, so none is reported."
}
