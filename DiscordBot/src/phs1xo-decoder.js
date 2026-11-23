'use strict';

// Static inverse of one observed PHS1XO wrapper shape. Input is parsed as data;
// no Lua or decoded payload is evaluated. The template digest was independently
// derived from the generator output, not the embedded protected script.
const fs = require('node:fs');
const crypto = require('node:crypto');
const luaparse = require('luaparse');
const MAX_INPUT = 512 * 1024;
const MAX_PAYLOAD = 80 * 1024;
const TEMPLATE = '11fe75c337c902f088d20827c405d04fc69837cbaca11bbfe423509784377c5c';
const RANDOM_NAMES = new Set(['IllIllIllIllI','IIlllIIlllIIlllIIlllII','IIllllIIllll']);
const unsupported = () => Object.assign(new Error('Unsupported or invalid PHS1XO wrapper'),{code:'PHS1XO_UNSUPPORTED'});

function decodeFields(fields) {
  if (!Array.isArray(fields) || !fields.length || fields.length > MAX_PAYLOAD) throw unsupported();
  const output = Buffer.alloc(fields.length);
  for (let i=0;i<fields.length;i++) {
    const field=fields[i];
    if (field?.type!=='TableValue' || field.value?.type!=='StringLiteral' ||
        typeof field.value.value!=='string' || field.value.value.length!==1 || field.value.value.charCodeAt(0)>255)
      throw unsupported();
    output[i]=field.value.value.charCodeAt(0);
  }
  return output;
}
function decode(source) {
  if (!Buffer.isBuffer(source) || !source.length || source.length>MAX_INPUT) throw unsupported();
  let ast;
  try { ast=luaparse.parse(source.toString('latin1'),{luaVersion:'5.1',encodingMode:'pseudo-latin1',ranges:true,comments:false}); }
  catch {throw unsupported();}
  const stmt=ast.body[9];
  if (stmt?.type!=='LocalStatement' || stmt.variables?.length!==1 || stmt.variables[0]?.name!=='IlIlIlIlIlIlIlIlII' ||
      stmt.init?.length!==1 || stmt.init[0]?.type!=='TableConstructorExpression') throw unsupported();
  const fields=stmt.init[0].fields;
  const payload=decodeFields(fields);
  // The generated decoy names are randomized; none references the payload.
  // Preserve every other AST node and value, including loader call structure.
  stmt.init[0].fields=[];
  const normalized=JSON.stringify(ast,(key,value)=> {
    if (['range','raw','loc','comments'].includes(key)) return undefined;
    if (key==='name' && RANDOM_NAMES.has(value)) return 'RANDOM_IDENTIFIER';
    return value;
  });
  if (crypto.createHash('sha256').update(normalized).digest('hex')!==TEMPLATE) throw unsupported();
  return payload;
}
if (require.main===module) {
  try {
    if(process.argv.length!==3) throw unsupported();
    const fd=fs.openSync(process.argv[2],'r');
    let source;
    try {
      if (!fs.fstatSync(fd).isFile()) throw unsupported();
      const data=Buffer.alloc(MAX_INPUT+1);let size=0,n;
      while(size<data.length && (n=fs.readSync(fd,data,size,data.length-size,null))>0)size+=n;
      if(size>MAX_INPUT)throw unsupported();source=data.subarray(0,size);
    } finally {fs.closeSync(fd);}
    const bytes=decode(source);
    process.stdout.write(JSON.stringify({kind:'phs1xo-static-payload',base64:bytes.toString('base64'),size:bytes.length}));
  } catch(error) {
    console.error(error.code==='PHS1XO_UNSUPPORTED'?'Unsupported or invalid PHS1XO wrapper.':'Static PHS1XO worker failed.');
    process.exitCode=1;
  }
}
module.exports={decode,decodeFields,MAX_INPUT,MAX_PAYLOAD};
