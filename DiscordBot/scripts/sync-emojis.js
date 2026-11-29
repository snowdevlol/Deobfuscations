#!/usr/bin/env node
'use strict';

/**
 * Upload an emoji pack to the bot's application emojis.
 *
 *   node scripts/sync-emojis.js <pack.zip|folder> [--prune] [--replace] [--dry-run] [--prefix p_]
 *
 * The default only adds what is missing. `--prune` removes the emojis the pack
 * no longer covers; `--replace` re-uploads every emoji in the pack as well (an
 * emoji's image cannot be edited, so the old one is deleted first). The map the
 * bot reads is written to data/emoji-map.json.
 */

const fs = require('node:fs');
const path = require('node:path');
const { readPack, syncEmojis } = require('../src/emoji-pack');
const { fetchPack } = require('../src/emoji-source');

const ROOT = path.join(__dirname, '..');
const MAP_FILE = path.join(ROOT, 'data', 'emoji-map.json');

function parseArgs(argv) {
  const options = { source: null, prune: false, replace: false, purge: false, dryRun: false, plan: false, prefix: '', folder: '' };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--prune') options.prune = true;
    else if (arg === '--replace') options.replace = true;
    else if (arg === '--purge') { options.purge = true; options.prune = true; }
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--plan') options.plan = true;
    else if (arg === '--prefix') options.prefix = String(argv[++index] || '');
    else if (arg === '--folder') options.folder = String(argv[++index] || '');
    else if (!arg.startsWith('-') && !options.source) options.source = arg;
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.source && !options.purge) {
    console.error('Usage: node scripts/sync-emojis.js <pack.zip|folder> [--prune] [--replace] [--purge] [--dry-run] [--prefix p_] [--folder 512]');
    process.exit(2);
  }
  // `--purge` clears the application's emojis and uploads nothing, for a pack
  // that will be added by hand.
  const isUrl = /^https:\/\//i.test(options.source || '');
  const pack = isUrl ? (await fetchPack({
    url: options.source, folder: options.folder, token: process.env.GITHUB_TOKEN, maxBytes: 5 * 1024 * 1024,
  })).pack
    : options.source ? readPack(options.source, { prefix: options.prefix, folder: options.folder }) : [];
  if (!pack.length && !options.purge) {
    console.error('No usable images in that pack.');
    process.exit(1);
  }
  // `--plan` reads the pack locally and prints exactly what would be uploaded:
  // no token, no request, so a zip can be checked before it touches the bot.
  if (options.plan) {
    console.log(JSON.stringify({
      folder: options.folder || null,
      count: pack.length,
      emojis: pack.map((item) => ({ name: item.name, bytes: item.data.length, file: item.file })),
      skipped: pack.skipped || [],
    }, null, 2));
    return;
  }
  const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
  const applicationId = process.env.DISCORD_APPLICATION_ID || process.env.CLIENT_ID;
  if (!options.dryRun && (!token || !applicationId)) {
    console.error('Set DISCORD_TOKEN and DISCORD_APPLICATION_ID to upload; --dry-run needs neither.');
    process.exit(2);
  }
  const report = await syncEmojis({ token, applicationId, pack, prune: options.prune, replace: options.replace, dryRun: options.dryRun });
  const summary = {
    added: report.create.length,
    removed: report.remove.length,
    kept: report.keep.length,
    limit: report.limit,
    overLimit: report.capped,
    skipped: report.skipped,
    dryRun: Boolean(report.dryRun),
  };
  if (report.dryRun) {
    console.log(JSON.stringify({ ...summary, wouldAdd: report.create, wouldRemove: report.remove }, null, 2));
    return;
  }
  // The builders read this map; it only holds names and ids, never the images.
  fs.mkdirSync(path.dirname(MAP_FILE), { recursive: true });
  fs.writeFileSync(MAP_FILE, `${JSON.stringify(report.map, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(`${error.code || 'EMOJI_SYNC'}: ${error.message}`);
  process.exit(1);
});
