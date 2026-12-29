'use strict';
const fs=require('node:fs'), path=require('node:path'), cp=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {load,once,same,listen}=require('./events.cjs');
const home=path.join(__dirname,'.local');
const at=(...parts)=>path.join(home,...parts);
const now=()=>new Date().toISOString();
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const binding=at('binding.json'),active=at('active.json'),pause=at('PAUSE');
const exists=f=>fs.existsSync(f);
const json=(f,x)=>fs.writeFileSync(f,JSON.stringify(x,null,2)+'\n');
const guard=(ok,msg)=>{if(!ok)throw Error(msg)};
function envForLocal() {
  const env={...process.env};
  for(const key of Object.keys(env))if(/^(CODEX_|DSH_|RELAY_|GIT_CONFIG_|ELECTRON_RUN_AS_NODE)|TOKEN|SECRET|API_KEY|PASSWORD/i.test(key))delete env[key];
  for(const key of ['TEMP','TMP','XDG_CACHE_HOME','XDG_CONFIG_HOME','XDG_DATA_HOME'])env[key]=at('tmp');
  return env;
}
function binaries() {
  const env=process.env;
  const dsh=env.RELAY_DSH||path.join(env.LOCALAPPDATA||'','Programs','DeepSeek Harness','DeepSeek Harness.exe');
  const paths=env.RELAY_CODEX?[env.RELAY_CODEX]:[env.CODEX_APP_RUNTIME_CLI_PATH,...(env.PATH||'').split(';').filter(Boolean).map(p=>path.join(p,'codex.exe'))];
  const cli=paths.find(p=>p&&path.isAbsolute(p)&&path.basename(p).toLowerCase()==='codex.exe'&&exists(p));
  return {dsh,cli};
}
function check(){
  const {cli,dsh}=binaries();
  guard(process.platform==='win32','目前支持 Windows 10/11。');
  guard(typeof require('node:zlib').zstdDecompressSync==='function','需要支持 Zstandard 的 Node.js，推荐 Node 24。');
  const ds=path.isAbsolute(dsh)&&exists(dsh)&&path.basename(dsh).toLowerCase()==='deepseek harness.exe';
  const tmp=at('tmp','doctor');
  fs.mkdirSync(tmp,{recursive:true});
  const test=cli&&cp.spawnSync(cli,['queue','--help'],{windowsHide:true,encoding:'utf8',timeout:10000,
    env:{...envForLocal(),CODEX_HOME:tmp,TEMP:at('tmp','scratch'),TMP:at('tmp','scratch')}});
  const queue=test?.status===0 && test.stdout.includes('--thread') && test.stdout.includes('--message');
  console.log('Node',process.version,'· Zstandard 可用');
  console.log('DeepSeek Harness 桌面版',ds?dsh:'未找到，请设置 RELAY_DSH');
  console.log('Codex 定向消息',queue?cli:'不可用，请检查 RELAY_CODEX 和 codex queue --help');
  console.log('当前 Codex 会话',uuid.test(process.env.CODEX_THREAD_ID)?'可绑定':'请在目标 Codex 会话内绑定');
  guard(ds&&queue,'缺少桌面端或命令行能力，已停止，不会降级为后台开发。');
  return {cli,dsh};
}
function config(){
  guard(exists(binding),'请先从 Codex 验收会话执行 bind。');
  const b=load(binding);
  guard(same(b.install,__dirname)&&b.machine===process.env.COMPUTERNAME,'工作目录或电脑变化，请使用干净发行包重新绑定。');
  return b;
}
function authorized(){
  const b=config();
  guard(uuid.test(b.thread)&&b.thread===process.env.CODEX_THREAD_ID,'当前会话不是绑定的验收方。');
  return b;
}
function bind(project){
  guard(!exists(active),'仍有任务待处理，禁止切换项目。');
  guard(project&&path.isAbsolute(project)&&fs.statSync(project).isDirectory(),'请提供本地项目绝对路径。');
  const thread=process.env.CODEX_THREAD_ID;
  guard(uuid.test(thread),'请在 Codex 中运行，勿手填会话编号。');
  project=fs.realpathSync(project);
  guard(!same(project,home),'请选择独立业务项目。');
  guard(!project.startsWith('\\\\')&&!same(project,path.parse(project).root)&&!same(project,__dirname)&&
    !project.toLowerCase().startsWith(home.toLowerCase()+path.sep),'请选择独立的本地业务项目目录。');
  const {cli,dsh}=check();
  const b={project,thread,cli,dsh,install:__dirname,machine:process.env.COMPUTERNAME,at:now()};
  if(exists(binding)){
    const old=config();
    guard(old.thread===thread||process.argv.includes('--takeover'),'已有验收会话。仅在原负责人交接且没有在途任务时使用 --takeover。');
    if(!same(old.project,project))guard(process.argv.includes('--switch'),'切换项目请追加 --switch。');
  }
  const probe=at('tmp',randomUUID());
  try {guard(once(probe,{}),'存储自检失败');} finally {if(exists(probe))fs.unlinkSync(probe);}
  json(binding,b);
  console.log('已绑定',project,'。没有发送任务。');
}
function openDesktop(){
  const b=config();
  guard(exists(b.dsh)&&exists(b.project),'客户端或项目路径变化，请重新绑定。');
  const env=envForLocal();
  const profile=at('desktop');
  env.DSH_HOME=at('dsh');
  for(const k of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA'])env[k]=at('profile');
  for(const p of [env.DSH_HOME,profile,env.HOME])fs.mkdirSync(p,{recursive:true});
  const app=cp.spawn(b.dsh,['--user-data-dir='+profile],{cwd:b.project,env,windowsHide:false,detached:true,stdio:'ignore'});
  app.on('error',e=>{console.error('桌面启动失败',e.code);process.exitCode=1;});
  app.unref();
  console.log('已请求打开可见窗口。请核对工作区',b.project,'，首次启动需在界面配置模型。');
}
function current(){
  guard(exists(active),'当前没有在途任务。');
  const {id}=load(active);
  guard(uuid.test(id),'任务记录无效。');
  const folder=at('jobs',id);
  const job=load(path.join(folder,'job.json'));
  guard(job.id===id&&job.marker==='[DesktopRelay '+id+']','任务编号不符。');
  const b=config();
  guard(job.thread===b.thread&&same(job.project,b.project),'当前任务与绑定不符。');
  return {job,folder,b};
}
function running(pid){
  if(!Number.isInteger(pid)||pid<1)return false;
  try{process.kill(pid,0);return true;}catch{return false;}
}
function arm(){
  authorized();
  const {job,folder}=current();
  const info=path.join(folder,'monitor.json');
  guard(!exists(path.join(folder,'receipt.json')),'已有回执，不重复通知。');
  if(exists(info)&&running(load(info).pid)){console.log('文件事件监听已在运行。');return;}
  const fd=fs.openSync(path.join(folder,'events.log'),'a');
  try {
    const child=cp.spawn(process.execPath,[__filename,'_events',job.id],{
      cwd:__dirname,env:process.env,detached:true,windowsHide:true,stdio:['ignore',fd,fd]});
    child.on('error',e=>{console.error('监听启动失败',e.code);process.exitCode=1;});
    child.unref();
  }finally{fs.closeSync(fd);}
  console.log('文件监听已发起，请核对 status 后再通过 DeepSeek 桌面发送。');
}
function prepare(title,filename){
  const b=authorized();
  guard(!exists(active)&&!exists(pause),'有待处理任务或已暂停，请先看 status。');
  guard(title&&/^[\p{L}\p{N}_. -]{1,60}$/u.test(title)&&filename,'prepare 需要简短任务名和 UTF-8 任务文件。');
  const file=fs.realpathSync(filename);
  guard(/\.md$/i.test(file)&&fs.statSync(file).size<=24000,'仅接受 24 KB 以内的 Markdown 任务单。');
  const task=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').trim();
  guard(task&&!/sk-[a-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(task),'任务为空或疑似含密钥。');
  const last=exists(at('last.json'))?load(at('last.json')):null;
  const retry=last&&same(last.project,b.project)&&last.verdict==='rework'&&last.retry<2?last.retry+1:0;

  const id=randomUUID(), marker='[DesktopRelay '+id+']';
  const folder=at('jobs',id);
  fs.mkdirSync(folder,{recursive:true});
  const job={id,marker,title,project:b.project,thread:b.thread,retry,parent:retry?last.id:null,at:now()};
  json(path.join(folder,'job.json'),job);
  fs.writeFileSync(path.join(folder,'message.md'),[
    marker+' '+title,'仅在当前可见的 DeepSeek 桌面会话工作。核对工作区为 '+b.project+'，不符则停止。',
    '分步报告进度。只做以下任务，保留已有改动，不得推送、发布、外发私有资料、改动协作工具或自行派单。',
    task,'最后列明改动文件、验证结果、失败或未测项和回退方法。'].join('\n')+'\n');
  guard(once(active,{id}),'另一工单正在使用该工作区。');
  arm();
  console.log('已备单，尚未发送。请核对并在可见聊天框发送一次',path.join(folder,'message.md'));
}
function observe(id){
  const {job,folder,b}=current();
  guard(id===job.id&&process.env.CODEX_THREAD_ID===b.thread,'无对应工单。');
  const info=path.join(folder,'monitor.json');
  if(exists(info)&&running(load(info).pid))return;
  const watcher=listen(at('dsh','sessions'),folder,job,receipt=>{
    const text='【DesktopRelay '+id+'】收到桌面事件 '+receipt.state+'。请在绑定工具目录运行 status，核对工单、会话和结果。仅按原授权独立验收。中止或异常时先报告。禁用后台开发、重复派单和定时轮询。';
    guard(current().job.id===id,'任务已变化。');
    const p=cp.spawnSync(b.cli,['queue','--thread',b.thread,'--message',text],{
      cwd:b.project,windowsHide:true,timeout:30000,stdio:'ignore'});
    return p.status;
  });
  json(info,{pid:process.pid,at:now()});
  // An explicit close before submission should release even an idle listener.
  const stop=fs.watch(home,()=>{
    if(!exists(active)||load(active).id!==id){watcher.close();stop.close();}
  });
  watcher.once('close',()=>stop.close());
  if(exists(path.join(folder,'receipt.json'))||!exists(active)){watcher.close();stop.close();}
}
function status(){
  if(!exists(binding)){console.log('未绑定');return;}
  const b=config();
  console.log('项目',b.project,'\n验收会话',b.thread,exists(pause)?'已暂停派单':'');
  if(!exists(active)){console.log('没有在途任务');if(exists(at('last.json')))console.log(load(at('last.json')));return;}
  const {job,folder}=current();
  const read=name=>exists(path.join(folder,name+'.json'))?load(path.join(folder,name+'.json')):null;
  const monitor=read('monitor'),receipt=read('receipt'),started=read('started'),queued=read('queue');
  console.log(job.title,job.id,'返工轮次',job.retry,'\n工单位置',folder);
  if(started)console.log('桌面已接收',started.sid,'第',started.turn,'轮');
  if(receipt)console.log('回执',receipt.state,receipt.reason,'工具返回',receipt.steps,'次。通知',queued?.status||'待核实');
  else console.log(running(monitor?.pid)?'监听正常':'监听未就绪，请看 events.log 或运行 arm 恢复',started?'等待完成事件':'还未检测到匹配的桌面消息');
}
function review(id,verdict,evidence){
  authorized();
  const {job,folder}=current();
  guard(job.id===id&&['pass','rework','stop'].includes(verdict)&&evidence?.trim(),'核对工单编号、结论与验收证据。');
  const receipt=path.join(folder,'receipt.json'),started=path.join(folder,'started.json');
  if(exists(receipt)){
    const r=load(receipt),s=load(started);
    guard(r.id===id&&s.id===id&&r.thread===job.thread&&r.sid===s.sid&&r.turn===s.turn,'回执不匹配。');
    guard(verdict==='stop'||r.state==='delivered','异常事件只能记录 stop，并查明原因。');
  }else guard(verdict==='stop'&&!exists(started),'未收到完工记录，不可判定。');
  const row={id,project:job.project,title:job.title,verdict,retry:job.retry,at:now(),evidence};
  guard(once(path.join(folder,'review.json'),row),'验收已记录。');
  if(verdict==='rework'&&job.retry>=2)once(pause,{id,at:now()});
  json(at('last.json'),row);
  fs.unlinkSync(active);
  console.log('已登记',verdict,exists(pause)?'暂停，等待用户决定。':'');
}
function main([cmd,a,b,c]){
  fs.mkdirSync(at('tmp','scratch'),{recursive:true});
  switch(cmd){
    case 'doctor':return check();
    case 'test':require('./test.cjs');return;
    case 'bind':return bind(a);
    case 'open':return openDesktop();
    case 'prepare':return prepare(a,b);
    case '_events':return observe(a);
    case 'arm':return arm();
    case 'status':return status();
    case 'review':return review(a,b,c);
    case 'pause':authorized();once(pause,{at:now()});console.log('后续派单已暂停。');return;
    case 'resume':authorized();if(exists(pause))fs.unlinkSync(pause);console.log('已恢复；返工到上限时请经用户批准后开新任务。');return;
    default:console.log('DesktopRelay · doctor | test | bind <project> | open | prepare <title> <file.md> | status | arm | review <id> pass|rework|stop <evidence> | pause | resume');
  }
}
if(require.main===module){
  try { main(process.argv.slice(2)); }
  catch(e){console.error('DesktopRelay · '+e.message);process.exitCode=1;}
}
