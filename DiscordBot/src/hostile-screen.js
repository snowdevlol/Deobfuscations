'use strict';

/**
 * Wires detection, storage and notification together for one submitted file.
 *
 * Kept out of the message handler so the behaviour can be tested without a
 * Discord client: the channel lookup is injectable, and the reply is a
 * callback.
 */

const { scanHostileSource } = require('./hostile-source');
const { quarantineSource } = require('./quarantine');
const { buildHostileAlert, createAlertDeduper, submitterNotice } = require('./hostile-alert');

/** The configured channel, else the one the file arrived in. */
async function defaultChannelResolver({ client, message, config }) {
  const wanted = config?.adminAlertChannelId;
  if (wanted && client?.channels?.fetch) {
    try {
      const channel = await client.channels.fetch(wanted);
      if (channel?.send) return channel;
    } catch { /* fall back to the channel the file arrived in */ }
  }
  return message?.channel && typeof message.channel.send === 'function' ? message.channel : null;
}

function createHostileScreen({ config, deduper = createAlertDeduper(), quarantiner = quarantineSource, channelResolver = defaultChannelResolver } = {}) {
  /**
   * @returns {null | {scan:object, stored:object, alerted:boolean}} null when the
   * input is clean or cannot be read as text.
   */
  return async function screen(message, input, { reply } = {}) {
    if (!input?.buffer?.length) return null;
    // Bytecode and other binary inputs are not scanned as text: decoding them
    // would produce noise instead of evidence.
    if (input.buffer.includes(0)) return null;
    let source;
    try { source = new TextDecoder('utf-8', { fatal: true }).decode(input.buffer); }
    catch { return null; }

    const scan = scanHostileSource(source);
    if (scan.verdict === 'clear') return null;

    // The file is always kept; only the announcement is rate limited, so a loop
    // of the same upload cannot flood the people who have to read it.
    const stored = quarantiner({
      source: input.buffer,
      name: input.name,
      userId: message?.author?.id,
      guildId: message?.guildId,
      channelId: message?.channelId,
      messageId: message?.id,
      scan,
    });

    let alerted = false;
    if (deduper.shouldSend(message?.author?.id, stored.sha256)) {
      const channel = await channelResolver({ client: message?.client, message, config });
      if (channel?.send) {
        const alert = buildHostileAlert({
          scan,
          userId: message?.author?.id,
          userTag: message?.author?.username,
          fileName: input.name,
          bytes: input.buffer.length,
          channelId: message?.channelId,
          quarantine: stored,
          ownerId: config?.ownerId,
          roleId: config?.adminRoleId,
        });
        // The payload carries its own components; the mentions are merged onto
        // it. Sending the wrapper object would deliver a message with no body.
        try {
          await channel.send({ ...alert.payload, allowedMentions: alert.allowedMentions });
          alerted = true;
        } catch { alerted = false; }
      }
    }

    // The submitter is told what happened, without a ping, and never with the
    // stored copy or its location.
    if (typeof reply === 'function') {
      try { await reply(submitterNotice(scan, stored)); } catch { /* the alert is what matters */ }
    }
    return { scan, stored, alerted };
  };
}

/**
 * A hostile file stops the job; a suspicious one does not.
 *
 * The dumper cannot be hurt by either — the sandbox has no real file system —
 * but a script that deletes, enumerates or shells out is an attack on the host,
 * and running it to completion hands the attacker the output they wanted
 * (paths, environment, execution surface). The alert alone records the attempt;
 * stopping is what makes it fail.
 */
function blocksJob(scan) {
  return scan?.verdict === 'hostile';
}

module.exports = { blocksJob, createHostileScreen, defaultChannelResolver };
