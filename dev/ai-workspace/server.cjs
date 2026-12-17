'use strict';
// v0.5.2 2026-12-12 — owner-only Codespaces / VPS preview, NOT a public API.
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const M=require('./state.cjs'),{validPost,validUpload}=require('./request-guard.cjs');
const R=require('./registry.cjs'),L=require('./project-library.cjs'),I=require('./implementation-trial.cjs'),G=require('./game-draft.cjs'),C=require('./game-check.cjs'),H=require('./release-handoff.cjs'),P=require('./github-release-trial.cjs');
const Multi=require('./multi-draft.cjs'),Agent=require('./agent-loop.cjs'),Memo=require('./tab-memo.cjs');
const draftDir=()=>path.join(dir,'game-drafts');
const Preview=require('./draft-view.cjs'),tickets=Preview.tickets();
const localViews=Preview.tickets(),ticketsFor=t=>t.localApp?localViews:tickets;
const Release=require('./multi-release.cjs'),Projects=require('./project-source.cjs'),Attachments=require('./attachments.cjs');
const ImageGen=require('./image-generation.cjs');
const AI=require('./ai-runner.cjs'),Cmp=require('./ai-compare.cjs'),CI=require('./chat-implement.cjs'),Self=require('./self-status.cjs');
const Astra=require('./astra.cjs');
const Vision=require('./vision-proof.cjs');
const Lab=require('./studio-lab.cjs'),labViews=Preview.tickets();
let labError='';
const Core=require('./studio-core.cjs'),Art=require('./art.cjs'),Flow=require('./flow.cjs');
const VERSION='0.25.1',PORT=8765;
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
const readyError=p=>p==='claude'?(claudeLogin().installed?'Claudeの月額プランのログインを確認できません。APIキーには切り替えません':'ClaudeがVPSに未導入です'):'ChatGPT認証を確認できません。「その他」からCodexに再ログインしてください';
// A previously paired owner must still be able to repair an expired Codex session.
function pairedVps(){
 if(!vps)return false;
 try{return JSON.parse(fs.readFileSync(path.join(dir,'vps-session.json'),'utf8')).paired===true}catch{return false}
}
const login=require('./codex-login.cjs').create({env:AI.cleanEnv(env),cwd:work,verified:loggedIn});
if(!loggedIn()&&!pairedVps()){console.error('ChatGPT sign-in not verified. Run the existing --login test. No request sent.');process.exit(1)}
if(fs.existsSync(file)){const prior=JSON.parse(fs.readFileSync(file,'utf8'));if(!prior.registry){const backup=path.join(dir,'state-before-v0.2.0.json');if(!fs.existsSync(backup))fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL)}}
let s=fs.existsSync(file)?M.recover(JSON.parse(fs.readFileSync(file,'utf8'))):M.fresh();
function save(){const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(s),{mode:0o600});fs.renameSync(tmp,file)}
save();
const trial=vps?I.store(path.join(dir,'implementation-trial')):null;
const screens=vps?Vision.store(dir):null;
const lab=vps?Lab.store(dir):null;
const checkpoints=vps?Core.store(dir):null;
const games=vps?G.stores(path.join(dir,'game-drafts')):null,implQ=vps?CI.store(dir):null,sourceRepo=path.join(dir,'update-repo.git');
const GitHub=require('./private-github.cjs'),account=GitHub.connect();
Projects.enablePrivateRead(account.videoCredential);
let syncing=false;
const shared=vps?require('./app-sync.cjs').service({github:account,state:()=>s,dir,drafts:draftDir(),
 save(){try{save()}catch(e){broken=true;throw e}},
 busy(k){
  const j=games.get(k).get();
  return broken||updating||ending||publishing||occupied(k)||occupied(k+'|impl')||implQ.list(k).length||
   j&&(!['accepted','failed','cancelled'].includes(j.status)||j.auto&&!j.reported);
 }
}):null;
async function withGitHub(task){
 if(syncing||updating||publishing||ending||broken)GitHub.fail('GitHubの確認または別の処理が進行中です。完了後にお試しください。');
 syncing=true;
 try{return await task()}finally{syncing=false}
}
// Share an in-flight tab check with a send on that tab. Never queue writes.
let pendingCheck=null;
function checkShared(k,peek=false){
 if(pendingCheck?.k===k)return pendingCheck.promise;
 const promise=withGitHub(()=>shared.check(k,peek)).finally(()=>{
  if(pendingCheck?.promise===promise)pendingCheck=null;
 });
 if(!pendingCheck)pendingCheck={k,promise};
 return promise;
}
function githubError(res,e){
 return send(res,409,{error:e instanceof GitHub.Problem?e.message:'GitHubと手元の履歴を照合できませんでした。保存結果を確認してください。'});
}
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

