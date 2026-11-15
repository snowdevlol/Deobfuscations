'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AttachmentBuilder, Client, GatewayIntentBits, Partials } = require('discord.js');
const config = require('./config');
const { HELP, parseCommand, resolveInputChoice } = require('./commands');
const { fetchReplySource } = require('./reply-source');
const { downloadFromUrl, validateFilename } = require('./download');
const { runTool } = require('./tools');

const activeUsers = new Set();
const lastStarted = new Map();
let activeJobs = 0;

function allowed(message) {
  if (config.allowedUserIds.size && !config.allowedUserIds.has(message.author.id)) return false;
  if (config.allowedGuildIds.size && (!message.guildId || !config.allowedGuildIds.has(message.guildId))) return false;
  return true;
}

function safeOutputName(inputName, outputExtension) {
  const base = path.basename(inputName, path.extname(inputName))
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .slice(0, 70) || 'script';
  return `${base}.deobfuscated${outputExtension}`;
}

function outputExtensionFor(tool, inputName) {
  return path.extname(String(inputName || '')).toLowerCase() === '.luau' ? '.luau' : tool.outputExtension;
}

function userError(error) {
  if (error.code === 'ETIMEDOUT') return 'انتهت مهلة فك التمويه. جرّب ملفًا أصغر أو أعد المحاولة لاحقًا.';
  if (error.code === 'OUTPUT_LIMIT') return 'الناتج أكبر من حد الرفع. اختبر ملفًا أصغر.';
  if (error.code === 'SYNTAX_INVALID') return String(error.message || 'فشل التحقق النحوي.').slice(0, 600);
  if (error.code === 'INPUT_LIMIT') return 'حجم المصدر تجاوز حد المعالجة.';
  if (error.code === 'FORMAT_FAILED') return 'تعذر تنسيق المصدر دون تغيير بنيته.';
  if (error.code === 'MOONSEC_DECOMPILE_FAILED') return 'تم فك MoonSec لكن تعذر إعادة بناء هذا الملف إلى مصدر Lua مقروء.';
  if (error.code === 'MOONSEC_QUALITY_REJECTED') return 'رفض البوت ناتج MoonSec لأن المفكك لم يستعد تعليمات Lua فعلية. تحقق من صيغة البايت‌كود وتوافق إصدار المفكك.';
  if (error.code === 'MOONSEC_V2_FAILED') return 'تعذر فك هذا الملف بمفكك MoonSec V2 التجريبي. بعض صيغ V2 غير مدعومة حاليًا.';
  if (error.code === 'CLYDE_FAILED') {
    // tools.js now forwards the engine's real stderr as the message. Show it
    // so the user sees the actual failing stage instead of a generic notice.
    const detail = String(error.message || '').trim();
    if (detail && !/did not recognize this input/i.test(detail)) return `تم التعرف على Clyde لكن فشل فك التمويه في مرحلة: ${detail}`;
    return 'تعذر فك هذا الملف بمفكك Clyde V2. تأكد أنه Clyde Stack-VM V2 وبصيغة مدعومة.';
  }
  if (error.code === 'ENGINE_EXIT') return 'المحرك لم يتعرف على الملف أو تعذّر فكّه. تأكد أن السكربت مشفر بهذه الأداة وبصيغة مدعومة.';
  const message = String(error.message || '').trim();
  if (/^(أرفق|يُسمح|الرابط|الامتدادات|المضيف|عنوان|الملف|حجم|تعذر تنزيل|انتهت مهلة)/.test(message)) return message;
  return 'تعذر معالجة الملف. تأكد أنه ملف Lua مدعوم لهذا المحرك ثم حاول مرة أخرى.';
}

function nonEmptyContent(value, fallback = 'تعذر معالجة الطلب.') {
  const text = String(value ?? '').trim();
  return text || fallback;
}

async function sendOrEditReply(message, status, content, options = {}) {
  const payload = { ...options, content: nonEmptyContent(content) };
  // Only edit a message that Discord.js confirms is editable.  This avoids
  // the secondary "message authored by another user" error hiding the real
  // engine failure (and is also safe for partial/mock messages in tests).
  if (status && status.editable !== false && typeof status.edit === 'function') {
    try {
      return await status.edit(payload);
    } catch (error) {
      console.warn('Status message could not be edited; sending a new reply:', error.message);
    }
  }
  return message.reply(payload);
}

