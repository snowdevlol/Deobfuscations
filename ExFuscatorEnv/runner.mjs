// Executed only after sandbox.py installs isolation; input is not JS code.
import fs from 'node:fs';
import {LuauState} from './node_modules/luau-web/src/index.js';
const source = fs.readFileSync('input.lua', 'utf8');
const scenario = JSON.parse(fs.readFileSync('scenario.json', 'utf8'));
if (scenario.index !== undefined && (!Number.isInteger(scenario.index) || scenario.index < 1 || scenario.index > 32 ||
    typeof scenario.fingerprint !== 'string' || scenario.fingerprint.length > 4096 ||
    !['keyboard', 'mouse'].includes(scenario.inputVariant))) throw Error('invalid scenario');
const state = await LuauState.createAsync();
try {
  const target = state.loadstring(source, '=target', true);
  state.env.set('__arena_target', target, true);
  state.env.set('__arena_profile_name', 'default', true);
  state.env.set('__arena_player_count', 1, true);
  state.env.set('__arena_scheduler', 'immediate', true);
  state.env.set('__arena_clean_trace', scenario.cleanTrace === true, true);
  state.env.set('__arena_compat', scenario.compat === true, true);
  state.env.set('__arena_clock_step', 0.05, true);
  state.env.set('__arena_epoch', 1700000000, true);
  if (scenario.index !== undefined) {
    state.env.set('__arena_explore_index', scenario.index, true);
    state.env.set('__arena_explore_fingerprint', scenario.fingerprint, true);
    state.env.set('__arena_input_variant', scenario.inputVariant, true);
  }
  state.env.set('__arena_compile', src => {
    if (typeof src !== 'string' || Buffer.byteLength(src) > 1024 * 1024) return [null, 'dynamic source limit'];
    try { return [state.loadstring(src, '=arena-dynamic', true), null]; }
    catch (error) { return [null, String(error.message || error).slice(0, 1000)]; }
  }, true);
  const runtime = fs.readFileSync('runtime.luau', 'utf8');
  // Obfuscated closures have no reliable source mapping. Do not pretend their
  // bodies were captured or feed untrusted source into the recorder prelude.
  const value = await state.loadstring('local __arena_callback_map = {}\n' + runtime, '=exf-env', true)();
  if (!Array.isArray(value) || typeof value[0] !== 'string' || typeof value[5] !== 'string') throw Error('invalid trace');
  // Compile-check only; never execute the trace. A syntax check is not proof
  // that it can be replayed or that its effects match the protected input.
  state.loadstring(value[0], '=exf-trace-syntax-check', true);
  // Flush fully before WASM teardown; the parent drains and bounds the pipe.
  if (process.stdout._handle?.setBlocking) process.stdout._handle.setBlocking(true);
  const fingerprints = typeof value[2] === 'string' ? value[2] : '';
  const scenarioTrace = typeof value[3] === 'string' ? value[3] : '';
  const events = scenario.includeEvents === true && typeof value[4] === 'string' ? value[4] : '';
  const bytes = Buffer.from(JSON.stringify({output: value[0], diagnostics: value[5], fingerprints, scenarioTrace, events}));
  for (let offset = 0; offset < bytes.length;) offset += fs.writeSync(1, bytes, offset, bytes.length - offset);
} finally {
  if (!state.destroyed) state.destroy();
}
