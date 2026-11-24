'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const detector = require('../src/detect');
const realDetect = detector.detectStatic;
const tools = require('../src/tools');
let report = null, downloads = 0, jobs = [];
let source = '--[Obfuscated by Hercules v1.6.2 | example]\nreturn 1';
detector.detectStatic = async (...args) => report || realDetect(...args);
download.downloadFromUrl = async () => ({ buffer: Buffer.from(++downloads === 1 ? source : 'return 999'), name: 'input.lua' });
tools.runTool = async (tool, input, output) => {
  jobs.push({tool, input: fs.readFileSync(input, 'utf8')});
  fs.writeFileSync(output, 'return 1\n');
  return tool === 'luraph' ? {size:9, provider:'local', outputPath:output, partialAnalysis:true, inspectionOnly:true, partialKind:'luraph-constants'} : {size: 9, provider: 'local'};
};
const {handleMessage, handleObfuscatorSelection} = require('../src/index');
const guildId = '1562196937506295928';
function request(id, form = 'url') {
  const edits = [], sent = [];
  const channel = {send: async payload => {sent.push(payload); return {attachments: {size: payload.files?.length || 0}};}};
  const status = {id: 'status-' + id, channel, editable: true, delete: async () => {}, edit: async payload => { edits.push(payload); return status; }};
  const attachment = {name: 'input.lua', size: source.length, url: 'https://example.org/input.lua'};
  const message = {content: form === 'url' ? '.detect https://example.org/input.lua' : '.detect',
    attachments: {values: () => form === 'attachment' ? [attachment] : []},
    author: {id, bot: false}, guildId, channelId: 'c', channel, reply: async () => status};
  if (form === 'reply' || form === 'reply-url') {
    message.reference = {channelId:'c'};
    message.fetchReference = async () => ({channelId:'c', guildId, attachments:{values:() => form === 'reply' ? [attachment] : []},
      content: form === 'reply-url' ? 'https://example.org/input.lua' : ''});
  }
  return {message, status, edits, sent};
}
function button(payload) {
  return payload.components.flatMap(c => c.components || []).flatMap(c => c.components || []).find(c => c.type === 2);
}
function click(id, status, b) {
  const replies = [];
  return {replies, isButton: () => true, customId: b.custom_id, guildId, user: {id}, message: status,
    deferUpdate: async () => {}, reply: async payload => replies.push(payload)};
}
function privateReply(interaction) {
  assert.ok((interaction.replies[0].flags & (1 << 6)) && (interaction.replies[0].flags & (1 << 15)));
}

test('real detection adds an owner-only button and executes exactly the detected bytes once', async () => {
  report = null; downloads = 0; jobs = [];
  const entry = request('detect-auto-owner');
  await handleMessage(entry.message);
  const b = button(entry.edits.at(-1));
  assert.equal(b.label, 'Deobfuscation'); assert.equal(b.disabled, false);
  assert.match(JSON.stringify(entry.edits.at(-1)), /Hercules/);
  assert.equal(jobs.length, 0, 'detect itself must not invoke an engine');
  const other = click('stranger', entry.status, b);
  await handleObfuscatorSelection(other); privateReply(other);
  const wrong = click(entry.message.author.id, {...entry.status, id:'wrong-message'}, b);
  await handleObfuscatorSelection(wrong); privateReply(wrong);
  const forged = click(entry.message.author.id, entry.status, {...b, custom_id: b.custom_id.replace(':auto', ':clyde')});
  await handleObfuscatorSelection(forged); privateReply(forged);
  const crossProtocol = click(entry.message.author.id, entry.status, {...b, custom_id: b.custom_id.replace('detect-deobf:', 'deobf-select:')});
  await handleObfuscatorSelection(crossProtocol); privateReply(crossProtocol);
  assert.equal(jobs.length, 0);
  await handleObfuscatorSelection(click(entry.message.author.id, entry.status, b));
  assert.deepEqual(jobs, [{tool:'hercules', input:source}]);
  assert.equal(downloads, 1); assert.equal(entry.sent.length, 1);
  const repeated = click(entry.message.author.id, entry.status, b);
  await handleObfuscatorSelection(repeated); privateReply(repeated);
  assert.equal(jobs.length, 1);
});

