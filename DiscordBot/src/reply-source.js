'use strict';

function normalizedId(value) {
  return value == null ? null : String(value);
}

function assertSameLocation(commandMessage, sourceMessage) {
  if (normalizedId(commandMessage.channelId) !== normalizedId(sourceMessage.channelId)
      || normalizedId(commandMessage.guildId) !== normalizedId(sourceMessage.guildId)) {
    throw new Error('Reply to a message in the same channel and server.');
  }
}

async function fetchReplySource(message) {
  const reference = message.reference;
  if (!reference) return null;

  if ((reference.channelId && normalizedId(reference.channelId) !== normalizedId(message.channelId))
      || (reference.guildId != null && normalizedId(reference.guildId) !== normalizedId(message.guildId))) {
    throw new Error('Reply to a message in the same channel and server.');
  }
  if (typeof message.fetchReference !== 'function') {
    throw new Error('Could not load the replied-to message.');
  }

  let sourceMessage;
  try {
    sourceMessage = await message.fetchReference();
  } catch {
    throw new Error('Could not load the replied-to message; check the bot can read message history.');
  }
  assertSameLocation(message, sourceMessage);
  return sourceMessage;
}

module.exports = { fetchReplySource };
