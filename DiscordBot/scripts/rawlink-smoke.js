'use strict';

// Publish one file to the partner raw-link service by hand, to check the endpoint and
// the expiry before the bot relies on them.
//
//   node scripts/rawlink-smoke.js out.lua
//   node scripts/rawlink-smoke.js --text "hello" --title demo --expires 1h
//   RESULT_LINK_URL=https://paste.example node scripts/rawlink-smoke.js out.lua
//
// The output is the browser link and the raw link, or the failure code — never the
// content that was sent, so the terminal scrollback does not become a copy of a
// result that was meant to live behind a link.
const fs = require('node:fs');

const { rawLinkConfig, languageFor, createRawLink } = require('../src/rawlinks');

function usage() {
  return 'usage: node scripts/rawlink-smoke.js <file|--text TEXT> [--title TITLE] [--language LANG] [--expires 10m|1h|1d|7d|never]';
}

async function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let text = null;
  let title = null;
  let language = null;
  let expires = null;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--text') { text = args[index + 1]; index += 1; }
    else if (arg === '--title') { title = args[index + 1] || null; index += 1; }
    else if (arg === '--language') { language = args[index + 1] || null; index += 1; }
    else if (arg === '--expires') { expires = args[index + 1] || null; index += 1; }
    else if (arg === '--help' || arg === '-h') { console.log(usage()); return 0; }
    else if (!arg.startsWith('-') && !input) input = arg;
    else { console.error(usage()); return 2; }
  }
  if (!input && text === null) { console.error(usage()); return 2; }

  const env = { ...process.env };
  // The smoke script is the one place that ignores the test-runner guard: the whole
  // point is to make one real request when an operator asks for it.
  env.RESULT_LINKS = 'on';
  if (expires) env.RESULT_LINK_EXPIRES = expires;
  const config = rawLinkConfig(env);
  if (!config) {
    console.error('result links are off (RESULT_LINKS=off); nothing to publish.');
    return 2;
  }

  let content = text;
  if (content === null) {
    try {
      content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(input));
    } catch (error) {
      console.error(`cannot read ${input}: ${error.code || error.message}`);
      return 2;
    }
  }

  try {
    const link = await createRawLink({
      title: title || (input ? input.split('/').pop() : null),
      content,
      language: language || languageFor(input || ''),
      config,
    });
    console.log(`published ${link.bytes} bytes, expires ${link.expiration}`);
    console.log(link.url);
    console.log(link.rawUrl);
    return 0;
  } catch (error) {
    console.error(`${error.code || 'RAW_LINK_FAILED'}: ${error.message}`);
    return 2;
  }
}

if (require.main === module) {
  main(process.argv).then((code) => process.exit(code)).catch((error) => {
    console.error(`${error?.message || error}`);
    process.exit(1);
  });
}

module.exports = { main, usage };
