'use strict';

function normalizedId(value) {
  return value == null ? null : String(value);
}

function assertSameLocation(commandMessage, sourceMessage) {
  if (normalizedId(commandMessage.channelId) !== normalizedId(sourceMessage.channelId)
      || normalizedId(commandMessage.guildId) !== normalizedId(sourceMessage.guildId)) {
    throw new Error('استخدم ردًا على رسالة من القناة والخادم نفسيهما.');
  }
}

async function fetchReplySource(message) {
  const reference = message.reference;
  if (!reference) return null;

  if ((reference.channelId && normalizedId(reference.channelId) !== normalizedId(message.channelId))
      || (reference.guildId != null && normalizedId(reference.guildId) !== normalizedId(message.guildId))) {
    throw new Error('استخدم ردًا على رسالة من القناة والخادم نفسيهما.');
  }
  if (typeof message.fetchReference !== 'function') {
    throw new Error('تعذر تحميل الرسالة المُجاب عليها.');
  }

  let sourceMessage;
  try {
    sourceMessage = await message.fetchReference();
  } catch {
    throw new Error('تعذر تحميل الرسالة المُجاب عليها؛ تأكد أن للبوت صلاحية قراءة سجل الرسائل.');
  }
  assertSameLocation(message, sourceMessage);
  return sourceMessage;
}

module.exports = { fetchReplySource };
