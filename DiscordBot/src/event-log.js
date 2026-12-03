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
const { card, cardMessage, cardBrand, fact, block, subjectLine, measureV2, fitV2 } = require('./card');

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

/** Each logged event gets the same small vocabulary the rest of the bot uses. */
const EVENT_STYLE = {
  message_delete: { title: 'Message deleted', tone: 'file' },
  message_delete_bulk: { title: 'Messages deleted in bulk', tone: 'fail' },
  message_delete_bulk_truncated: { title: 'Bulk delete truncated', tone: 'warn' },
  message_update: { title: 'Message edited', tone: 'note' },
  message_create: { title: 'Message sent', tone: 'info' },
  log_failure: { title: 'Log handler failed', tone: 'warn' },
};

function humanise(type) {
  return String(type || 'event').replace(/_/g, ' ').replace(/^./, letter => letter.toUpperCase());
}

/**
 * The log channel's message: the same card shell as every other reply, with the
 * message id, the author, the files and — when content logging is on — the text that
 * was removed or replaced, quoted. No colour and no embed: a container, an icon from
 * the server's pack, a divider and the brand line.
 */
function eventCard(event, { footer } = {}) {
  const style = EVENT_STYLE[event?.type] || { title: humanise(event?.type), tone: 'note' };
  const facts = [];
  if (event?.channelId) facts.push(fact('Channel', `\`${String(event.channelId).slice(0, 32)}\``));
  if (event?.messageId) facts.push(fact('Message', `\`${String(event.messageId).slice(0, 32)}\``));
  if (event?.guildId) facts.push(fact('Server', `\`${String(event.guildId).slice(0, 32)}\``));
  if (event?.files) facts.push(fact('Files', String(event.files)));
  if (event?.bulk) facts.push(fact('In batch', String(event.bulk)));
  if (event?.logged && event?.total) facts.push(fact('Logged', `${event.logged} of ${event.total}`));
  if (event?.contentChanged === false) facts.push(fact('Content', 'unchanged'));

  const blocks = [];
  if (event?.content) blocks.push(block('Content', event.content));
  if (event?.before) blocks.push(block('Before', event.before));
  if (Array.isArray(event?.attachments) && event.attachments.length) {
    blocks.push(block('Files', event.attachments.map(file => {
      const size = file.bytes === null ? '' : ` (${file.bytes} bytes)`;
      return `${file.name}${size}${file.type ? ` ${file.type}` : ''}`;
    }).join('\n')));
  }

  const container = card({
    title: style.title,
    tone: style.tone,
    subject: event?.authorId ? subjectLine('Author', event.authorTag || 'unknown', event.authorId) : null,
    facts,
    blocks,
    footer: footer || `${cardBrand()} · ${new Date().toISOString()}`,
  });
  const components = [container.toJSON()];
  const measured = measureV2(components);
  if (measured.text > 4000 || measured.nodes > 40) {
    // A clipped content line cannot realistically reach this, but a card that Discord
    // would reject is fitted rather than dropped on the floor.
    if (fitV2(components) === null) return null;
  }
  return cardMessage(components);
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
        .then(() => {
          const payload = eventCard(event);
          if (payload) return channel.send(payload);
          return channel.send(`\`\`\`\n${formatForChannel(event)}\n\`\`\``);
        })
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

module.exports = {
  attachEventLogging, messageEvent, eventCard, EVENT_STYLE, formatForChannel, attachmentsOf, clip, MAX_BULK,
};
