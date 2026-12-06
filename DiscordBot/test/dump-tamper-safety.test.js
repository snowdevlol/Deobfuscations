'use strict';
process.env.DUMP_TIMEOUT_MS = '1200';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
let source;
download.downloadFromUrl = async () => ({buffer: Buffer.from(source), name:'input.lua'});
const {handleMessage} = require('../src/index');
// The messages the user receives, and the edits to the processing message, are counted
// separately now that the pipeline advances in place.
let sent=[];
let edits=[];
async function send(id) {
  sent=[]; edits=[];
  const capture = p => { sent.push({payload:p, files:(p.files||[]).map(f=>fs.readFileSync(f.attachment,'utf8'))}); };
  const channel={send:async p=>{capture(p);return {attachments:{size:p.files?.length||0}};}};
  const message={content:'.dump --legacy https://example.org/input.lua',attachments:{values:()=>[]},author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{},edit:async p=>{edits.push(p);return {};}})};
  await handleMessage(message);
  return sent;
}
test('dump timeout frees the queue and hostile trace text stays out of bot message', {timeout:12000}, async()=>{
 // A dynamic chunk has no insertion point for the loop guard, so the wall
 // clock still ends this run; an instrumentable loop now returns a bounded
 // partial trace instead of a timeout (covered in the Arena Env suites).
 source='loadstring("while true do end")()';
 const started=Date.now();
 const timeout=await send('tamper-timeout');
 assert.ok(Date.now()-started<7000);
 // Every progress edit is a Components V2 card. The failure is delivered in place, so an
 // error is looked for in the edits as well as in the messages that follow.
 assert.ok(edits.length>0 && edits.every(p=>p.flags===1<<15));
 assert.match(JSON.stringify([...timeout.map(s=>s.payload),...edits]),/timed out/i);
 assert.equal(timeout.filter(s=>s.files.length).length,0);
 source='print("Larp skid @everyone")';
 const next=await send('tamper-after');
 assert.equal(next[0].files.length,1);
 assert.match(next[0].files[0],/Larp skid/);
 assert.doesNotMatch(JSON.stringify(next[0].payload.components),/Larp skid/);
 assert.deepEqual(next[0].payload.allowedMentions,{parse:[]});
});
