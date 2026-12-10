'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const { detectStatic } = require('./detect');
const { runTool } = require('./tools');
const { fetchRobloxUrl } = require('./download');
const MAX_BYTES = 2 * 1024 * 1024;

function candidate(result, engine) {
  if (!result || result.partialAnalysis || result.refused || result.formattingWarning) return false;
  if (engine === 'luraph') return result.luraphMode === 'candidate';
  if (result.inspectionOnly) return false;
  return ['moonsec', 'moonsecv2'].includes(engine);
}

function createLoaderRuntime({dir, timeoutMs=30000, allowLogger=true, maxOutputBytes=MAX_BYTES, runner=runTool, detector=detectStatic} = {}) {
  if (!dir) throw new Error('Loader temporary directory is required.');
  const limit = Math.min(MAX_BYTES, maxOutputBytes);
  const deadline = Date.now() + Math.max(1, timeoutMs);
  const remaining = cap => {
    const left = deadline - Date.now();
    if (left < 100) throw Object.assign(new Error('Loader analysis deadline reached.'), {code:'ETIMEDOUT'});
    return Math.min(cap, left);
  };
  const read = async file => {
    const handle = await fs.open(file, require('node:fs').constants.O_RDONLY | require('node:fs').constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size < 1 || stat.size > limit) throw new Error('Invalid engine output.');
      const data = await handle.readFile();
      if (data.length !== stat.size || data.includes(0)) throw new Error('Invalid engine output.');
      return new TextDecoder('utf-8', {fatal:true}).decode(data);
    } finally { await handle.close(); }
  };
  async function invoke(engine, source, placeId) {
    const token = randomBytes(8).toString('hex');
    const input = path.join(dir, `${token}.lua`), output = path.join(dir, `${token}.luau`);
    try {
      await fs.writeFile(input, source, {mode:0o600, flag:'wx'});
      const result = await runner(engine, input, output, {tmpDir:dir, sourceFilename:'loader.lua',
        timeoutMs:remaining(engine === 'dump' ? 7000 : timeoutMs), maxOutputBytes:limit, runtime:engine === 'dump' ? 'luau' : undefined,
        executor:engine === 'dump' ? 'auto' : undefined,
        simulationIdentity:engine === 'dump' && placeId ? {
          placeId:Number(placeId), jobId:randomUUID(), hwid:`arena-${randomBytes(16).toString('hex')}`,
        } : undefined});
      if (engine !== 'dump' && !candidate(result, engine)) return null;
      return await read(output);
    } finally {
      await fs.rm(input, {force:true}).catch(() => {});
      await fs.rm(output, {force:true}).catch(() => {});
    }
  }
  return {
    detect: source => detector(source, {timeoutMs:remaining(15000)}),
    deobfuscate: async (engine, source) => {
      const result = await invoke(engine, source);
      return result ? {kind:'candidate', source:result} : null;
    },
    observe: allowLogger ? async (source, placeId) => {
      if (process.env.DISABLE_ENV_LOGGER === '1') return null;
      if (placeId !== undefined && (!/^[1-9]\d{0,15}$/.test(String(placeId)) || !Number.isSafeInteger(Number(placeId)))) throw new Error('Invalid PlaceId');
      const result = await invoke('dump', source, placeId);
      return result ? {source:result} : null;
    } : null,
  };
}

// Metadata is advisory: the universe name is NOT necessarily a sub-place name.
// Public endpoints may fail, change or require authentication. Never invent it.
async function resolvePlaceNames(places, {fetcher=fetchRobloxUrl} = {}) {
  const selected = places.slice(0, 10);
  const results = await Promise.all(selected.map(async p => {
    try {
      if (!/^[1-9]\d{0,15}$/.test(p.placeId)) return null;
      const a = await fetcher(`https://apis.roblox.com/universes/v1/places/${p.placeId}/universe`, 65536, {timeoutMs:3000});
      if (a.status !== 200) return null;
      const id = JSON.parse(a.buffer.toString('utf8')).universeId;
      if (!Number.isSafeInteger(id) || id <= 0) return null;
      const b = await fetcher(`https://games.roblox.com/v1/games?universeIds=${id}`, 65536, {timeoutMs:3000});
      if (b.status !== 200) return null;
      const entry = JSON.parse(b.buffer.toString('utf8')).data?.find(x => x.id === id);
      if (typeof entry?.name !== 'string') return null;
      return entry.name.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 70) || null;
    } catch { return null; }
  }));
  return places.map((p,i) => ({...p, name:results[i] || null}));
}
module.exports = {createLoaderRuntime, resolvePlaceNames, candidate};
