'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {UPDATE_TOPIC,validNotes,announceDeployment,startDeploymentAnnouncements}=require('../src/updates');
const notes = {id:'v1',title:'Release',new:['New tool'],fixed:['A bug'],removed:['Old option']};
function clientFor(channel){return {user:{id:'bot'},guilds:{fetch:async()=>({channels:{fetch:async()=>new Map([['c',channel]])}})}};}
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
test('posts one styled embed per authored release, once, including after a restart',async()=>{
 const messages=[],channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map(messages.map((m,i)=>[i,m]))},send:async payload=>messages.push({author:{id:'bot'},...payload})};
 const client=clientFor(channel);
 assert.equal((await announceDeployment(client,'guild',notes)).status,'posted');assert.equal((await announceDeployment(client,'guild',notes)).status,'already-posted');
 assert.equal((await announceDeployment(client,'guild',{...notes,id:'v2'})).status,'posted');assert.equal(messages.length,2);
 const [header,...sections]=messages[0].embeds;
 assert.deepEqual(messages[0].allowedMentions,{parse:[]});assert.equal(messages[0].content,undefined);assert.equal(messages[0].components,undefined);
 assert.equal(header.title,'Release');assert.equal(header.author.name,'Deobfuscations · Release');
 assert.equal(header.description,'1 new  ·  1 fixed  ·  1 removed');
 assert.match(header.footer.text,/\[deobf-deployment:v1\]/);assert.doesNotThrow(()=>new Date(header.timestamp));
 assert.deepEqual(sections.map(section=>section.title),['✨ New','🛠️ Fixed','🗑️ Removed']);
 assert.deepEqual(sections.map(section=>section.color),[0x3ba55d,0xfaa61a,0xed4245]);
 assert.deepEqual(sections.map(section=>section.description),['• New tool','• A bug','• Old option']);
 assert.notEqual(header.color,sections[0].color,'the header is not one of the section colours');
});
test('the embed stays inside Discord limits for the longest notes it accepts',()=>{
 const {buildUpdateMessage,validNotes}=require('../src/updates');
 const longNotes={id:'x'.repeat(64),title:'T'.repeat(252),new:['n'.repeat(1022)],fixed:['f'.repeat(1022)],removed:['r'.repeat(1022)]};
 assert.equal(validNotes(longNotes),true);
 const payload=buildUpdateMessage(longNotes,'[deobf-deployment:x]',{});
 assert.ok(payload.embeds.length<=10);
 assert.ok(payload.embeds.length===4);
 for(const embed of payload.embeds){assert.ok((embed.title?.length||0)<=256);assert.ok((embed.description?.length||0)<=4096);}
 const total=payload.embeds.reduce((sum,embed)=>(sum+(embed.title||'').length+(embed.description||'').length+(embed.footer?.text.length||0)),0);
 assert.ok(total<=6000,`total ${total}`);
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
 assert.match(previous.embeds[0].footer.text,/deobf-deployment:v1/);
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
 assert.ok(messages[0].embeds[0].footer.text.includes(marker));
 assert.equal((await announceDeployment(client,'guild',longNotes)).status,'already-posted');
 messages.splice(0,1,{author:{id:'bot'},embeds:[{footer:{text:marker}}]});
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
 const previous={author:{id:'bot'},embeds:[{footer:{text:'[deobf-deployment:polsec-path-lift]'}}],edit:async()=>edits++};
 const channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map([['old',previous]])},send:async payload=>{sends++;assert.match(JSON.stringify(payload.embeds),/Sandboxed Engines/i);}};
 assert.equal((await announceDeployment(clientFor(channel),'guild',current)).status,'posted');assert.equal(sends,1);assert.equal(edits,0);
});
