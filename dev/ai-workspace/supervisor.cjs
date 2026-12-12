'use strict';
// Stable owner-only supervisor v1.8 (2026-12-12 JST): a found update is staged and tested in the background,
// so pressing update only switches; probation 20 s. v1.7 base. VPS and Codespaces, fixed child commands.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawn,execFile}=require('node:child_process'),{promisify}=require('node:util');
const exec=promisify(execFile);
const root=path.join(os.homedir(),'.horror-ai-workspace-v1','supervisor');
const repo=process.argv[2],initial=process.argv[3];
const URL='https://github.com/RINTOKUKDX/horror-game.git',REF='refs/horror-ai/update-candidate';
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const {vps}=require('./runtime.cjs').runtime(process.env,process.getuid?.());
if(!repo||!sha(initial))throw Error('Private runtime and initial commit required');
const branch=vps?'vps-studio-preview':'main';
const data=path.dirname(root),Recovery=require('./recovery-backup.cjs');
const transaction=path.join(root,'update-transaction.json');
// A new version must stay running this long before the update is committed; otherwise data and version are rolled back.
const probation=Math.min(600000,Math.max(1000,Number(process.env.HORROR_UPDATE_PROBATION_MS)||20000));
function durable(file,value){const tmp=file+'.tmp';const fd=fs.openSync(tmp,'w',0o600);try{fs.writeSync(fd,value);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,file);try{const d=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(d)}finally{fs.closeSync(d)}}catch(_){}}
function mark(oldCommit,target,backup){durable(transaction,JSON.stringify({oldCommit,target,backup}))}
function clearTransaction(){fs.unlinkSync(transaction)}
function recordCurrent(commit){durable(path.join(root,'current'),commit)}
process.umask(0o077);fs.mkdirSync(root,{recursive:true,mode:0o700});
const lock=path.join(root,'pid'),session=vps?path.join(path.dirname(root),'vps-session.json'):path.join(root,'session.json');
function alive(pid){try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}}
try{const old=Number(fs.readFileSync(lock,'utf8'));if(old>1&&alive(old))throw Error('Supervisor already running');fs.unlinkSync(lock)}catch(e){if(e.code!=='ENOENT')throw e}
fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});
function cleanup(){try{if(fs.readFileSync(lock,'utf8')===String(process.pid))fs.unlinkSync(lock)}catch(_){}}
process.on('exit',cleanup);
const sessionTemp=session+'.tmp';
if(!fs.existsSync(session)){
 fs.writeFileSync(sessionTemp,JSON.stringify({pair:crypto.randomBytes(8).toString('hex').toUpperCase(),secret:crypto.randomBytes(32).toString('hex'),deadline:Date.now()+15*60000,paired:false,attempts:0}),{mode:0o600});fs.renameSync(sessionTemp,session);
}else{
 const a=JSON.parse(fs.readFileSync(session,'utf8'));if(!a.paired&&(Date.now()>a.deadline||a.attempts>=8)){a.pair=crypto.randomBytes(8).toString('hex').toUpperCase();a.deadline=Date.now()+15*60000;a.attempts=0;fs.writeFileSync(sessionTemp,JSON.stringify(a),{mode:0o600});fs.renameSync(sessionTemp,session)}
}
async function git(args){const r=await exec('git',['-C',repo,...args],{timeout:90000,maxBuffer:4*1024*1024,encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});return r.stdout.trim()}
const required=['server.cjs','state.cjs','request-guard.cjs','index.html','ui.js','ui.css','test.cjs','request-guard-test.cjs','update-panel.js',...(vps?['runtime.cjs','runtime-test.cjs','registry.cjs','registry-ui.js']:[])];
async function stage(commit){
 if(!sha(commit))throw Error('Invalid commit');
 const release=fs.mkdtempSync(path.join(root,'release-'));
 try{
  const names=(await git(['ls-tree','-r','--name-only',commit,'--','dev/ai-workspace/'])).split('\n').filter(Boolean);
  const allowed=names.filter(n=>/^dev\/ai-workspace\/[a-zA-Z0-9_.-]+\.(?:cjs|js|html|css|json|sh)$/.test(n));
  for(const name of required)if(!allowed.includes('dev/ai-workspace/'+name))throw Error('Missing '+name);
  for(const n of allowed){
   const raw=await exec('git',['-C',repo,'show',commit+':'+n],{timeout:15000,maxBuffer:4*1024*1024,encoding:'buffer'});
   fs.writeFileSync(path.join(release,path.basename(n)),raw.stdout,{mode:0o600});
  }
  for(const n of allowed.map(n=>path.basename(n)).filter(n=>/\.(cjs|js)$/.test(n)))await exec(process.execPath,['--check',path.join(release,n)],{timeout:10000});
  for(const n of ['test.cjs','request-guard-test.cjs',...(vps?['runtime-test.cjs']:[])])await exec(process.execPath,[path.join(release,n)],{cwd:release,timeout:10000,env:{PATH:process.env.PATH,HOME:os.homedir()}});
  return release;
 }catch(e){fs.rmSync(release,{recursive:true,force:true});throw e}
}
let current=initial,release=null,child=null,checking=false,applying=false,ending=false;
let info={phase:'idle',current:initial,target:null,message:'更新確認中'};
let candidate=null, lastCheck=0, interval, failedTarget=null;
// v1.8: one background-staged release for the current candidate. Same checks as before (stage()); only the timing moves.
let prep=null;
function prepare(target){
 if(prep?.target===target)return prep.promise;
 drop();const entry={target,folder:null};entry.promise=stage(target).then(f=>{entry.folder=f;if(prep!==entry)fs.rmSync(f,{recursive:true,force:true});return f},e=>{if(prep===entry)prep=null;throw e});
 entry.promise.catch(()=>{});prep=entry;return entry.promise;
}
function drop(){const e=prep;prep=null;if(e?.folder)try{fs.rmSync(e.folder,{recursive:true,force:true})}catch(_){}}
function take(target){const e=prep;if(e?.target!==target)return stage(target);prep=null;return e.promise}
function diagnostic(stage,e){const name=typeof e?.name==='string'?e.name:'Error';const code=typeof e?.code==='number'?String(e.code):typeof e?.code==='string'&&/^[A-Z0-9_]+$/.test(e.code)?e.code:'unknown';console.error('UPDATE FAILURE '+stage+' '+name+' '+code)}
function publish(patch){info={...info,...patch,current};if(child?.connected)try{child.send({type:'update-info',info})}catch(_){}}
async function check(force=false){
 if(checking||applying||ending||(!force&&Date.now()-lastCheck<55000))return;
 checking=true;lastCheck=Date.now();
 try{
  await git(['fetch','--no-tags',URL,'+refs/heads/'+branch+':'+REF]);
  const next=await git(['rev-parse',REF]);
  if(!sha(next))throw Error('Invalid remote revision');
  if(next!==current){await git(['merge-base','--is-ancestor',current,next]);const changed=await git(['diff','--name-only',current,next,'--','dev/ai-workspace/']);candidate=changed.split('\n').some(n=>/^dev\/ai-workspace\/[a-zA-Z0-9_.-]+\.(?:cjs|js|html|css|json)$/.test(n)&&!/\/(?:supervisor|recovery-backup)\.cjs$/.test(n))?next:null}
  else candidate=null;
  if(!force&&candidate&&candidate===failedTarget){publish({phase:'error',target:null,message:'前回の更新に失敗しました。現在の版を維持しています。更新確認で再確認できます'})}
  else{if(force||candidate!==failedTarget)failedTarget=null;if(candidate){const c=candidate;try{await prepare(c);console.log('UPDATE PRESTAGED '+c)}catch(e){diagnostic('prestage',e)}if(candidate!==c||applying)return}else drop();publish({phase:candidate?'available':'idle',target:candidate,message:candidate?'新しい制作AIが利用できます':'最新版です'})}
 }catch(e){diagnostic('fetch',e);candidate=null;publish({phase:'error',target:null,message:'更新確認に失敗。現在の版はそのまま使えます'})}
 finally{checking=false}
}
function start(folder,commit){
 return new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,[path.join(folder,'server.cjs')],{cwd:folder,stdio:['ignore','inherit','inherit','ipc'],env:{...process.env,HORROR_SUPERVISED:'1',HORROR_SESSION_FILE:session,HORROR_RELEASE_COMMIT:commit}});
  child=p;let ready=false,settled=false;
  const timer=setTimeout(()=>{if(!settled){settled=true;p.kill('SIGTERM');reject(Error('Ready timeout'))}},20000);
  function fail(){if(!settled){settled=true;clearTimeout(timer);reject(Error('Server start failed'))}}
  p.on('error',fail);
  p.on('exit',()=>{if(child===p)child=null;if(!ready)fail();else if(!applying&&!ending){console.error('Server exited unexpectedly. Start script can be rerun.');process.exit(1)}});
  p.on('message',m=>{
   if(child!==p||!m||typeof m!=='object')return;
   if(m.type==='ready'&&!settled){ready=true;settled=true;clearTimeout(timer);resolve(p);publish({});return}
   if(!ready)return;
   if(m.type==='check')check(true);
   if(m.type==='apply'){
    if(applying||ending)return;
    if(checking||!candidate||m.target!==candidate){publish({phase:'error',target:null,message:'更新確認と重なったか対象版が変わりました。更新確認からやり直せます'});return}
    apply(candidate);
   }
  });
 });
}
async function stop(p){
 if(!p||p.exitCode!==null||p.signalCode!==null)return;
 await new Promise(resolve=>{let timer;const end=()=>{clearTimeout(timer);resolve()};p.once('exit',end);timer=setTimeout(()=>{try{p.kill('SIGKILL')}catch(_){}},5000);try{p.kill('SIGTERM')}catch(_){end()}});
}
async function apply(target){
 applying=true;const oldRelease=release,oldCommit=current;let next=null,backup=null,switched=false,step='stage';
 publish({phase:'applying',target,message:'新版の検査中'});
 try{
  console.log('UPDATE STAGE START '+target);next=await take(target);console.log('UPDATE STAGE PASS '+target);step='backup';
  // Stop all application writers before copying data.
  await stop(child);
  if(vps){backup=Recovery.snapshot(data,root);mark(oldCommit,target,backup)}
  step='switch';switched=true;publish({phase:'applying',target,message:'新版へ切り替え中'});
  current=target;const fresh=await start(next,target);
  step='probation';publish({phase:'applying',target,message:'新版の動作確認中'});console.log('UPDATE PROBATION '+target);
  await new Promise((resolve,reject)=>{if(fresh.exitCode!==null||fresh.signalCode!==null)return reject(Error('Exited during probation'));const t=setTimeout(resolve,probation);fresh.once('exit',()=>{clearTimeout(t);reject(Error('Exited during probation'))})});
  step='record';recordCurrent(target);if(vps)clearTransaction();release=next;candidate=null;failedTarget=null;console.log('UPDATE SUCCESS '+target);
  if(vps&&backup)try{Recovery.retainSuccessful(root,backup)}catch(e){diagnostic('retention',e)}
  publish({phase:'idle',target:null,message:'更新完了'});
  if(oldRelease&&oldRelease!==release)try{fs.rmSync(oldRelease,{recursive:true,force:true})}catch(_){};
 }catch(e){
  diagnostic(step,e);failedTarget=target;
  // During shutdown the transaction is left in place and the next start rolls back.
  if(ending)return;
  try{
   if(child&&current!==oldCommit)await stop(child);
   current=oldCommit;release=oldRelease;
   if(switched&&backup){Recovery.restore(data,backup);recordCurrent(oldCommit);clearTransaction()}
   if(!child)await start(oldRelease,oldCommit);
   recordCurrent(oldCommit);
   candidate=null;publish({phase:'error',target:null,message:'更新失敗（'+(step==='stage'?'新版の検査':step==='backup'?'履歴の保護':step==='probation'?'新版の動作確認':'新版の起動・記録')+'）。旧版を維持または復元しました'});
  }catch(e){console.error('Rollback failed; saved history remains. Restart via start.sh.');process.exit(1)}
  if(next&&next!==release)fs.rmSync(next,{recursive:true,force:true});
 }finally{applying=false}
}
async function shutdown(){if(ending)return;ending=true;clearInterval(interval);await stop(child);process.exit(0)}
process.on('SIGTERM',()=>{console.error('Supervisor received SIGTERM');shutdown()});process.on('SIGINT',()=>{console.error('Supervisor received SIGINT');shutdown()});
(async()=>{
 try{
  let interrupted=null;
  if(vps&&fs.existsSync(transaction)){const j=JSON.parse(fs.readFileSync(transaction,'utf8'));if(!sha(j.oldCommit)||!sha(j.target)||typeof j.backup!=='string'||path.dirname(j.backup)!==root||!path.basename(j.backup).startsWith('data-backup-'))throw Error('Invalid recovery transaction');interrupted=j}
  if(vps){const n=Recovery.sweep(data,root,interrupted?.backup);if(n)console.log('RECOVERY SWEEP '+n)}
  if(interrupted){Recovery.restore(data,interrupted.backup);recordCurrent(interrupted.oldCommit);clearTransaction();failedTarget=interrupted.target;console.log('STARTUP RECOVERY RESTORED '+interrupted.oldCommit)}
  if(vps&&Recovery.pending(data))throw Error('Unfinished recovery requires inspection');
  let saved=null;try{saved=fs.readFileSync(path.join(root,'current'),'utf8').trim()}catch(_){}
  if(sha(saved)){try{release=await stage(saved);current=saved}catch(_){release=null}}
  if(!release){release=await stage(initial);current=initial}
  await start(release,current);recordCurrent(current);check(!failedTarget);interval=setInterval(()=>check(),60000);
 }catch(e){console.error('Supervisor startup failed: '+e.message);await stop(child);process.exit(1)}
})();
