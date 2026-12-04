'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {UPDATE_TOPIC,validNotes,buildUpdateMessage,announceDeployment,startDeploymentAnnouncements}=require('../src/updates');
const {measureV2}=require('../src/card');const icons=require('../src/icons');
const notes = {id:'v1',title:'Release',new:['New tool'],fixed:['A bug'],removed:['Old option']};
function clientFor(channel){return {user:{id:'bot',displayAvatarURL:()=> 'https://cdn.test/avatar.png'},guilds:{fetch:async()=>({channels:{fetch:async()=>new Map([['c',channel]])}})}};}
test('release notes must be bounded, explicit and nonempty',()=>{
 assert.equal(validNotes(notes),true);assert.equal(validNotes({}),false);assert.equal(validNotes({...notes,id:'@everyone'}),false);
 assert.equal(validNotes({...notes,new:[],fixed:[],removed:[]}),false);assert.equal(validNotes({...notes,new:['a'.repeat(1024)]}),false);
 assert.equal(validNotes({...notes,replaces:'old'}),true);assert.equal(validNotes({...notes,replaces:'@everyone'}),false);assert.equal(validNotes({...notes,replaces:'v1'}),false);
});
test('current authored release notes use English rather than Arabic',()=>{
 const current=require('../release-notes.json');
 assert.equal(validNotes(current),true);
 assert.doesNotMatch(JSON.stringify(current),/[\u0600-\u06ff]/);
});
function textsOf(payload) {
 const out=[];const walk=node=>{if(!node)return;if(node.type===10)out.push(String(node.content??''));(node.components||[]).forEach(walk);};walk(payload.components[0]);return out;
}
function withIconMap(map) {
 const file=path.join(os.tmpdir(),`icons-${process.pid}-${Math.random().toString(16).slice(2)}.json`);
 fs.writeFileSync(file,JSON.stringify(map));const save=process.env.EMOJI_MAP;process.env.EMOJI_MAP=file;icons.resetCache();
 return ()=>{if(save===undefined)delete process.env.EMOJI_MAP;else process.env.EMOJI_MAP=save;icons.resetCache();fs.rmSync(file,{force:true});};
}

test('posts one Components V2 card per authored release, once, including after a restart',async()=>{
 const restore=withIconMap({verified:'111111111111111111',warning:'222222222222222222',no:'333333333333333333'});
 try {
  const messages=[],channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map(messages.map((m,i)=>[i,m]))},send:async payload=>messages.push({author:{id:'bot'},...payload})};
  const client=clientFor(channel);
  assert.equal((await announceDeployment(client,'guild',notes)).status,'posted');
  assert.equal((await announceDeployment(client,'guild',notes)).status,'already-posted');
  assert.equal((await announceDeployment(client,'guild',{...notes,id:'v2'})).status,'posted');assert.equal(messages.length,2);
  const payload=messages[0];
  assert.equal(payload.flags,1<<15,'Components V2, nothing else');
  assert.equal(payload.content,undefined);assert.equal(payload.embeds,undefined);
  assert.deepEqual(payload.allowedMentions,{parse:[]});
  const container=payload.components[0];
  assert.equal(container.type,17);
  assert.equal(container.accent_color,undefined,'no colour is set on the card');
  const texts=textsOf(payload);
  assert.equal(texts[0],'## Release\n1 new  ·  1 fixed  ·  1 removed');
  assert.ok(texts.some(t=>t.startsWith('## <:verified:111111111111111111> New')));
  assert.ok(texts.some(t=>t.startsWith('## <:warning:222222222222222222> Fixed')));
  assert.ok(texts.some(t=>t.startsWith('## <:no:333333333333333333> Removed')));
  for(const line of ['• New tool','• A bug','• Old option']) assert.ok(texts.some(t=>t.includes(line)));
  assert.match(texts.at(-1),/^-# \[deobf-deployment:v1\] · /);
  // Section thumbnail is the bot's own avatar, in a Section, not an embed image.
  const section=(container.components||[]).find(node=>node.type===9);
  assert.equal(section.accessory.type,11);assert.equal(section.accessory.media.url,'https://cdn.test/avatar.png');
 } finally { restore(); }
});

