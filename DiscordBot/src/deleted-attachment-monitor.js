'use strict';
const https = require('node:https');
const {ContainerBuilder, TextDisplayBuilder, FileBuilder, MessageFlags} = require('discord.js');

// Discord CDN only, no redirects, no user-provided generic URL fetches.
function downloadAttachment(url, limit) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(url); } catch { reject(new Error('Invalid attachment URL')); return; }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'cdn.discordapp.com' || parsed.port || parsed.username || parsed.password || !parsed.pathname.startsWith('/attachments/')) {
      reject(new Error('Not a Discord attachment URL')); return;
    }
    let done = false, timer;
    const finish = (err, result) => { if (done) return; done=true; clearTimeout(timer); err ? reject(err) : resolve(result); };
    const req = https.get(parsed, {headers:{'accept-encoding':'identity'}}, res => {
      if (res.statusCode !== 200 || Number(res.headers['content-length'] || 0) > limit) {
        res.destroy(); finish(new Error('Attachment unavailable or too large')); return;
      }
      let size=0; const chunks=[];
      res.on('data', chunk => { size+=chunk.length; if (size>limit) req.destroy(new Error('Attachment too large')); else chunks.push(chunk); });
      res.on('end', () => finish(null,Buffer.concat(chunks)));
      res.on('error', error => finish(error));
      res.on('aborted', () => finish(new Error('Attachment aborted')));
    });
    timer=setTimeout(()=>req.destroy(new Error('Attachment download timed out')),8000);
    req.on('error',error=>finish(error));
  });
}

function safeName(name, index) {
  const clean=String(name || '').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,100).replace(/^\.+/,'');
  return `${index + 1}-${clean || 'attachment'}`;
}

function createDeletedAttachmentMonitor({guildId, userId, username='uyk2', fetchAttachment=downloadAttachment, isEnabled=()=>true, now=Date.now,
  ttlMs=10*60*1000, maxEntries=20, maxBytes=8*1024*1024, maxFileBytes=4*1024*1024, maxFiles=5}={}) {
  const entries=new Map();
  let reserved=0;
  function remove(id) {
    const e=entries.get(id); if (!e) return;
    entries.delete(id); reserved-=e.reserved;
    clearTimeout(e.timer);
  }
  function create(message) {
    if (!message || message.guildId!==guildId || message.author?.bot || !message.author ||
        message.author.username?.toLowerCase()!==username.toLowerCase() || (userId && message.author.id!==userId)) return;
    if (!message.id || entries.has(message.id) || typeof message.channel?.send!=='function') return;
    const files=[...(message.attachments?.values?.() || [])];
    if (!files.length || files.length>maxFiles || entries.size>=maxEntries) return;
    // A corrupt or unreadable setting must never enable monitoring implicitly.
    try { if (!isEnabled()) return; } catch { return; }
    if (files.some(f=>!Number.isSafeInteger(f.size) || f.size<0 || f.size>maxFileBytes)) return;
    const total=files.reduce((sum,f)=>sum+f.size,0);
    if (reserved+total>maxBytes) return;
    const entry={reserved:total, expires:now()+ttlMs, channel:message.channel, deleted:false, sent:false};
    entries.set(message.id,entry); reserved+=total;
    entry.timer=setTimeout(()=>remove(message.id),ttlMs); entry.timer.unref?.();
    entry.ready=Promise.allSettled(files.map(async (file,i)=>{
      const data=await fetchAttachment(file.url,Math.min(maxFileBytes,file.size));
      if (!Buffer.isBuffer(data) || data.length>file.size) throw new Error('Invalid attachment');
      return {attachment:data,name:safeName(file.name,i)};
    })).then(results => results.every(result=>result.status==='fulfilled') ? results.map(result=>result.value) : null);
  }
  async function removeMessage(message) {
    const entry=entries.get(message?.id);
    if (!entry || message.guildId!==guildId || entry.deleted) return;
    entry.deleted=true;
    const files=await entry.ready;
    if (entries.get(message.id)!==entry || now()>=entry.expires || !files || entry.sent) { remove(message.id); return; }
    try { if (!isEnabled()) { remove(message.id); return; } } catch { remove(message.id); return; }
    entry.sent=true;
    // File content is untrusted, never executed; a failed upload is not retried.
    const container=new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent('## Deleted attachment rescued\n> The author removed this message; the copy saved before deletion is attached.'));
    for (const file of files) container.addFileComponents(new FileBuilder().setURL(`attachment://${file.name}`));
    try { await entry.channel.send({components:[container.toJSON()],flags:MessageFlags.IsComponentsV2,files,allowedMentions:{parse:[]}}); }
    finally { remove(message.id); }
  }
  function clear() { for (const id of entries.keys()) remove(id); }
  return {create,removeMessage,clear};
}
module.exports={createDeletedAttachmentMonitor,downloadAttachment,safeName};
