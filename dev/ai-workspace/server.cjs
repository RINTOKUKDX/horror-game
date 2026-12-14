'use strict';
// v0.5.2 2026-12-12 — owner-only Codespaces / VPS preview, NOT a public API.
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const M=require('./state.cjs'),{validPost,validUpload}=require('./request-guard.cjs');
const R=require('./registry.cjs'),L=require('./project-library.cjs'),I=require('./implementation-trial.cjs'),G=require('./game-draft.cjs'),C=require('./game-check.cjs'),H=require('./release-handoff.cjs'),P=require('./github-release-trial.cjs');
const Multi=require('./multi-draft.cjs'),Agent=require('./agent-loop.cjs'),Memo=require('./tab-memo.cjs');
const draftDir=()=>path.join(dir,'game-drafts');
const Preview=require('./draft-view.cjs'),tickets=Preview.tickets();
const Release=require('./multi-release.cjs'),Projects=require('./project-source.cjs'),Attachments=require('./attachments.cjs');
const ImageGen=require('./image-generation.cjs');
const AI=require('./ai-runner.cjs'),Cmp=require('./ai-compare.cjs'),CI=require('./chat-implement.cjs'),Self=require('./self-status.cjs');
const Astra=require('./astra.cjs');
const VERSION='0.9.1',PORT=8765;
const {origin, vps}=require('./runtime.cjs').runtime(process.env,process.getuid?.());
process.umask(0o077);
const dir=path.join(os.homedir(),'.horror-ai-workspace-v1'),file=path.join(dir,'state.json');
fs.mkdirSync(dir,{recursive:true,mode:0o700});fs.chmodSync(dir,0o700);
const work=fs.mkdtempSync(path.join(os.tmpdir(),'horror-consult-'));
const env={PATH:process.env.PATH,HOME:os.homedir(),USER:process.env.USER||'',LANG:'C.UTF-8',CODEX_HOME:path.join(os.homedir(),'.horror-ai-connection-check-v1')};
const prefix=['-c','forced_login_method="chatgpt"','-c','approval_policy="never"'];
function loggedIn(){const r=spawnSync('codex',[...prefix,'login','status'],{env,cwd:work,encoding:'utf8',timeout:10000,maxBuffer:65536});return r.status===0&&/logged in using ChatGPT/i.test((r.stdout||'')+'\n'+(r.stderr||''))}
let claudeCache={at:0,v:{ok:false,installed:false,method:null}};
function claudeLogin(force){if(force||Date.now()-claudeCache.at>60000){try{claudeCache={at:Date.now(),v:AI.checkLogin('claude',env,work)}}catch(_){claudeCache={at:Date.now(),v:{ok:false,installed:false,method:null}}}}return claudeCache.v}
function ready(p){return p==='claude'?claudeLogin(true).ok:loggedIn()}
const readyError=p=>p==='claude'?(claudeLogin().installed?'Claudeの月額プランのログインを確認できません。APIキーには切り替えません':'ClaudeがVPSに未導入です'):'ChatGPT認証を確認できません。APIへの切替は行いません';
if(!loggedIn()){console.error('ChatGPT sign-in not verified. Run the existing --login test. No request sent.');process.exit(1)}
if(fs.existsSync(file)){const prior=JSON.parse(fs.readFileSync(file,'utf8'));if(!prior.registry){const backup=path.join(dir,'state-before-v0.2.0.json');if(!fs.existsSync(backup))fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL)}}
let s=fs.existsSync(file)?M.recover(JSON.parse(fs.readFileSync(file,'utf8'))):M.fresh();
function save(){const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(s),{mode:0o600});fs.renameSync(tmp,file)}
save();
const trial=vps?I.store(path.join(dir,'implementation-trial')):null;
const games=vps?G.stores(path.join(dir,'game-drafts')):null,implQ=vps?CI.store(dir):null,sourceRepo=path.join(dir,'update-repo.git');
function autoCheck(game){const j=game?.get();if(j?.kind==='multi')return;if(j?.status!=='accepted'||j.file!=='assets/haptic/haptic.js'||j.verification?.hash===j.resultHash)return;let verification;try{verification=C.verify(j)}catch(e){verification={hash:j.resultHash,status:'failed',checks:[e.message]}}game.set({...j,verification})}
if(games)for(const k of Object.keys(s.streams))autoCheck(games.get(k));
const supervised=process.env.HORROR_SUPERVISED==='1'&&typeof process.send==='function';
const sessionFile=vps?path.join(dir,'vps-session.json'):supervised?path.join(dir,'supervisor','session.json'):null;
let session=sessionFile&&fs.existsSync(sessionFile)?JSON.parse(fs.readFileSync(sessionFile,'utf8')):{pair:crypto.randomBytes(8).toString('hex').toUpperCase(),secret:crypto.randomBytes(32).toString('hex'),deadline:Date.now()+15*60000,paired:false,attempts:0};
function saveSession(){if(sessionFile){fs.writeFileSync(sessionFile+'.tmp',JSON.stringify(session),{mode:0o600});fs.renameSync(sessionFile+'.tmp',sessionFile)}}
if(vps){if(!session.paired&&(Date.now()>session.deadline||session.attempts>=8)){session.pair=crypto.randomBytes(8).toString('hex').toUpperCase();session.deadline=Date.now()+15*60000;session.attempts=0}saveSession()}
const {pair,secret,deadline}=session;
let used=0,broken=false,updating=false,publishing=false;
const children=new Map(),maxWorkers=vps?2:1;
const attachments=Attachments.store(path.join(dir,'attachments')),memo=Memo.store(dir);
const full=()=>children.size>=maxWorkers;
const queue=new Map(),queueLimit=12;
const occupied=k=>children.has(k)||queue.has(k);
let draining=false,ending=false;
function enqueue(k,id,start,fail,need=1){if(occupied(k)||queue.size>=queueLimit)throw Error('待機枠が満員です');queue.set(k,{id,start,fail,need});setImmediate(drain)}
function drain(){if(draining||ending||broken||updating||publishing)return;draining=true;try{while(queue.size){const [k,q]=queue.entries().next().value;if(children.size+(q.need||1)>maxWorkers)break;queue.delete(k);try{q.start()}catch(e){try{q.fail(String(e.message).slice(0,120))}catch(_){broken=true;break}}}}finally{draining=false}}
function track(k,p){if(full()||occupied(k))throw Error('AI処理枠が満員です');children.set(k,p)}
function untrack(k,p){if(children.get(k)===p){children.delete(k);setImmediate(drain)}}
let updateInfo={phase:'idle',target:null,current:process.env.HORROR_RELEASE_COMMIT||null,message:supervised?'更新確認中':'更新管理なし'};
if(supervised)process.on('message',m=>{if(m?.type==='update-info'){updateInfo=m.info;updating=updateInfo.phase==='applying'}});
function notify(type,target){if(supervised&&process.connected)process.send({type,target})}