test('actual Original fixture detection enables the button and uses IB2', async () => {
  const previous=source;
  try {
    source=fs.readFileSync(require('node:path').join(__dirname,'../../IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua'),'utf8');
    report=null;downloads=0;jobs=[];
    const e=request('detect-ib2-real');await handleMessage(e.message);
    const b=button(e.edits.at(-1));assert.equal(b.disabled,false);
    await handleObfuscatorSelection(click(e.message.author.id,e.status,b));
    assert.deepEqual(jobs,[{tool:'ironbrew2',input:source}]);assert.equal(downloads,1);
  } finally {source=previous;}
});

test('IronBrew generic and structural detections offer an advisory IB2 attempt', async () => {
  for (const [i, family] of ['IronBrew','IronBrew-like','IronBrew 2'].entries()) {
    report={status:'identified',candidates:[{family,confidence:'low',evidence:['banner']}]};downloads=0;jobs=[];
    const e=request('detect-ib2-'+i);await handleMessage(e.message);
    const b=button(e.edits.at(-1));assert.equal(b.disabled,false);
    await handleObfuscatorSelection(click(e.message.author.id,e.status,b));
    assert.deepEqual(jobs,[{tool:'ironbrew2',input:source}]);
  }
});

test('attachment and replied attachment or URL use the saved detected bytes', async () => {
  report = {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:['banner']}]};
  for (const form of ['attachment', 'reply', 'reply-url']) {
    downloads = 0; jobs = [];
    const e = request('detect-form-' + form, form);
    await handleMessage(e.message);
    const b = button(e.edits.at(-1)); assert.equal(b.disabled, false);
    await handleObfuscatorSelection(click(e.message.author.id, e.status, b));
    assert.deepEqual(jobs, [{tool:'hercules', input:source}]);
    assert.equal(downloads, 1);
  }
});

test('unknown, conflicting, unsupported and malformed multi-candidate reports never enable the button', async () => {
  const reports = [
    {status:'unknown', candidates:[]},
    {status:'conflict', candidates:[{family:'Hercules', confidence:'low', evidence:[]}, {family:'Luast', confidence:'low', evidence:[]}]},
    {status:'identified', candidates:[{family:'MoonVeil', confidence:'low', evidence:[]}]},
    {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:[]}, {family:'Luast', confidence:'low', evidence:[]}]},
  ];
  jobs = [];
  for (const [i, r] of reports.entries()) {
    report = r;
    const e = request('detect-disabled-' + i); await handleMessage(e.message);
    const b = button(e.edits.at(-1)); assert.equal(b.disabled, true);
    assert.match(JSON.stringify(e.edits.at(-1)), /unavailable/);
    const forged = click(e.message.author.id, e.status, b);
    await handleObfuscatorSelection(forged); privateReply(forged);
  }
  assert.equal(jobs.length, 0);
});

test('buttons expire and cannot bypass a newer cooldown', async () => {
  report = {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:[]}]};
  const expiring = request('detect-expiry'); await handleMessage(expiring.message);
  const b = button(expiring.edits.at(-1));
  const now = Date.now;
  try {
    Date.now = () => now() + 10 * 60 * 1000 + 1;
    const expired = click(expiring.message.author.id, expiring.status, b);
    await handleObfuscatorSelection(expired); privateReply(expired);
  } finally { Date.now = now; }
  const e = request('detect-cooldown'); await handleMessage(e.message);
  const c = button(e.edits.at(-1));
  try {
    Date.now = () => now() + 310000;
    await handleMessage({...e.message, content: '.hec https://example.org/input.lua'});
    const before = jobs.length;
    await handleObfuscatorSelection(click(e.message.author.id, e.status, c));
    assert.equal(jobs.length, before); assert.match(JSON.stringify(e.edits.at(-1)), /wait|cooldown/i);
  } finally { Date.now = now; }
});

