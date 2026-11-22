'use strict';
// Reading aid only. Rewrites are heuristic and may change behavior.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const deployedBotDir = path.resolve(__dirname, '../../../src');
const botDir = fs.existsSync(path.join(deployedBotDir, 'lua-readable.js')) ? deployedBotDir : path.resolve(__dirname, '../../DiscordBot/src');
const luaparse = require(require.resolve('luaparse', { paths: [botDir] }));
const { improveLuaReadability, formatLua } = require(path.join(botDir, 'lua-readable'));
const marker = '-- PSU devirtualized Lua 5.1; unverified reconstruction.\n';
async function main() {
  const [input, output] = process.argv.slice(2);
  const bytes = fs.readFileSync(input);
  if (!bytes.length || bytes.length > 512 * 1024 || bytes.includes(0)) throw new Error('input limit');
  const source = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  if (!source.startsWith(marker)) throw new Error('missing marker');
  const original = source.slice(marker.length);
  const parsed = luaparse.parse(original, {luaVersion:'5.1', comments:true});
  // The standalone tool is an optional static reading aid. If unsupported,
  // retain the existing PSU cleaner instead of changing PSU engine behavior.
  let result;
  // The AST printer discards comments, so leave commented source untouched.
  if (!parsed.comments.length) {
    try {
      const modulePath=path.resolve(__dirname,'../../lua-readable/src/bot-adapter.js');
      const {forDiscord}=await import(pathToFileURL(modulePath).href);
      result=await forDiscord(source,{target:'lua51',header:false});
    } catch { /* fixed fallback; do not expose source or exception */ }
  }
  // Remove only our marker, and preserve the original commented source.
  const text = parsed.comments.length ? original : result?.ok ? result.file.data.toString('utf8') : formatLua(improveLuaReadability(original));
  if (Buffer.byteLength(text) > 1024 * 1024) throw new Error('output limit');
  fs.writeFileSync(output, text, {encoding: 'utf8', mode: 0o600});
  process.stdout.write('DECOMPLIER_V1:MODE=candidate\n');
}
main().catch(()=>{
  process.stderr.write('PSU_DECOMPLIER_FAILED\n');
  process.exitCode = 1;
});
