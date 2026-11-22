'use strict';
// Reading aid only. Rewrites are heuristic and may change behavior.
const fs = require('node:fs');
const path = require('node:path');
const deployedBotDir = path.resolve(__dirname, '../../../src');
const botDir = fs.existsSync(path.join(deployedBotDir, 'lua-readable.js')) ? deployedBotDir : path.resolve(__dirname, '../../DiscordBot/src');
const luaparse = require(require.resolve('luaparse', { paths: [botDir] }));
const { improveLuaReadability, formatLua } = require(path.join(botDir, 'lua-readable'));
const marker = '-- PSU devirtualized Lua 5.1; unverified reconstruction.\n';
try {
  const [input, output] = process.argv.slice(2);
  const bytes = fs.readFileSync(input);
  if (!bytes.length || bytes.length > 512 * 1024 || bytes.includes(0)) throw new Error('input limit');
  const source = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  if (!source.startsWith(marker)) throw new Error('missing marker');
  luaparse.parse(source, {luaVersion:'5.1'});
  const text = '-- PSU READING CANDIDATE: heuristic rewrites; names and behavior are not verified.\n' + formatLua(improveLuaReadability(source));
  if (Buffer.byteLength(text) > 1024 * 1024) throw new Error('output limit');
  fs.writeFileSync(output, text, {encoding: 'utf8', mode: 0o600});
  process.stdout.write('DECOMPLIER_V1:MODE=candidate\n');
} catch {
  process.stderr.write('PSU_DECOMPLIER_FAILED\n');
  process.exitCode = 1;
}
