'use strict';
// Static readers for the specifically fingerprinted corpus wrappers. No Lua evaluation.
const crypto = require('node:crypto');
// Installed beside the bot in the repository; Docker resolves /app/node_modules.
let luaparse;
try { luaparse = require('luaparse'); }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  luaparse = require('../../DiscordBot/node_modules/luaparse');
}
const v1 = require('./v1');
const profiles = Object.freeze({
  '0cea4edc4949271f79613e73531dcd7651686dbb3d59d331833af4b809b2e299': 'v1',
  'e0b4f1558979745ac2dc03165f15a21b38851a23dbf48fdb32cbd475ab1be4d7': 'v2',
  '9c367c58ffa4e4bd12d39659e9a97437349e3e236205116710e72d32194f51a6': 'v3',
  '0961b6632bc32c8dea0604b1d5399e416b9090b925a1c9cf8d22e6e75b7679bc': 'v4',
  '8d97a115d108afecf713562916fd0ac4dedb83be8bce1198f696837e9b0b7269': 'v5.1',
});
// Canonical AST fingerprints also allow semantically identical formatting and
// comment changes. Identifiers, executable expressions and literal values stay
// in the fingerprint; this is not a generic version or banner classifier.
const canonicalProfiles = Object.freeze({
  'efce0480d23ae324b8aadee23639a95b3cd567da17b84d23cefc7e83c64318ca':'v1',
  '5dfc3209b0af6ec597d7cdacbbdffa4289f4a45ded57e2b444876c70fdfe1f3a':'v2',
  'b7223b2098f2c45b345ab7909dbed56623c998dba39731ff70ff540bf64f8363':'v3',
  'ebfd70cbb041ed945cda219972bc2517dfb1fc1691c8637eae2057fc4ca01cbd':'v4',
  '1d14fad93899b90da47269de1466eee3075885eca517fd4aa44326b9a381d5f0':'v5.1',
});
const fail = message => Object.assign(new Error(message), {code:'LURAPH_UNSUPPORTED'});
const LIMIT = 100000, MAX_DEPTH = 64, MAX_PAYLOAD = 512 * 1024;

