'use strict';

// Whether a listing is Luau is not a matter of opinion: the Luau compiler is the
// authority, and `luau-web` ships one as WASM. tree-sitter and StyLua both accept
// things the compiler rejects and reject things it accepts, so neither is used
// here. The compiler reads a 2.7 MB listing in well under a second.
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let runtimePromise = null;

function runtimePath() {
  const search = [__dirname, process.cwd(), path.resolve(__dirname, '..'), '/app'];
  return require.resolve('luau-web', { paths: search });
}

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const { LuauState } = await import(pathToFileURL(runtimePath()).href);
      return LuauState;
    })();
  }
  return runtimePromise;
}

// `loadstring` returns a function when the source compiles and the compiler's
// complaint when it does not, so no process has to be spawned to ask.
async function compileLuau(source) {
  let state;
  try {
    const LuauState = await getRuntime();
    state = await LuauState.createAsync();
    const chunk = state.loadstring(String(source), '=listing');
    if (typeof chunk === 'string') {
      const errors = chunk.split('\n').map(line => line.trim()).filter(Boolean).slice(0, 20);
      return { ok: false, errors, count: errors.length, validator: 'luau-web' };
    }
    return { ok: true, errors: [], count: 0, validator: 'luau-web' };
  } catch (error) {
    const message = String(error && error.message ? error.message : error).slice(0, 400);
    return { ok: false, errors: [message], count: 1, validator: 'luau-web', reason: 'unavailable' };
  } finally {
    try { if (state && !state.destroyed) state.destroy(); } catch {}
  }
}

// Loads a file and returns the value of one expression in it, as text. Used to
// ask a lifted function what it actually returns instead of describing it.
async function runLuau(source, expression) {
  let state;
  try {
    const LuauState = await getRuntime();
    state = await LuauState.createAsync();
    await state.loadstring(String(source), '=listing')();
    const value = await state.loadstring(`return ${expression}`, '=question')();
    // A Luau call answers with a list of return values; one value is one value.
    if (Array.isArray(value) && value.length <= 1) return value.length ? value[0] : undefined;
    return value;
  } finally {
    try { if (state && !state.destroyed) state.destroy(); } catch {}
  }
}

module.exports = { compileLuau, runLuau };