test('failed interactive delivery discards its token and retains the report', async () => {
  report = {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:[]}]};
  const e = request('detect-failed'); let firstButton;
  e.status.edit = async payload => {
    const b = button(payload);
    if (b && !b.disabled) { firstButton = b; throw Error('interactive failed'); }
    e.edits.push(payload); return e.status;
  };
  e.status.channel.send = async () => { throw Error('send failed'); };
  await handleMessage(e.message);
  assert.ok(firstButton); assert.match(JSON.stringify(e.edits.at(-1)), /Hercules/);
  assert.equal(button(e.edits.at(-1)).disabled, true);
  const forged = click(e.message.author.id, e.status, firstButton);
  await handleObfuscatorSelection(forged); privateReply(forged);
});

test('button delivery replacement binds to the new message only', async () => {
  report = {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:[]}]};
  const e = request('detect-replacement'); let replacement, sentPayload;
  e.status.edit = async () => { throw Error('cannot edit'); };
  e.status.channel.send = async payload => {
    if (!sentPayload) {
      sentPayload = payload;
      replacement = {id:'new-status', channel:e.status.channel, editable:true,
        edit: async p => {e.edits.push(p); return replacement;}, delete:async()=>{}};
      return replacement;
    }
    return {attachments:{size:payload.files?.length || 0}};
  };
  await handleMessage(e.message);
  const b = button(sentPayload); assert.equal(b.disabled, false);
  const old = click(e.message.author.id, e.status, b);
  await handleObfuscatorSelection(old); privateReply(old);
  const before = jobs.length;
  await handleObfuscatorSelection(click(e.message.author.id, replacement, b));
  assert.equal(jobs.length, before + 1);
});

test('pending capacity is bounded while the ninth detection report stays visible', async () => {
  report = {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:[]}]};
  const entries = [];
  for (let i = 0; i < 9; i++) {
    const e = request('detect-capacity-' + i); await handleMessage(e.message); entries.push(e);
  }
  for (const e of entries.slice(0, 8)) assert.equal(button(e.edits.at(-1)).disabled, false);
  const ninth = entries[8];
  assert.equal(button(ninth.edits.at(-1)).disabled, true);
  assert.match(JSON.stringify(ninth.edits.at(-1)), /Too many selections/);
  assert.match(JSON.stringify(ninth.edits.at(-1)), /Hercules/);
  for (const e of entries.slice(0, 8)) await handleObfuscatorSelection(click(e.message.author.id, e.status, button(e.edits.at(-1))));
});

test('a click arriving before interactive delivery completes does not consume or run the job', async () => {
  report = {status:'identified', candidates:[{family:'Hercules', confidence:'low', evidence:[]}]};
  const e = request('detect-in-flight'); let ready, release;
  const shown = new Promise(resolve => {ready = resolve;});
  const gate = new Promise(resolve => {release = resolve;});
  e.status.edit = async payload => { e.edits.push(payload); ready(); await gate; return e.status; };
  const detecting = handleMessage(e.message);
  await shown;
  const b = button(e.edits.at(-1));
  const early = click(e.message.author.id, e.status, b);
  const before = jobs.length;
  await handleObfuscatorSelection(early); privateReply(early);
  assert.equal(jobs.length, before);
  release(); await detecting;
  await handleObfuscatorSelection(click(e.message.author.id, e.status, b));
  assert.equal(jobs.length, before + 1);
});


test('a detected Luraph button routes to the experimental reader and labels constants as inspection-only', async () => {
  report = {status:'identified', candidates:[{family:'Luraph', confidence:'low', evidence:['banner']}]};
  const e = request('detect-luraph'); await handleMessage(e.message);
  const b = button(e.edits.at(-1)); assert.equal(b.disabled, false);
  assert.match(JSON.stringify(e.edits.at(-1)), /experimental/i);
  await handleObfuscatorSelection(click(e.message.author.id, e.status, b));
  assert.equal(jobs.at(-1).tool,'luraph');
  assert.match(e.sent[0].files[0].name,/luraph\.constants\.json$/);
  assert.match(JSON.stringify(e.sent[0].components), /unverified|inspection/i);
});
