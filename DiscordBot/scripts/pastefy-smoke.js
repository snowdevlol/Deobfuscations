'use strict';

// Publish one file to Pastefy by hand, to check the token and the instance before
// the bot relies on them.
//
//   PASTEFY_TOKEN=… node scripts/pastefy-smoke.js out.lua
//   PASTEFY_TOKEN=… node scripts/pastefy-smoke.js --text "hello" --title demo
//   PASTEFY_TOKEN=… PASTEFY_URL=https://paste.example node scripts/pastefy-smoke.js out.lua
//
// The token is read from the environment only. It is not an argument, so it does
// not land in a shell history or a process list, and the output is the paste URL or
// the failure code — never the token.
const fs = require('node:fs');

const { pastefyConfig, createPaste } = require('../src/pastefy');

function usage() {
  return 'usage: PASTEFY_TOKEN=… node scripts/pastefy-smoke.js <file|--text TEXT> [--title TITLE] [--public|--private]';
}

async function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let text = null;
  let title = null;
  let visibility = null;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--text') { text = args[index + 1]; index += 1; }
    else if (arg === '--title') { title = args[index + 1] || null; index += 1; }
    else if (arg === '--public') visibility = 'PUBLIC';
    else if (arg === '--private') visibility = 'PRIVATE';
    else if (arg === '--help' || arg === '-h') { console.log(usage()); return 0; }
    else if (!arg.startsWith('-') && !input) input = arg;
    else { console.error(usage()); return 2; }
  }
  if (!input && text === null) { console.error(usage()); return 2; }

  const env = { ...process.env };
  if (visibility) env.PASTEFY_VISIBILITY = visibility;
  const config = pastefyConfig(env);
  if (!config) {
    console.error('PASTEFY_TOKEN is not set; nothing to publish.');
    return 2;
  }

  let content = text;
  if (content === null) {
    try {
      content = fs.readFileSync(input, 'utf8');
    } catch (error) {
      console.error(`cannot read ${input}: ${error.code || error.message}`);
      return 2;
    }
  }

  try {
    const paste = await createPaste({ title: title || (input ? input.split('/').pop() : null), content, config });
    console.log(`published ${paste.bytes} bytes as ${paste.visibility}`);
    console.log(paste.url);
    if (paste.rawUrl) console.log(`raw: ${paste.rawUrl}`);
    return 0;
  } catch (error) {
    // The code is the whole message: an error body can echo request details.
    console.error(`not published: ${error.code || 'PASTEFY_FAILED'}${error.status ? ` (${error.status})` : ''}`);
    return 1;
  }
}

if (require.main === module) {
  main(process.argv).then(code => { process.exitCode = code; }).catch(() => { process.exitCode = 1; });
}

module.exports = { main };