function extract(source) {
  if (!Buffer.isBuffer(source) || source.length > 2 * 1024 * 1024) throw fail('Invalid or oversized input');
  const text = source.toString('latin1');
  let ast;
  try { ast = luaparse.parse(text,{luaVersion:'5.2',encodingMode:'pseudo-latin1',ranges:true,comments:false}); }
  catch { throw fail('Unsupported wrapper'); }
  const call = ast.body.at(-1);
  const expr = call?.type === 'CallStatement' && call.expression;
  const lit = expr?.type === 'CallExpression' && expr.arguments.length === 1 && expr.arguments[0];
  if (!lit || lit.type !== 'StringLiteral' || expr.base.type !== 'Identifier') throw fail('Unsupported wrapper');
  const [start,end] = lit.range;
  const hash = crypto.createHash('sha256').update(text.slice(0,start),'latin1').update('<<PAYLOAD>>')
    .update(text.slice(end).replace(/[\t\r\n ]*$/,'') + '\n','latin1').digest('hex');
  const payload = Buffer.from(lit.value,'latin1');
  if (payload.length > MAX_PAYLOAD) throw fail('Oversized payload');
  let version = profiles[hash];
  if (!version) {
    lit.value = '<<PAYLOAD>>';
    const canonical = JSON.stringify(ast,(key,value) => ['range','raw','loc','comments'].includes(key) ? undefined : value);
    version = canonicalProfiles[crypto.createHash('sha256').update(canonical).digest('hex')];
  }
  if (!version) throw fail('Unsupported wrapper');
  return {version,payload};
}
function decodePayload(version, payload) {
  if (!['v2','v3','v4','v5.1'].includes(version) || !Buffer.isBuffer(payload) || payload.length > MAX_PAYLOAD) throw fail('Unsupported payload');
  let pos=0, total=0;
  function take(n) { if (!Number.isSafeInteger(n)||n<0||n>payload.length-pos) throw fail('Truncated payload');const b=payload.subarray(pos,pos+n);pos+=n;return b; }
  const u8=()=>take(1)[0];
  const u32=()=>take(4).readUInt32LE();
  function count(offset=0) {const n=u32()-offset;if (n<0 || n>LIMIT || (total+=n)>LIMIT) throw fail('Invalid count');return n;}
  if (!take(4).equals(Buffer.from([27,76,80,72]))) throw fail('Invalid magic');
  if ((version==='v2' && u32()!==2) || (version==='v3' && u32()!==3) || (version==='v4' && u8()!==4)) throw fail('Wrong version');
  let strKey;
  if (version==='v2') {strKey=u32();if (!strKey) throw fail('Invalid multiplier');}
  if (version==='v3') strKey=u32();
  if (version==='v4' || version==='v5.1') {strKey=u8(); u8();} // Skip the instruction key.
  function str() {
    const n=count();
    if (version==='v2') {
      const b=Buffer.alloc(n);for(let i=0;i<n;i++){const x=u32();if(x%strKey||x/strKey>255)throw fail('Invalid string');b[i]=x/strKey;}return b.subarray(0,Math.max(0,n-1));
    }
    const b=Buffer.from(take(n));for(let i=0;i<n;i++)b[i]^=strKey & 255;return b;
  }
  function num() {
    const lo=u32(),hi=u32();if (!lo&&!hi)return 0;
    const n=(hi>>>31?-1:1)*Math.pow(2,((hi>>>20)&2047)-1023)*(1+((hi&0xfffff)*4294967296+lo)/4503599627370496);
    return Number.isFinite(n)?n:String(n);
  }
  function entry(i,t,v) {
    if(t!=='string')return {index:i,type:t,value:v};
    const e={index:i,type:'string',base64:v.toString('base64'),hex:v.toString('hex')};
    try {e.utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(v);}catch{} return e;
  }
  const prototypes=[];
  function proto(path,depth) {
    if(depth>MAX_DEPTH||prototypes.length>=LIMIT)throw fail('Prototype limit exceeded');
    const p={path,constants:[]};prototypes.push(p);
    function constants(n, types, readTag, readBool) {
      for (let i=0; i<n; i++) {
        const tag=readTag();
        if (tag===types.bool) p.constants.push(entry(i,'boolean',readBool()));
        else if (tag===types.num) p.constants.push(entry(i,'number',num()));
        else if (tag===types.str) {
          const raw=str();
          if (version==='v5.1') {
            // The wrapper's constant-table __index returns string:sub(2).
            const e=entry(i,'string',raw.subarray(1));
            e.storedPrefixHex=raw.subarray(0,1).toString('hex');
            p.constants.push(e);
          } else p.constants.push(entry(i,'string',raw));
        } else if (version==='v5.1' && tag===239) {
          p.constants.push({index:i,type:'unassigned',tag});
        } else throw fail('Unknown constant tag');
      }
    }
    const children=()=>{const n=count();for(let i=0;i<n;i++)proto(`${path}.${i}`,depth+1);};
    if(version==='v2') {
      u32();u32();u32();children();u32();
      constants(count(133739),{bool:1,num:3,str:4},u32,()=>u32()!==0);
      u32();u32();
      for(let i=0,n=count(133727);i<n;i++) {
        u32();const kind=str().toString('latin1');u32();
        if(kind==='dn6GwwVCStxwv1K7Yra5'){u32();u32();}
        else if(kind==='fJJXmXgD7Hs1vTf92wZX'||kind==='ZCNn7b2fz2nt5Ar16uKF')u32();
        else throw fail('Unknown instruction layout');
      }
      u32();
    } else if(version==='v3') {
      u32();u32();u32();constants(count(133786),{bool:1,num:3,str:4},u32,()=>u32()!==0);
      u32();u32();u32();u32();u32();children();
      for(let i=0,n=count(133792);i<n;i++) {
        u32();const kind=str().toString('latin1');u32();
        if(kind==='RT_ABC'){u32();u32();}else if(kind==='RT_ABx'||kind==='RT_AsBx')u32();else throw fail('Unknown instruction layout');
      }
    } else if(version==='v4') {
      u32();u32();u32();constants(count(133707),{bool:71,num:230,str:101},u8,()=>u8()!==176);
      u8();u32();take(count()*4);u8();u32();take(count(133725)*4);children();u32();
    } else {
      u32();take(count(133714)*4);u8();u8();u8();u8();u32();take(count()*4);children();
      constants(count(133731),{bool:211,num:254,str:20},u8,()=>u8()!==154);
      u8();u32();u8();u32();u32();u32();u8();u8();
    }
  }
  proto('0',0);
  // More restrictive than the wrappers: reject extra data instead of ignoring it.
  if (pos !== payload.length) throw fail('Unexpected trailing data');
  return {format:`Luraph ${version} constant pool`,profile:'observed-wrapper-1',prototypes};
}
function dump(source) {
  const {version,payload}=extract(source);
  return version === 'v1' ? v1.decodePayload(payload) : decodePayload(version,payload);
}
module.exports={dump,extract,decodePayload};
