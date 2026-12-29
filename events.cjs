'use strict';
// Only metadata leaves the desktop. Never forward model output as a Codex command.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {randomUUID} = require('node:crypto');

function load(file) { return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')); }
function once(file,value) {
  const tmp = file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
  try { fs.linkSync(tmp,file); return true; }
  catch(e) { if(e.code==='EEXIST')return false; throw e; }
  finally { fs.unlinkSync(tmp); }
}
function same(a,b) {
  return typeof a==='string' && typeof b==='string' &&
    path.win32.resolve(a).toLowerCase()===path.win32.resolve(b).toLowerCase();
}
function inspect(bytes,job,sid) {
  const raw=zlib.zstdDecompressSync(bytes,{maxOutputLength:128*1024*1024}).toString('utf8');
  if(!raw.includes(job.marker))return;
  const lines=raw.trimEnd().split('\n');
  const head=JSON.parse(lines[0]);
  if(head.type!=='session'||head.id!==sid||!same(head.cwd,job.project))return;
  if(head.version!==4)throw Error('会话格式需要 v4');
  let turn, found=false, wrote=false, steps=0;
  for(const line of lines.slice(1)) {
    const e=JSON.parse(line), d=e.data;
    if(e.type==='turn/start') {
      if(found)return {state:'blocked',turn,sid,steps,reason:'未发现本轮结束事件'};
      turn=d.turn;
      continue;
    }
    if(!Number.isSafeInteger(turn))continue;
    if(e.type==='user/message' && d.content?.some(c=>c.type==='text'&&
       typeof c.text==='string'&&c.text.trimStart().startsWith(job.marker)))found=true;
    if(!found||d.turn!==turn)continue;
    if(e.type==='tool/result')steps++;
    if(e.type==='assistant/message' && d.message?.content?.some(c=>c.type==='text' &&
      typeof c.text==='string' && c.text.trim()))wrote=true;
    if(e.type==='turn/end') {
      const ok=d.reason?.kind==='completed'&&wrote;
      return {state:ok?'delivered':'blocked',sid,turn,steps,endSeq:e.seq,
        reason:ok?'收到完成事件':'中止、失败或缺少正文'};
    }
  }
  if(found)return {state:'running',sid,turn,steps};
}

function handle(folder,job,result,notify) {
  if(!result)return false;
  const started=path.join(folder,'started.json');
  const key={id:job.id,sid:result.sid,turn:result.turn};
  if(fs.existsSync(started)||!once(started,{...key,at:new Date().toISOString()})){
    const prior=load(started);
    if(prior.sid!==result.sid||prior.turn!==result.turn||prior.id!==job.id)return false;
  }
  if(result.state==='running')return false;
  const receipt={...result,id:job.id,thread:job.thread,at:new Date().toISOString()};
  if(once(path.join(folder,'receipt.json'),receipt)){
    let status='unknown';
    try { status=notify(receipt)===0?'queued':'unknown'; }
    finally { once(path.join(folder,'queue.json'),{id:job.id,status,at:new Date().toISOString()}); }
  }
  return true;
}

function listen(sessions,folder,job,notify,report=console.error) {
  // Subscribe first, then scan once in case Desktop finished before startup.
  fs.mkdirSync(sessions,{recursive:true});
  let closed=false;
  const sessionFile='session.v4.jsonl.zstd';
  const seen=new Set();
  function warn(text) { if(!seen.has(text)){seen.add(text);report(text);} }
  function check(rel) {
    if(closed)return;
    const parts=rel.split(path.sep);
    if(parts.length!==3||parts[2]!==sessionFile||!/^session-[0-9a-f-]{36}$/i.test(parts[1]))return;
    const file=path.join(sessions,rel);
    if(!fs.existsSync(file))return;
    try {
      if(!fs.realpathSync(file).startsWith(fs.realpathSync(sessions)+path.sep))return;
      const result=inspect(fs.readFileSync(file),job,parts[1]);
      if(handle(folder,job,result,notify)){closed=true;watcher.close();}
    }catch(e) {
      if(e.code==='ENOENT'||e.code==='Z_BUF_ERROR'||e.code==='ZSTD_error_srcSize_wrong'||e instanceof SyntaxError)return;
      warn(e.code||'请检查会话格式和文件权限');
    }
  }
  function scan() {
    for(const f of fs.readdirSync(sessions,{recursive:true})){
      if(closed)break;
      if(f.endsWith('.jsonl.zstd')&&!f.endsWith(sessionFile))warn('发现其他会话版本，仅支持 v4');
      if(f.endsWith(sessionFile))check(f);
    }
  }
  const watcher=fs.watch(sessions,{recursive:true},(_,file)=>{
    if(!file||file.split(path.sep).length<3)scan();else check(file);
  });
  watcher.on('error',e=>{warn(e.code||'文件监听异常');watcher.close();});
  scan();
  return watcher;
}
module.exports={load,once,same,inspect,handle,listen};
