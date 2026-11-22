import http from 'node:http';
import {Worker} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const publicDir=fileURLToPath(new URL('../public/',import.meta.url));
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
const headers={'x-content-type-options':'nosniff','cache-control':'no-store','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'"};
function json(res,status,object) {res.writeHead(status,{...headers,'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(object));}
function work(source,options) {
  return new Promise(resolve=>{
    let worker,done=false,timer;
    function finish(result){if(done)return;done=true;clearTimeout(timer);if(worker) void worker.terminate();resolve(result);}
    try {
      worker=new Worker(new URL('./worker.js',import.meta.url),{workerData:{source,options},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32,stackSizeMb:4}});
      timer=setTimeout(()=>finish({ok:false,code:'TIME_LIMIT'}),15000);
      worker.once('message',finish);worker.once('error',()=>finish({ok:false,code:'PROCESSING_FAILED'}));worker.once('exit',()=>finish({ok:false,code:'PROCESSING_FAILED'}));
    } catch {finish({ok:false,code:'PROCESSING_FAILED'});}
  });
}
export function createServer({logger=event=>console.info(JSON.stringify(event))}={}) {
  let active=0;
  return http.createServer(async(req,res)=>{
    let pathname;
    try {pathname=new URL(req.url,'http://localhost').pathname;} catch {json(res,400,{ok:false,code:'INVALID_URL'});return;}
    if(req.method==='GET'&&staticFiles[pathname]) {
      try {const [name,type]=staticFiles[pathname]; const data=await readFile(path.join(publicDir,name));res.writeHead(200,{...headers,'content-type':type});res.end(data);} catch {json(res,500,{ok:false,code:'SERVER_ERROR'});} return;
    }
    if(req.method!=='POST'||pathname!=='/api/clean') {json(res,404,{ok:false,code:'NOT_FOUND'});return;}
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) {json(res,415,{ok:false,code:'INVALID_CONTENT_TYPE'});return;}
    if(active>=2) {json(res,503,{ok:false,code:'BUSY'});return;}
    active++;const started=Date.now();
    // Absolute deadline also covers a client continuously streaming a body.
    const requestDeadline=setTimeout(()=>req.destroy(),30000);requestDeadline.unref();
    try {
      const chunks=[];let size=0,tooLarge=false;
      for await(const chunk of req) {size+=chunk.length;if(size>2*1024*1024) tooLarge=true; else chunks.push(chunk);}
      if(tooLarge) {json(res,413,{ok:false,code:'INPUT_LIMIT'});return;}
      let input; try {input=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {json(res,400,{ok:false,code:'INVALID_JSON'});return;}
      if(!input||typeof input!=='object'||Array.isArray(input)) {json(res,400,{ok:false,code:'INVALID_INPUT'});return;}
      const result=await work(input.source,{dialect:input.dialect,strict:input.strict});
      try {logger({event:'analysis',status:result.ok?'ok':'error',code:result.ok?'OK':result.code,durationMs:Date.now()-started});} catch { /* logging is optional */ }
      json(res,result.ok?200:400,result);
    } catch {if(!res.headersSent) json(res,500,{ok:false,code:'SERVER_ERROR'});} finally {clearTimeout(requestDeadline);active--;}
  });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.PORT||3000);
  createServer().listen(port,'0.0.0.0',()=>console.log(`Arena Cleaner listening on ${port}`));
}