const assets={'/impl-list-ui.js':['impl-list-ui.js','text/javascript; charset=utf-8'],'/chat-format.js':['chat-format.js','text/javascript; charset=utf-8'],'/ai-choice-ui.js':['ai-choice-ui.js','text/javascript; charset=utf-8'],'/attachment-ui.js':['attachment-ui.js','text/javascript; charset=utf-8'],'/release-ui.js':['release-ui.js','text/javascript; charset=utf-8'],'/draft-preview-ui.js':['draft-preview-ui.js','text/javascript; charset=utf-8'],'/studio-manifest.json':['studio-manifest.json','application/manifest+json; charset=utf-8'],'/studio-pwa.js':['studio-pwa.js','text/javascript; charset=utf-8'],'/studio-layout.js':['studio-layout.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/ui.js':['ui.js','text/javascript; charset=utf-8'],'/ui.css':['ui.css','text/css; charset=utf-8'],'/update-panel.js':['update-panel.js','text/javascript; charset=utf-8'],'/registry-ui.js':['registry-ui.js','text/javascript; charset=utf-8'],'/implementation-ui.js':['implementation-ui.js','text/javascript; charset=utf-8'],'/game-draft-ui.js':['game-draft-ui.js','text/javascript; charset=utf-8']};
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
function equal(a,b){if(typeof a!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function auth(req){return (req.headers.cookie||'').split(';').some(v=>equal(v.trim(),'horror_session='+secret))}
function body(req,limit=12000){return new Promise((resolve,reject)=>{let b='';req.setEncoding('utf8');req.on('data',x=>{b+=x;if(b.length>limit){reject(Error('入力が長すぎます'));req.destroy()}});req.on('end',()=>{try{resolve(JSON.parse(b))}catch(_){reject(Error('入力を確認してください'))}});req.on('error',reject)})}
const stoppedTurns=new Set();
// One AI call. keep: the caller keeps the tab slot after exit (multi-step "both"/"debate"); replace: reuse a held slot.
function ask({key,provider,text,images=[],folder,keep=false,replace=false},cb){
 const c=Astra.wrap(AI.command(provider,images),s.astra);const payload=AI.payload(provider,text+c.stdinSuffix,images);let out='',tail='',overflow=false,timedOut=false,done=false;
 const p=spawn(c.cmd,c.args,{env:{...AI.cleanEnv(env),...c.env},cwd:folder,stdio:['pipe','pipe','pipe'],detached:true});if(replace)children.set(key,p);else track(key,p);
 const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}};
 const timer=setTimeout(()=>{timedOut=true;stop()},300000);
 function complete(ok){if(done)return;done=true;clearTimeout(timer);if(!keep)untrack(key,p);const good=ok&&!overflow&&!timedOut&&!!out.trim();cb({ok:good,reply:good?out.trim():AI.failureMessage(provider,out+'\n'+tail,timedOut)})}
 function append(x){out+=x;if(out.length>24000){overflow=true;stop()}}
 if(provider==='claude'&&images.length){
  // Ignore system events and partial answers. Only a successful final result is a reply.
  require('node:readline').createInterface({input:p.stdout}).on('line',line=>{
   try{
    const event=JSON.parse(line);
    if(event.type!=='result')return;
    if(event.is_error||event.subtype!=='success'){tail=AI.detail(event.result||event.errors?.join(' ')||event.subtype);return}
    if(typeof event.result==='string')append(event.result);
   }catch{tail='Claudeの画像応答の形式を確認できません'}
  });
 }else{p.stdout.setEncoding('utf8');p.stdout.on('data',append)}
 p.stderr.setEncoding('utf8');p.stderr.on('data',x=>{tail=(tail+x).slice(-4000)});
 p.on('error',()=>complete(false));p.on('close',code=>complete(code===0));
 p.stdin.on('error',()=>{});p.stdin.end(payload);
}
// Two AIs on the same tab: in parallel when two slots exist (VPS), otherwise one after the other. The tab slot stays held.
function both(k,texts,images,folder,cb,each=()=>{}){
 const res={},order=['chatgpt','claude'];
 if(maxWorkers>=2){let n=0;order.forEach((pv,i)=>ask({key:i?k+'|2':k,provider:pv,text:texts[pv],images,folder,keep:!i,replace:false},r=>{res[pv]=r;each(pv,r);if(++n===2)cb(res)}));return}
 ask({key:k,provider:order[0],text:texts.chatgpt,images,folder,keep:true},r=>{res.chatgpt=r;each('chatgpt',r);ask({key:k,provider:order[1],text:texts.claude,images,folder,keep:true,replace:true},r2=>{res.claude=r2;cb(res)})});
}
// v0.7.0: the app guide and the live state (read only) for the consulting AI.
const selfStatus=(k,t)=>selfState(k,t)+'\n'+Memo.RULE+(memo.text(k)?'\n'+memo.text(k):'');
function selfState(k,t){try{const j=games?.get(k).get();return Self.GUIDE+'\n'+Self.text({version:VERSION,commit:updateInfo.current,page:t.page,update:supervised?updateInfo:null,active:children.size,queued:queue.size,limit:maxWorkers,publishing,updating,broken,chatgpt:true,claude:claudeCache.v.ok,job:j&&j.auto?j:j&&['queued','running','review','failed'].includes(j.status)?j:null,waiting:implQ?implQ.list(k).length:0,diagnose:()=>require('./diagnostics.cjs').collect({version:VERSION,stateFile:file,dataDir:vps?dir:null,supervised,authentication:'not-checked',broken,active:children.size,queued:queue.size,limit:maxWorkers,publishing,updating,updatePhase:updateInfo.phase})},Self.ASK.test(t.user||''))}catch(_){return Self.GUIDE+'\n【制作AIの今の状態】取得できませんでした'}}
function run(k,t,source){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-chat-'));let input;try{input=attachments.input(k,t.attachments?.map(a=>a.id),folder)}catch(e){fs.rmSync(folder,{recursive:true,force:true});M.finish(s,k,t.id,'failed',Attachments.reason(e));save();return}
 const clean=()=>{try{fs.rmSync(folder,{recursive:true,force:true})}catch(_){}};
 const fin=(status,reply)=>{if(status==='done'){try{for(const x of Memo.picks(reply))memo.add(k,x,'note')}catch(_){}reply=Memo.strip(reply)}clean();stoppedTurns.delete(t.id);M.finish(s,k,t.id,status,reply);try{save()}catch(_){broken=true}};
 const keep=()=>{try{save()}catch(_){broken=true}};
 const release=()=>{const p=children.get(k);if(p)untrack(k,p)};
 const ai=t.ai||'chatgpt',images=input.images||[];
 try{
 if(t.kind==='image'){
  const c=ImageGen.command(images);let tail='',timedOut=false,done=false;
  const p=spawn(c.cmd,c.args,{env:AI.cleanEnv(env),cwd:folder,stdio:['pipe','pipe','pipe'],detached:true});track(k,p);
  const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}};
  const timer=setTimeout(()=>{timedOut=true;stop()},300000);
  function complete(ok){if(done)return;done=true;clearTimeout(timer);untrack(k,p);
   if(stoppedTurns.has(t.id))return fin('failed','画像生成を停止しました。');
   if(!ok||timedOut||AI.limited(tail))return fin('failed',AI.failureMessage('chatgpt',tail,timedOut));
   try{const buf=ImageGen.result(folder);t.image=attachments.put(k,{name:'image-'+t.id+'.png',data:buf.toString('base64')});fin('done','画像を生成し、保存済み資料に追加しました。ゲームには反映していません。')}catch(_){fin('failed','PNG画像を取得できませんでした。内蔵画像生成の対応状況または4MBの保存上限を確認してください。APIには切り替えていません。')}
  }
  for(const pipe of [p.stdout,p.stderr]){pipe.setEncoding('utf8');pipe.on('data',x=>{tail=(tail+x).slice(-4000)})}
  p.on('error',()=>complete(false));p.on('close',code=>complete(code===0));p.stdin.on('error',()=>{});p.stdin.end(ImageGen.prompt(t.user,input.context));return
 }

 if(ai==='chatgpt'||ai==='claude'){const once=()=>ask({key:k,provider:ai,text:M.prompt(s,k,t,source,selfStatus(k,t))+input.context,images,folder},r=>{
  // v0.7.1: the AI said it needs documents that were left out -> ask again once with everything.
  if(r.ok&&!t.full&&source&&require('./doc-select.cjs').NEED.test(r.reply)&&!stoppedTurns.has(t.id)){t.full=true;try{save()}catch(_){}try{return once()}catch(_){}}
  // v0.6.0: the reply sounds like a build request but has no 実装一覧 -> ask the same AI once for the list only.
  if(r.ok&&CI.WANT.test(t.user)&&!CI.hasList(r.reply)&&!stoppedTurns.has(t.id)){try{return ask({key:k,provider:ai,text:CI.fallbackPrompt(t.user,r.reply),folder},r2=>fin('done',r.reply+(r2.ok&&CI.hasList(r2.reply)?'\n\n'+CI.extract(r2.reply):'')))}catch(_){}}
  fin(r.ok?'done':'failed',r.reply)});once();return}
 const judge=(answers,mk,label)=>{
  if(stoppedTurns.has(t.id)){release();return fin('failed','停止しました。自動再送はしません。')}
  const ok=Object.values(answers).filter(a=>a.status==='done').length;
  if(!ok){release();return fin('failed','両方のAIで回答を確認できませんでした。\nChatGPT：'+answers.chatgpt.reply+'\nClaude：'+answers.claude.reply)}
  // v0.5.4: only one AI answered -> no comparison (it contradicted itself); show that answer as is.
  if(ok===1){release();const [pv,a]=Object.entries(answers).find(([,a])=>a.status==='done'),other=pv==='chatgpt'?'Claude':'ChatGPT';return fin('done','※'+other+'は回答できなかったため、比較はしていません。'+AI.LABEL[pv]+'の回答だけを表示します。\n\n'+a.reply)}
  const j=Cmp.summarizer(s.streams[k].turns.filter(x=>x!==t),answers);t.summarizer=j;keep();
  ask({key:k,provider:j,text:mk(j),folder,replace:true},r=>{fin('done',r.ok?r.reply:label+'できませんでした（'+r.reply+'）。下の個別の回答を見てください。')});
 };
 const store=(field,res)=>{t[field]={chatgpt:{status:res.chatgpt.ok?'done':'failed',reply:res.chatgpt.reply},claude:{status:res.claude.ok?'done':'failed',reply:res.claude.reply}};keep();return t[field]};
 if(ai==='both'){const text=M.prompt(s,k,t,source,selfStatus(k,t))+input.context;t.answers={chatgpt:{status:'running',reply:''},claude:{status:'running',reply:''}};keep();both(k,{chatgpt:text,claude:text},images,folder,res=>{const at={chatgpt:t.answers.chatgpt?.at,claude:t.answers.claude?.at};const a=store('answers',res);for(const x in at)if(at[x])a[x].at=at[x];release();if(stoppedTurns.has(t.id))return fin('failed','停止しました。自動再送はしません。');const ok=['chatgpt','claude'].filter(x=>a[x].status==='done');if(!ok.length)return fin('failed','両方のAIで回答を確認できませんでした。\nChatGPT：'+a.chatgpt.reply+'\nClaude：'+a.claude.reply);fin('done',ok.map(x=>'【'+AI.LABEL[x]+'】\n'+a[x].reply).join('\n\n'))},(pv,r)=>{t.answers[pv]={status:r.ok?'done':'failed',reply:r.reply,at:Date.now()};keep()});return} // v0.5.6: no comparison step; each answer is saved (and shown) as soon as it arrives; both answers are shown side by side (話し合わせる stays)
 if(ai==='debate'){const base=s.streams[k].turns.find(x=>x.id===t.base);if(!Cmp.canDebate(base)){release();return fin('failed','話し合いの元になる回答が見つかりません')}t.answers={chatgpt:{status:'running',reply:''},claude:{status:'running',reply:''}};keep();both(k,{chatgpt:Cmp.revisePrompt(base.user,'chatgpt',base.answers,t.how),claude:Cmp.revisePrompt(base.user,'claude',base.answers,t.how)},[],folder,res=>judge(store('answers',res),j=>Cmp.decidePrompt(base.user,t.answers,j,t.how),'結論をまとめることが'));return}
 fin('failed','AIの種類が不明です');
 }catch(e){release();fin('failed','開始できませんでした：'+String(e.message).slice(0,80))}
}
function runTrial(j,source){
 let out='',done=false,overflow=false;
 const cmd=Astra.wrap(AI.command('chatgpt',[],{read:true}),s.astra);
 const p=spawn(cmd.cmd,cmd.args,{env,cwd:work,stdio:['pipe','pipe','pipe'],detached:true});track(j.stream,p);
 let tail='';p.stderr.on('data',x=>{tail=(tail+x).slice(-4000)});
 function stop(){try{process.kill(-p.pid,'SIGKILL')}catch(_){}}
 const timer=setTimeout(()=>{overflow=true;stop()},180000);
 function finish(ok){if(done)return;done=true;clearTimeout(timer);untrack(j.stream,p);try{if(!ok||overflow)throw Error(AI.failureMessage('chatgpt',tail,false));trial.set(I.result(j,out))}catch(e){try{trial.set({...j,status:'failed',error:e.message})}catch(_){broken=true}}}
 p.stdout.setEncoding('utf8');p.stdout.on('data',x=>{out+=x;if(out.length>12000){overflow=true;stop()}});p.on('error',()=>finish(false));p.on('close',c=>finish(c===0));p.stdin.on('error',()=>{});p.stdin.end(I.prompt(j,source));
}
function runGame(j,source,game){
 let out='',done=false,overflow=false;
 const cmd=Astra.wrap(AI.command('chatgpt',[],{read:true}),s.astra);
 const p=spawn(cmd.cmd,cmd.args,{env,cwd:work,stdio:['pipe','pipe','pipe'],detached:true});track(j.stream,p);
 let tail='';p.stderr.on('data',x=>{tail=(tail+x).slice(-4000)});
 function stop(){try{process.kill(-p.pid,'SIGKILL')}catch(_){}}
 const timer=setTimeout(()=>{overflow=true;stop()},180000);
 function finish(ok){if(done)return;done=true;clearTimeout(timer);untrack(j.stream,p);try{if(!ok||overflow)throw Error(AI.failureMessage('chatgpt',tail,false));game.set(G.propose(j,out))}catch(e){try{game.set({...j,status:'failed',error:e instanceof SyntaxError?'変更案のJavaScript構文検査に失敗':String(e.message).slice(0,100)})}catch(_){broken=true}}}
 p.stdout.setEncoding('utf8');p.stdout.on('data',x=>{out+=x;if(out.length>40000){overflow=true;stop()}});p.on('error',()=>finish(false));p.on('close',c=>finish(c===0));p.stdin.on('error',()=>{});p.stdin.end(G.prompt(j,source));
}

