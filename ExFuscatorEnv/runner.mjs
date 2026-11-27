// Executed only after sandbox.py installs isolation; input is not JS code.
import fs from 'node:fs';
import {LuauState} from './node_modules/luau-web/src/index.js';
const source = fs.readFileSync('input.lua', 'utf8');
const state = await LuauState.createAsync();
try {
  const target = state.loadstring(source, '=target', true);
  state.env.set('__arena_target', target, true);
  state.env.set('__arena_profile_name', 'default', true);
  state.env.set('__arena_player_count', 1, true);
  state.env.set('__arena_scheduler', 'immediate', true);
  state.env.set('__arena_clock_step', 0.05, true);
  state.env.set('__arena_epoch', 1700000000, true);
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
  const bytes = Buffer.from(JSON.stringify({output: value[0], diagnostics: value[5]}));
  for (let offset = 0; offset < bytes.length;) offset += fs.writeSync(1, bytes, offset, bytes.length - offset);
} finally {
  if (!state.destroyed) state.destroy();
}
