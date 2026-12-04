'use strict';

/**
 * CLI for the GoofyScrator v14 engine.
 *
 * The implementation lives inside the bot package (`DiscordBot/src/goofy-v14/`),
 * because the bot is deployed on its own and may not require anything above its
 * package root. This file is the terminal entry point documented in the README:
 *
 *   node Goofy/v14/logger.js in.lua --out report.md --json results.json
 */

const { main } = require('../../DiscordBot/src/goofy-v14/logger');

if (require.main === module) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      process.stderr.write(`${error?.message || error}\n`);
      process.exit(1);
    });
}

module.exports = { main };