function runMulti(j,source,game){
 const sourceRepo=Projects.repo(dir,Projects.target(s,j.stream));
 let folder=null,p=null,timer=null,out='',done=false,overflow=false,multiSuffix='',multiTail='';
 function finish(ok,error){if(done)return;done=true;clearTimeout(timer);untrack(j.stream+'|impl',p);if(j.auto)setImmediate(()=>implDone(j.stream));try{if(!ok||overflow)throw Error(stoppedTurns.has(j.id)?'停止しました':error||AI.failureMessage(j.ai||'chatgpt',multiTail,false));const paths=Multi.catalog(sourceRepo,j.revision),changes=Multi.overlay(draftDir(),j.stream);game.set(Multi.propose(j,out,f=>Multi.working(sourceRepo,j.revision,paths,changes,f)))}catch(e){try{game.set({...j,status:'failed',error:String(e.message).slice(0,120)})}catch(_){broken=true}}finally{if(folder)try{fs.rmSync(folder,{recursive:true,force:true})}catch(_){}}}
 try{
  const paths=Multi.catalog(sourceRepo,j.revision),changes=Multi.overlay(draftDir(),j.stream),all=[...new Set([...paths,...changes.map(c=>c.path)])];
  for(const c of changes)Multi.working(sourceRepo,j.revision,paths,changes,c.path);
  folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-edit-'));
  // Materialize only regular permitted text files from the immutable revision. No checkout hooks or symlinks.
  let total=0;const skipped=[];for(const f of all){let c;try{c=Multi.working(sourceRepo,j.revision,paths,changes,f)}catch(e){if(String(e.message).startsWith('18万文字制限')){skipped.push(f);continue}throw e}total+=Buffer.byteLength(c);if(total>32*1024*1024)throw Error('ソース容量上限');const dest=path.join(folder,f);fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});fs.writeFileSync(dest,c,{mode:0o600})}
  let input;try{input=attachments.input(j.stream,j.attachments?.map(a=>a.id),folder)}catch(e){throw Error(Attachments.reason(e))}j={...j,excluded:skipped};game.set(j);
  const cmd=Astra.wrap(AI.command(j.ai==='claude'?'claude':'chatgpt',input.images||[],{read:true}),s.astra);multiSuffix=cmd.stdinSuffix;
  p=spawn(cmd.cmd,cmd.args,{env:{...AI.cleanEnv(env),...cmd.env},cwd:folder,stdio:['pipe','pipe','pipe'],detached:true});track(j.stream+'|impl',p);p.stderr.on('data',x=>{multiTail=(multiTail+x).slice(-4000)});
  const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}};
  timer=setTimeout(()=>{overflow=true;stop()},600000);
  p.stdout.setEncoding('utf8');p.stdout.on('data',x=>{out+=x;if(out.length>300000){overflow=true;stop()}});
  p.on('error',()=>finish(false));p.on('close',c=>finish(c===0));p.stdin.on('error',()=>{});p.stdin.end(Multi.prompt(j,{...require('./doc-select.cjs').pick(source,{user:j.request,tabName:R.locate(s.registry,j.stream).t.name,previewPath:R.preview(R.locate(s.registry,j.stream).p,R.locate(s.registry,j.stream).t).path}),excluded:skipped,limit:'1ファイル18万文字。excludedは既存の編集対象外、新規作成も禁止'},all.filter(f=>!skipped.includes(f)))+'\n現在の制作タブ：'+R.locate(s.registry,j.stream).t.name+'。希望の向き：'+(R.locate(s.registry,j.stream).t.preferredOrientation??R.preview(R.locate(s.registry,j.stream).p,R.locate(s.registry,j.stream).t).mode)+'。新しい試遊画面を作る依頼では、操作可能な調整パネルを含む入口HTMLを1つにまとめ、既存画面への無関係な変更を避ける。'+input.context+multiSuffix);
 }catch(e){finish(false,/^(添付|資料|PDF|動画)/.test(e.message)?e.message:'ソースの準備に失敗しました')}
}

