'use strict';

const fs = require('fs');
const http = require('http');

const API = process.env.DEOBF_API || 'http://127.0.0.1:8081';

function deobfFile(filePath) {
  return new Promise((resolve, reject) => {
    const src = fs.readFileSync(filePath);
    const req = http.request(API + '/deobfuscate', { method: 'POST', headers: { 'content-length': src.length } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { return reject(e); }
        if (body.ok) resolve(body.code);
        else reject(new Error(body.detail || body.error));
      });
    });
    req.on('error', reject);
    req.write(src);
    req.end();
  });
}

async function main() {
  const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } = require('discord.js');
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  const commands = [
    new SlashCommandBuilder().setName('deobf').setDescription('Deobfuscate an attached rbx.lol script').toJSON(),
  ];
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  await rest.put(Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID), { body: commands });

  client.on('interactionCreate', async (int) => {
    if (!int.isChatInputCommand() || int.commandName !== 'deobf') return;
    await int.deferReply();
    const att = int.options.getAttachment('file');
    if (!att) {
      await int.editReply('ارفق ملف بالأمر: /deobf file:...');
      return;
    }
    try {
      const res = await fetch(att.url);
      const src = Buffer.from(await res.arrayBuffer());
      if (src.length > 5 * 1024 * 1024) {
        await int.editReply('الملف أكبر من 5MB');
        return;
      }
      const out = await new Promise((resolve, reject) => {
        const rq = http.request(API + '/deobfuscate', { method: 'POST', headers: { 'content-length': src.length } }, (rs) => {
          const cs = [];
          rs.on('data', (c) => cs.push(c));
          rs.on('end', () => {
            const b = JSON.parse(Buffer.concat(cs).toString('utf8'));
            if (b.ok) resolve(b.code); else reject(new Error(b.detail || b.error));
          });
        });
        rq.on('error', reject);
        rq.write(src);
        rq.end();
      });
      const file = new (require('discord.js').AttachmentBuilder)(Buffer.from(out, 'utf8'), { name: 'deobfuscated.lua' });
      await int.editReply({ content: 'تم ✅', files: [file] });
    } catch (e) {
      await int.editReply('فشل: ' + e.message);
    }
  });

  client.login(process.env.DISCORD_TOKEN);
}

main().catch((e) => {
  process.stderr.write('bot failed: ' + e.message + '\n');
  process.exit(1);
});
