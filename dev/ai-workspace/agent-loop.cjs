'use strict';
// Agent loop (v0.8.0): the implementing AI works directly on a private copy of the game (the work folder),
// then the studio checks the result (syntax + the screen opened in a phone-sized headless browser with a screenshot)
// and hands problems back to the same AI to fix, in bounded stages. The original (Git) is never touched;
// the finished copy becomes the same "変更案" (changes) the old JSON way produced, so saving, preview and publish stay as before.
// ChatGPT (Codex): may edit and run commands inside the work folder only (workspace-write sandbox, no network).
// Claude: may read and edit files inside the work folder only (no commands); the studio runs the checks for it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const AI=require('./ai-runner.cjs'),Core=require('./studio-core.cjs');
const ROUNDS=4,MAX_FILES=40,CHECK_DIR='.studio-check';
const CODEX_PREFIX=['-c','forced_login_method="chatgpt"','-c','approval_policy="never"'];

// Command for one agent round. images: absolute paths (screenshots) inside the work folder.
function command(provider,images=[]){
 if(provider==='chatgpt')return {cmd:'codex',args:[...CODEX_PREFIX,'exec','--sandbox','workspace-write','--skip-git-repo-check','--ephemeral',...images.flatMap(p=>['--image',p]),'-'],env:{}};
 if(provider==='claude')return {cmd:'claude',args:['-p','--output-format','text','--restricted','--strict-mcp-config','--no-session-persistence','--tools','Read,Grep,Glob,Edit,Write','--permission-mode','acceptEdits'],env:{DISABLE_AUTOUPDATER:'1'}};
 throw Error('AIの種類が不明です');
}
const canRun=p=>p==='chatgpt';
function rules(provider){return ['【作業のしかた】','- 作業フォルダ（今いるフォルダ）はゲームの非公開コピーです。ファイルを直接書き換えて実装してください。正式版（原本）には影響しません。','- フォルダの外のファイルは読まない・書かない。ネットワークは使えません。',canRun(provider)?'- コマンド（node --check、node で小さな確認スクリプトを動かす等）で自分の変更を試してよい。確認用に作った一時ファイルは最後に消す。':'- コマンドは使えません。変更後は制作AIが自動で構文検査と画面の撮影を行い、問題があれば知らせます。','- 削除はできません（不要になったファイルはそのまま残す）。package.json・CLAUDE.md は変更しない。','- 変更できる場所：assets/ tools/ docs/ ui-preview/ などのテキストファイル（.js .html .css .json .md）。画像ファイル（PNG等）は作れないので、絵はSVG・CSS・canvasなどコードで描く。','- 新しい試遊画面は tools/ か ui-preview/ のHTMLとして作り、入口HTMLは1つにまとめる。','- '+CHECK_DIR+'/ フォルダは制作AIの検査用です。変更しないでください。','- 終わったら、何を変えたかを短い日本語の箇条書きで答えてください（最後の答えはそのまま本人に見せます）。作れない時は、その理由を短く書いてください。'].join('\n')}
function firstPrompt(base,provider){return rules(provider)+'\n\n'+base}
function fixPrompt(problems,shot,provider){return rules(provider)+'\n\n【検査で見つかった問題】あなたが作業フォルダで行った変更を制作AIが検査したところ、次の問題がありました。原因を調べて直してください。\n'+problems.map(x=>'- '+x).join('\n')+(shot?'\n画面の撮影：'+shot+'（スマホ縦横に合わせた大きさ。見た目も依頼どおりか確認してください）':'')}
function reviewPrompt(request,shot,provider){return rules(provider)+'\n\n【見た目の確認】あなたが作った画面をスマホの大きさで開いて撮影しました：'+shot+'\n依頼：'+String(request).slice(0,2000)+'\n画像を見て、依頼どおりに見えるか確かめてください。崩れ・はみ出し・文字の重なり・何も映っていない等があればファイルを直してください。問題がなければ何も変更せず「確認OK」とだけ答えてください。'}