// v0.8.0: the implementing AI edits a private copy directly, the studio checks it (syntax + screen with a screenshot)
// and gives problems back to the same AI, up to Agent.ROUNDS times. Falls back to the JSON way (runMulti) once
// when the first round cannot start at all (for example the command sandbox is not available on this server).
function runAgent(j,source,game){
 const sourceRepo=Projects.repo(dir,Projects.target(s,j.stream)),key=j.stream+'|impl',provider=j.ai==='claude'?'claude':'chatgpt';
 const loc=R.locate(s.registry,j.stream),pv=R.preview(loc.p,loc.t),mode=loc.t.preferredOrientation??pv.mode;
 let folder=null,held=null;const skipped=[];
 const clean=()=>{if(folder)try{fs.rmSync(folder,{recursive:true,force:true})}catch(_){}};
 const release=()=>{if(held){untrack(key,held);held=null}};
 const save=x=>{try{game.set(x)}catch(_){broken=true}if(j.auto)setImmediate(()=>implDone(j.stream))};
 try{
  const paths=Multi.catalog(sourceRepo,j.revision),changes=Multi.overlay(draftDir(),j.stream),all=[...new Set([...paths,...changes.map(c=>c.path)])];
  folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-agent-'));
  let total=0;for(const f of all){let c;try{c=Multi.working(sourceRepo,j.revision,paths,changes,f)}catch(e){if(String(e.message).startsWith('18万文字制限')){skipped.push(f);continue}throw e}total+=Buffer.byteLength(c);if(total>32*1024*1024)throw Error('ソース容量上限');const dest=path.join(folder,f);fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});fs.writeFileSync(dest,c,{mode:0o600})}
  let input;try{input=attachments.input(j.stream,j.attachments?.map(a=>a.id),folder)}catch(e){throw Error(Attachments.reason(e))}j={...j,excluded:skipped,mode:'agent'};game.set(j);
  const before=Agent.snapshot(folder),imgs=input.images||[];
  const docs=require('./doc-select.cjs').pick(source,{user:j.request,tabName:loc.t.name,previewPath:pv.path});
  const base='ゲームの変更を実装してください。制作AIアプリ自身は変更しない。\n依頼：'+j.request+'\n現在の制作タブ：'+loc.t.name+'。試遊画面：'+(pv.path||'まだ無い')+'。希望の向き：'+mode+'。新しい試遊画面を作る依頼では、操作可能な調整パネルを含む入口HTMLを1つにまとめ、既存画面への無関係な変更を避ける。調整項目を依頼された場合は画面自身の操作可能な入力と処理を実装し、初期値・範囲・元に戻す操作を設ける。版・更新日時・関連資料を更新する。'+(skipped.length?'\n大きすぎて作業フォルダに入れていないファイル（変更・新規作成しない）：'+JSON.stringify(skipped):'')+(memo.text(j.stream)?'\n'+memo.text(j.stream):'')+'\n正式資料（参考）：'+JSON.stringify(docs)+input.context+(provider==='claude'&&imgs.length?'\n添付画像（このフォルダ内。Readで確認してよい）：'+JSON.stringify(imgs.map(x=>path.relative(folder,x))):'');
  Agent.loop({folder,before,provider,astra:s.astra,text:Agent.firstPrompt(base,provider),images:provider==='chatgpt'?imgs:[],page:pv.path,mode,request:j.request,env:AI.cleanEnv(env),allowed:Multi.allowed,skipped,deadline:Date.now()+25*60000,stopped:()=>stoppedTurns.has(j.id),limited:AI.limited,label:AI.LABEL[provider],
   onChild:(p,first)=>{if(first){track(key,p);held=p}else{children.set(key,p);held=p}}}).then(r=>{
   release();
   const agent={rounds:r.rounds,report:r.check?Agent.report({...r.check,rounds:r.rounds,left:r.left}):[],summary:r.summary.slice(-1500),ignored:r.ignored||[],removed:r.removed||[]};
   if(r.status==='fallback'){clean();implLog(j.stream,'作業フォルダで直接作る方法を始められなかったため、従来の方法（変更案を文章で受け取る）で続けます'+(r.tail?.trim()?'（'+r.tail.trim().split('\n').pop().slice(0,120)+'）':''));return runMulti(j,source,game)}
   if(r.status!=='done'){clean();return save({...j,status:'failed',error:r.error==='limit'?AI.failureMessage(provider,r.tail,false):r.error==='timeout'?AI.failureMessage(provider,'',true):r.error,agent})}
   try{const p2=Multi.catalog(sourceRepo,j.revision),c2=Multi.overlay(draftDir(),j.stream);
    const next=Multi.propose(j,{files:r.files},f=>Multi.working(sourceRepo,j.revision,p2,c2,f),{max:Agent.MAX_FILES,size:6000000});clean();save({...next,tests:agent.report,agent})}
   catch(e){clean();save({...j,status:'failed',error:String(e.message).slice(0,300),agent})}
  });
 }catch(e){release();clean();save({...j,status:'failed',error:'ソースの準備に失敗しました（'+String(e.message).slice(0,100)+'）'})}
}
function implLog(k,text){implNote(k,text,{phase:'info'})}

// v0.6.0 chat implement: save an AI change without the old review screen, report in the chat, then start the next waiting one.
function acceptMulti(game,j,b){const target=Projects.target(s,j.stream),sourceRepo=Projects.repo(dir,target),source=Projects.latest(dir,s,j.stream);const paths=Multi.catalog(sourceRepo,source.revision);const changes=Multi.overlay(draftDir(),j.stream);const next=Multi.confirm(j,b,p=>Multi.working(sourceRepo,source.revision,paths,changes,p));Multi.save(path.join(dir,'game-drafts'),next);game.set(next);const located=R.locate(s.registry,j.stream),existing=R.preview(located.p,located.t).path||located.t.savedPreviewPath||s.draftPages?.[j.stream],pages=next.changes.filter(c=>c.path.endsWith('.html'));const selected=existing?pages.find(c=>c.path===existing)?.path:pages.length===1?pages[0].path:null;if(selected){s.draftPages??={};s.draftPages[j.stream]=selected;save()}}
function implNote(k,reply,extra={}){const list=s.streams[k]?.turns;if(!list)return;list.push({id:crypto.randomUUID(),kind:'impl',ai:'impl',user:'',status:'done',reply,at:new Date().toISOString(),...extra});s.streams[k].unread=true;try{save()}catch(_){broken=true}}
const bullet=a=>(a||[]).map(x=>'- '+x).join('\n');
// v0.8.0: what the studio checked and what the AI said, shown under the implementation result.
const agentText=x=>{const a=x?.agent;if(!a)return '';return (a.report?.length?'\n\n検査：\n'+a.report.join('\n'):'')+(a.ignored?.length?'\n\n対象外で保存しなかったファイル：'+a.ignored.slice(0,8).join('、'):'')+(a.removed?.length?'\n\n消されていたが元のまま残したファイル：'+a.removed.slice(0,8).join('、'):'')+(a.summary?.trim()?'\n\nAIのまとめ：\n'+a.summary.trim().slice(-800):'')};
function startNext(k){
 if(!games||!implQ||broken||updating||publishing||!Object.hasOwn(s.streams,k)||!implQ.list(k).length)return;
 const game=games.get(k);let j=game.get();
 if(j&&['queued','running'].includes(j.status))return;
 if(j&&['planned','review'].includes(j.status))j=game.set({...j,status:'cancelled',error:'チャットからの実装を優先して取り消しました'});
 if(j){if(j.publishTrial?.status==='running')return;try{game.archive()}catch(_){return}}
 const next=implQ.shift(k);if(!next)return;
 const who=next.ai==='claude'?'Claude':'ChatGPT';let planned=null;
 try{
  if(!Multi.applies(s,k))throw Error('このタブは実装に対応していません');
  planned=game.set({...Multi.plan(s,{stream:k,message:next.request},Projects.latest(dir,s,k)),ai:next.ai,auto:true,items:next.items,chatTurn:next.turn,attachments:attachments.resolve(k,next.images),status:'queued'});
  implNote(k,'実装を始めました（担当：'+who+'）\n'+bullet(next.items),{job:planned.id,phase:'start'});
  enqueue(k+'|impl',planned.id,()=>{if(!ready(next.ai))throw Error(readyError(next.ai));const source=Projects.latest(dir,s,k);if(source.revision!==planned.revision)throw Error('基準版が変わりました。もう一度「実装」を押してください');runAgent(game.set({...planned,status:'running'}),source,game)},error=>{game.set({...planned,status:'failed',error});implDone(k)});
 }catch(e){if(planned&&game.get()?.id===planned.id)game.set({...planned,status:'failed',error:String(e.message).slice(0,120),reported:true});implNote(k,'実装を始められませんでした：'+String(e.message).slice(0,120)+'\n'+bullet(next.items),{phase:'failed'});setImmediate(()=>startNext(k))}
}
function implDone(k){
 const game=games?.get(k),j=game?.get();if(!j||!j.auto||j.reported)return;
 if(j.status==='review'){try{acceptMulti(game,j,{id:j.id,hash:j.resultHash})}catch(e){game.set({...j,status:'failed',error:'保存前の確認で止めました：'+String(e.message).slice(0,80)})}}
 const x=game.get();stoppedTurns.delete(x.id);
 if(x.status==='accepted')implNote(k,'実装が終わりました（非公開に保存・まだ公開していません）\n'+bullet(x.items)+'\n\n変更したファイル：\n'+bullet((x.changes||[]).map(c=>c.path+(c.before===null?'（新規）':'（修正）')))+agentText(x),{job:x.id,phase:'done',preview:true});
 else implNote(k,(x.error==='停止しました'||x.status==='cancelled'?'実装を止めました':'実装できませんでした：'+(x.error||x.status))+'\n'+bullet(x.items)+agentText(x),{job:x.id,phase:'failed'});
 try{const files=(x.changes||[]).map(c=>c.path).slice(0,6).join('、');if(x.status==='accepted')memo.add(k,(x.items||[]).join('／')+' → 非公開に保存（'+files+'）','impl');else if(x.status!=='cancelled'&&x.error!=='停止しました')memo.add(k,(x.items||[]).join('／')+' → 失敗：'+String(x.error||x.status).slice(0,120),'fail')}catch(_){}
 game.set({...game.get(),reported:true});
 setImmediate(()=>startNext(k));
}
// After a restart: report an implementation the restart cut off, then carry on with the waiting ones.
if(games)setTimeout(()=>{for(const k of Object.keys(s.streams)){const g=games.get(k),j=g.get();if(j?.auto&&!j.reported&&j.status==='interrupted'){implNote(k,'サーバーの再起動で実装が中断されました。必要ならもう一度「実装」を押してください\n'+bullet(j.items),{job:j.id,phase:'failed'});g.set({...j,reported:true})}}},1000);
if(implQ)setInterval(()=>{for(const k of implQ.streams())startNext(k)},10000).unref();