async function obtainInput(choice, maxBytes) {
  if (choice.kind === 'url') return downloadFromUrl(choice.url, maxBytes);
  const attachment = choice.attachment;
  const name = validateFilename(attachment.name);
  if (Number(attachment.size) > maxBytes) throw new Error('حجم الملف يتجاوز الحد المسموح.');
  const downloaded = await downloadFromUrl(attachment.url, maxBytes);
  return { buffer: downloaded.buffer, name };
}

async function handleMessage(message) {
  if (message.author.bot) return;
  const parsed = parseCommand(message.content);
  if (!parsed) return;
  if (!allowed(message)) return;
  if (parsed.kind === 'help') {
    await message.reply({ content: HELP, allowedMentions: { parse: [] } });
    return;
  }
  let choice;
  try {
    const repliedMessage = await fetchReplySource(message);
    choice = resolveInputChoice(message, parsed, repliedMessage);
  }
  catch (error) {
    await message.reply({ content: error.message, allowedMentions: { parse: [] } });
    return;
  }
  if (activeJobs >= 1 || activeUsers.has(message.author.id)) {
    await message.reply({ content: 'يوجد طلب قيد المعالجة الآن. انتظر حتى ينتهي ثم أرسل طلبك.', allowedMentions: { parse: [] } });
    return;
  }
  if (lastStarted.size > 1000) {
    const cutoff = Date.now() - Math.max(config.userCooldownMs * 4, 60000);
    for (const [userId, startedAt] of lastStarted) if (startedAt < cutoff) lastStarted.delete(userId);
    while (lastStarted.size > 10000) lastStarted.delete(lastStarted.keys().next().value);
  }
  const last = lastStarted.get(message.author.id) || 0;
  if (Date.now() - last < config.userCooldownMs) {
    await message.reply({ content: 'انتظر قليلًا قبل إرسال طلب آخر.', allowedMentions: { parse: [] } });
    return;
  }
  activeJobs += 1;
  activeUsers.add(message.author.id);
  lastStarted.set(message.author.id, Date.now());
  let status;
  let tempDir;
  try {
    status = await message.reply({ content: `⏳ استلمت الملف. جاري تشغيل ${parsed.tool.label}…`, allowedMentions: { parse: [] } });
    const input = await obtainInput(choice, config.maxInputBytes);
    if (!input.buffer.length || input.buffer.includes(0)) throw new Error('الملف فارغ أو لا يبدو نص Lua.');
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'deobfs-bot-'));
    await fs.promises.chmod(tempDir, 0o700);
    const inputPath = path.join(tempDir, `input${path.extname(input.name).toLowerCase()}`);
    const outputExtension = outputExtensionFor(parsed.tool, input.name);
    const outputName = safeOutputName(input.name, outputExtension);
    const outputPath = path.join(tempDir, outputName);
    await fs.promises.writeFile(inputPath, input.buffer, { mode: 0o600 });
    await runTool(parsed.tool.key, inputPath, outputPath, {
      tmpDir: tempDir,
      timeoutMs: config.processTimeoutMs,
      maxOutputBytes: config.maxOutputBytes,
      geminiApiKey: config.geminiApiKey,
      geminiModel: config.geminiModel,
      geminiEndpoint: config.geminiEndpoint,
      onGeminiWarning: (warning) => console.warn(`[${parsed.tool.key}] ${warning}`),
    });
    await sendOrEditReply(message, status, `✅ اكتمل ${parsed.tool.label}. النتيجة: ${parsed.tool.outputNote}.`, {
      files: [new AttachmentBuilder(outputPath, { name: outputName })],
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    const text = userError(error);
    await sendOrEditReply(message, status, `❌ ${text}`, { allowedMentions: { parse: [] } }).catch((replyError) => {
      console.error('Could not send error reply:', replyError.message);
    });
  } finally {
    if (tempDir) await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    activeUsers.delete(message.author.id);
    activeJobs = Math.max(0, activeJobs - 1);
  }
}

async function start() {
  if (!config.token) throw new Error('ضع DISCORD_TOKEN في DiscordBot/.env أو في متغيرات بيئة الاستضافة.');
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel],
  });
  client.once('clientReady', (readyClient) => console.log(`Deobfuscations bot ready as ${readyClient.user.tag}`));
  client.on('messageCreate', (message) => { handleMessage(message).catch((error) => console.error('Message handler failed:', error.message)); });
  client.on('error', (error) => console.error('Discord client error:', error.message));
  await client.login(config.token);
  const shutdown = () => {
    client.destroy();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { handleMessage, outputExtensionFor, safeOutputName, userError, nonEmptyContent, sendOrEditReply };
