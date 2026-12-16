'use strict';

const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  Partials,
} = require('discord.js');
const config = require('./config');
const { parseCommand, parseSelectionId } = require('./commands');
const { ENGINE_BY_ID } = require('./catalog');
const { InputError, obtainFetch, obtainSource } = require('./inputs');
const { createJobQueue } = require('./queue');
const { runEngine } = require('./runner');
const {
  SUCCESS_EMOJI,
  buildDetectionEmbed,
  buildEnginesEmbed,
  buildErrorEmbed,
  buildFetchedEmbed,
  buildHelpEmbed,
  buildPickerEmbed,
  buildPickerRows,
  buildProcessingEmbed,
  buildSuccessEmbed,
} = require('./ui');

const ALLOWED_MENTIONS = Object.freeze({ parse: [] });

function cleanErrorCode(error) {
  return /^[A-Z0-9_]{1,48}$/.test(String(error?.code || '')) ? error.code : 'UNKNOWN';
}

function publicError(error) {
  if (error instanceof InputError) return error.message;
  const code = cleanErrorCode(error);
  const known = {
    SAFE_MODE: 'SAFE_MODE is on. This command executes submitted code; set SAFE_MODE=0 only in an isolated deployment.',
    MNV_RUNTIME_DISABLED: 'MoonVeil is disabled. Review the safe-mode and MoonVeil runtime settings in the ZigZag configuration.',
    DUMPER_UNAVAILABLE: 'Arena Env is not installed or its simulated runtime could not start.',
    DUMPER_EMPTY: 'The simulated run produced no observable output; no trace file was attached.',
    DUMPER_TERMINATED: 'The submitted script terminated its disposable simulation before a trace was produced.',
    DUMPER_OPTION_UNSUPPORTED: 'That dump option is not supported by this runtime.',
    SYNTAX_INVALID: 'The input could not be parsed by the available Lua/Luau runtime.',
    MNV_RUNTIME_UNAVAILABLE: 'MoonVeil’s required runtime tools are not available on this host.',
    MNV_RUNTIME_FAILED: 'MoonVeil could not process this input. No output file was attached.',
    CHAOTIC_GOOD_ONLY: 'The selected engine accepts ChaoticGood LuaObfuscator files only; this input did not match that family.',
    CHAOTIC_GOOD_LIMIT: 'ChaoticGood uses the existing LuaObfuscator detector limit of 1 MiB.',
    INPUT_LIMIT: 'The input exceeds the configured size limit.',
    OUTPUT_LIMIT: 'The output exceeds the configured size limit.',
    OUTPUT_EMPTY: 'The engine returned an empty file; no output was attached.',
    OUTPUT_MISSING: 'The engine did not produce a downloadable output.',
    OUTPUT_PATH_INVALID: 'The engine output failed a workspace safety check.',
    OUTPUT_SYNTAX_INVALID: 'The engine output did not pass the available Lua/Luau syntax checks.',
    INVALID_SOURCE: 'The input is not valid Lua/Luau text for this engine.',
    ENGINE_EXIT: 'The selected engine could not process this input. No output file was attached.',
    ENGINE_FAILED: 'The selected engine could not process this input. No output file was attached.',
    ETIMEDOUT: 'The selected engine exceeded its time limit. No output file was attached.',
    QUEUE_FULL: 'ZigZag is busy right now. Please try again shortly.',
    UNKNOWN_ENGINE: 'That engine is not available in ZigZag v2.',
  };
  if (known[code]) return known[code];
  if (['ENOENT', 'EACCES', 'EPERM'].includes(code)) return 'The selected engine is not installed or could not be started on this host.';
  return 'The request could not be completed. No output file was attached.';
}

function safeFilename(value, fallback = 'fetched.lua') {
  const base = path.basename(String(value || fallback))
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .slice(0, 120);
  return base || fallback;
}

