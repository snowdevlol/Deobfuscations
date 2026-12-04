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

/**
 * Where a hostile-upload alert goes: the configured admin channel, else the owner's
 * DMs — and never the channel the file arrived in.
 *
 * Falling back to `message.channel` looked harmless and was not: an upload in a DM
 * resolves to the *submitter's* DM, so the alert about an attacker went straight to
 * the attacker and the owner learned nothing. An alert that can be delivered to the
 * person it is about is not an alert.
 */
async function resolveAlertChannel({ client, config }) {
  const wanted = config?.adminAlertChannelId;
  if (wanted && client?.channels?.fetch) {
    try {
      const channel = await client.channels.fetch(wanted);
      if (channel?.send) return channel;
    } catch { /* fall through to the owner */ }
  }
  const ownerId = config?.ownerId;
  if (ownerId && client?.users?.fetch) {
    try {
      const owner = await client.users.fetch(ownerId);
      if (owner?.send) return owner;
    } catch { /* no owner DM available */ }
  }
  return null;
}

function createHostileScreen({ config, audit = null, deduper = createAlertDeduper(), quarantiner = quarantineSource, channelResolver = resolveAlertChannel } = {}) {
  /**
   * @returns {null | {scan:object, stored:object, alerted:boolean}} null when the
   * input is clean or cannot be read as text.
   */
  return async function screen(message, input, { reply } = {}) {
    const mode = String(process.env.HOSTILE_SCREEN || '').trim().toLowerCase();
    if (mode === 'off') return null;
    // `report` keeps everything the guard does — the scan, the stored copy, the
    // operator alert, the audit entry — and drops only the refusal. The sandbox is
    // still the boundary, so an operator who would rather see a suspicious upload in
    // the log than have a job refused can run this way.
    const reportOnly = mode === 'report';
    if (!input?.buffer?.length) return null;
    // Bytecode and other binary inputs are not scanned as text: decoding them
    // would produce noise instead of evidence.
    if (input.buffer.includes(0)) return null;
    let source;
    try { source = new TextDecoder('utf-8', { fatal: true }).decode(input.buffer); }
    catch { return null; }

    const scan = scanHostileSource(source);
    if (scan.verdict === 'clear') return null;

    // Only a finding that acts on the host stops the job. A file that fetches a URL,
    // lists files or loads `fs` is recorded and then analysed normally: those are
    // ordinary shapes in the files this bot is asked to read, and refusing them was
    // failing the job the user actually wanted.
    if (!blocksJob(scan)) {
      if (audit) audit.record('upload_reported', {
        userId: message?.author?.id, userTag: message?.author?.username,
        guildId: message?.guildId, channelId: message?.channelId,
        fileName: input.name, bytes: input.buffer.length,
        verdict: scan.verdict,
        findings: scan.findings.map(finding => ({ id: finding.id, severity: finding.severity })),
      });
      return null;
    }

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
    let alertDelivered = 'suppressed';
    if (deduper.shouldSend(message?.author?.id, stored.sha256)) {
      const channel = await channelResolver({ client: message?.client, config });
      if (channel?.send) {
        const alert = buildHostileAlert({
          scan,
          reportOnly,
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
          alertDelivered = 'sent';
        } catch { alerted = false; alertDelivered = 'failed'; }
      } else {
        alertDelivered = 'no-channel';
      }
    }

    // The trail outlives the message: who sent it, what it tried, and whether the
    // owner was actually told.
    if (audit) audit.record('hostile_upload', {
      userId: message?.author?.id, userTag: message?.author?.username,
      guildId: message?.guildId, channelId: message?.channelId,
      fileName: input.name, bytes: input.buffer.length, sha256: stored.sha256,
      verdict: scan.verdict, severity: scan.severity,
      findings: scan.findings.map(finding => ({ id: finding.id, severity: finding.severity })),
      quarantined: stored.stored === true, alerted, alertDelivered,
    });

    // The submitter is told what happened, without a ping, and never with the
    // stored copy or its location. In report mode nothing was refused, so there is
    // nothing to tell them and the job continues.
    if (!reportOnly && typeof reply === 'function') {
      try { await reply(submitterNotice(scan, stored)); } catch { /* the alert is what matters */ }
    }
    return {
      scan: reportOnly ? { ...scan, blocking: false, reportOnly: true } : scan,
      stored,
      alerted,
    };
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
  if (!scan) return false;
  if (typeof scan.blocking === 'boolean') return scan.blocking;
  return scan.verdict === 'hostile';
}

module.exports = { blocksJob, createHostileScreen, resolveAlertChannel, defaultChannelResolver: resolveAlertChannel };