const assets={'/device-reader.js':['device-reader.js','text/javascript; charset=utf-8'],'/progress.js':['progress.js','text/javascript; charset=utf-8'],'/progress.css':['progress.css','text/css; charset=utf-8'],'/tune-ui.js':['tune-ui.js','text/javascript; charset=utf-8'],'/studio-tools.js':['studio-tools.js','text/javascript; charset=utf-8'],'/lab-ui.js':['lab-ui.js','text/javascript; charset=utf-8'],'/impl-list-ui.js':['impl-list-ui.js','text/javascript; charset=utf-8'],'/chat-format.js':['chat-format.js','text/javascript; charset=utf-8'],'/ai-choice-ui.js':['ai-choice-ui.js','text/javascript; charset=utf-8'],'/attachment-ui.js':['attachment-ui.js','text/javascript; charset=utf-8'],'/release-ui.js':['release-ui.js','text/javascript; charset=utf-8'],'/draft-preview-ui.js':['draft-preview-ui.js','text/javascript; charset=utf-8'],'/studio-manifest.json':['studio-manifest.json','application/manifest+json; charset=utf-8'],'/studio-pwa.js':['studio-pwa.js','text/javascript; charset=utf-8'],'/studio-layout.js':['studio-layout.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/ui.js':['ui.js','text/javascript; charset=utf-8'],'/ui.css':['ui.css','text/css; charset=utf-8'],'/update-panel.js':['update-panel.js','text/javascript; charset=utf-8'],'/registry-ui.js':['registry-ui.js','text/javascript; charset=utf-8'],'/studio-home.js':['studio-home.js','text/javascript; charset=utf-8'],'/app-chat.js':['app-chat.js','text/javascript; charset=utf-8'],'/github-ui.js':['github-ui.js','text/javascript; charset=utf-8'],'/github-ui.css':['github-ui.css','text/css; charset=utf-8'],'/implementation-ui.js':['implementation-ui.js','text/javascript; charset=utf-8'],'/game-draft-ui.js':['game-draft-ui.js','text/javascript; charset=utf-8']};
// A private app is previewed via an authenticated ticket. Poll for its change list only.
function clientJob(k){
 const j=games.get(k).get();
 if(!j?.changes||!R.locate(s.registry,k)?.p.localApp)return j;
 return {...j,changes:j.changes.map(c=>({path:c.path,privateChange:true,created:c.before===null}))};
}
function sendState(req,res,data){
 // Keep the phone from re-downloading all drafts on every idle poll.
 const json=JSON.stringify(data),etag='"'+crypto.createHash('sha256').update(json).digest('hex')+'"';
 res.setHeader('ETag',etag);
 if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end()}
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(json.length>16384&&/\bgzip\b/.test(req.headers['accept-encoding']||'')){
  res.setHeader('Content-Encoding','gzip');
  return require('node:zlib').gzip(json,{level:2},(err,bytes)=>{if(err)res.destroy();else res.end(bytes)});
 }
 res.end(json);
}
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
function equal(a,b){if(typeof a!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function auth(req){return (req.headers.cookie||'').split(';').some(v=>equal(v.trim(),'horror_session='+secret))}
function body(req,limit=12000){return new Promise((resolve,reject)=>{let b='';req.setEncoding('utf8');req.on('data',x=>{b+=x;if(b.length>limit){reject(Error('入力が長すぎます'));req.destroy()}});req.on('end',()=>{try{resolve(JSON.parse(b))}catch(_){reject(Error('入力を確認してください'))}});req.on('error',reject)})}
const stoppedTurns=new Set();
// One AI call. keep: the caller keeps the tab slot after exit (multi-step "both"/"debate"); replace: reuse a held slot.
function ask({key,provider,text,images=[],folder,smart=false,keep=false,replace=false},cb){
 const c=Astra.wrap(AI.command(provider,images),s.astra,smart);const payload=AI.payload(provider,text+c.stdinSuffix,images);let out='',tail='',overflow=false,timedOut=false,done=false;
 const p=spawn(c.cmd,c.args,{env:{...AI.cleanEnv(env),...c.env},cwd:folder,stdio:['pipe','pipe','pipe'],detached:true});if(replace)children.set(key,p);else track(key,p);
 const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}};
 const timer=setTimeout(()=>{timedOut=true;stop()},300000);
 function complete(ok,code){if(done)return;done=true;clearTimeout(timer);if(!keep)untrack(key,p);const good=ok&&!overflow&&!timedOut&&!!out.trim();cb({ok:good,preLimit:code===75&&c.cmd===process.execPath&&!timedOut&&!overflow&&!out&&tail.startsWith('通常枠待機：'),reply:good?out.trim():AI.failureMessage(provider,out+'\n'+tail,timedOut)})}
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
 p.on('error',()=>complete(false));p.on('close',code=>complete(code===0,code));
 p.stdin.on('error',()=>{});p.stdin.end(payload);
}
// Two AIs on the same tab: in parallel when two slots exist (VPS), otherwise one after the other. The tab slot stays held.
function both(k,texts,images,folder,cb,each=()=>{}){
 const res={},order=['chatgpt','claude'];
 if(maxWorkers>=2){let n=0;order.forEach((pv,i)=>ask({key:i?k+'|2':k,provider:pv,text:texts[pv],images,folder,keep:!i,replace:false},r=>{res[pv]=r;each(pv,r);if(++n===2)cb(res)}));return}
 ask({key:k,provider:order[0],text:texts.chatgpt,images,folder,keep:true},r=>{res.chatgpt=r;each('chatgpt',r);ask({key:k,provider:order[1],text:texts.claude,images,folder,keep:true,replace:true},r2=>{res.claude=r2;cb(res)})});
}
// v0.7.0: the app guide and the live state (read only) for the consulting AI.
const selfStatus=(k,t)=>selfState(k,t)+Core.context(s,k,t.user,games?.get(k).get())+(t.target?'\n本人が画面上で選択した対象（参考情報）：'+JSON.stringify(t.target):'')+'\n'+Memo.RULE+(memo.text(k)?'\n'+memo.text(k):'');
function selfState(k,t){try{const group=R.locate(s.registry,k);const j=games?.get(k).get();return (group.t.summary?'総括として同じアプリ内の相談を整理する。各部品の名前と現在の実装状態（他のタブの非公開変更は自動合流しない）：'+JSON.stringify(group.p.tabs.filter(t=>!t.archivedAt).map(t=>[t.name,games?.get(t.id).get()?.status||'未実装または履歴保存済み']))+'\n':'')+Self.GUIDE+'\n'+Self.text({version:VERSION,commit:updateInfo.current,page:t.page,update:supervised?updateInfo:null,active:children.size,queued:queue.size,limit:maxWorkers,publishing,updating,broken,chatgpt:true,claude:claudeCache.v.ok,job:j&&j.auto?j:j&&['queued','running','review','failed'].includes(j.status)?j:null,waiting:implQ?implQ.list(k).length:0,diagnose:()=>require('./diagnostics.cjs').collect({version:VERSION,stateFile:file,dataDir:vps?dir:null,supervised,authentication:'not-checked',broken,active:children.size,queued:queue.size,limit:maxWorkers,publishing,updating,updatePhase:updateInfo.phase})},Self.ASK.test(t.user||''))}catch(_){return Self.GUIDE+'\n【制作AIの今の状態】取得できませんでした'}}
function run(k,t,source){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-chat-'));let input;try{input=attachments.input(k,t.attachments?.map(a=>a.id),folder)}catch(e){fs.rmSync(folder,{recursive:true,force:true});M.finish(s,k,t.id,'failed',Attachments.reason(e));save();return}
 const clean=()=>{try{fs.rmSync(folder,{recursive:true,force:true})}catch(_){}};
 const fin=(status,reply)=>{if(status==='done'){try{t.memory=Memo.picks(reply);for(const x of t.memory)memo.add(k,x,'note')}catch(_){}reply=Memo.strip(reply)}clean();stoppedTurns.delete(t.id);M.finish(s,k,t.id,status,reply);try{save()}catch(_){broken=true}};
 const keep=()=>{try{save()}catch(_){broken=true}};
 const release=()=>{const p=children.get(k);if(p)untrack(k,p)};
 let ai=t.ai||'chatgpt';const images=input.images||[];
 try{
 if(t.kind==='image'){
  const c=Astra.wrap(ImageGen.command(images),false,!!t.smart||!!s.astra);let tail='',timedOut=false,done=false;
  const p=spawn(c.cmd,c.args,{env:AI.cleanEnv(env),cwd:folder,stdio:['pipe','pipe','pipe'],detached:true});track(k,p);
  const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}};
  const timer=setTimeout(()=>{timedOut=true;stop()},300000);
  function complete(ok){if(done)return;done=true;clearTimeout(timer);untrack(k,p);
   if(stoppedTurns.has(t.id))return fin('failed','画像生成を停止しました。');
   if(!ok||timedOut||AI.limited(tail))return fin('failed',AI.failureMessage('chatgpt',tail,timedOut));
   try{const buf=ImageGen.result(folder);t.image=attachments.put(k,{name:'image-'+t.id+'.png',data:buf.toString('base64')});fin('done','画像を生成し、保存済み資料に追加しました。ゲームには反映していません。')}catch(_){fin('failed','PNG画像を取得できませんでした。内蔵画像生成の対応状況または4MBの保存上限を確認してください。APIには切り替えていません。')}
  }
  for(const pipe of [p.stdout,p.stderr]){pipe.setEncoding('utf8');pipe.on('data',x=>{tail=(tail+x).slice(-4000)})}
  p.on('error',()=>complete(false));p.on('close',code=>complete(code===0));p.stdin.on('error',()=>{});p.stdin.end(ImageGen.prompt(t.user+(t.concept?'\n完成案を1枚の横長画像内に同じ幅の3列で並べる。左から案A・B・C。各列に同じ画面の異なる構図や配色を描き、余白や文字ラベルを入れない。':t.sprite?'\nゲーム用に同じ人物の歩行を均等な4列×4行に配置。1行1方向、下・左・右・上の順。全身を同じ縮尺、足元基準で、背景は単色の純緑。文字や枠なし。':''),input.context));return
 }

 if(ai==='chatgpt'||ai==='claude'){const once=()=>ask({key:k,provider:ai,smart:t.smart,text:M.prompt(s,k,t,source,selfStatus(k,t))+input.context,images,folder},r=>{
  // Only before the first inference. Never retry a submitted prompt.
  if(r.preLimit&&ai==='chatgpt'&&t.smart&&!s.astra&&!t.full&&!stoppedTurns.has(t.id)&&!ending&&!broken){
   try{if(ready('claude')){ai=t.ai='claude';save();return once()}}
   catch{return fin('failed',r.reply)}
  }
  // v0.7.1: the AI said it needs documents that were left out -> ask again once with everything.
  if(r.ok&&!t.full&&source&&require('./doc-select.cjs').NEED.test(r.reply)&&!stoppedTurns.has(t.id)){t.full=true;try{save()}catch(_){}try{return once()}catch(_){}}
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
 const loc=R.locate(s.registry,j.stream),pv=R.preview(loc.p,loc.t),mode=loc.t.preferredOrientation??(pv.mode==='none'?'landscape':pv.mode);
 let folder=null,held=null;const skipped=[];
 const clean=()=>{if(folder)try{fs.rmSync(folder,{recursive:true,force:true})}catch(_){}};
 const release=()=>{if(held){untrack(key,held);held=null}};
 const save=x=>{try{game.set(x)}catch(_){broken=true}if(j.auto)setImmediate(()=>implDone(j.stream))};
 try{
  const paths=Multi.catalog(sourceRepo,j.revision),changes=Multi.overlay(draftDir(),j.stream),all=[...new Set([...paths,...changes.map(c=>c.path)])];
  folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-agent-'));
  let total=0;for(const f of all){let c;try{c=Multi.working(sourceRepo,j.revision,paths,changes,f)}catch(e){if(String(e.message).startsWith('18万文字制限')){skipped.push(f);continue}throw e}total+=Buffer.byteLength(c);if(total>32*1024*1024)throw Error('ソース容量上限');const dest=path.join(folder,f);fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});fs.writeFileSync(dest,c,{mode:0o600})}
  let input;try{input=attachments.input(j.stream,j.attachments?.map(a=>a.id),folder)}catch(e){throw Error(Attachments.reason(e))}j={...j,excluded:skipped,mode:'agent'};game.set(j);
  const before=Agent.snapshot(folder,loc.p.localApp),imgs=input.images||[],page=s.draftPages?.[j.stream]||pv.path||loc.t.savedPreviewPath||'';
  const docs=require('./doc-select.cjs').pick(source,{user:j.request,tabName:loc.t.name,previewPath:page});
  const approvedRequest=j.request+(j.proposal?'\n本人が実装を承認した直前の回答：'+j.proposal+'\n依頼に沿う具体的な変更だけを実施。未確定の案、質問、別案は実施しない。':'');
  const simple=loc.t.viewMode==='simple';
  const instruction=simple?'シンプルモード。制作用の調整パネルや調整ボタンは作らない。アプリ本来の操作は残す。':'新しい試遊画面を作る依頼では、操作可能な調整パネルを含む入口HTMLを1つにまとめる。調整項目を依頼された場合は操作可能な入力と処理を実装し、初期値・範囲・元に戻す操作を設ける。';
  const base=(loc.p.localApp?'非公開アプリの index.html を変更してください。CSSとJavaScriptを含め単体で動くHTMLにしてください。外部への通信や公開はしない。':'ゲームの変更を実装してください。')+'制作AIアプリ自身は変更しない。\n依頼：'+approvedRequest+'\n現在の制作タブ：'+loc.t.name+'。試遊画面：'+(page||'まだ無い')+'。希望の向き：'+mode+'。'+instruction+'既存画面への無関係な変更を避ける。'+(loc.p.localApp?'':'版・更新日時・関連資料を更新する。')+(skipped.length?'\n大きすぎて作業フォルダに入れていないファイル（変更・新規作成しない）：'+JSON.stringify(skipped):'')+(memo.text(j.stream)?'\n'+memo.text(j.stream):'')+'\n正式資料（参考）：'+JSON.stringify(docs)+input.context+(provider==='claude'&&imgs.length?'\n添付画像（このフォルダ内。Readで確認してよい）：'+JSON.stringify(imgs.map(x=>path.relative(folder,x))):'');
  const flow=Flow.options({s,j,provider,game,checkpoints,attachments,folder,before,imgs,skipped,loc,page,ready,base,project:loc.p.id});
  held={};track(key,held);
  Agent.loop({...flow,previous:screens.previous(s.streams[j.stream],folder,page),folder,before,provider,astra:j.astra??s.astra,mode,request:approvedRequest,env:AI.cleanEnv(env),allowed:Multi.allowed,skipped,
   stopped:()=>stoppedTurns.has(j.id),limited:AI.limited,label:AI.LABEL[provider],
   onChild:p=>{children.set(key,p);held=p}}).then(r=>{
   release();
   j={...game.get(),ai:r.provider,repairs:r.repairs,phase:'検査終了'};
   const agent={rounds:r.rounds,report:r.check?Agent.report({...r.check,rounds:r.rounds,left:r.left}):[],summary:r.summary.slice(-1500),ignored:r.ignored||[],removed:r.removed||[]};
   if(r.reviewer)agent.report.push('独立検査：'+AI.LABEL[r.reviewer]);
   if(stoppedTurns.has(j.id)||j.cancelRequested){clean();return save({...j,status:'cancelled',error:'停止しました',agent})}
   if(r.error==='limit'&&r.limitedProvider==='chatgpt'&&(j.astra||j.smart)){
    clean();return game.set({...j,status:'waiting',phase:'契約枠の回復待ち',retryAt:Date.now()+15*60000,waitSince:j.waitSince||Date.now(),agent});
   }
   if(r.status!=='done'){clean();return save({...j,status:'failed',error:r.error==='limit'?AI.failureMessage(r.limitedProvider||provider,r.tail,false):r.error,agent})}
   if(r.baseline){
    r.baseline.image=screens.save(j,folder,r.check?.screen?.shot);
    const prior=s.streams[j.stream].baseline;
    if(prior?.page===r.baseline.page)r.baseline.previous=prior.image;
   }
   j={...j,baseline:r.baseline};
   try{const p2=Multi.catalog(sourceRepo,j.revision),c2=Multi.overlay(draftDir(),j.stream);
    const next=Multi.propose(j,{files:r.files},f=>Multi.working(sourceRepo,j.revision,p2,c2,f),{max:Agent.MAX_FILES,size:6000000});clean();save({...next,tests:agent.report,agent})}
   catch(e){clean();save({...j,status:'failed',error:String(e.message).slice(0,300),agent})}
  }).catch(e=>{release();clean();save({...j,status:'failed',error:AI.detail(e.message)})});
 }catch(e){release();clean();save({...j,status:'failed',error:'ソースの準備に失敗しました（'+AI.detail(e.message).slice(0,100)+'）'})}
}
function implLog(k,text){implNote(k,text,{phase:'info'})}