function createBot(options = {}) {
  const botConfig = options.config || config;
  const client = options.client || new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel],
  });
  const queue = options.queue || createJobQueue({
    concurrency: botConfig.maxConcurrentJobs,
    maxQueued: botConfig.maxQueuedJobs,
  });
  const run = options.runEngine || runEngine;
  const sourceReader = options.obtainSource || obtainSource;
  const fetchReader = options.obtainFetch || obtainFetch;
  const pendingSelections = new Map();
  const activeUsers = new Set();
  let botReady = false;
  let healthServer = null;

  function pruneSelections() {
    const now = Date.now();
    for (const [token, entry] of pendingSelections) {
      if (entry.expiresAt <= now) pendingSelections.delete(token);
    }
  }

  function totalPendingBytes() {
    let bytes = 0;
    for (const entry of pendingSelections.values()) bytes += entry.input.buffer.length;
    return bytes;
  }

  function permitted(message) {
    if (!botConfig.allowedGuildIds.size) return true;
    return Boolean(message.guildId && botConfig.allowedGuildIds.has(String(message.guildId)));
  }

  async function editStatus(status, data) {
    return status.edit({ ...data, allowedMentions: ALLOWED_MENTIONS });
  }

  async function sendError(status, target, error) {
    const payload = { content: '', embeds: [buildErrorEmbed(publicError(error))], components: [], allowedMentions: ALLOWED_MENTIONS };
    if (status?.edit) return status.edit(payload);
    return target.reply(payload);
  }

  async function detect(source) {
    if (typeof options.detectStatic === 'function') return options.detectStatic(source);
    const { detectStatic } = require(path.join(botConfig.discordBotSrc, 'detect'));
    return detectStatic(source, { timeoutMs: 12000 });
  }

  async function handleMessage(message) {
    if (!message || message.author?.bot) return;
    const command = parseCommand(message.content, botConfig.prefix);
    if (!command) return;
    if (!permitted(message)) return;

    if (command.name === 'help') {
      await message.reply({ embeds: [buildHelpEmbed(botConfig.prefix)], allowedMentions: ALLOWED_MENTIONS });
      return;
    }
    if (command.name === 'engines') {
      await message.reply({ embeds: [buildEnginesEmbed()], allowedMentions: ALLOWED_MENTIONS });
      return;
    }

    const userId = String(message.author.id);
    if (activeUsers.has(userId)) {
      await message.reply({ embeds: [buildErrorEmbed('You already have a ZigZag job in progress.')], allowedMentions: ALLOWED_MENTIONS });
      return;
    }
    activeUsers.add(userId);

    let status;
    try {
      const initialTitle = ({
        get: 'Fetching URL',
        detect: 'Checking Lua family',
        dump: 'Preparing Arena Env dump',
        rename: 'Preparing Rename',
        deobf: 'Preparing deobfuscation',
      })[command.name] || 'Preparing request';
      const initialDescription = command.name === 'dump'
        ? 'The source will run only inside the disposable simulated environment; SAFE_MODE must be off.'
        : 'Checking the input and applying the configured size and URL safety limits.';
      status = await message.reply({ embeds: [buildProcessingEmbed(initialTitle, initialDescription)], allowedMentions: ALLOWED_MENTIONS });

      if (command.name === 'get') {
        const startedAt = performance.now();
        const fetched = await queue.enqueue(() => fetchReader(message, command.args, botConfig.maxInputBytes));
        const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
        await editStatus(status, {
          content: SUCCESS_EMOJI,
          embeds: [buildFetchedEmbed({ name: fetched.name, size: fetched.buffer.length, durationMs })],
          components: [],
          files: [{ attachment: fetched.buffer, name: safeFilename(fetched.name) }],
        });
        return;
      }

      const input = await queue.enqueue(() => sourceReader(message, command.args, botConfig.maxInputBytes));
      if (command.name === 'detect') {
        const source = new TextDecoder('utf-8', { fatal: true }).decode(input.buffer);
        const report = await queue.enqueue(() => detect(source));
        await editStatus(status, {
          content: SUCCESS_EMOJI,
          embeds: [buildDetectionEmbed(report)],
          components: [],
        });
        return;
      }
      if (command.name === 'deobf') {
        await editStatus(status, { embeds: [buildProcessingEmbed('Checking input', 'Running a bounded static family check before showing the engine choices.')], components: [] });
        let report = null;
        try { report = await queue.enqueue(() => detect(new TextDecoder('utf-8', { fatal: true }).decode(input.buffer))); }
        catch { /* detection is advisory; the manual engine picker remains available */ }
        pruneSelections();
        const token = randomBytes(10).toString('hex');
        if (pendingSelections.size >= botConfig.maxPendingSelections
          || totalPendingBytes() + input.buffer.length > botConfig.maxPendingBytes) {
          throw Object.assign(new Error('Too many waiting engine selections.'), { code: 'QUEUE_FULL' });
        }
        pendingSelections.set(token, {
          userId,
          messageId: status.id,
          input,
          expiresAt: Date.now() + botConfig.selectionTtlMs,
        });
        try {
          await editStatus(status, {
            embeds: [buildPickerEmbed(report)],
            components: buildPickerRows(token),
          });
        } catch (error) {
          pendingSelections.delete(token);
          throw error;
        }
        return;
      }

      if (command.name === 'dump') {
        await editStatus(status, {
          embeds: [buildProcessingEmbed('Running Arena Env', 'Recording a partial behavioral trace inside the disposable simulated Roblox environment; this is not original source.')],
          components: [],
        });
        const result = await queue.enqueue(() => run('dump', input, {
          maxInputBytes: botConfig.maxInputBytes,
          maxOutputBytes: botConfig.maxOutputBytes,
          timeoutMs: botConfig.processTimeoutMs,
        }));
        await editStatus(status, {
          content: SUCCESS_EMOJI,
          embeds: [buildSuccessEmbed(result)],
          components: [],
          files: [{ attachment: result.buffer, name: safeFilename(result.outputName, 'arena-env-trace.luau') }],
        });
        return;
      }

      await editStatus(status, { embeds: [buildProcessingEmbed('Rename', 'Applying the existing conservative local rename and formatting path.')], components: [] });
      const result = await queue.enqueue(() => run('rename', input, {
        maxInputBytes: botConfig.maxInputBytes,
        maxOutputBytes: botConfig.maxOutputBytes,
        timeoutMs: botConfig.processTimeoutMs,
      }));
      await editStatus(status, {
        content: SUCCESS_EMOJI,
        embeds: [buildSuccessEmbed(result)],
        components: [],
        files: [{ attachment: result.buffer, name: safeFilename(result.outputName, 'renamed.lua') }],
      });
    } catch (error) {
      await sendError(status, message, error).catch(() => {});
      console.error(`[ZigZag v2] command failed (${cleanErrorCode(error)})`);
    } finally {
      activeUsers.delete(userId);
    }
  }

  async function ephemeralError(interaction, text) {
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: text, flags: MessageFlags.Ephemeral, allowedMentions: ALLOWED_MENTIONS }).catch(() => {});
      return;
    }
    await interaction.reply({ content: text, flags: MessageFlags.Ephemeral, allowedMentions: ALLOWED_MENTIONS }).catch(() => {});
  }

  async function handleInteraction(interaction) {
    if (!interaction?.isButton?.()) return;
    const selected = parseSelectionId(interaction.customId);
    if (!selected) return;
    pruneSelections();
    const entry = pendingSelections.get(selected.token);
    if (!entry || entry.expiresAt <= Date.now() || entry.messageId !== interaction.message?.id) {
      pendingSelections.delete(selected.token);
      await ephemeralError(interaction, 'This engine selection has expired. Run `.deobf` again.');
      return;
    }
    if (entry.userId !== String(interaction.user?.id)) {
      await ephemeralError(interaction, 'Only the person who opened this engine selection can use it.');
      return;
    }
    if (activeUsers.has(entry.userId)) {
      await ephemeralError(interaction, 'You already have a ZigZag job in progress.');
      return;
    }

    const engine = ENGINE_BY_ID.get(selected.engineId);
    if (!engine) {
      await ephemeralError(interaction, 'That engine is not available in ZigZag v2.');
      return;
    }
    pendingSelections.delete(selected.token);
    activeUsers.add(entry.userId);
    let acknowledged = false;
    try {
      await interaction.deferUpdate();
      acknowledged = true;
      await interaction.editReply({
        content: '',
        embeds: [buildProcessingEmbed(`Running ${engine.label}`, 'The selected existing engine is processing the input.')],
        components: [],
        allowedMentions: ALLOWED_MENTIONS,
      });
      const result = await queue.enqueue(() => run(engine.id, entry.input, {
        maxInputBytes: botConfig.maxInputBytes,
        maxOutputBytes: botConfig.maxOutputBytes,
        timeoutMs: botConfig.processTimeoutMs,
      }));
      await interaction.editReply({
        content: SUCCESS_EMOJI,
        embeds: [buildSuccessEmbed(result)],
        components: [],
        files: [{ attachment: result.buffer, name: safeFilename(result.outputName, 'deobfuscated.lua') }],
        allowedMentions: ALLOWED_MENTIONS,
      });
    } catch (error) {
      const payload = { content: '', embeds: [buildErrorEmbed(publicError(error))], components: [], allowedMentions: ALLOWED_MENTIONS };
      if (acknowledged) await interaction.editReply(payload).catch(() => {});
      else await ephemeralError(interaction, publicError(error));
      console.error(`[ZigZag v2] engine job failed (${cleanErrorCode(error)})`);
    } finally {
      activeUsers.delete(entry.userId);
    }
  }

  const selectionTimer = setInterval(pruneSelections, 60_000);
  selectionTimer.unref?.();
  client.on(Events.MessageCreate, message => { void handleMessage(message).catch(error => console.error(`[ZigZag v2] message handler failed (${cleanErrorCode(error)})`)); });
  client.on(Events.InteractionCreate, interaction => { void handleInteraction(interaction).catch(error => console.error(`[ZigZag v2] interaction handler failed (${cleanErrorCode(error)})`)); });
  client.once(Events.ClientReady, readyClient => {
    botReady = true;
    console.log(`ZigZag v2 is ready as ${readyClient.user?.tag || 'Discord bot'}.`);
  });

  return {
    client,
    pendingSelections,
    queue,
    handleMessage,
    handleInteraction,
    async start() {
      if (!botConfig.token) throw new Error('DISCORD_TOKEN is required; set it in Railway Variables or ZigZagV2/.env.');
      const rawPort = String(process.env.PORT ?? '').trim();
      if (rawPort) {
        if (!/^[1-9]\d*$/.test(rawPort) || Number(rawPort) > 65535) {
          throw new Error('PORT must be a valid TCP port.');
        }
        const { startHealthServer } = require(path.join(botConfig.discordBotSrc, 'health'));
        healthServer = await startHealthServer({
          port: Number(rawPort),
          isReady: () => botReady && (typeof client.isReady !== 'function' || client.isReady() === true),
          commit: process.env.RAILWAY_GIT_COMMIT_SHA,
        });
        healthServer.on('error', error => {
          console.error(`[ZigZag v2] health server failed (${cleanErrorCode(error)})`);
          process.exitCode = 1;
        });
      }
      try {
        await client.login(botConfig.token);
        return client;
      } catch (error) {
        if (healthServer) {
          await new Promise(resolve => healthServer.close(() => resolve()));
          healthServer = null;
        }
        client.destroy();
        throw error;
      }
    },
    async stop() {
      clearInterval(selectionTimer);
      client.destroy();
      if (healthServer) {
        const server = healthServer;
        healthServer = null;
        await new Promise(resolve => server.close(() => resolve()));
      }
    },
  };
}

async function start() {
  const bot = createBot();
  await bot.start();
  const shutdown = () => { void bot.stop().finally(() => process.exit(0)); };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return bot;
}

if (require.main === module) {
  start().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { cleanErrorCode, createBot, publicError, safeFilename, start };