test('only server emojis are used: no Unicode emoji ever reaches the message',async()=>{
 const restore=withIconMap({});
 try {
  const payload=buildUpdateMessage(notes,'[deobf-deployment:v1]',{});
  const all=textsOf(payload).join('\n');
  assert.doesNotMatch(all,/\p{Extended_Pictographic}/u,'a Unicode emoji would look different on every platform');
  assert.ok(all.includes('## New')&&all.includes('## Fixed')&&all.includes('## Removed'),'an uncovered slot renders as nothing');
  assert.doesNotMatch(all,/<:\w+:\d+>/);
 } finally { restore(); }
});

test('a maximum-length release still fits the Components V2 limits',()=>{
 const longNotes={id:'x'.repeat(64),title:'T'.repeat(252),new:['n'.repeat(1022)],fixed:['f'.repeat(1022)],removed:['r'.repeat(1022)]};
 assert.equal(validNotes(longNotes),true);
 const payload=buildUpdateMessage(longNotes,'[deobf-deployment:x]',{});
 assert.ok(payload,'a maximum release must be postable, not refused');
 const {nodes,text}=measureV2(payload.components);
 assert.ok(nodes<=40,`nodes ${nodes}`);assert.ok(text<=4000,`text ${text}`);
 assert.ok(textsOf(payload).at(-1).includes('[deobf-deployment:x]'));
});

test('a correction edits the unique bot-owned release, then deduplicates',async()=>{
 const old='[deobf-deployment:old]', messages=[{author:{id:'other'},components:[{content:old}]}];
 let edits=0,sends=0;
 const previous={author:{id:'bot'},components:[{components:[{content:`old ${old}`}]}],edit:async payload=>{edits++;Object.assign(previous,payload);}};
 messages.push(previous);
 const channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map(messages.map((m,i)=>[i,m]))},send:async()=>sends++};
 const corrected={...notes,replaces:'old'};
 assert.equal((await announceDeployment(clientFor(channel),'guild',corrected)).status,'updated');
 assert.equal(edits,1);assert.equal(sends,0);assert.equal((await announceDeployment(clientFor(channel),'guild',corrected)).status,'already-posted');
 const correctedTexts=(payload => {const out=[];const walk=n=>{if(!n)return;if(n.type===10)out.push(String(n.content??''));(n.components||[]).forEach(walk);};walk(payload.components?.[0]);return out.join('\n');})(previous);
 assert.match(correctedTexts,/deobf-deployment:v1/);
 assert.equal(previous.components[0].type,17,'the correction is a V2 container, not an embed');
});
test('corrections send if the old release is absent, but do not edit ambiguous releases',async()=>{
 const marker='[deobf-deployment:old]'; let messages=[],sends=0;
 const channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map(messages.map((m,i)=>[i,m]))},send:async()=>sends++};
 const corrected={...notes,replaces:'old'};
 assert.equal((await announceDeployment(clientFor(channel),'guild',corrected)).status,'posted');assert.equal(sends,1);
 messages=[1,2].map(()=>({author:{id:'bot'},components:[{content:marker}],edit:async()=>{throw Error('must not edit');}}));
 assert.equal((await announceDeployment(clientFor(channel),'guild',corrected)).status,'ambiguous-replacement');assert.equal(sends,1);
});
test('maximum release notes retain the marker and deduplicate V2 and legacy announcements',async()=>{
 const longNotes={id:'x'.repeat(64),title:'T'.repeat(252),new:['n'.repeat(1022)],fixed:['f'.repeat(1022)],removed:['r'.repeat(1022)]};
 assert.equal(validNotes(longNotes),true);
 const messages=[],channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map(messages.map((m,i)=>[i,m]))},send:async payload=>messages.push({author:{id:'bot'},...payload})};
 const client=clientFor(channel),marker=`[deobf-deployment:${longNotes.id}]`;
 assert.equal((await announceDeployment(client,'guild',longNotes)).status,'posted');
 assert.match(JSON.stringify(messages[0].components),new RegExp(marker.replace(/[[\]]/g,'\\$&')));
 assert.equal((await announceDeployment(client,'guild',longNotes)).status,'already-posted');
 messages.splice(0,1,{author:{id:'bot'},components:[{type:17,components:[{type:10,content:`-# ${marker}`}]}]});
 assert.equal((await announceDeployment(client,'guild',longNotes)).status,'already-posted');
});
test('invalid notes and unavailable history fail closed; ambiguous channels are not selected',async()=>{
 let sent=0;const channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>{throw Error('private');}},send:async()=>sent++};const client=clientFor(channel);
 assert.equal((await announceDeployment(client,'guild',{})).status,'no-release-notes');await assert.rejects(announceDeployment(client,'guild',notes));assert.equal(sent,0);
 client.guilds.fetch=async()=>({channels:{fetch:async()=>new Map([['a',channel],['b',channel]])}});
 assert.equal((await announceDeployment(client,'guild',notes)).status,'no-unique-channel');assert.equal(sent,0);
});
test('transient announcement errors retry and successful sends stop retrying',async()=>{
 let calls=0,errors=0;const stop=startDeploymentAnnouncements({},'guild',{retryDelayMs:5,maxAttempts:3,announce:async()=>{if(++calls===1)throw Error('transient');},onError:()=>errors++});
 await new Promise(resolve=>setTimeout(resolve,35));stop();assert.equal(calls,2);assert.equal(errors,1);
});
test('stopping announcement scheduler cancels scheduled retries',async()=>{
 let calls=0;const stop=startDeploymentAnnouncements({},'guild',{retryDelayMs:20,announce:async()=>{calls++;throw Error('transient');}});
 await new Promise(resolve=>setImmediate(resolve));stop();await new Promise(resolve=>setTimeout(resolve,35));assert.equal(calls,1);
});