// Snapshot of the text files the AI may change: path -> content.
function snapshot(folder,local=false){const out=new Map();walk(folder,'',out,local);return out}
function walk(root,rel,out,local){for(const e of fs.readdirSync(path.join(root,rel),{withFileTypes:true})){const p=rel?rel+'/'+e.name:e.name;if(e.name.startsWith('.')||e.isSymbolicLink())continue;if(e.isDirectory())walk(root,p,out,local);else if(e.isFile()&&/\.(?:js|html|css|json|md)$/.test(e.name)){const st=fs.statSync(path.join(root,p));if(local&&p==='index.html'&&st.size>require('./private-app.cjs').MAX_BYTES)throw Error('単体HTMLの容量上限を超えました');
 if((local&&p==='index.html')||st.size<=720*1024)out.set(p,fs.readFileSync(path.join(root,p),'utf8'))}}}
// Compare the work folder with the starting copy. Returns {files (old JSON shape), ignored, removed}.
function collect(folder,before,allowed,skip=[],local=false){
 const after=snapshot(folder,local),files=[],ignored=[],removed=[];
 for(const [p,c] of after){const old=before.get(p);if(old===c)continue;if(!allowed(p)||skip.includes(p)){ignored.push(p);continue}
  if(old===undefined)files.push({path:p,create:c});else files.push({path:p,edits:[{old,new:c}]})}
 for(const p of before.keys())if(!after.has(p))removed.push(p);
 return {files,ignored,removed};
}
// Fast checks the studio can always do: syntax of the changed files.
function syntax(folder,paths){const out=[];for(const p of paths){let c;try{c=fs.readFileSync(path.join(folder,p),'utf8')}catch(_){continue}
 try{if(p.endsWith('.html'))for(const m of c.matchAll(/<script\b[^>]*type\s*=\s*["']module["'][^>]*>([\s\S]*?)<\/script>/gi))moduleSyntax(m[1]);
 if(p.endsWith('.js')&&/^\s*(?:import|export)\b/m.test(c))moduleSyntax(c);
 else if(p.endsWith('.json'))JSON.parse(c);else if(p.endsWith('.js')&&!/^\s*(?:import|export)\b/m.test(c))new vm.Script(c,{filename:p});else if(p.endsWith('.html'))for(const [i,m] of [...c.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*type\s*=\s*["'](?:module|importmap|application\/json|text\/template)["'])[^>]*>([\s\S]*?)<\/script>/gi)].entries())new vm.Script(m[1],{filename:p+'#script'+(i+1)})}catch(e){out.push(p+'：構文エラー（'+String(e.message).split('\n')[0].slice(0,160)+'）')}}
 return out}
function moduleSyntax(code){
 const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:code,encoding:'utf8',timeout:4000,env:{PATH:process.env.PATH}});
 if(r.status!==0)throw Error((r.stderr||'').match(/SyntaxError:.*/)?.[0]||'モジュールの構文を確認できません');
}
// Screen check in a separate process (agent-check.cjs) so a hanging page cannot stop the studio.
function screen(folder,page,mode,timeout=60000,extra={}){return new Promise(resolve=>{
 if(!page)return resolve({status:'skipped',reason:'確かめる画面がありません'});
 const checks=path.join(folder,CHECK_DIR);
 fs.mkdirSync(checks,{recursive:true,mode:0o700});
 if(fs.lstatSync(checks).isSymbolicLink())throw Error('検査先が不正です');
 const out=fs.mkdtempSync(path.join(checks,'run-')),result=path.join(out,'result.json');
 let done=false;const p=spawn(process.execPath,[path.join(__dirname,'agent-check.cjs'),folder,page,mode||'portrait',result,extra.project||'horror',JSON.stringify(extra.prior||{})],{stdio:['ignore','ignore','pipe'],detached:true,env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_PATH:process.env.NODE_PATH||'',...(process.env.PLAYWRIGHT_BROWSERS_PATH||fs.existsSync('/opt/pw-browsers')?{PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH||'/opt/pw-browsers'}:{})}});
 let err='';p.stderr.setEncoding('utf8');p.stderr.on('data',x=>{err=(err+x).slice(-2000)});
 const timer=setTimeout(()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}finish('timeout')},timeout);
 function finish(why){if(done)return;done=true;clearTimeout(timer);let r=null;try{r=JSON.parse(fs.readFileSync(result,'utf8'))}catch(_){}
  resolve(r||{status:'error',reason:why==='timeout'?'画面の検査が時間内に終わりませんでした':'画面の検査を実行できませんでした'+(err?'（'+err.trim().split('\n').pop().slice(0,120)+'）':'')})}
 p.on('error',()=>finish('error'));p.on('close',()=>finish('close'));
})}
// Problems worth sending back to the AI (not the "browser missing" kind).
function problems(syn,scr){return [...syn,...(scr&&scr.status==='ok'?scr.errors||[]:[])].slice(0,20)}
function report(r){const l=[];l.push(r.syntax.length?'✖ 構文検査：'+r.syntax.length+'件の問題':'✔ 構文検査');
 const s=r.screen||{};if(s.status==='ok')l.push((s.errors?.length?'✖':'✔')+' 画面を開いて撮影（'+(s.mode==='landscape'?'横':'縦')+'）'+(s.errors?.length?'：エラー'+s.errors.length+'件':'：エラーなし'));else l.push('－ 画面の検査：'+(s.reason||'できませんでした'));
 if(s.related?.length)l.push('関連画面：'+s.related.join('、'));
 for(const v of s.views||[])l.push(v.width+'×'+v.height+'：操作 '+v.passed+'件・読込 '+v.ms+'ms'+(v.hints?.length?'／要確認 '+v.hints.slice(0,2).join('、'):''));
 l.push('作る→試す→直す：'+r.rounds+'回');if(r.left?.length)l.push('残った問題：\n'+r.left.slice(0,5).map(x=>'  - '+x).join('\n'));return l}
const id=()=>crypto.randomBytes(6).toString('hex');
module.exports={ROUNDS,MAX_FILES,CHECK_DIR,command,canRun,firstPrompt,fixPrompt,reviewPrompt,snapshot,collect,syntax,screen,problems,report,id};


function call(o,provider,text,images,first,read=false){
 return new Promise(resolve=>{
  const raw=read?AI.command(provider,images,{read:true}):command(provider,images);
  const c=require('./astra.cjs').wrap(raw,o.astra,o.smart);
  const p=spawn(c.cmd,c.args,{env:{...o.env,...c.env},cwd:o.folder,stdio:['pipe','pipe','pipe'],detached:true});
  let out='',tail='',over=false,timedOut=false,closed=false;
  const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch{}};
  try{o.onChild(p,first)}catch(e){stop();throw e}
  const timer=setTimeout(()=>{timedOut=true;stop()},Math.max(1,Math.min(o.roundTimeout||15*60000,o.deadline-Date.now())));
  p.stdout.setEncoding('utf8');p.stdout.on('data',x=>{out+=x;if(out.length>300000){over=true;stop()}});
  p.stderr.setEncoding('utf8');p.stderr.on('data',x=>{tail=(tail+x).slice(-4000)});
  p.stdin.on('error',()=>{});p.stdin.end(text+(c.stdinSuffix||''));
  function close(ok){
   if(closed)return;closed=true;clearTimeout(timer);
   resolve({ok:ok&&!over&&!timedOut,out:out.trim(),tail,timedOut});
  }
  p.on('error',e=>{tail=e.code;close(false)});p.on('close',code=>close(code===0));
 });
}
async function loop(o){
 const batches=o.batches?.length?o.batches:[[]];
 let {index=0,phase='make',rounds=0,repairs=0,left=[],last='',summary='',reviewed=false,provider=o.provider,handed=false,timeouts=0,proposal=false}=o.resume||{};
 let check=null,first=true,reviewer='',baseline=null;
 const diff=()=>collect(o.folder,o.before,o.allowed,o.skipped||[],o.privateApp);
 function result(status,error,extra={}){return {status,error,rounds,repairs,left,summary,check,baseline,provider,reviewer,...extra}}
 function save(){
  const d=diff();
  if(d.files.length>MAX_FILES)throw Error('一度の変更は40ファイルまでです');
  o.checkpoint?.(d.files,{index,phase,rounds,repairs,left,last,summary,reviewed,provider,handed,timeouts,proposal});
  return d;
 }
 const progress=label=>o.progress?.({phase:label,rounds,repairs,step:Math.min(index+1,batches.length),steps:batches.length,ai:provider});
 const allowedCalls=batches.length+7;
 let shots=[];
 try{
  while(true){
   if(o.stopped())return result('failed','停止しました');
   if(Date.now()>=o.deadline||rounds>=allowedCalls)return result('failed','作業時間または試行回数に達しました。途中保存から再開できます');
   const d=diff(),changed=d.files.map(x=>x.path);
   if(phase==='check'){
    progress('動作検査');
    const html=o.page&&fs.existsSync(path.join(o.folder,o.page))?o.page:changed.find(x=>x.endsWith('.html'))||null;
    const syn=syntax(o.folder,changed);
    const scr=syn.length?{status:'skipped',reason:'構文を修正中'}:await screen(o.folder,html,o.mode,o.screenTimeout,{project:o.project,prior:o.prior?.page===html?o.prior:null});
    if(!syn.length&&o.strict&&scr.status==='ok'){
     const related=relatedPages(o.before,changed,html);
     scr.related=[];
     for(const p of related){
      if(o.stopped())return result('failed','停止しました');
      const s=await screen(o.folder,p,o.mode,o.screenTimeout,{project:o.project});
      if(s.status!=='ok')return result('failed',s.reason||'関連画面を確認できません');
      scr.related.push(p);
      scr.errors.push(...s.errors.map(e=>p+'：'+e));
     }
    }
    if(o.stopped())return result('failed','停止しました');
    check={syntax:syn,screen:scr};left=problems(syn,scr);
    if(o.strict){
     if(d.removed.length)left.push('削除禁止のファイルを復元してください：'+d.removed.slice(0,5).join('、'));
     if(d.ignored.length)left.push('対象外の編集を戻してください：'+d.ignored.slice(0,5).join('、'));
     for(const x of o.verify?.(d,html)||[])left.push(x);
     if(html&&!syn.length&&scr.status!=='ok')return result('failed',scr.reason||'画面検査を実行できません');
    }
    if(scr.views?.length)baseline={page:html,steps:scr.views[0].steps,ids:scr.views[0].ids};
    shots=scr.shot?[scr.shot]:[];
    if(left.length){
     const signature=Core.hash([left,d.files]);
     if(last===signature||repairs>=ROUNDS)return result('failed','検査で問題が残りました。変更前の状態を維持しました');
     last=signature;phase='repair';save();continue;
    }
    if(!d.files.length)return result('failed','AIが変更を作りませんでした'+(summary?'（'+summary.slice(-300)+'）':''));
    if(!reviewed&&(shots.length||o.reviewer?.(provider,d.files))){phase='review';continue}
    return result('done','',d);
   }
   const repairing=phase==='repair',reviewing=phase==='review';
   const other=reviewing&&o.reviewer?.(provider,d.files);
   const who=other||provider;
   const hint=check?.screen?.views?.flatMap(v=>v.hints).slice(0,8)||[];
   let text=o.text,images=o.images||[];
   if(repairing){
    progress('修正・再検査');
    text=fixPrompt(left,shots[0]&&path.relative(o.folder,shots[0]),provider)+'\n依頼：'+o.request;
    images=shots;
   }else if(reviewing){
    progress(other?'別のAIで検査':'見た目を比較');
    images=[...shots,...(o.previous?[o.previous]:[]),...(o.reference||[]).slice(0,2)];
    const paths=images.map(x=>path.relative(o.folder,x));
    text=(other?'別のAIが作った変更の独立検査です。変更禁止。問題なしなら「確認OK」、修正が必須なら「要修正：」に続けて具体的な根拠と箇所だけを答える。依頼：'+o.request+'\n対象：'+JSON.stringify(changed):reviewPrompt(o.request,paths[0],provider))
     +'\n画像は今回の画面、'+(o.previous?'前回の画面、':'')+'添付があれば参考画像の順。前回からの意図しない変更や参考画像との相違を確認する。'+JSON.stringify(paths)+'\n確認候補：'+JSON.stringify(hint);
   }else{
    progress('実装');
    if(batches[index].length)text+='\n工程 '+(index+1)+'/'+batches.length+'。今回の変更は次の項目だけ。前の工程で完了した部分を保持。\n'+JSON.stringify(batches[index]);
    if(o.resume||timeouts||handed)text+='\n途中再開。作業フォルダの変更状況を確認し、完了済みの変更を繰り返さない。';
    if(index>0&&!batches[index].some(x=>/画像|素材|見た目|デザイン|参考|配色/.test(x)))images=[];
   }
   if(proposal&&!other){
    progress('変更案を検査');
    text+='\n【読み取り専用の変更案】直接編集の代わりにファイルを読み、JSONのみで変更を返す。形式 {"files":[{"path":"tools/new.html","create":"新しい内容"},{"path":"assets/a.js","edits":[{"old":"一意の一致箇所","new":"変更後の内容"}]}]}。変更不要なら確認OK。';
   }
   const r=await call(o,who,text,images,first,!!other||proposal);first=false;rounds++;
   if(o.stopped())return result('failed','停止しました');
   if(!r.ok){
    const limited=o.limited(r.tail+'\n'+r.out)||r.tail.includes('通常枠待機：');
    if(limited){
     if(!other&&!handed&&o.switchTo?.(provider)){
      provider=provider==='chatgpt'?'claude':'chatgpt';handed=true;save();continue;
     }
     // A limit is not evidence of a completed edit. Never resume straight into saving.
     if(reviewing)phase='check';
     save();
     return result('failed','limit',{tail:r.tail,limitedProvider:who});
    }
    if(r.timedOut&&!reviewing&&timeouts++<1&&changedSince(o,d)){save();continue}
    if(o.strict&&!proposal&&rounds===1&&!r.timedOut&&/sandbox|workspace-write|read.only file system/i.test(r.tail)&&Core.hash(d.files)===Core.hash(diff().files)){
     proposal=true;save();continue;
    }
    if(rounds===1&&!r.timedOut&&!o.astra&&!diff().files.length&&!o.strict)return result('fallback','',{tail:r.tail});
    return result('failed',AI.failureMessage(who,r.tail||r.out,r.timedOut));
   }
   if(proposal&&!other&&!/^確認OK/.test(r.out)){
    const current=snapshot(o.folder,o.privateApp);
    const proposed=require('./multi-draft.cjs').propose({kind:'multi',status:'running',privateApp:o.privateApp},r.out,p=>current.get(p)??null);
    for(const row of proposed.changes){
     if(!o.allowed(row.path)||o.skipped?.includes(row.path))throw Error('変更案に対象外のファイルがあります');
     const file=path.join(o.folder,row.path);
     fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
     if(fs.realpathSync(path.dirname(file))!==path.dirname(file))throw Error('変更先を確認できません');
     if(fs.existsSync(file)&&(fs.realpathSync(file)!==file||fs.statSync(file).nlink!==1))throw Error('変更先が不正です');
     fs.writeFileSync(file,row.after,{flag:row.before===null?'wx':'w',mode:0o600});
    }
    r.out='読み取り専用の変更案を検査しました';
   }
   if(other){
    reviewer=who;
    if(!r.out)return result('failed','別のAIの検査結果がありません');
    if(!/^確認OK/.test(r.out)){left=[r.out.slice(0,1100)];phase='repair';reviewed=true;save();continue}
   }
   if(!other&&r.out&&!/^確認OK/.test(r.out))summary=r.out.slice(-1500);
   if(reviewing)reviewed=true;
   if(repairing)repairs++;
   if(!reviewing&&!repairing)index++;
   const now=diff();
   if(reviewing&&Core.hash(now.files)===Core.hash(d.files)&&!now.removed.length&&!now.ignored.length)return result('done','',now);
   phase=index<batches.length?'make':'check';save();
  }
 }catch(e){return result('failed',AI.detail(e.message)||'実装検査に失敗しました')}
}
function changedSince(o,d){
 const x=collect(o.folder,o.before,o.allowed,o.skipped||[],o.privateApp);
 return x.files.length&&Core.hash(d.files)!==Core.hash(x.files);
}
function relatedPages(before,changed,primary){
 const list=new Set(changed.filter(p=>p.endsWith('.html')&&p!==primary));
 const sources=new Set(changed.filter(p=>/\.(?:js|css)$/.test(p)&&before.has(p)));
 if(sources.size)for(const [p,html] of before){
  if(!p.endsWith('.html')||p===primary)continue;
  for(const m of html.matchAll(/(?:src|href)\s*=\s*["']([^"'?#]+)/gi)){
   if(sources.has(path.posix.join(path.posix.dirname(p),m[1]))){list.add(p);break}
  }
 }
 return [...list].slice(0,2);
}
module.exports.relatedPages=relatedPages;
module.exports.loop=loop;
