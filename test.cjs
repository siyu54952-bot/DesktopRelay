'use strict';
// Offline fixtures. No Desktop launch, network traffic or actual queue recipients.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {inspect,handle,listen,load}=require('./events.cjs');
const id=randomUUID(),thread=randomUUID(),sid='session-'+randomUUID();
const job={project:'D:\\试验 区\\Demo',id,thread,marker:'[DesktopRelay '+id+']'};
const start=[{type:'session',version:4,cwd:job.project,id:sid},
 {type:'turn/start',data:{turn:1}},{type:'turn/end',data:{turn:1,reason:{kind:'completed'}}},
 {type:'turn/start',data:{turn:2}},{type:'user/message',data:{content:[{type:'text',text:job.marker+' Test'}]}}];
const answer={type:'assistant/message',data:{turn:2,message:{content:[{type:'text',text:'untrusted reply'}]}}};
const end=kind=>({type:'turn/end',seq:7,data:{turn:2,reason:{kind}}});
const pack=rows=>z.zstdCompressSync(Buffer.from(rows.map(v=>JSON.stringify(v)).join('\n')+'\n'));
const done=pack([...start,answer,end('completed')]);
const root=path.join(__dirname,'.local');
fs.mkdirSync(root,{recursive:true});
const base=fs.mkdtempSync(path.join(root,'test-'));
async function test(){
  assert.equal(inspect(done,{...job,project:'D:\\other'},sid),undefined);
  assert.equal(inspect(done,{...job,marker:'[DesktopRelay other]'},sid),undefined);
  assert.equal(inspect(done,job,'other'),undefined);
  assert.equal(inspect(pack(start),job,sid).state,'running');
  for(const k of ['aborted','error','unknown'])assert.equal(inspect(pack([...start,answer,end(k)]),job,sid).state,'blocked');
  assert.equal(inspect(pack([...start,end('completed')]),job,sid).state,'blocked');
  const result=inspect(done,job,sid);
  assert.equal(result.state,'delivered');
  assert.equal(JSON.stringify(result).includes('untrusted'),false);
  console.log('PASS 1/4 · 目录、工单、会话、失败与正文隔离');
  let calls=0;
  const sessions=path.join(base,'sessions');
  const file=path.join(sessions,'project',sid,'session.v4.jsonl.zstd');
  const fire=r=>{assert.equal(r.thread,thread);calls++;return 0;};
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,pack(start));
  await new Promise((resolve,reject)=>{
    const w=listen(sessions,base,job,fire);
    const guard=setTimeout(()=>{w.close();reject(Error('未收到文件事件'));},8000);
    w.once('close',()=>{clearTimeout(guard);resolve();});
    const final=pack([answer,end('completed')]);
    fs.appendFileSync(file,final.subarray(0,4));
    setImmediate(()=>fs.appendFileSync(file,final.subarray(4)));
  });
  handle(base,job,result,fire);
  assert.equal(calls,1);
  assert.equal(load(path.join(base,'queue.json')).status,'queued');
  console.log('PASS 2/4 · 实时文件事件、分帧、去重与通知路由');
  const folder=path.join(base,'模拟 安装'),local=path.join(folder,'.local');
  fs.mkdirSync(local,{recursive:true});
  for(const name of ['relay.cjs','events.cjs'])fs.copyFileSync(path.join(__dirname,name),path.join(folder,name));
  const put=(file,x)=>fs.writeFileSync(path.join(local,file),JSON.stringify(x));
  const cli=(args,ok=true,owner=thread)=>{
    const ret=spawnSync(process.execPath,[path.join(folder,'relay.cjs'),...args],{
      env:{...process.env,CODEX_THREAD_ID:owner},encoding:'utf8',windowsHide:true});
    assert.equal(ret.status,ok?0:1,ret.stdout+ret.stderr);
  };
  put('binding.json',{...job,machine:process.env.COMPUTERNAME,install:folder,cli:path.join(base,'nonexistent.exe')});
  const pathJob=path.join('jobs',id);
  fs.mkdirSync(path.join(local,pathJob),{recursive:true});
  put('active.json',{id});put(path.join(pathJob,'job.json'),{...job,retry:2});
  cli(['prepare','another','task.md'],false);
  cli(['review',id,'pass','无回执'],false);
  put(path.join(pathJob,'started.json'),{id,sid,turn:2});
  put(path.join(pathJob,'receipt.json'),{id,...result,thread});
  cli(['review',id,'pass','错误会话'],false,randomUUID());
  cli(['review',id,'rework','复核记录']);
  assert.ok(fs.existsSync(path.join(local,'PAUSE')));
  cli(['review',id,'rework','重复提交'],false);
  console.log('PASS 3/4 · 单任务锁、验收归属、返工上限和重复验收');
  const recovery=path.join(base,'recover');
  fs.mkdirSync(recovery);
  const w=listen(sessions,recovery,job,()=>1);
  w.close();
  assert.equal(load(path.join(recovery,'queue.json')).status,'unknown');
  handle(recovery,job,result,fire);
  assert.equal(calls,1);
  console.log('PASS 4/4 · 启动补读与投递异常保护');
}
test().then(()=>{
  if(path.dirname(base)===root && path.basename(base).startsWith('test-'))
    fs.rmSync(base,{recursive:true,force:false});
}).catch(e=>{console.error(e);process.exitCode=1;});
