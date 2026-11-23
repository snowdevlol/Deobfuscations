'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {ChannelType,PermissionFlagsBits,MessageFlags}=require('discord.js');
function text(p){assert.ok(p.flags & MessageFlags.IsComponentsV2);assert.equal(p.content,undefined);assert.equal(p.embeds,undefined);return p.components[0].components.filter(c=>c.type===10).map(c=>c.content).join('\n');}
const {createGuildSetup}=require('../src/guild-setup');
const {UPDATE_TOPIC}=require('../src/updates');
const GUILD='1562196937506295928', OWNER='1568317536465068124';
function fixture() {
 const actions=[], replies=[], logs=[], created=[], roles=new Map(), channels=new Map();let n=0;
 const everyone={id:GUILD,name:'@everyone',managed:false,position:0,permissions:{bitfield:0n},edit:async args=>actions.push(['everyone',args])};
 roles.set(everyone.id,everyone);
 roles.set('managed',{id:'managed',name:'bot',managed:true,position:20,permissions:{bitfield:0n}});
 roles.set('old-role',{id:'old-role',name:'old',managed:false,position:1,editable:true,permissions:{bitfield:0n},delete:async()=>actions.push(['deleteRole','old-role'])});
 channels.set('old-channel',{id:'old-channel',type:ChannelType.GuildText,deletable:true,delete:async()=>actions.push(['deleteChannel','old-channel'])});
 channels.set('old-category',{id:'old-category',type:ChannelType.GuildCategory,deletable:true,delete:async()=>actions.push(['deleteChannel','old-category'])});
 const guild={id:GUILD,features:[],members:{fetchMe:async()=>({id:'bot',permissions:{has:()=>true},roles:{highest:{position:20}}})},
  roles:{everyone,fetch:async()=>roles,create:async options=>{let role={id:'new-role-'+ ++n,name:options.name,delete:async()=>actions.push(['rollbackRole',role.id])};created.push(['role',options]);roles.set(role.id,role);return role;}},
  channels:{fetch:async()=>channels,create:async options=>{let c={id:'new-channel-'+ ++n,name:options.name,send:async payload=>logs.push([options.name,text(payload)]),delete:async()=>actions.push(['rollbackChannel',c.id])};created.push(['channel',options]);channels.set(c.id,c);return c;}}};
 const setup=createGuildSetup({guildId:GUILD,ownerId:OWNER,onCompleted:async()=>actions.push(['announce'])});
 const message={guildId:GUILD,channelId:'old-channel',guild,author:{id:OWNER},reply:async payload=>{replies.push(payload);return {id:'prompt'};}};
 function press(action='confirm',override={}) {
  const id=replies.at(-1).components[0].components.flatMap(x=>x.components||[]).find(x=>x.custom_id?.endsWith(':'+action)).custom_id;
  return {isButton:()=>true,customId:id,guildId:GUILD,channelId:'old-channel',user:{id:OWNER},message:{id:'prompt'},guild,client:{},
   reply:async payload=>replies.push(payload),deferReply:async()=>actions.push(['defer']),update:async payload=>actions.push(['update',payload]),editReply:async payload=>actions.push(['edit',payload]),...override};
 }
 return {actions,replies,logs,created,roles,channels,guild,setup,message,press};
}
test('setup is owner-only, guild-only, and has no effects before explicit confirmation',async()=>{
 const x=fixture();await x.setup.prompt({...x.message,author:{id:'other'}});await x.setup.prompt({...x.message,guildId:'elsewhere'});assert.equal(x.replies.length,0);assert.equal(x.created.length,0);
 await x.setup.prompt(x.message);assert.match(text(x.replies[0]),/irreversible/);assert.match(text(x.replies[0]),/@everyone/);assert.equal(x.created.length,0);
 await x.setup.interaction(x.press('confirm',{user:{id:'other'}}));assert.equal(x.created.length,0);assert.match(text(x.replies.at(-1)),/unauthorized/);
});
test('cancel prevents all modifications',async()=>{
 const x=fixture();await x.setup.prompt(x.message);await x.setup.interaction(x.press('cancel'));assert.deepEqual(x.actions.map(a=>a[0]),['update']);assert.equal(x.created.length,0);
});
test('confirmation builds protected rooms before deleting old channels and manageable roles',async()=>{
 const x=fixture();await x.setup.prompt(x.message);const click=x.press();assert.equal(await x.setup.interaction(click),true);
 const cats=x.created.filter(x=>x[0]==='channel').map(x=>x[1]);const names=cats.map(c=>c.name);
 assert.ok(['rules','updates','general','deobfuscate','detection','formatting','staff-log'].every(name=>names.includes(name)));
 assert.equal(cats.find(c=>c.name==='updates').topic,UPDATE_TOPIC);
 const staff=cats.find(c=>c.name==='staff-log');assert.ok(staff.permissionOverwrites.some(o=>o.id===GUILD&&o.deny.includes(PermissionFlagsBits.ViewChannel)));
 assert.deepEqual(x.actions.filter(a=>a[0]==='deleteChannel').map(a=>a[1]),['old-channel','old-category']);
 assert.deepEqual(x.actions.filter(a=>a[0]==='deleteRole').map(a=>a[1]),['old-role']);
 assert.ok(x.actions.findIndex(a=>a[0]==='everyone')>x.actions.findIndex(a=>a[0]==='deleteRole'));
 assert.ok(staff.permissionOverwrites.some(o=>o.id===OWNER&&o.allow.includes(PermissionFlagsBits.ViewChannel)));
 assert.ok(x.logs.some(([room,text])=>room==='staff-log'&&text.includes('Setup complete')));assert.ok(x.actions.some(a=>a[0]==='announce'));
 await x.setup.interaction(click);assert.equal(x.actions.filter(a=>a[0]==='deleteRole').length,1);
});
test('preflight stops on protected community or missing admin',async()=>{
 for(const variant of ['community','permission']){
  const x=fixture();if(variant==='community')x.guild.features.push('COMMUNITY');
  if(variant==='permission')x.guild.members.fetchMe=async()=>({permissions:{has:()=>false},roles:{highest:{position:20}}});
  await x.setup.prompt(x.message);assert.match(text(x.replies[0]),/Could not prepare/);assert.equal(x.created.length,0);assert.equal(x.actions.length,0);
 }
});
test('changed guild snapshot aborts before creating or deleting resources',async()=>{
 const x=fixture();await x.setup.prompt(x.message);const click=x.press();x.channels.set('new-external',{id:'new-external',type:ChannelType.GuildText,deletable:true});
 await x.setup.interaction(click);assert.equal(x.created.length,0);assert.equal(x.actions.filter(a=>a[0].startsWith('delete')).length,0);assert.match(text(x.actions.at(-1)[1]),/Channels or roles changed/);
});
test('deletion failure stops further destructive actions and reports partial state',async()=>{
 const x=fixture();x.channels.get('old-channel').delete=async()=>{throw Object.assign(new Error('not permitted'),{code:50013});};
 await x.setup.prompt(x.message);await x.setup.interaction(x.press());assert.equal(x.actions.filter(a=>a[0]==='deleteRole').length,0);
 assert.ok(x.logs.some(([room,text])=>room==='staff-log'&&text.includes('partial')));
});
test('newly created resources are rolled back when provisioning fails before deletion',async()=>{
 const x=fixture();let calls=0;const original=x.guild.channels.create;
 x.guild.channels.create=async options=>{if(++calls===3)throw Error('missing permission');return original(options);};
 await x.setup.prompt(x.message);await x.setup.interaction(x.press());
 assert.equal(x.actions.filter(a=>a[0]==='deleteChannel'||a[0]==='deleteRole'||a[0]==='everyone').length,0);
 assert.equal(x.actions.filter(a=>a[0]==='rollbackChannel').length,2);assert.equal(x.actions.filter(a=>a[0]==='rollbackRole').length,3);
 assert.match(text(x.actions.at(-1)[1]),/rolled back/);
});
test('confirmation expires and cannot be used from a different guild or message',async()=>{
 const x=fixture();await x.setup.prompt(x.message);const click=x.press();
 await x.setup.interaction({...click,guildId:'another'});await x.setup.interaction({...click,message:{id:'different'}});
 const now=Date.now;try{Date.now=()=>now()+121000;await x.setup.interaction(click);}finally{Date.now=now;}
 assert.equal(x.created.length,0);assert.equal(x.actions.length,0);
});
test('confirmation refuses to start if another processing request becomes active',async()=>{
 let idle=true;const x=fixture();const manager=createGuildSetup({guildId:GUILD,ownerId:OWNER,canStart:()=>idle});
 await manager.prompt(x.message);const click=x.press();idle=false;await manager.interaction(click);
 assert.equal(x.created.length,0);assert.match(text(x.replies.at(-1)),/Processing or selections/);
});