// v0.6.0 chat implement: save an AI change without the old review screen, report in the chat, then start the next waiting one.
function acceptMulti(game,j,b){const target=Projects.target(s,j.stream),sourceRepo=Projects.repo(dir,target),source=Projects.latest(dir,s,j.stream);const paths=Multi.catalog(sourceRepo,source.revision);const changes=Multi.overlay(draftDir(),j.stream);const next=Multi.confirm(j,b,p=>Multi.working(sourceRepo,source.revision,paths,changes,p));Multi.save(path.join(dir,'game-drafts'),next);game.set(next);if(j.baseline){screens.retire(s.streams[j.stream]);s.streams[j.stream].baseline=j.baseline;}const located=R.locate(s.registry,j.stream),existing=R.preview(located.p,located.t).path||located.t.savedPreviewPath||s.draftPages?.[j.stream],pages=next.changes.filter(c=>c.path.endsWith('.html'));const selected=existing?pages.find(c=>c.path===existing)?.path:pages.length===1?pages[0].path:null;if(selected){s.draftPages??={};s.draftPages[j.stream]=selected}if(selected||j.baseline)save()}
function implNote(k,reply,extra={}){const list=s.streams[k]?.turns;if(!list||extra.job&&list.some(t=>t.job===extra.job&&t.phase===extra.phase))return;list.push({id:crypto.randomUUID(),kind:'impl',ai:'impl',user:'',status:'done',reply,at:new Date().toISOString(),...extra});M.markUnread(s.streams[k],list.at(-1));try{save()}catch(_){broken=true}}
const bullet=a=>(a||[]).map(x=>'- '+x).join('\n');
// v0.8.0: what the studio checked and what the AI said, shown under the implementation result.
const agentText=x=>{const a=x?.agent;if(!a)return '';return (a.report?.length?'\n\n検査：\n'+a.report.join('\n'):'')+(a.ignored?.length?'\n\n対象外で保存しなかったファイル：'+a.ignored.slice(0,8).join('、'):'')+(a.removed?.length?'\n\n消されていたが元のまま残したファイル：'+a.removed.slice(0,8).join('、'):'')+(a.summary?.trim()?'\n\nAIのまとめ：\n'+a.summary.trim().slice(-800):'')};
function schedule(game,job){
 const k=job.stream,planned=game.set({...job,status:'queued',phase:'待機中'});
 enqueue(k+'|impl',planned.id,()=>{
  if(!ready(planned.ai))throw Error(readyError(planned.ai));
  const source=Projects.latest(dir,s,k);
  if(source.revision!==planned.revision)throw Error('正式版の変更を検出しました。途中データを保持して停止しました');
  runAgent(game.set({...planned,status:'running',phase:'準備中'}),source,game);
 },error=>{game.set({...planned,status:'failed',error});implDone(k)});
}
function startNext(k){
 if(!games||!implQ||ending||broken||updating||publishing||!Object.hasOwn(s.streams,k)||!implQ.list(k).length||queue.size>=queueLimit||occupied(k+'|impl'))return;
 const game=games.get(k);let j=game.get();
 const next=implQ.list(k)[0];
 if(j?.chatTurn===next.turn){implQ.shift(k);return}
 if(j&&['queued','running','waiting','planned','review','interrupted'].includes(j.status))return;
 if(j){if(j.publishTrial?.status==='running')return;try{game.archive()}catch(_){return}}
 let planned;
 try{
  if(!Multi.applies(s,k)||R.locate(s.registry,k).t.archivedAt)throw Error('このタブは実装に対応していません');
  const images=attachments.resolve(k,next.images);
  const source=Projects.latest(dir,s,k);
  planned={...Multi.plan(s,{stream:k,message:next.request},source),flow:1,astra:!!s.astra,ai:next.ai,smart:next.smart,art:next.art,target:next.target,auto:true,items:next.items,proposal:next.proposal,chatTurn:next.turn,attachments:images};
  schedule(game,planned);
  implQ.shift(k);
  implNote(k,'実装を始めました（担当：'+AI.LABEL[next.ai]+'）\n'+bullet(next.items),{job:planned.id,phase:'start'});
 }catch(e){
  if(planned&&game.get()?.id===planned.id){broken=true;return}
  const reason=/^(添付|資料|このタブ|指示)/.test(e.message)?e.message:'最新の正式資料を取得できません';
  const x=game.set({id:crypto.randomUUID(),stream:k,kind:'multi',file:'複数ファイル',created:new Date().toISOString(),auto:true,flow:1,ai:next.ai,items:next.items,proposal:next.proposal,chatTurn:next.turn,request:next.request,status:'failed',error:reason,reported:true,pending:next});
  implQ.shift(k);implNote(k,'実装を始められませんでした：'+reason+'\n'+bullet(next.items),{job:x.id,phase:'failed'});
 }
}
function implDone(k){
 const game=games?.get(k),j=game?.get();if(!j||!j.auto||j.reported)return;
 if(j.status==='review'&&j.flow===1&&!j.agent?.report?.length)game.set({...j,status:'failed',error:'検査記録がないため保存を止めました'});
 else if(j.status==='review'){try{acceptMulti(game,j,{id:j.id,hash:j.resultHash})}catch(e){game.set({...j,status:'failed',error:'保存前の確認で止めました：'+String(e.message).slice(0,80)})}}
 const x=game.get();stoppedTurns.delete(x.id);
 if(x.status==='accepted')implNote(k,'実装が終わりました（非公開に保存・まだ公開していません）\n'+bullet(x.items)+'\n\n変更したファイル：\n'+bullet((x.changes||[]).map(c=>c.path+(c.before===null?'（新規）':'（修正）')))+agentText(x),{job:x.id,phase:'done',preview:true,repairs:x.repairs,elapsed:Date.now()-Date.parse(x.created)});
 else implNote(k,(x.error==='停止しました'||x.status==='cancelled'?'実装を止めました':'実装できませんでした：'+(x.error||x.status))+'\n'+bullet(x.items)+agentText(x),{job:x.id,phase:'failed'});
 try{const files=(x.changes||[]).map(c=>c.path).slice(0,6).join('、');if(x.status==='accepted')memo.add(k,(x.items||[]).join('／')+' → 非公開に保存（'+files+'）','impl');else if(x.status!=='cancelled'&&x.error!=='停止しました')memo.add(k,(x.items||[]).join('／')+' → 失敗：'+String(x.error||x.status).slice(0,120),'fail')}catch(_){}
 if(['accepted','cancelled'].includes(x.status))try{checkpoints.clear(x)}catch{};game.set({...game.get(),reported:true});
 setImmediate(()=>startNext(k));
}
// Recover only owner-approved jobs from this workflow. An immutable snapshot wins
// if the process stopped between saving the snapshot and updating job metadata.
function recoverJobs(){
 if(!games||ending||broken||updating||publishing||login.active())return;
 for(const k of Object.keys(s.streams)){
  const game=games.get(k),j=game.get();
  if(!j?.auto||j.reported||occupied(k+'|impl'))continue;
  try{
   if(j.status==='waiting'){if(j.retryAt<=Date.now())probeWaiting(game,j);continue}
   if(['accepted','review','failed','cancelled'].includes(j.status)){
    if(j.status==='review'){
     const saved=Multi.activeSnapshots(draftDir(),k).find(x=>x.id===j.id&&x.resultHash===j.resultHash);
     if(saved){game.set(saved);const html=saved.changes.filter(x=>x.path.endsWith('.html'));if(html.length===1){s.draftPages??={};s.draftPages[k]=html[0].path}}
    }
    implDone(k);continue;
   }
   if(j.status!=='interrupted')continue;
   if(Core.recoverable(j)){
    if(queue.size>=queueLimit)continue;
    schedule(game,{...j,restarts:(j.restarts||0)+1});
   }else{
    game.set({...j,status:j.cancelRequested?'cancelled':'failed',error:'再起動で中断しました。保存内容を確認してから再開できます'});implDone(k);
   }
  }catch{broken=true;return}
 }
 for(const k of implQ.streams())startNext(k);
}
async function probeWaiting(game,j){
 try{
  if(Date.now()-j.waitSince>86400000){game.set({...j,status:'failed',error:'契約枠を24時間確認できません。途中保存を維持しました'});return implDone(j.stream)}
  game.set({...j,retryAt:Date.now()+15*60000});
  const r=await Astra.probe(env,work,j.astra);
  const active=game.get();
  if(active?.id!==j.id||active.status!=='waiting'||ending||publishing||broken||updating||queue.size>=queueLimit)return;
  if(r.ok)schedule(game,active);
  else game.set({...active,phase:r.wait?'契約枠の回復待ち':r.reason});
 }catch{broken=true}
}
if(games){setTimeout(recoverJobs,1500);setInterval(recoverJobs,10000).unref()}
function cleanTarget(t){
 return {page:String(t.page||'').slice(0,180),parts:(Array.isArray(t.parts)?t.parts:[]).slice(0,12).map(x=>({
  label:String(x.label||'').slice(0,72),selector:String(x.selector||'').slice(0,160),x:Math.min(100,Math.max(0,Number(x.x)||0)),y:Math.min(100,Math.max(0,Number(x.y)||0))
 })),events:(Array.isArray(t.events)?t.events:[]).slice(-10).map(x=>AI.detail(x))};
}
const srv=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; connect-src 'self'; manifest-src 'self'; img-src 'self'; frame-src 'self' https://rintokukdx.github.io; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 try{
 const u=new URL(req.url,'http://localhost'),route=u.pathname;
 if(vps&&req.method==='GET'&&route==='/studio-launch-worker.js'){
  const script=fs.readFileSync(path.join(__dirname,'studio-launch-worker.js'));
  res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
  return res.end(script);
 }
 if(req.method==='GET'&&route==='/studio-icon.svg'){res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8'});return res.end("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 512 512\"><rect width=\"512\" height=\"512\" rx=\"96\" fill=\"#171717\"/><g fill=\"none\" stroke=\"#d6bd88\" stroke-width=\"24\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"112\" y=\"124\" width=\"288\" height=\"218\" rx=\"24\"/><path d=\"M164 398h184M256 342v56M198 194l-42 39 42 39m116-78 42 39-42 39m-42-94-32 110\"/></g></svg>")}
 if(req.method==='GET'&&Object.hasOwn(assets,route)){const [name,type]=assets[route];res.writeHead(200,{'Content-Type':type});return res.end(fs.readFileSync(path.join(__dirname,name)))}
 if(req.method==='POST'&&(!(route==='/api/attachment-video'?validUpload(req.headers):validPost(req.headers))||(vps&&req.headers.origin!==origin)))return send(res,403,{error:'接続元の確認に失敗しました。最新版を再読み込みしてください'});
 if(route==='/api/pair'&&req.method==='POST'){if(session.paired||Date.now()>deadline||session.attempts>=8)return send(res,403,{error:'認証済みか期限切れです。必要ならサーバーを再起動してください'});session.attempts++;saveSession();const b=await body(req);if(session.paired||!equal(String(b.code||'').replace(/\s/g,'').toUpperCase(),pair))return send(res,403,{error:'接続コードが違います'});session.paired=true;saveSession();res.setHeader('Set-Cookie','horror_session='+secret+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000');return send(res,200,{ok:true})}
 if(!auth(req))return send(res,401,{error:'接続コードが必要です'});
 if(req.method==='POST'&&route==='/api/codex-login'){
  if(!vps||!session.paired)return send(res,403,{error:'本人用VPSでのみ利用できます'});
  const b=await body(req,512);
  if(b.op==='start'){
   if(children.size||queue.size||publishing||updating||ending||broken||syncing)
    return send(res,409,{error:'作業の完了後にもう一度お試しください'});
   const job=login.start();
   if(!job)return send(res,409,{error:'ログインの承認待ちです。先に開いた画面で続けてください'});
   return send(res,200,job);
  }
  if(!['status','cancel'].includes(b.op)||typeof b.id!=='string')return send(res,400,{error:'操作を確認してください'});
  return send(res,200,login.read(b.id,b.op==='cancel'));
 }
 if(login.active()&&req.method==='POST'&&!['/api/read','/api/diagnostics','/api/memory','/api/draft-preview','/api/worker-cancel'].includes(route))
  return send(res,409,{error:'Codexのログインを完了するか、キャンセルしてください'});
 if(shared&&route==='/api/private-github'&&req.method==='POST'){
  const b=await body(req,1600);
  try{
   const result=await (['check','peek'].includes(b.op)?checkShared(b.stream,b.op==='peek'):withGitHub(()=>shared.run(b)));
   return send(res,200,result);
  }catch(e){return githubError(res,e)}
 }
 if(syncing&&req.method==='POST'&&['/api/update/apply','/api/registry','/api/game-draft','/api/draft-history','/api/multi-release','/api/worker-resume'].includes(route))
  return send(res,409,{error:'GitHubの確認が終わってからお試しください。'});
 if(req.method==='POST'&&route==='/api/astra'){
  const b=await body(req);
  if(!vps||broken||updating||typeof b.enabled!=='boolean')return send(res,400,{error:'モデル設定を保存できません'});
  if(children.size||queue.size||Object.keys(s.streams).some(k=>implQ?.list(k).length))return send(res,409,{error:'処理が終わってから変更してください'});
  const prev=s.astra;s.astra=b.enabled;
  try{save()}catch{s.astra=prev;return send(res,503,{error:'モデル設定を保存できません'})}
  return send(res,200,{ok:true})
 }
 if(lab&&req.method==='GET'&&/^\/lab-view\/[a-f0-9]{48}$/.test(route)){
  const html=labViews.get(route.slice(10));
  if(!html)return send(res,404,{error:'試作期限切れ'});
  res.removeHeader('X-Frame-Options');res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'");
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);
 }
 if(lab&&req.method==='POST'&&route==='/api/lab'){
  const b=await body(req),key='|lab';
  if(broken||updating||publishing)return send(res,409,{error:'更新中または保存停止中です'});
  const current=lab.get();
  if(b.op==='show'){
   const url=current&&!occupied(key)?labViews.issue(Lab.mock(current)).replace('/draft-view/','/lab-view/'):null;
   return send(res,200,{item:Lab.summary(current),running:occupied(key),error:labError,url});
  }
  if(occupied(key)||b.digest!==(current?.digest??null))return send(res,409,{error:'試作中または別の変更があります。開き直してください'});
  if(b.op==='reset'){
   lab.save(null);labError='';return send(res,200,{ok:true});
  }
  if(b.op==='build'){
   if(typeof b.request!=='string'||!b.request.trim()||b.request.length>2000)return send(res,400,{error:'変更したいことを2000文字以内で入力してください'});
   if(current&&(current.commit||current.revision!==updateInfo.current))return send(res,409,{error:'試作を終了してから新しい試作を作ってください'});
   const provider=b.ai==='claude'?'claude':'chatgpt';
   if(!ready(provider))return send(res,403,{error:readyError(provider)});
   if(full()||queue.size)return send(res,409,{error:'AIが作業中です'});
   const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-lab-'));
   labError='';
   ask({key,provider,text:Lab.prompt(b.request,current),folder,smart:b.ai==='auto'},r=>{
    try{
     if(!r.ok){labError=r.reply;return}
     lab.save(Lab.build(r.reply,updateInfo.current,current));
    }catch(e){labError=AI.detail(e.message)}
    finally{fs.rmSync(folder,{recursive:true,force:true})}
   });
   return send(res,202,{ok:true});
  }
  if(current&&['candidate','promote'].includes(b.op)&&b.approved===true&&!children.size&&!queue.size&&current.revision===updateInfo.current){
   publishing=true;
   try{
    const api=P.client(b.token);delete b.token;
    const result=lab.save(await Lab.register(current,api,b.op==='promote'));
    if(result.registered)notify('check');
    return send(res,200,{ok:true});
   }catch(e){return send(res,400,{error:AI.detail(e.message)})}
   finally{publishing=false}
  }
  return send(res,400,{error:'試作の状態・承認・処理中の作業を確認してください'});
 }
 if(vps&&route==='/api/check-image'&&req.method==='GET'){
  const k=u.searchParams.get('stream'),id=u.searchParams.get('id');
  if(!Object.hasOwn(s.streams,k))return send(res,404,{error:'対象外'});
  try{const buf=screens.read(s.streams[k],id);res.writeHead(200,{'Content-Type':'image/png'});return res.end(buf)}
  catch{return send(res,404,{error:'比較画像なし'})}
 }
 if(vps&&route==='/api/vision-proof'&&req.method==='POST'){
  const b=await body(req),provider=b.ai;
  if(!AI.PROVIDERS.includes(provider)||!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'AIを選んでください'});
  if(broken||updating||publishing||children.size||queue.size)return send(res,409,{error:'作業中です。終了後にお試しください'});
  if(!ready(provider))return send(res,403,{error:readyError(provider)});
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-vision-')),proof=Vision.challenge(),pic=path.join(folder,'test.png');
  fs.writeFileSync(pic,proof.image,{mode:0o600});
  ask({key:'|vision',provider,folder,images:[pic],text:proof.prompt,smart:true},r=>{
   fs.rmSync(folder,{recursive:true,force:true});
   const matched=r.ok&&proof.match(r.reply);
   const result={matched,at:new Date().toISOString(),astra:provider==='chatgpt'&&!!s.astra,message:matched?'8マスの色と順番が一致しました':r.ok?'正解と一致しません：'+AI.detail(r.reply):r.reply};
   s.vision??={};s.vision[provider]=result;
   try{save()}catch{broken=true}
   send(res,200,result);
  });return;
 }
 if(req.method==='GET'&&route==='/api/generated-image'){const k=u.searchParams.get('stream'),id=u.searchParams.get('id');if(!Object.hasOwn(s.streams,k))return send(res,404,{error:'対象外'});const t=s.streams[k].turns.find(t=>t.kind==='image'&&t.status==='done'&&t.image?.id===id);if(!t)return send(res,404,{error:'画像なし'});try{const m=attachments.get(k,id);const buf=fs.readFileSync(path.join(dir,'attachments',m.id+'.bin'));if(m.kind!=='png'||buf.length!==m.size)return send(res,404,{error:'画像なし'});res.writeHead(200,{'Content-Type':'image/png'});return res.end(buf)}catch(_){return send(res,404,{error:'画像なし'})}}

 if(req.method==='GET'&&/^\/draft-view\/[a-f0-9]{48}$/.test(route)){const key=route.slice(12),local=localViews.get(key),html=local??tickets.get(key);if(html===null)return send(res,404,{error:'試遊期限切れ'});res.removeHeader('X-Frame-Options');res.setHeader('Content-Security-Policy',local!==null?Preview.localPolicy:Preview.policy);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
 if(route==='/api/attachment-file'&&req.method==='GET'){const k=u.searchParams.get('stream'),id=u.searchParams.get('id');if(!vps||!Object.hasOwn(s.streams,k||''))return send(res,404,{error:'対象外'});try{const x=attachments.image(k,id,u.searchParams.get('frame'));res.setHeader('Cache-Control','private, max-age=86400');res.writeHead(200,{'Content-Type':x.kind==='png'?'image/png':'image/jpeg'});return res.end(x.buf)}catch(_){return send(res,404,{error:'画像が見つかりません'})}}
 if(route==='/api/attachment-manage'&&req.method==='POST'){const b=await body(req);if(!vps||broken||updating||!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'対象外'});try{const usedIds=new Set(s.streams[b.stream].turns.flatMap(t=>[...(t.attachments||[]).map(a=>a.id),...(t.image?[t.image.id]:[]),...Object.values(t.variants||{}).map(x=>x.id)]));const gd=games?.get(b.stream);for(const a of gd?.get()?.attachments||[])usedIds.add(a.id);for(const id of gd?.usedAttachments(b.stream)||[])usedIds.add(id);if(b.op==='list')return send(res,200,{items:attachments.list(b.stream).map(a=>({...a,used:usedIds.has(a.id)}))});if(b.op==='delete'){if(occupied(b.stream)||usedIds.has(b.id))return send(res,409,{error:'使用済み資料は削除できません'});attachments.remove(b.stream,b.id);return send(res,200,{ok:true})}return send(res,400,{error:'対象外'})}catch(e){return send(res,400,{error:'資料管理に失敗しました'})}}
 if(route==='/api/attachment-video'&&req.method==='POST'){const k=u.searchParams.get('stream'),name=u.searchParams.get('name')||'';if(!vps||broken||updating||!Object.hasOwn(s.streams,k||''))return send(res,400,{error:'添付対象外'});
  // v0.9.0: the video is written straight to a private file (max 100MB), then a few frames are taken from it.
  const tmp=path.join(attachments.dir,'upload-'+crypto.randomUUID()+'.tmp');let size=0,failed=false;const out=fs.createWriteStream(tmp,{flags:'wx',mode:0o600});
  try{await new Promise((resolve,reject)=>{req.on('data',x=>{size+=x.length;if(size>100*1024*1024&&!failed){failed=true;reject(Error('動画は100MBまでです'));req.destroy()}});req.on('error',reject);out.on('error',reject);out.on('finish',resolve);req.pipe(out)});return send(res,200,await attachments.putVideo(k,name,tmp))}
  catch(e){out.destroy();try{fs.rmSync(tmp,{force:true})}catch(_){}return send(res,400,{error:String(e.message).slice(0,100)})}}
 if(route==='/api/attachment'&&req.method==='POST'){const b=await body(req,5700000);if(!vps||broken||updating||!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'添付対象外'});try{return send(res,200,attachments.put(b.stream,b))}catch(e){return send(res,400,{error:String(e.message).slice(0,100)})}}
 if(route==='/api/diagnostics'&&req.method==='POST'){const b=await body(req);const authentication=children.size||queue.size||publishing||updating?'not-checked':loggedIn()?'verified':'failed';const claude=children.size||queue.size||publishing||updating?null:claudeLogin(true);return send(res,200,{...require('./diagnostics.cjs').collect({version:VERSION,stateFile:file,dataDir:vps?dir:null,supervised,authentication,broken,active:children.size,queued:queue.size,limit:maxWorkers,publishing,updating,updatePhase:updateInfo.phase}),claude:claude?{installed:claude.installed,ok:claude.ok,method:claude.method}:'not-checked'})}
 if(route==='/api/state'&&req.method==='GET')return sendState(req,res,{version:VERSION,github:shared?.summary(),tunable:games?Object.keys(s.streams).filter(k=>{const v=R.locate(s.registry,k);return Multi.applies(s,k)&&!!(s.draftPages?.[k]||v.t.savedPreviewPath||R.preview(v.p,v.t).path)}):[],workbench:!!games,astra:vps?!!s.astra:undefined,streams:s.streams,registry:s.registry,labels:R.labels(s.registry),remaining:vps?null:M.MAX-used,projectSources:vps,implementation:trial?{job:trial.get()}:null,workers:{active:[...children.keys()],queued:[...queue.keys()],limit:maxWorkers,queueLimit},gameDraft:games?{waiting:Object.fromEntries(Object.keys(s.streams).map(k=>[k,implQ.list(k).length])),jobs:Object.fromEntries(Object.keys(s.streams).map(k=>[k,clientJob(k)])),publishing,draftPages:s.draftPages||{},history:Object.fromEntries(Object.keys(s.streams).filter(k=>Multi.applies(s,k)).map(k=>[k,games.get(k).history(k)])),files:Object.fromEntries(Object.keys(s.streams).map(k=>[k,(Multi.applies(s,k)?['auto',...G.files(s,k)]:[])]))}:null,broken,update:supervised?updateInfo:null,providers:{chatgpt:true,claude:children.size||queue.size?claudeCache.v.ok:claudeLogin().ok}});
 if(req.method==='POST'&&['/api/tune','/api/memory','/api/concept','/api/plan-check'].includes(route)){
  const b=await body(req,60000),k=b.stream,loc=R.locate(s.registry,k);
  if(!games||!loc||loc.t.archivedAt||broken||updating||publishing)return send(res,409,{error:'更新中、保存エラー、または対象外です'});
  try{
   if(route==='/api/memory'){
    if(b.op==='forget'){Core.forget(s,k,b.id);save()}
    const tab=s.streams[k];
    return send(res,200,{vision:s.vision||{},facts:Core.facts(s,k),notes:memo.list(k).slice(-10),stats:Core.stats(tab),waiting:implQ.list(k).length});
   }
   if(route==='/api/plan-check'){
    const v=spawnSync('codex',['--version'],{env,cwd:work,encoding:'utf8',timeout:4000});
    const version=v.stdout?.match(/\d+\.\d+\.\d+/)?.[0]||'不明';
    const enabled=!!s.astra;
    const response=await Astra.probe(env,work,enabled);
    return send(res,200,{...response,version,enabled});
   }
   if(route==='/api/concept'){
    const t=s.streams[k].turns.find(x=>x.id===b.turn&&x.concept&&x.status==='done'&&x.image);
    if(!t||![0,1,2].includes(b.index))return send(res,400,{error:'このタブの完成案を選んでください'});
    t.variants??={};
    if(!t.variants[b.index]){
     const image=Art.variant(attachments.image(k,t.image.id).buf,b.index);
     t.variants[b.index]=attachments.put(k,{name:'design-'+String.fromCharCode(65+b.index)+'.png',data:image.toString('base64')});save();
    }
    return send(res,200,t.variants[b.index]);
   }
   if(!Multi.applies(s,k))throw Error('このタブは試遊に対応していません');
   const j=games.get(k).get();
   if(['part-save','save'].includes(b.op)&&(syncing||occupied(k+'|impl')||implQ.list(k).length||['planned','review','running','queued','waiting'].includes(j?.status)))return send(res,409,{error:'実装の完了後に調整を確定してください'});
   const target=Projects.target(s,k),source=Projects.latest(dir,s,k),repo=Projects.repo(dir,target);
   const result=require('./tune.cjs').handle({b,s,dir:draftDir(),repo,source,target,tickets:ticketsFor(target),save});
   if(['part-save','save'].includes(b.op)&&!result.same)implNote(k,'画面の調整を非公開で保存しました',{phase:'info',preview:true});
   return send(res,200,result);
  }catch(e){return send(res,400,{error:/^(調整|画面|この|正式版|素材|画像|ファイル内容|変更量)/.test(e.message)?e.message:'画面や資料を準備できません。接続と保存状態を確認してください'})}
 }
 if(route==='/api/update/check'&&req.method==='POST'){if(!supervised)return send(res,409,{error:'更新管理が起動していません'});notify('check');return send(res,202,{ok:true})}
 if(route==='/api/update/apply'&&req.method==='POST'){const b=await body(req);if(!supervised||updating||broken||children.size||queue.size||publishing||Object.values(s.streams).some(v=>v.turns.some(t=>t.status==='running'))||updateInfo.phase!=='available'||!updateInfo.target||b.target!==updateInfo.target)return send(res,409,{error:'回答中または更新状況が変わりました'});save();updating=true;updateInfo={...updateInfo,phase:'applying',message:'更新準備中'};notify('apply',b.target);return send(res,202,{ok:true})}


 if(route==='/api/multi-release'&&req.method==='POST'){
  const b=await body(req);if(!games||!Multi.applies(s,b.stream)||broken||updating||children.size||queue.size||publishing)return send(res,409,{error:'処理中または対象外'});
  const target=Projects.target(s,b.stream);
  if(target?.localApp)return send(res,403,{error:'このアプリは非公開です'});
  const sourceRepo=Projects.repo(dir,target);const releases=Release.store(path.join(dir,target.id==='horror'?'multi-releases':'bakusoku-releases'));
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

 if(route==='/api/draft-history'&&req.method==='POST'){
  const b=await body(req),k=b.stream,loc=typeof k==='string'&&R.locate(s.registry,k);
  if(!games||!loc||loc.t.archivedAt||!Multi.applies(s,k)||broken||ending||updating||publishing)return send(res,409,{error:'このタブの履歴を開けません'});
  const tab=s.streams[k],folder=draftDir(),game=games.get(k);
  const H=require('./draft-history.cjs');
  try{
   if(b.op==='list'||b.op==='star'){
    const list=H.list(folder,k,tab.stars);
    if(b.op==='list'){
     for(const e of list.entries)if(e.image&&![tab.baseline?.image,tab.baseline?.previous].includes(e.image))delete e.image;
     return send(res,200,list);
    }
    if(!list.entries.some(e=>e.id===b.id)||typeof b.label!=='string'||b.label.length>50)return send(res,409,{error:'保存先と名前を確認してください'});
    const old=tab.stars;tab.stars={...old};
    if(b.label.trim())tab.stars[b.id]=b.label.trim();else delete tab.stars[b.id];
    try{save()}catch{tab.stars=old;broken=true;throw Error('保存できません')}
    return send(res,200,{ok:true});
   }
   if(!['plan','apply'].includes(b.op))return send(res,400,{error:'対象外'});
   const j=game.get();
   if(occupied(k)||occupied(k+'|impl')||implQ.list(k).length||j&&(!['accepted','failed','cancelled'].includes(j.status)||j.publishTrial?.status==='running'||j.auto&&!j.reported))return send(res,409,{error:'タブに未完了の作業があります。先に内容を確認してください'});
   const target=Projects.target(s,k),repo=Projects.repo(dir,target),{revision}=Projects.latest(dir,s,k),paths=Multi.catalog(repo,revision);
   const plan=H.plan(folder,k,b,{repo,revision,paths});
   const oldPage=s.draftPages?.[k]||R.preview(loc.p,loc.t).path;
   const present=p=>p&&(paths.includes(p)||plan.preview.some(c=>c.path===p));
   const pages=plan.preview.filter(c=>c.path.endsWith('.html'));
   const page=present(oldPage)?oldPage:present(R.preview(loc.p,loc.t).path)?R.preview(loc.p,loc.t).path:pages.length===1?pages[0].path:null;
   if(b.op==='plan'){
    let url=null;
    if(page)try{url=ticketsFor(target).issue(Multi.previewPage(repo,revision,paths,plan.preview,page,target.root))}catch{}
    return send(res,200,{url,page,affected:plan.affected,files:plan.files,token:plan.token});
   }
   const restored=H.apply(folder,k,b,plan);
   if(page){s.draftPages??={};s.draftPages[k]=page}
   else if(s.draftPages)delete s.draftPages[k];
   tab.restored=restored.id;
   delete tab.baseline;
   if(tab.adjustment)tab.adjustment={count:tab.adjustment.count,at:restored.accepted};
   implNote(k,restored.request+' に非公開版を戻しました。履歴から取り消せます。',{job:restored.id,phase:'done',preview:!!page});
   if(broken)return send(res,503,{error:'復元履歴は保存済みです。表示の保存に失敗したため再実行せず履歴を確認してください'});
   return send(res,200,{ok:true});
  }catch(e){return send(res,409,{error:/^(履歴|現在と|正式版|復元内容|保存時刻)/.test(e.message)?e.message:'履歴や基準版を照合できません。再読み込みして確認してください'})}
 }
 if(route==='/api/draft-preview'&&req.method==='POST'){
  const b=await body(req);if(!games||!Multi.applies(s,b.stream)||broken||updating||publishing)return send(res,409,{error:'処理中または対象外'});
  try{const target=Projects.target(s,b.stream),sourceRepo=Projects.repo(dir,target);const source=Projects.latest(dir,s,b.stream),paths=Multi.catalog(sourceRepo,source.revision),changes=Multi.overlay(draftDir(),b.stream);
   if(!changes.length&&!target.localApp){if(b.op==='inline')return send(res,200,{url:null});return send(res,400,{error:'非公開保存済みの変更がありません'})}
   for(const c of changes)Multi.working(sourceRepo,source.revision,paths,changes,c.path);
   const pages=[...new Set([...paths,...changes.map(c=>c.path)])].filter(p=>p.endsWith('.html'));
   if(b.op==='inline'){const located=R.locate(s.registry,b.stream),selected=s.draftPages?.[b.stream]||(target.localApp?'index.html':null);if(!located||located.t.archivedAt||!selected||!pages.includes(selected)||located.t.preferredOrientation==='none')return send(res,200,{url:null});return send(res,200,{url:ticketsFor(target).issue(Multi.previewPage(sourceRepo,source.revision,paths,changes,selected,target.root)),revision:source.revision})}
   if(!b.path)return send(res,200,{pages,changed:changes.filter(c=>c.path.endsWith('.html')).map(c=>c.path),selected:s.draftPages?.[b.stream]||null});
   if(b.op==='pin'){if(!pages.includes(b.path))return send(res,400,{error:'画面が見つかりません'});s.draftPages??={};s.draftPages[b.stream]=b.path;save();return send(res,200,{ok:true})}
   return send(res,200,{url:ticketsFor(target).issue(Multi.previewPage(sourceRepo,source.revision,paths,changes,b.path,target.root)),revision:source.revision});
  }catch(e){
   const why=/正式版との競合|継続編集の履歴競合/.test(e.message)?'未公開変更と正式版が競合しています。変更は保持しています。':
    /保存データ不一致|公開履歴不正/.test(e.message)?'未公開の履歴を照合できません。上書きせず停止しました。':
    /試遊サイズ上限|文字制限/.test(e.message)?'未公開の画面が試遊サイズの上限を超えています。':
    '未公開の画面を準備できません。対象のページと基準版を確認してください。';
   return send(res,400,{error:why})
  }
 }

 if(route==='/api/game-draft'&&req.method==='POST'){
 const b=await body(req);if(!games||!Multi.applies(s,b.stream)||broken||updating||occupied(b.stream+'|impl')||publishing)return send(res,409,{error:'対象外または処理中です'});
 const target=Projects.target(s,b.stream),sourceRepo=Projects.repo(dir,target),game=games.get(b.stream);const j=game.get();const read=(rev,f)=>G.read(sourceRepo,rev,f);const latest=()=>Projects.latest(dir,s,b.stream);
 try{
 if(b.op==='plan'){if(target.id!=='horror'&&b.file!=='auto')return send(res,400,{error:'対象外'});if(j)return send(res,409,{error:'現在の作業を履歴に保存してから開始してください'});const refs=attachments.resolve(b.stream,b.attachments);if(refs.length&&b.file!=='auto')return send(res,400,{error:'添付付き編集はAI自動対象を選択してください'});game.set({... (b.file==='auto'?{...Multi.plan(s,b,latest()),ai:b.ai==='claude'?'claude':'chatgpt'}:G.plan(s,b,latest(),read)),attachments:refs});return send(res,200,{ok:true})}
 if(!j||j.id!==b.id||j.stream!==b.stream||j.status==='waiting')return send(res,409,{error:'作業が変わりました'});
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
 if(!j||j.id!==b.id||j.stream!==b.stream||j.status==='waiting')return send(res,409,{error:'作業が変わりました'});
 if(b.op==='cancel'&&['planned','review'].includes(j.status)){trial.set({...j,status:'cancelled'});return send(res,200,{ok:true})}
 if(b.op==='accept'){trial.apply(b);return send(res,200,{ok:true})}
 if(b.op==='run'&&j.status==='planned'){if(!loggedIn())return send(res,403,{error:'ChatGPT認証を確認できません'});const source=L.context(s,b.stream,()=>L.readLatest(path.join(dir,'update-repo.git')));if(source.revision!==j.revision)return send(res,409,{error:'基準版が変わりました。取消して新規作業を作成してください'});const active=trial.set({...j,status:'running'});runTrial(active,source);return send(res,202,{ok:true})}
 return send(res,400,{error:'対象外の操作です'});
 }catch(e){const known=I.safeError(e);console.error('IMPLEMENTATION FAILURE '+(typeof b.op==='string'&&['plan','run','accept','cancel'].includes(b.op)?b.op:'unknown')+' '+(typeof e.code==='string'&&/^[A-Z0-9_]+$/.test(e.code)?e.code:'validation'));return send(res,400,{error:known});}
 }
 if(route==='/api/registry'&&req.method==='POST'){
 const b=await body(req,6100000);if(broken||updating||children.size||queue.size||publishing)return send(res,409,{error:'処理中または保存停止・更新中です'});
 if(b.op==='archive'&&(implQ?.list(b.tab)?.length||['running','queued','waiting'].includes(games?.get(b.tab)?.get()?.status)))return send(res,409,{error:'制作処理が終わってからアーカイブしてください'});
 try{
  const id='item-'+crypto.randomUUID(),next=structuredClone(s);
  const appOp=b.op==='app-add'||b.op==='app-import';
  if(appOp&&!games)throw Error('アプリの追加は本人用の制作AIで行えます');
  if(b.op==='app-import'){
   if(s.githubLinks?.[b.project])return send(res,409,{error:'接続済みのアプリはGitHubから読み込んでください。'});
   const project=s.registry.projects.find(p=>p.id===b.project);
   if(project?.tabs.some(t=>games.get(t.id).get()||implQ.list(t.id).length||games.get(t.id).history(t.id).length||Multi.activeSnapshots(draftDir(),t.id).length))throw Error('制作済みの変更を保護するため、別のアプリとして追加してください');
  }
  next.registry=R.change(s.registry,b,id);R.init(next);
  if(b.op==='app-import')require('./private-app.cjs').store(dir,b.project,b.html);
  const prior=s;s=next;
  try{save()}catch(e){s=prior;broken=true;throw e}
  return send(res,200,{ok:true,...(b.op==='app-add'?{project:id,tab:'main-'+id}:b.op==='tab-add'?{tab:id}:{})});
 }catch(e){return send(res,400,{error:broken?'保存失敗のため停止しました':e.code?'アプリを保存できませんでした':e.message})}
 }
 if(route==='/api/read'&&req.method==='POST'){const b=await body(req);if(!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'制作区分が不明です'});if(broken||updating)return send(res,409,{error:'保存停止または更新中です'});const latest=s.streams[b.stream].turns.at(-1);if(!latest||latest.id!==b.turnId||['running','queued'].includes(latest.status))return send(res,409,{error:'新しい返信があります'});const tab=s.streams[b.stream],old=tab.unreadIds;if(b.unreadCount!==undefined&&b.unreadCount!==(old?.length||0))return send(res,409,{error:'新しい返信があります'});tab.unread=false;tab.unreadIds=[];try{save()}catch(e){tab.unreadIds=old;tab.unread=true;broken=true;throw e};return send(res,200,{ok:true})}
 if(route==='/api/job-retry'&&req.method==='POST'){
  const b=await body(req);
  if(!games||broken||updating||publishing||queue.size>=queueLimit||!Multi.applies(s,b.stream)||occupied(b.stream+'|impl')||R.locate(s.registry,b.stream).t.archivedAt)return send(res,409,{error:'現在は再開できません'});
  const g=games.get(b.stream),j=g.get();
  if(!j||j.id!==b.id||j.flow!==1||!['failed','waiting'].includes(j.status))return send(res,409,{error:'作業が切り替わりました'});
  if(j.pending){g.archive();implQ.push(b.stream,j.pending);startNext(b.stream)}
  else{
   if(j.status==='waiting'){await probeWaiting(g,j);if(g.get().status==='waiting')return send(res,409,{error:g.get().phase})}
   else schedule(g,{...j,reported:false,retry:true,restarts:0,error:null,cancelRequested:false});
   implNote(b.stream,'途中保存から再開します',{phase:'info'});
  }
  return send(res,202,{ok:true});
 }
 if(route==='/api/chat-implement'&&req.method==='POST')return send(res,409,{error:'画面を再読み込みし、チャットから依頼してください'});
 if(route==='/api/worker-cancel'&&req.method==='POST'){const b=await body(req);if(!Object.hasOwn(s.streams,b.stream)||updating||broken)return send(res,400,{error:'対象外'});if(b.impl){const key=b.stream+'|impl',g=games?.get(b.stream),j=g?.get();if(!j||j.id!==b.id)return send(res,409,{error:'作業対象が変わりました'});if(j.status==='waiting'){g.set({...j,status:'cancelled'});implDone(b.stream);return send(res,200,{ok:true})}
 if(queue.get(key)?.id===b.id){queue.delete(key);g.set({...j,status:'cancelled'});implDone(b.stream);return send(res,200,{ok:true})}const p=children.get(key);if(!p)return send(res,409,{error:'実行中の実装なし'});stoppedTurns.add(b.id);g.set({...j,cancelRequested:true});if(p.pid&&p.exitCode==null&&p.signalCode==null)try{process.kill(-p.pid,'SIGKILL')}catch(_){}return send(res,202,{ok:true})}const q=queue.get(b.stream);if(q){if(q.id!==b.id)return send(res,409,{error:'作業対象が変わりました'});const g=games?.get(b.stream),j=g?.get(),t=s.streams[b.stream].turns.at(-1);if(j?.id===b.id&&j.status==='queued')g.set({...j,status:'cancelled'});else if(t?.id===b.id&&t.status==='queued'){t.status='cancelled';t.reply='待機を取り消しました';save()}else return send(res,409,{error:'待機状態不一致'});queue.delete(b.stream);setImmediate(drain);return send(res,200,{ok:true})}const p=children.get(b.stream);if(!p)return send(res,409,{error:'実行中の作業なし'});const job=games?.get(b.stream).get(),turn=s.streams[b.stream].turns.at(-1);if(!((job?.status==='running'&&job.id===b.id)||(turn?.status==='running'&&turn.id===b.id)))return send(res,409,{error:'作業対象が変わりました'});stoppedTurns.add(b.id);let killed=false;for(const q of [p,children.get(b.stream+'|2')])if(q)try{process.kill(-q.pid,'SIGKILL');killed=true}catch(_){}if(!killed){stoppedTurns.delete(b.id);return send(res,409,{error:'停止を確認できません'})}return send(res,202,{ok:true})}
 if(route==='/api/send'&&req.method==='POST'){
 const b=await body(req);if(broken||updating)return send(res,503,{error:updating?'更新中です':'保存に失敗したため停止中です'});
 if(!Object.hasOwn(s.streams,b.stream)||R.locate(s.registry,b.stream)?.t.archivedAt)return send(res,400,{error:'制作区分が不明、またはアーカイブ済みです'});
 if(/(?:github_pat_|gh[pousr]_)[a-zA-Z0-9_]{16,}/.test(b.message))return send(res,400,{error:'GitHubの認証情報はチャットに送れません。専用の接続欄を使ってください。'});
 const old=s.streams[b.stream].turns.find(t=>t.id===b.id);if(old)return send(res,200,{ok:true,duplicate:true});
 if(!vps&&used>=M.MAX)return send(res,429,{error:'今回の検証上限に到達しました'});
 const ai=Core.route(b.ai??'chatgpt',b.message,b.attachments?.length||/画像|写真/.test(b.message),b.ai==='auto'&&claudeLogin().ok,occupied(b.stream+'|impl')?games?.get(b.stream).get()?.ai:null);if(b.kind==='image'&&(!vps||ai!=='chatgpt'))return send(res,400,{error:'画像生成はChatGPTのみ対応です'});if(!['chatgpt','claude','both'].includes(ai))return send(res,400,{error:'AIの種類が不明です'});
 for(const pv of ai==='both'?AI.PROVIDERS:[ai])if(!ready(pv))return send(res,403,{error:readyError(pv)});
 if(occupied(b.stream)||publishing)return send(res,409,{error:'同じタブで処理中、または公開中です'});if(queue.size>=queueLimit)return send(res,429,{error:'待機枠が満員です'});
 let source=null;
 const target=Projects.target(s,b.stream);
 if(syncing&&target?.localApp&&!s.githubLinks?.[target.id])return send(res,409,{error:'GitHubの確認後にお試しください。'});
 if(shared&&target?.localApp&&s.githubLinks?.[target.id]){
  try{
   const result=await checkShared(b.stream,true);
   if(result.kind==='newer')return send(res,409,{error:'GitHubに新しい版があります。作業中の画面を残して送信を止めました。「非公開GitHub」で最新版を取り込んでください。'});
   if(result.kind==='conflict')return send(res,409,{error:'手元とGitHubの両方に変更があります。非公開GitHubで確認してください。'});
   if(result.kind==='in')return send(res,409,{error:'GitHubの変更を取り込みました。プレビューを確認してから送信してください。'});
   if(occupied(b.stream)||broken||updating||publishing||s.streams[b.stream].turns.some(t=>t.id===b.id))
    return send(res,409,{error:'このタブの状態が変わりました。内容を確認してください。'});
  }catch(e){return githubError(res,e)}
 }
 if(vps&&target){try{
  source=Projects.latest(dir,s,b.stream);
  if(source.localApp){
   const repo=Projects.repo(dir,Projects.target(s,b.stream)),changes=Multi.overlay(draftDir(),b.stream);
   const html=Multi.working(repo,source.revision,['index.html'],changes,'index.html');
   source.excerpt=require('./private-app.cjs').excerpt(html,b.message);source.truncated=source.excerpt.length<html.length;
  }
 }catch(e){
  const error=target.localApp?'アプリ本体と変更履歴を確認できません。元のデータを保持して停止しました。':
   target.id==='bakusoku'?'爆速YouTuberの取得に失敗しました。「その他 → 非公開GitHub」で接続と読み取り権限を確認してください。':
   e.message==='Source bundle exceeds limit'?'ゲームの正式資料が18万文字を超えました。依頼は送信していません。':
   '最新の正式資料を取得できませんでした。ゲームの資料とGitHubへの接続を確認してください。';
  return send(res,400,{error});
 }}
 let refs;try{refs=attachments.resolve(b.stream,b.attachments);
 if(!refs.length&&b.kind!=='image'&&b.reuse!==false)refs=attachments.resolve(b.stream,Attachments.references(s.streams[b.stream].turns,b.message))
 }catch(e){return send(res,400,{error:Attachments.reason(e)})}if(b.art&&!refs.some(a=>a.id===b.art.id&&['png','jpeg'].includes(a.kind)))return send(res,400,{error:'素材にする画像を添付してください'});
 const turns=s.streams[b.stream].turns;
 const intent=!b.kind&&games&&implQ&&Multi.applies(s,b.stream)&&ai!=='both'&&CI.intent(b.message);
 const prior=turns.findLast(t=>t.kind!=='impl');
 const previous=intent==='previous'&&prior&&!prior.kind&&!prior.implemented&&!prior.picks&&prior.status==='done'&&prior.reply&&!/制作AI|VPS|GitHub|追加課金/i.test(prior.user)?prior:null;
 if(intent==='previous'&&!previous)return send(res,409,{error:'このタブに未実装の相談が見つかりません。変更したいゲームの内容を具体的に書いてください'});
 const task=previous?CI.approved(previous):intent==='direct'?{request:b.message.trim(),items:[b.message.trim()]}:null;
 if(task){
  const current=games.get(b.stream).get();
  if(['planned','review'].includes(current?.status))return send(res,409,{error:'「公開・履歴」で現在の変更案を保存または取り消してください'});
  if(implQ.list(b.stream).length>=5)return send(res,429,{error:'実装の順番待ちが満員です'});
 }
 const wasUnread=s.streams[b.stream].unread;const r=M.prepare(s,b.stream,b.id,b.message);r.turn.status='queued';if(typeof b.page==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(b.page))r.turn.page=b.page;if(refs.length)r.turn.attachments=refs;if(source)r.turn.sourceRevision=source.revision;r.turn.ai=ai;
 if(!refs.length&&b.reuse!==false&&!b.kind&&!Attachments.declines(r.turn.user)&&(previous||/^(それで|そのまま|それを|その案で|その方向で|引き続き|続き|さっきの案|実装して|お願いします)/.test(r.turn.user))&&!/別の/.test(r.turn.user)){
  const last=s.streams[b.stream].turns.slice(0,-1).findLast(x=>!x.kind&&x.status==='done');
  if(last){r.turn.forImplementation=last.attachments?.filter(a=>['png','jpeg','video'].includes(a.kind)).map(a=>a.id)??last.forImplementation;
   if(last.target)r.turn.target=last.target;
   if(last.art)r.turn.art=last.art}
 }r.turn.smart=b.ai==='auto';Core.remember(s,b.stream,r.turn);
 if(b.target)r.turn.target=cleanTarget(b.target);
 if(b.art)r.turn.art={id:b.art.id,transparent:b.art.transparent===true};
 if(task){
  const t=r.turn;
  const images=t.forImplementation??refs.filter(a=>['png','jpeg','video'].includes(a.kind)).map(a=>a.id);
  Object.assign(t,{workOrder:true,implemented:true,status:'done',reply:'非公開の実装を依頼しました。'});
  if(previous)previous.implemented=true;
  try{
   save();
   implQ.push(b.stream,{turn:t.id,ai,smart:t.smart,art:t.art,target:t.target,images,...task,at:t.at});
  }catch{
   if(previous)delete previous.implemented;
   t.status='failed';t.reply='実装の待機記録を保存できませんでした';
   broken=true;try{save()}catch{}
   return send(res,503,{error:t.reply});
  }
  if(occupied(b.stream+'|impl')||implQ.list(b.stream).length>1||games.get(b.stream).get()?.status==='waiting')implNote(b.stream,'前の実装が終わったら始めます（順番待ち）',{phase:'wait'});
  setImmediate(()=>startNext(b.stream));
  return send(res,202,{ok:true});
 }
 if(b.kind==='image'){r.turn.kind='image';r.turn.concept=b.concept===true;r.turn.sprite=b.sprite===true}try{save()}catch(_){s.streams[b.stream].turns.pop();s.streams[b.stream].unread=wasUnread;broken=true;return send(res,503,{error:'保存できないため送信を中止しました'})}
 used++;enqueue(b.stream,r.turn.id,()=>{const turn=s.streams[b.stream].turns.find(t=>t.id===r.turn.id);if(!turn||turn.status!=='queued')throw Error('待機状態不一致');for(const pv of ai==='both'?AI.PROVIDERS:[ai])if(!ready(pv))throw Error(readyError(pv));turn.status='running';save();run(b.stream,turn,source)},error=>{const turn=s.streams[b.stream].turns.find(t=>t.id===r.turn.id);if(turn){turn.status='failed';turn.reply=error;M.markUnread(s.streams[b.stream],turn);save()}},ai==='both'?Math.min(2,maxWorkers):1);return send(res,202,{ok:true})
 }
 if(route==='/api/debate'&&req.method==='POST'){
 const b=await body(req);if(broken||updating)return send(res,503,{error:updating?'更新中です':'保存に失敗したため停止中です'});
 if(!Object.hasOwn(s.streams,b.stream))return send(res,400,{error:'制作区分が不明です'});
 const list=s.streams[b.stream].turns;if(list.find(t=>t.id===b.id))return send(res,200,{ok:true,duplicate:true});const base=list.at(-1);if(!base||base.id!==b.base||!Cmp.canDebate(base))return send(res,409,{error:'最新の「両方」の回答だけ話し合わせられます'});
 for(const pv of AI.PROVIDERS)if(!ready(pv))return send(res,403,{error:readyError(pv)});
 if(occupied(b.stream)||publishing)return send(res,409,{error:'同じタブで処理中、または公開中です'});if(queue.size>=queueLimit)return send(res,429,{error:'待機枠が満員です'});
 const r=M.prepare(s,b.stream,b.id,'（2つのAIで話し合い）'+(typeof b.how==='string'&&b.how.trim()?'\n進め方：'+b.how.trim().slice(0,1000):''));r.turn.status='queued';r.turn.ai='debate';r.turn.base=base.id;if(typeof b.how==='string'&&b.how.trim())r.turn.how=b.how.trim().slice(0,1000);try{save()}catch(_){list.pop();broken=true;return send(res,503,{error:'保存できないため中止しました'})}
 enqueue(b.stream,r.turn.id,()=>{const turn=list.find(t=>t.id===r.turn.id);if(!turn||turn.status!=='queued')throw Error('待機状態不一致');for(const pv of AI.PROVIDERS)if(!ready(pv))throw Error(readyError(pv));turn.status='running';save();run(b.stream,turn,null)},error=>{const turn=list.find(t=>t.id===r.turn.id);if(turn){turn.status='failed';turn.reply=error;M.markUnread(s.streams[b.stream],turn);save()}},Math.min(2,maxWorkers));return send(res,202,{ok:true})
 }
 return send(res,404,{error:'対象外の操作です'});
 }catch(_){if(!res.headersSent)send(res,400,{error:'操作できませんでした。入力・通信・保存状態を確認してください'});else res.end()}
});
srv.requestTimeout=15000;srv.headersTimeout=10000;
srv.listen(PORT,'127.0.0.1',()=>{console.log('Horror AI workspace '+VERSION+'\nPRIVATE PORT ONLY: '+PORT+'\n'+origin+(vps?'\nPairing information stored in private session file.':session.paired?'\n接続済み：既存のブラウザで開いてください':'\n接続コード（本人のみ・15分有効）: '+pair)+'\nDo not share the code or auth files. No requests until you press send.');notify('ready')});
srv.on('error',()=>{console.error('Server could not start. Check port 8765.');process.exit(1)});
function shutdown(){ending=true;login.cancel();for(const p of children.values())try{process.kill(-p.pid,'SIGKILL')}catch(_){};try{M.recover(s);save();fs.rmSync(work,{recursive:true,force:true})}catch(_){};process.exit(0)}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