test('resolves explicit id, then unique topic, then unique updates name; ambiguity fails closed',async()=>{
 let sent=[];
 const channel=(id,name,topic,type=0)=>({id,name,topic,type,isTextBased:()=>true,messages:{fetch:async()=>new Map()},send:async()=>sent.push(id)});
 const named=channel('1561111111111111111','updates',''), marked=channel('1562222222222222222','elsewhere',UPDATE_TOPIC);
 const group=[named,marked];
 const client={user:{id:'bot'},guilds:{fetch:async()=>({channels:{fetch:async()=>new Map(group.map(x=>[x.id,x]))}})}};
 assert.equal((await announceDeployment(client,'guild',notes)).status,'posted');assert.deepEqual(sent,[marked.id]);
 assert.equal((await announceDeployment(client,'guild',notes,{channelId:named.id})).status,'posted');assert.deepEqual(sent,[marked.id,named.id]);
 assert.equal((await announceDeployment(client,'guild',notes,{channelId:'invalid'})).status,'invalid-channel-id');
 assert.equal((await announceDeployment(client,'guild',notes,{channelId:'1563333333333333333'})).status,'no-unique-channel');
 group.splice(1,1);
 assert.equal((await announceDeployment(client,'guild',notes)).status,'posted');assert.equal(sent.at(-1),named.id);
 group.push(channel('1564444444444444444','updates',''));
 assert.equal((await announceDeployment(client,'guild',notes)).status,'no-unique-channel');
 group[0].topic=UPDATE_TOPIC;group[1].topic=UPDATE_TOPIC;
 assert.equal((await announceDeployment(client,'guild',notes)).status,'no-unique-channel');
 assert.equal(sent.length,3);
});
test('missing channel status is visible and retried; stop after posting',async()=>{
 let calls=0;const statuses=[];
 const stop=startDeploymentAnnouncements({},'guild',{retryDelayMs:5,maxAttempts:3,onStatus:s=>statuses.push(s),announce:async()=>({status:++calls===1?'no-unique-channel':'posted'})});
 await new Promise(resolve=>setTimeout(resolve,40));stop();
 assert.deepEqual(statuses,['no-unique-channel','posted']);assert.equal(calls,2);
});
test('current release is a new post rather than editing away the earlier update',async()=>{
 const current=require('../release-notes.json');assert.equal(current.replaces,undefined);
 assert.equal(current.id,'sandboxed-engines');
 assert.match(current.title,/Sandboxed Engines/i);
 assert.match(current.new.join(' '),/bubblewrap/);
 assert.match(current.new.join(' '),/refuses it|refuses the result|SANDBOX_REFUSED/i);
 assert.match(current.new.join(' '),/`SANDBOX=none`|SANDBOX=auto/);
 assert.match(current.fixed.join(' '),/@lune\/fs/);
 assert.match(current.removed.join(' '),/blanket block/i);
 // The previous release must stay readable: a new post, never a rewrite.
 let sends=0,edits=0;
 const previous={author:{id:'bot'},components:[{type:17,components:[{type:10,content:'-# [deobf-deployment:polsec-path-lift]'}]}],edit:async()=>edits++};
 const channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map([['old',previous]])},send:async payload=>{sends++;assert.match(JSON.stringify(payload.components),/Sandboxed Engines/i);}};
 assert.equal((await announceDeployment(clientFor(channel),'guild',current)).status,'posted');assert.equal(sends,1);assert.equal(edits,0);
});