test('skips managed, equal or higher, and uneditable roles while deleting manageable roles',async()=>{
 const x=fixture();
 for(const [id,position,editable] of [['same',20,true],['higher',25,true],['uneditable',2,false]]) {
  x.roles.set(id,{id,name:id,position,editable,managed:false,permissions:{bitfield:8n},delete:async()=>assert.fail(`must preserve ${id}`)});
 }
 await x.setup.prompt(x.message);assert.match(text(x.replies[0]),/deletes 2 channels including this one and 1 manageable roles/);
 assert.match(text(x.replies[0]),/1 managed roles and 3 roles/);assert.match(text(x.replies[0]),/Administrator/);
 await x.setup.interaction(x.press());
 assert.deepEqual(x.actions.filter(a=>a[0]==='deleteRole').map(a=>a[1]),['old-role']);
 assert.ok(x.logs.some(([room,text])=>room==='staff-log'&&/1 managed roles and 3 other roles/.test(text)));
});
test('continues setup when no old role is deletable',async()=>{
 const x=fixture();x.roles.get('old-role').position=21;
 await x.setup.prompt(x.message);assert.match(text(x.replies[0]),/0 manageable roles/);
 await x.setup.interaction(x.press());assert.equal(x.actions.filter(a=>a[0]==='deleteRole').length,0);
 assert.ok(x.logs.some(([room,text])=>room==='staff-log'&&/Setup complete/.test(text)));
});
test('rechecks hierarchy changes between preview and confirmation before making changes',async()=>{
 const x=fixture();await x.setup.prompt(x.message);const click=x.press();x.roles.get('old-role').editable=false;
 await x.setup.interaction(click);assert.equal(x.created.length,0);assert.equal(x.actions.filter(a=>a[0].startsWith('delete')).length,0);
 assert.match(text(x.actions.at(-1)[1]),/Channels or roles changed/);
});
test('drops newly unmanageable roles during provisioning but never expands the deletion set',async()=>{
 const x=fixture();const old=x.roles.get('old-role');
 const blocked={id:'blocked',name:'blocked',position:25,editable:false,managed:false,permissions:{bitfield:0n},delete:async()=>assert.fail('not confirmed for deletion')};x.roles.set(blocked.id,blocked);
 const create=x.guild.channels.create;x.guild.channels.create=async options=>{const result=await create(options);if(options.name==='staff-chat'){old.editable=false;blocked.position=1;blocked.editable=true;}return result;};
 await x.setup.prompt(x.message);await x.setup.interaction(x.press());
 assert.equal(x.actions.filter(a=>a[0]==='deleteRole').length,0);
 assert.ok(x.logs.some(([room,text])=>room==='staff-log'&&/1 managed roles and 2 other roles/.test(text)));
});
test('losing Administrator before deletion rolls back newly created resources',async()=>{
 const x=fixture();let calls=0;const original=x.guild.members.fetchMe;
 x.guild.members.fetchMe=async()=>++calls<3?original():{id:'bot',permissions:{has:()=>false},roles:{highest:{position:20}}};
 await x.setup.prompt(x.message);await x.setup.interaction(x.press());
 assert.equal(x.actions.filter(a=>a[0]==='deleteChannel'||a[0]==='deleteRole'||a[0]==='everyone').length,0);
 assert.equal(x.actions.filter(a=>a[0]==='rollbackRole').length,3);assert.match(text(x.actions.at(-1)[1]),/rolled back/);
});

test('unexpected role deletion errors stop setup and are reported as partial',async()=>{
 const x=fixture();x.roles.get('old-role').delete=async()=>{throw Object.assign(Error('denied'),{code:50013});};
 await x.setup.prompt(x.message);await x.setup.interaction(x.press());
 assert.equal(x.actions.filter(a=>a[0]==='everyone').length,0);
 assert.ok(x.logs.some(([room,text])=>room==='staff-log'&&text.includes('partial')));
});
