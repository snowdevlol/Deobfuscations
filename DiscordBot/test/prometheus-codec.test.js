'use strict';
const test = require('node:test');
const { decodePrometheus } = require('../../UniversalDecryptionEngine/codec');

test('explicit PRNG matches an independent synthetic Luau decoder', async () => {
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  const lua = `local function decrypt(cipher, seed, mul45, add45, mul8, initial)
  local state45 = seed % 35184372088832
  local state8 = seed % 255 + 2
  local bytes = {}
  local prev = initial
  local result = {}
  for i = 1, #cipher do
    if #bytes == 0 then
      state45 = (state45 * mul45 + add45) % 35184372088832
      repeat state8 = state8 * mul8 % 257 until state8 ~= 1
      local r = state8 % 32
      local shift = 13 - (state8 - r) / 32
      local n = math.floor(state45 / 2 ^ shift) % 4294967296 / 2 ^ r
      local rnd = math.floor(n % 1 * 4294967296) + math.floor(n)
      local lo = rnd % 65536
      local hi = (rnd - lo) / 65536
      bytes = {lo % 256, math.floor(lo / 256), hi % 256, math.floor(hi / 256)}
    end
    prev = (cipher[i] + table.remove(bytes) + prev) % 256
    result[i] = prev
  end
  return result
end\n`;
  const cases = [];
  for (let k = 0; k < 60; k++) {
    const data = Buffer.from(Array.from({ length: 1 + k % 29 }, (_, j) => (j * 37 + k * 17) % 256));
    const add45 = (((k * 410198455451) % (2 ** 44)) * 2) + 1;
    const p = { seed: (k * 834532810619) % (2 ** 45), mul45: 4 * (k % 64) + 1,
      add45, mul8: 1 + (k * 31) % 256, initial: (k * 53) % 256 };
    const expected = decodePrometheus(data, p);
    cases.push(`do local v = decrypt({${[...data]}}, ${p.seed}, ${p.mul45}, ${p.add45}, ${p.mul8}, ${p.initial}); ` +
      [...expected].map((n, i) => `assert(v[${i + 1}] == ${n})`).join('; ') + ' end');
  }
  try { await state.loadstring(lua + cases.join('\n'), '=trusted-synthetic-prometheus', true)(); }
  finally { state.destroy(); }
});