const srv=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; manifest-src 'self'; img-src 'self'; frame-src 'self' https://rintokukdx.github.io; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 try{
 const u=new URL(req.url,'http://localhost'),route=u.pathname;
 if(req.method==='GET'&&route==='/studio-icon.svg'){res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8'});return res.end("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 512 512\"><rect width=\"512\" height=\"512\" rx=\"96\" fill=\"#171717\"/><g fill=\"none\" stroke=\"#d6bd88\" stroke-width=\"24\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"112\" y=\"124\" width=\"288\" height=\"218\" rx=\"24\"/><path d=\"M164 398h184M256 342v56M198 194l-42 39 42 39m116-78 42 39-42 39m-42-94-32 110\"/></g></svg>")}
 if(req.method==='GET'&&Object.hasOwn(assets,route)){const [name,type]=assets[route];res.writeHead(200,{'Content-Type':type});return res.end(fs.readFileSync(path.join(__dirname,name)))}
 if(req.method==='POST'&&(!(route==='/api/attachment-video'?validUpload(req.headers):validPost(req.headers))||(vps&&req.headers.origin!==origin)))return send(res,403,{error:'接続元の確認に失敗しました。最新版を再読み込みしてください'});
 if(route==='/api/pair'&&req.method==='POST'){if(session.paired||Date.now()>deadline||session.attempts>=8)return send(res,403,{error:'認証済みか期限切れです。必要ならサーバーを再起動してください'});session.attempts++;saveSession();const b=await body(req);if(session.paired||!equal(String(b.code||'').replace(/\s/g,'').toUpperCase(),pair))return send(res,403,{error:'接続コードが違います'});session.paired=true;saveSession();res.setHeader('Set-Cookie','horror_session='+secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000');return send(res,200,{ok:true})}
 if(!auth(req))return send(res,401,{error:'接続コードが必要です'});
 if(req.method==='POST'&&route==='/api/astra'){
  const b=await body(req);
  if(!vps||broken||updating||typeof b.enabled!=='boolean')return send(res,400,{error:'モデル設定を保存できません'});
  if(children.size||queue.size||Object.keys(s.streams).some(k=>implQ?.list(k).length))return send(res,409,{error:'処理が終わってから変更してください'});
  const prev=s.astra;s.astra=b.enabled;
  try{save()}catch{s.astra=prev;return send(res,503,{error:'モデル設定を保存できません'})}
  return send(res,200,{ok:true})
 }
 if(req.method==='GET'&&route==='/api/generated-image'){const k=u.searchParams.get('stream'),id=u.searchParams.get('id');if(!Object.hasOwn(s.streams,k))return send(res,404,{error:'対象外'});const t=s.streams[k].turns.find(t=>t.kind==='image'&&t.status==='done'&&t.image?.id===id);if(!t)return send(res,404,{error:'画像なし'});try{const m=attachments.get(k,id);const buf=fs.readFileSync(path.join(dir,'attachments',m.id+'.bin'));if(m.kind!=='png'||buf.length!==m.size)return send(res,404,{error:'画像なし'});res.writeHead(200,{'Content-Type':'image/png'});return res.end(buf)}catch(_){return send(res,404,{error:'画像なし'})}}

 if(req.method==='GET'&&/^\/draft-view\/[a-f0-9]{48}$/.test(route)){const html=tickets.get(route.slice(12));if(html===null)return send(res,404,{error:'試遊期限切れ'});res.removeHeader('X-Frame-Options');res.setHeader('Content-Security-Policy',Preview.policy);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
 if(route==='/api/attachment-file'&&req.method==='GET'){const k=u.searchParams.get('stream'),id=u.searchParams.get('id');if(!vps||!Object.hasOwn(s.streams,k||''))return send(res,404,{error:'対象外'});try{const x=attachments.image(k,id,u.searchParams.get('frame'));res.setHeader('Cache-Control','private, max-age=86400');res.writeHead(200,{'Content-Type':x.kind==='png'?'image/png':'image/jpeg'});return res.end(x.buf)}catch(_){return send(res,404,{error:'画像が見つかりません'})}}
 if(route==='/api/attachment-manage'&&req.method==='POST'){const b=await body(req);if(!vps||broken||updating||!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'対象外'});try{const usedIds=new Set(s.streams[b.stream].turns.flatMap(t=>[...(t.attachments||[]).map(a=>a.id),...(t.image?[t.image.id]:[])]));const gd=games?.get(b.stream);for(const a of gd?.get()?.attachments||[])usedIds.add(a.id);for(const id of gd?.usedAttachments(b.stream)||[])usedIds.add(id);if(b.op==='list')return send(res,200,{items:attachments.list(b.stream).map(a=>({...a,used:usedIds.has(a.id)}))});if(b.op==='delete'){if(occupied(b.stream)||usedIds.has(b.id))return send(res,409,{error:'使用済み資料は削除できません'});attachments.remove(b.stream,b.id);return send(res,200,{ok:true})}return send(res,400,{error:'対象外'})}catch(e){return send(res,400,{error:'資料管理に失敗しました'})}}
 if(route==='/api/attachment-video'&&req.method==='POST'){const k=u.searchParams.get('stream'),name=u.searchParams.get('name')||'';if(!vps||broken||updating||!Object.hasOwn(s.streams,k||''))return send(res,400,{error:'添付対象外'});
  // v0.9.0: the video is written straight to a private file (max 100MB), then a few frames are taken from it.
  const tmp=path.join(attachments.dir,'upload-'+crypto.randomUUID()+'.tmp');let size=0,failed=false;const out=fs.createWriteStream(tmp,{flags:'wx',mode:0o600});
  try{await new Promise((resolve,reject)=>{req.on('data',x=>{size+=x.length;if(size>100*1024*1024&&!failed){failed=true;reject(Error('動画は100MBまでです'));req.destroy()}});req.on('error',reject);out.on('error',reject);out.on('finish',resolve);req.pipe(out)});return send(res,200,await attachments.putVideo(k,name,tmp))}
  catch(e){out.destroy();try{fs.rmSync(tmp,{force:true})}catch(_){}return send(res,400,{error:String(e.message).slice(0,100)})}}
 if(route==='/api/attachment'&&req.method==='POST'){const b=await body(req,5700000);if(!vps||broken||updating||!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'添付対象外'});try{return send(res,200,attachments.put(b.stream,b))}catch(e){return send(res,400,{error:String(e.message).slice(0,100)})}}
 if(route==='/api/diagnostics'&&req.method==='POST'){const b=await body(req);const authentication=children.size||queue.size||publishing||updating?'not-checked':loggedIn()?'verified':'failed';const claude=children.size||queue.size||publishing||updating?null:claudeLogin(true);return send(res,200,{...require('./diagnostics.cjs').collect({version:VERSION,stateFile:file,dataDir:vps?dir:null,supervised,authentication,broken,active:children.size,queued:queue.size,limit:maxWorkers,publishing,updating,updatePhase:updateInfo.phase}),claude:claude?{installed:claude.installed,ok:claude.ok,method:claude.method}:'not-checked'})}
 if(route==='/api/state'&&req.method==='GET')return send(res,200,{version:VERSION,astra:vps?!!s.astra:undefined,streams:s.streams,registry:s.registry,labels:R.labels(s.registry),remaining:vps?null:M.MAX-used,projectSources:vps,implementation:trial?{job:trial.get()}:null,workers:{active:[...children.keys()],queued:[...queue.keys()],limit:maxWorkers,queueLimit},gameDraft:games?{jobs:Object.fromEntries(Object.keys(s.streams).map(k=>[k,games.get(k).get()])),publishing,draftPages:s.draftPages||{},history:Object.fromEntries(Object.keys(s.streams).filter(k=>Multi.applies(s,k)).map(k=>[k,games.get(k).history(k)])),files:Object.fromEntries(Object.keys(s.streams).map(k=>[k,(Multi.applies(s,k)?['auto',...G.files(s,k)]:[])]))}:null,broken,update:supervised?updateInfo:null,providers:{chatgpt:true,claude:children.size||queue.size?claudeCache.v.ok:claudeLogin().ok}});
 if(route==='/api/update/check'&&req.method==='POST'){if(!supervised)return send(res,409,{error:'更新管理が起動していません'});notify('check');return send(res,202,{ok:true})}
 if(route==='/api/update/apply'&&req.method==='POST'){const b=await body(req);if(!supervised||updating||broken||children.size||queue.size||publishing||Object.values(s.streams).some(v=>v.turns.some(t=>t.status==='running'))||updateInfo.phase!=='available'||!updateInfo.target||b.target!==updateInfo.target)return send(res,409,{error:'回答中または更新状況が変わりました'});save();updating=true;updateInfo={...updateInfo,phase:'applying',message:'更新準備中'};notify('apply',b.target);return send(res,202,{ok:true})}


 if(route==='/api/multi-release'&&req.method==='POST'){
  const b=await body(req);if(!games||!Multi.applies(s,b.stream)||broken||updating||children.size||queue.size||publishing)return send(res,409,{error:'処理中または対象外'});
  const target=Projects.target(s,b.stream),sourceRepo=Projects.repo(dir,target);const releases=Release.store(path.join(dir,target.id==='horror'?'multi-releases':'bakusoku-releases'));
  try{
   if(b.op==='list')return send(res,200,{items:releases.list(b.stream).map(Release.summary)});
   if(b.op==='prepare'){const source=Projects.latest(dir,s,b.stream),paths=Multi.catalog(sourceRepo,source.revision),changes=Multi.overlay(draftDir(),b.stream);for(const c of changes)Multi.working(sourceRepo,source.revision,paths,changes,c.path);return send(res,200,Release.summary(releases.set(Release.prepare(b.stream,source.revision,changes,target.name,Multi.activeSnapshots(draftDir(),b.stream).map(j=>j.id)))))}
   const j=releases.get(b.id);if(j.stream!==b.stream||j.digest!==b.digest||(j.repository||'RINTOKUKDX/horror-game')!==target.name)return send(res,409,{error:'承認対象不一致'});
   if(b.op==='restore-prepare'){const source=Projects.latest(dir,s,b.stream),paths=Multi.catalog(sourceRepo,source.revision);if(Multi.overlay(draftDir(),b.stream).length)throw Error('未公開変更を先に整理してください');return send(res,200,Release.summary(releases.set(Release.recovery(j,source.revision,p=>Multi.read(sourceRepo,source.revision,p,paths)))))}
   const finalize=result=>{if(result.status!=='registered'||result.finalized)return result;if(!Array.isArray(result.snapshotIds))return result;const pinned=s.draftPages?.[b.stream],located=R.locate(s.registry,b.stream);if(pinned&&located&&!R.preview(located.p,located.t).path&&!located.t.savedPreviewPath&&Multi.overlay(draftDir(),b.stream).some(c=>c.path===pinned&&c.before===null)){s.registry=R.change(s.registry,{op:'bind-preview',project:located.p.id,tab:b.stream,path:pinned},'unused');save()}Multi.retire(draftDir(),b.stream,result.snapshotIds);return releases.set({...result,finalized:true})};
   if(b.op==='finalize'){return send(res,200,Release.summary(finalize(j)))}
   const api=P.client(b.token,target.name);delete b.token;publishing=true;
   try{
    if(b.op==='publish'){if(j.status==='registered')return send(res,200,Release.summary(finalize(j)));if(!j.restores){const current=Multi.activeSnapshots(draftDir(),b.stream).map(x=>x.id);if(JSON.stringify(current)!==JSON.stringify(j.snapshotIds))throw Error('公開準備後に変更が追加されています。再準備してください')}else if(Multi.overlay(draftDir(),b.stream).length)throw Error('未公開変更があります');const result=await Release.publish(j,api,x=>releases.set(x));return send(res,200,Release.summary(finalize(result)))}
    if(b.op==='pages'){const result=releases.set({...j,pages:await Release.pages(j,api)});return send(res,200,Release.summary(result))}
    return send(res,400,{error:'対象外'});
   }finally{publishing=false}
  }catch(e){return send(res,400,{error:'公開準備・確認に失敗しました。変更競合と認証を確認してください'})}
 }

 if(route==='/api/draft-preview'&&req.method==='POST'){
  const b=await body(req);if(!games||!Multi.applies(s,b.stream)||broken||updating||publishing)return send(res,409,{error:'処理中または対象外'});
  try{const target=Projects.target(s,b.stream),sourceRepo=Projects.repo(dir,target);const source=Projects.latest(dir,s,b.stream),paths=Multi.catalog(sourceRepo,source.revision),changes=Multi.overlay(draftDir(),b.stream);
   if(!changes.length){if(b.op==='inline')return send(res,200,{url:null});return send(res,400,{error:'非公開保存済みの変更がありません'})}
   for(const c of changes)Multi.working(sourceRepo,source.revision,paths,changes,c.path);
   const pages=[...new Set([...paths,...changes.map(c=>c.path)])].filter(p=>p.endsWith('.html'));
   if(b.op==='inline'){const located=R.locate(s.registry,b.stream),selected=s.draftPages?.[b.stream];if(!located||located.t.archivedAt||!selected||!pages.includes(selected)||R.preview(located.p,located.t).path||located.t.savedPreviewPath)return send(res,200,{url:null});return send(res,200,{url:tickets.issue(Multi.previewPage(sourceRepo,source.revision,paths,changes,selected,target.root)),revision:source.revision})}
   if(!b.path)return send(res,200,{pages,changed:changes.filter(c=>c.path.endsWith('.html')).map(c=>c.path),selected:s.draftPages?.[b.stream]||null});
   if(b.op==='pin'){if(!pages.includes(b.path))return send(res,400,{error:'画面が見つかりません'});s.draftPages??={};s.draftPages[b.stream]=b.path;save();return send(res,200,{ok:true})}
   return send(res,200,{url:tickets.issue(Multi.previewPage(sourceRepo,source.revision,paths,changes,b.path,target.root)),revision:source.revision});
  }catch(e){return send(res,400,{error:'未公開試遊の準備に失敗しました。正式版との競合・対象ファイルを確認してください'})}
 }

 if(route==='/api/game-draft'&&req.method==='POST'){
 const b=await body(req);if(!games||!Multi.applies(s,b.stream)||broken||updating||occupied(b.stream+'|impl')||publishing)return send(res,409,{error:'対象外または処理中です'});
 const target=Projects.target(s,b.stream),sourceRepo=Projects.repo(dir,target),game=games.get(b.stream);const j=game.get();const read=(rev,f)=>G.read(sourceRepo,rev,f);const latest=()=>Projects.latest(dir,s,b.stream);
 try{
 if(b.op==='plan'){if(target.id!=='horror'&&b.file!=='auto')return send(res,400,{error:'対象外'});if(j)return send(res,409,{error:'現在の作業を履歴に保存してから開始してください'});const refs=attachments.resolve(b.stream,b.attachments);if(refs.length&&b.file!=='auto')return send(res,400,{error:'添付付き編集はAI自動対象を選択してください'});game.set({... (b.file==='auto'?{...Multi.plan(s,b,latest()),ai:b.ai==='claude'?'claude':'chatgpt'}:G.plan(s,b,latest(),read)),attachments:refs});return send(res,200,{ok:true})}
 if(!j||j.id!==b.id||j.stream!==b.stream)return send(res,409,{error:'作業が変わりました'});
 if(b.op==='archive'){game.archive();return send(res,200,{ok:true})}
 if(j.kind==='multi'&&['publish-trial','handoff','check'].includes(b.op))return send(res,400,{error:'複数ファイルの正式公開は未接続です'});
 if(b.op==='publish-trial'&&j.status==='accepted'){
 if(b.hash!==j.resultHash||j.publishTrial?.status==='passed')return send(res,409,{error:'確認対象が変わりました'});
 if(children.size||queue.size)return send(res,409,{error:'AI処理中は公開できません'});P.validate(j);const api=P.client(b.token);delete b.token;publishing=true;
 try{await P.run(j,api,publishTrial=>game.set({...j,publishTrial}));return send(res,200,{ok:true})}finally{publishing=false}
 }
 if(b.op==='handoff'&&j.status==='accepted'){if(b.hash!==j.resultHash)return send(res,409,{error:'確認対象が変わりました'});const source=latest();const handoff=H.save(path.join(dir,'release-handoffs'),j,read(source.revision,j.file),source.revision);game.set({...j,handoff});return send(res,200,{ok:true})}
 if(b.op==='check'&&j.status==='accepted'){try{const result=C.verify(j);game.set({...j,verification:result});return send(res,200,{ok:true})}catch(e){game.set({...j,verification:{hash:j.resultHash,status:'failed',checks:[e.message]}});return send(res,200,{ok:false})}}
 if(b.op==='cancel'&&['planned','review'].includes(j.status)){game.set({...j,status:'cancelled'});return send(res,200,{ok:true})}
 if(b.op==='run'&&j.status==='planned'){if(queue.size>=queueLimit)return send(res,429,{error:'待機枠が満員です'});game.set({...j,status:'queued'});enqueue(j.kind==='multi'?j.stream+'|impl':j.stream,j.id,()=>{const pv=j.kind==='multi'&&j.ai==='claude'?'claude':'chatgpt';if(!ready(pv))throw Error(readyError(pv));const source=latest();if(source.revision!==j.revision)throw Error('基準版が変わりました。再計画してください');const active=game.set({...j,status:'running'});if(j.kind==='multi')runMulti(active,source,game);else runGame(active,source,game)},error=>game.set({...j,status:'failed',error}));return send(res,202,{ok:true})}
 if(b.op==='accept'&&j.status==='review'){const source=latest();if(j.kind==='multi'){acceptMulti(game,j,b)}else{game.apply(b,read(source.revision,j.file));autoCheck(game)}return send(res,200,{ok:true})}
 return send(res,400,{error:'対象外の操作です'});
 }catch(e){const safe=['対象・指示を確認してください','対象外のファイルです','対象ファイルが更新されています。新しい変更案が必要です','承認対象不一致','変更内容不一致','保存内容不一致'];return send(res,400,{error:safe.includes(e.message)?e.message:'ゲームソースの取得・保存に失敗しました'})}
 }
 if(route==='/api/implementation'&&req.method==='POST'){
 const b=await body(req);if(!trial||!I.allowed(s,b.stream)||broken||updating||children.size||queue.size||publishing)return send(res,409,{error:'対象外または処理中です'});
 const j=trial.get();
 try{
 if(b.op==='plan'){if(j&&['planned','running','review'].includes(j.status))return send(res,409,{error:'先に現在の作業を完了してください'});if(typeof b.message!=='string'||!b.message.trim())return send(res,400,{error:'実装試験の入力欄に変更指示を入力してください'});const source=L.context(s,b.stream,()=>L.readLatest(path.join(dir,'update-repo.git')));trial.set(I.plan(s,b,source.revision));return send(res,200,{ok:true})}
 if(!j||j.id!==b.id||j.stream!==b.stream)return send(res,409,{error:'作業が変わりました'});
 if(b.op==='cancel'&&['planned','review'].includes(j.status)){trial.set({...j,status:'cancelled'});return send(res,200,{ok:true})}
 if(b.op==='accept'){trial.apply(b);return send(res,200,{ok:true})}
 if(b.op==='run'&&j.status==='planned'){if(!loggedIn())return send(res,403,{error:'ChatGPT認証を確認できません'});const source=L.context(s,b.stream,()=>L.readLatest(path.join(dir,'update-repo.git')));if(source.revision!==j.revision)return send(res,409,{error:'基準版が変わりました。取消して新規作業を作成してください'});const active=trial.set({...j,status:'running'});runTrial(active,source);return send(res,202,{ok:true})}
 return send(res,400,{error:'対象外の操作です'});
 }catch(e){const known=I.safeError(e);console.error('IMPLEMENTATION FAILURE '+(typeof b.op==='string'&&['plan','run','accept','cancel'].includes(b.op)?b.op:'unknown')+' '+(typeof e.code==='string'&&/^[A-Z0-9_]+$/.test(e.code)?e.code:'validation'));return send(res,400,{error:known});}
 }
 if(route==='/api/registry'&&req.method==='POST'){
 const b=await body(req);if(broken||updating||children.size||queue.size||publishing)return send(res,409,{error:'処理中または保存停止・更新中です'});
 if(b.op==='archive'&&(implQ?.list(b.tab)?.length||['running','queued'].includes(games?.get(b.tab)?.get()?.status)))return send(res,409,{error:'制作処理が終わってからアーカイブしてください'});
 try{const next=structuredClone(s);next.registry=R.change(s.registry,b,'item-'+crypto.randomUUID());R.init(next);const prior=s;s=next;try{save()}catch(e){s=prior;broken=true;throw e}return send(res,200,{ok:true})}catch(e){return send(res,400,{error:broken?'保存失敗のため停止しました':e.message})}
 }
 if(route==='/api/read'&&req.method==='POST'){const b=await body(req);if(!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'制作区分が不明です'});if(broken||updating)return send(res,409,{error:'保存停止または更新中です'});const latest=s.streams[b.stream].turns.at(-1);if(!latest||latest.id!==b.turnId||['running','queued'].includes(latest.status))return send(res,409,{error:'新しい返信があります'});s.streams[b.stream].unread=false;try{save()}catch(e){s.streams[b.stream].unread=true;broken=true;throw e};return send(res,200,{ok:true})}
 if(route==='/api/chat-implement'&&req.method==='POST'){
  const b=await body(req,40000);if(broken||updating||!Object.hasOwn(s.streams,b.stream)||R.locate(s.registry,b.stream)?.t.archivedAt)return send(res,409,{error:'保存停止・更新中、または対象外です'});
  const t=s.streams[b.stream].turns.find(x=>x.id===b.turn);if(!t||t.status!=='done'||t.kind==='impl')return send(res,409,{error:'対象の回答が見つかりません'});
  if(t.picks)return send(res,409,{error:'この一覧は選択済みです'});
  const picks={impl:CI.clean(b.impl),re:CI.clean(b.re),no:CI.clean(b.no)},ai=b.ai==='claude'?'claude':'chatgpt';
  if(b.op==='start'){if(!games||!implQ||!Multi.applies(s,b.stream))return send(res,400,{error:'このタブは実装に対応していません'});if(!picks.impl.length)return send(res,400,{error:'実装を選んだ行がありません'});if(!ready(ai))return send(res,403,{error:readyError(ai)});if(implQ.list(b.stream).length>=5)return send(res,429,{error:'実装の順番待ちが満員です'})}
  else if(b.op!=='picks')return send(res,400,{error:'対象外の操作です'});
  t.picks=picks;try{save()}catch(_){delete t.picks;broken=true;return send(res,503,{error:'保存できないため中止しました'})}
  if(b.op==='start'){const j=games.get(b.stream).get(),busy=j&&['queued','running'].includes(j.status);implQ.push(b.stream,{turn:t.id,ai,images:(t.attachments||[]).filter(a=>['png','jpeg','video'].includes(a.kind)).map(a=>a.id),items:picks.impl,request:CI.request(picks.impl,t),at:new Date().toISOString()});if(busy)implNote(b.stream,'前の実装が終わったら始めます（順番待ち）\n'+bullet(picks.impl),{phase:'wait'});setImmediate(()=>startNext(b.stream))}
  return send(res,200,{ok:true})
 }
 if(route==='/api/worker-cancel'&&req.method==='POST'){const b=await body(req);if(!Object.hasOwn(s.streams,b.stream)||updating||broken)return send(res,400,{error:'対象外'});if(b.impl){const key=b.stream+'|impl',g=games?.get(b.stream),j=g?.get();if(!j||j.id!==b.id)return send(res,409,{error:'作業対象が変わりました'});if(queue.get(key)?.id===b.id){queue.delete(key);g.set({...j,status:'cancelled'});implDone(b.stream);return send(res,200,{ok:true})}const p=children.get(key);if(!p)return send(res,409,{error:'実行中の実装なし'});stoppedTurns.add(b.id);try{process.kill(-p.pid,'SIGKILL')}catch(_){stoppedTurns.delete(b.id);return send(res,409,{error:'停止を確認できません'})}return send(res,202,{ok:true})}const q=queue.get(b.stream);if(q){if(q.id!==b.id)return send(res,409,{error:'作業対象が変わりました'});const g=games?.get(b.stream),j=g?.get(),t=s.streams[b.stream].turns.at(-1);if(j?.id===b.id&&j.status==='queued')g.set({...j,status:'cancelled'});else if(t?.id===b.id&&t.status==='queued'){t.status='cancelled';t.reply='待機を取り消しました';save()}else return send(res,409,{error:'待機状態不一致'});queue.delete(b.stream);setImmediate(drain);return send(res,200,{ok:true})}const p=children.get(b.stream);if(!p)return send(res,409,{error:'実行中の作業なし'});const job=games?.get(b.stream).get(),turn=s.streams[b.stream].turns.at(-1);if(!((job?.status==='running'&&job.id===b.id)||(turn?.status==='running'&&turn.id===b.id)))return send(res,409,{error:'作業対象が変わりました'});stoppedTurns.add(b.id);let killed=false;for(const q of [p,children.get(b.stream+'|2')])if(q)try{process.kill(-q.pid,'SIGKILL');killed=true}catch(_){}if(!killed){stoppedTurns.delete(b.id);return send(res,409,{error:'停止を確認できません'})}return send(res,202,{ok:true})}
 if(route==='/api/send'&&req.method==='POST'){
 const b=await body(req);if(broken||updating)return send(res,503,{error:updating?'更新中です':'保存に失敗したため停止中です'});
 if(!Object.hasOwn(s.streams,b.stream)||R.locate(s.registry,b.stream)?.t.archivedAt)return send(res,400,{error:'制作区分が不明、またはアーカイブ済みです'});
 const old=s.streams[b.stream].turns.find(t=>t.id===b.id);if(old)return send(res,200,{ok:true,duplicate:true});
 if(!vps&&used>=M.MAX)return send(res,429,{error:'今回の検証上限に到達しました'});
 const ai=b.ai===undefined?'chatgpt':b.ai;if(b.kind==='image'&&(!vps||ai!=='chatgpt'))return send(res,400,{error:'画像生成はChatGPTのみ対応です'});if(!['chatgpt','claude','both'].includes(ai))return send(res,400,{error:'AIの種類が不明です'});
 for(const pv of ai==='both'?AI.PROVIDERS:[ai])if(!ready(pv))return send(res,403,{error:readyError(pv)});
 if(occupied(b.stream)||publishing)return send(res,409,{error:'同じタブで処理中、または公開中です'});if(queue.size>=queueLimit)return send(res,429,{error:'待機枠が満員です'});
 let source=null;
 if(vps&&Projects.target(s,b.stream)){try{source=Projects.latest(dir,s,b.stream)}catch(_){return send(res,400,{error:'最新の正式資料を取得できませんでした。古い資料で回答せず停止しました。再試行してください'})}}
 let refs;try{refs=attachments.resolve(b.stream,b.attachments);
 if(!refs.length&&b.kind!=='image')refs=attachments.resolve(b.stream,Attachments.references(s.streams[b.stream].turns,b.message))
 }catch(e){return send(res,400,{error:Attachments.reason(e)})}const wasUnread=s.streams[b.stream].unread;const r=M.prepare(s,b.stream,b.id,b.message);s.streams[b.stream].unread=false;r.turn.status='queued';if(typeof b.page==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(b.page))r.turn.page=b.page;if(refs.length)r.turn.attachments=refs;if(source)r.turn.sourceRevision=source.revision;r.turn.ai=ai;if(b.kind==='image')r.turn.kind='image';try{save()}catch(_){s.streams[b.stream].turns.pop();s.streams[b.stream].unread=wasUnread;broken=true;return send(res,503,{error:'保存できないため送信を中止しました'})}
 used++;enqueue(b.stream,r.turn.id,()=>{const turn=s.streams[b.stream].turns.find(t=>t.id===r.turn.id);if(!turn||turn.status!=='queued')throw Error('待機状態不一致');for(const pv of ai==='both'?AI.PROVIDERS:[ai])if(!ready(pv))throw Error(readyError(pv));turn.status='running';save();run(b.stream,turn,source)},error=>{const turn=s.streams[b.stream].turns.find(t=>t.id===r.turn.id);if(turn){turn.status='failed';turn.reply=error;s.streams[b.stream].unread=true;save()}},ai==='both'?Math.min(2,maxWorkers):1);return send(res,202,{ok:true})
 }
 if(route==='/api/debate'&&req.method==='POST'){
 const b=await body(req);if(broken||updating)return send(res,503,{error:updating?'更新中です':'保存に失敗したため停止中です'});
 if(!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'制作区分が不明です'});
 const list=s.streams[b.stream].turns;if(list.find(t=>t.id===b.id))return send(res,200,{ok:true,duplicate:true});const base=list.at(-1);if(!base||base.id!==b.base||!Cmp.canDebate(base))return send(res,409,{error:'最新の「両方」の回答だけ話し合わせられます'});
 for(const pv of AI.PROVIDERS)if(!ready(pv))return send(res,403,{error:readyError(pv)});
 if(occupied(b.stream)||publishing)return send(res,409,{error:'同じタブで処理中、または公開中です'});if(queue.size>=queueLimit)return send(res,429,{error:'待機枠が満員です'});
 const r=M.prepare(s,b.stream,b.id,'（2つのAIで話し合い）'+(typeof b.how==='string'&&b.how.trim()?'\n進め方：'+b.how.trim().slice(0,1000):''));r.turn.status='queued';r.turn.ai='debate';r.turn.base=base.id;if(typeof b.how==='string'&&b.how.trim())r.turn.how=b.how.trim().slice(0,1000);try{save()}catch(_){list.pop();broken=true;return send(res,503,{error:'保存できないため中止しました'})}
 enqueue(b.stream,r.turn.id,()=>{const turn=list.find(t=>t.id===r.turn.id);if(!turn||turn.status!=='queued')throw Error('待機状態不一致');for(const pv of AI.PROVIDERS)if(!ready(pv))throw Error(readyError(pv));turn.status='running';save();run(b.stream,turn,null)},error=>{const turn=list.find(t=>t.id===r.turn.id);if(turn){turn.status='failed';turn.reply=error;s.streams[b.stream].unread=true;save()}},Math.min(2,maxWorkers));return send(res,202,{ok:true})
 }
 return send(res,404,{error:'対象外の操作です'});
 }catch(_){if(!res.headersSent)send(res,400,{error:'操作できませんでした。入力・通信・保存状態を確認してください'});else res.end()}
});
srv.requestTimeout=15000;srv.headersTimeout=10000;
srv.listen(PORT,'127.0.0.1',()=>{console.log('Horror AI workspace '+VERSION+'\nPRIVATE PORT ONLY: '+PORT+'\n'+origin+(vps?'\nPairing information stored in private session file.':session.paired?'\n接続済み：既存のブラウザで開いてください':'\n接続コード（本人のみ・15分有効）: '+pair)+'\nDo not share the code or auth files. No requests until you press send.');notify('ready')});
srv.on('error',()=>{console.error('Server could not start. Check port 8765.');process.exit(1)});
function shutdown(){ending=true;for(const p of children.values())try{process.kill(-p.pid,'SIGKILL')}catch(_){};try{M.recover(s);save();fs.rmSync(work,{recursive:true,force:true})}catch(_){};process.exit(0)}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
