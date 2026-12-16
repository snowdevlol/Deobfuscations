'use strict';

const ENGINES = Object.freeze([
  Object.freeze({
    id: 'prometheus', label: 'WeAreDevs / Prometheus', toolKey: 'wearedevs',
    extension: '.lua', note: 'Uses the repository’s static WeAreDevs/Prometheus engine.',
  }),
  Object.freeze({
    id: 'chaoticgood', label: 'ChaoticGood', toolKey: 'luaobfuscator',
    extension: '.lua', note: 'Uses the existing LuaObfuscator engine and accepts only its Chaotic Good family.',
  }),
  Object.freeze({
    id: 'ironbrew2', label: 'IronBrew 2', toolKey: 'ironbrew2',
    extension: '.lua', note: 'Uses the repository’s existing IronBrew 2 pipeline.',
  }),
  Object.freeze({
    id: 'moonveil', label: 'MoonVeil', toolKey: 'mnv',
    extension: '.luau', note: 'MoonVeil uses its existing runtime backend; enable it only in an isolated deployment.',
  }),
  Object.freeze({
    id: '25ms', label: '25ms', toolKey: '25ms',
    extension: '.lua', note: 'Static macro reconstruction only; its output remains a VM, not recovered source.',
  }),
]);

const ENGINE_BY_ID = new Map(ENGINES.map(engine => [engine.id, engine]));
const RENAME = Object.freeze({
  id: 'rename', label: 'Rename', toolKey: 'rename', extension: '.lua',
  note: 'Conservative local renaming, formatting, and syntax validation; recovery is not established.',
});
const DUMP = Object.freeze({
  id: 'dump', label: 'Arena Env dump', toolKey: 'dump', extension: '.luau',
  note: 'A partial behavioral trace from a simulated Roblox environment, not original source. This command executes the input in an isolated Lua/Luau runtime.',
});

module.exports = { ENGINES, ENGINE_BY_ID, RENAME, DUMP };
