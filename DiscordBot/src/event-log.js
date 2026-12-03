'use strict';

// Message and file logging: what was sent, what was edited, and — the part that
// matters when a file disappears — **which files were deleted, and by whom**.
//
// Discord only hands a deleted message over the gateway once, and only with what it
// still had cached, so this is written as an event handler rather than a query. Two
// destinations, and either can be off:
//
//   * the audit file (`audit-log.js`), which survives a restart and is what `.audit`
//     reads;
//   * a Discord log channel (`LOG_CHANNEL_ID`), which is what a human watches.
//
// Every string goes through the audit log's sanitiser, which scrubs credentials and
// clips the length: a message that contains a token must not move that token into a
// log channel. Attachment metadata (name, size, type, URL) is recorded even when the
// content is not, because the file is the thing being tracked.
const { formatEvent } = require('./audit-log');

const MAX_CONTENT = 300;
const MAX_ATTACHMENTS = 6;
const MAX_BULK = 40;

function userIdOf(user) {
  if (!user) return null;
  if (typeof user.id === 'string') return user.id;
  if (typeof user.user?.id === 'string') return user.user.id;
  return null;
}

function tagOf(user) {
  if (!user) return null;
  if (typeof user.tag === 'string') return user.tag;
  if (typeof user.username === 'string') return user.username;
  if (typeof user.user?.username === 'string') return user.user.username;
  return null;
}

function attachmentsOf(message) {
  const source = message?.attachments;
  const list = Array.isArray(source) ? source
    : typeof source?.values === 'function' ? [...source.values()]
      : typeof source?.size === 'number' && Array.isArray(source?.map) ? source.map(item => item) : [];
  return list.slice(0, MAX_ATTACHMENTS).map(item => ({
    name: String(item?.name ?? 'unknown').slice(0, 120),
    bytes: Number.isSafeInteger(item?.size) ? item.size : null,
    type: item?.contentType ? String(item.contentType).slice(0, 80) : null,
    url: typeof item?.url === 'string' ? item.url.slice(0, 300) : null,
  }));
}

function clip(value, limit = MAX_CONTENT) {
  if (typeof value !== 'string' || !value) return null;
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit)}…`;
}

/** The record written for a deleted (or edited) message. Pure, so it can be tested. */
function messageEvent(kind, message, extra = {}) {
  const attachments = attachmentsOf(message);
  return {
    type: kind,
    guildId: message?.guildId ?? null,
    channelId: message?.channelId ?? null,
    messageId: message?.id ?? null,
    authorId: userIdOf(message?.author),
    authorTag: tagOf(message?.author),
    content: extra.content ?? clip(message?.content),
    attachments,
    files: attachments.length,
    ...extra.fields,
  };
}

function formatForChannel(event) {
  const parts = [formatEvent(event)];
  if (Array.isArray(event.attachments) && event.attachments.length > 0) {
    for (const file of event.attachments) {
      parts.push(`  file: ${file.name}${file.bytes === null ? '' : ` (${file.bytes} bytes)`}${file.type ? ` ${file.type}` : ''}`);
    }
  }
  return parts.join('\n').slice(0, 1800);
}

/**
 * Register the handlers. `client` is anything with `.on(event, fn)`; `send` is where
 * a human-readable line goes (a Discord channel, or null); `audit` is the log.
 * Returns a `detach()` so a test can unhook the listeners.
 */
function attachEventLogging({ client, audit, channel = null, logContent = true, logCreates = false } = {}) {
  const record = (event) => {
    if (audit) audit.record(event.type, event);
    if (channel && typeof channel.send === 'function') {
      // A log channel is best effort: a permission error must not stop the handler.
      Promise.resolve()
        .then(() => channel.send(`\`\`\`\n${formatForChannel(event)}\n\`\`\``))
        .catch(() => {});
    }
    return event;
  };

  const handlers = {
    messageDelete: (message) => record(messageEvent('message_delete', message, {
      fields: { hadFiles: Boolean(attachmentsOf(message).length) },
    })),
    messageDeleteBulk: (messages) => {
      const list = typeof messages?.values === 'function' ? [...messages.values()] : Array.isArray(messages) ? messages : [];
      list.slice(0, MAX_BULK).forEach(message => record(messageEvent('message_delete_bulk', message, {
        fields: { hadFiles: Boolean(attachmentsOf(message).length), bulk: list.length },
      })));
      if (list.length > MAX_BULK) {
        record({ type: 'message_delete_bulk_truncated', logged: MAX_BULK, total: list.length });
      }
    },
    messageUpdate: (before, after) => {
      const wasContent = before?.content ?? '';
      const nowContent = after?.content ?? '';
      if (wasContent === nowContent) return record(messageEvent('message_update', after ?? before, {
        fields: { contentChanged: false },
      }));
      record(messageEvent('message_update', after ?? before, {
        content: logContent ? clip(nowContent) : null,
        fields: { contentChanged: true, before: logContent ? clip(wasContent) : null },
      }));
    },
    // Off by default: logging every message in every channel is a privacy decision
    // the operator makes, not the bot's default.
    messageCreate: (message) => {
      if (!logCreates) return null;
      return record(messageEvent('message_create', message, {
        content: logContent ? clip(message?.content) : null,
        fields: { hadFiles: Boolean(attachmentsOf(message).length) },
      }));
    },
  };

  const attached = [];
  for (const [event, handler] of Object.entries(handlers)) {
    const safe = (...args) => {
      try { return handler(...args); } catch (error) {
        if (audit) audit.record('log_failure', { event, reason: error.code || 'handler-failed' });
        return null;
      }
    };
    client.on(event, safe);
    attached.push([event, safe]);
  }

  return {
    detach() { for (const [event, handler] of attached) client.off?.(event, handler); },
    handlers,
  };
}

module.exports = { attachEventLogging, messageEvent, formatForChannel, attachmentsOf, clip, MAX_BULK };
