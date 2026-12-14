'use strict';
// Agent loop (v0.8.0): the implementing AI works directly on a private copy of the game (the work folder),
// then the studio checks the result (syntax + the screen opened in a phone-sized headless browser with a screenshot)
// and hands problems back to the same AI to fix, up to ROUNDS times. The original (Git) is never touched;
// the finished copy becomes the same "変更案" (changes) the old JSON way produced, so saving, preview and publish stay as before.
// ChatGPT (Codex): may edit and run commands inside the work folder only (workspace-write sandbox, no network).
// Claude: may read and edit files inside the work folder only (no commands); the studio runs the checks for it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const ROUNDS=3,MAX_FILES=40,CHECK_DIR='.studio-check';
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
function snapshot(folder){const out=new Map();walk(folder,'',out);return out}
function walk(root,rel,out){for(const e of fs.readdirSync(path.join(root,rel),{withFileTypes:true})){const p=rel?rel+'/'+e.name:e.name;if(e.name.startsWith('.')||e.isSymbolicLink())continue;if(e.isDirectory())walk(root,p,out);else if(e.isFile()&&/\.(?:js|html|css|json|md)$/.test(e.name)){const st=fs.statSync(path.join(root,p));if(st.size<=720*1024)out.set(p,fs.readFileSync(path.join(root,p),'utf8'))}}}
// Compare the work folder with the starting copy. Returns {files (old JSON shape), ignored, removed}.
function collect(folder,before,allowed,skip=[]){
 const after=snapshot(folder),files=[],ignored=[],removed=[];
 for(const [p,c] of after){const old=before.get(p);if(old===c)continue;if(!allowed(p)||skip.includes(p)){ignored.push(p);continue}
  if(old===undefined)files.push({path:p,create:c});else files.push({path:p,edits:[{old,new:c}]})}
 for(const p of before.keys())if(!after.has(p))removed.push(p);
 return {files,ignored,removed};
}
// Fast checks the studio can always do: syntax of the changed files.
function syntax(folder,paths){const out=[];for(const p of paths){let c;try{c=fs.readFileSync(path.join(folder,p),'utf8')}catch(_){continue}
 try{if(p.endsWith('.json'))JSON.parse(c);else if(p.endsWith('.js')&&!/^\s*(?:import|export)\b/m.test(c))new vm.Script(c,{filename:p});else if(p.endsWith('.html'))for(const [i,m] of [...c.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*type\s*=\s*["'](?:module|importmap|application\/json|text\/template)["'])[^>]*>([\s\S]*?)<\/script>/gi)].entries())new vm.Script(m[1],{filename:p+'#script'+(i+1)})}catch(e){out.push(p+'：構文エラー（'+String(e.message).split('\n')[0].slice(0,160)+'）')}}
 return out}
// Screen check in a separate process (agent-check.cjs) so a hanging page cannot stop the studio.
function screen(folder,page,mode,timeout=60000){return new Promise(resolve=>{
 if(!page)return resolve({status:'skipped',reason:'確かめる画面がありません'});
 const out=path.join(folder,CHECK_DIR);fs.mkdirSync(out,{recursive:true,mode:0o700});const result=path.join(out,'result.json');try{fs.rmSync(result,{force:true})}catch(_){}
 let done=false;const p=spawn(process.execPath,[path.join(__dirname,'agent-check.cjs'),folder,page,mode||'portrait',result],{stdio:['ignore','ignore','pipe'],detached:true,env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_PATH:process.env.NODE_PATH||'',...(process.env.PLAYWRIGHT_BROWSERS_PATH||fs.existsSync('/opt/pw-browsers')?{PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH||'/opt/pw-browsers'}:{})}});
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
 l.push('作る→試す→直す：'+r.rounds+'回');if(r.left?.length)l.push('残った問題：\n'+r.left.slice(0,5).map(x=>'  - '+x).join('\n'));return l}
const id=()=>crypto.randomBytes(6).toString('hex');
module.exports={ROUNDS,MAX_FILES,CHECK_DIR,command,canRun,firstPrompt,fixPrompt,reviewPrompt,snapshot,collect,syntax,screen,problems,report,id};

// The whole loop: AI round -> checks -> fix round(s) -> result. Pure of the studio state, so it can be tested with fake CLIs.
// o: {folder,before,provider,text,images,page,mode,request,env,allowed,skipped,deadline,stopped(),onChild(p,first),limited(t),label}
// Resolves {status:'done'|'failed'|'fallback', files, ignored, removed, rounds, check, left, summary, error}
function loop(o){return new Promise(resolve=>{
 let round=0,reviewed=false,summary='',check=null,left=[],finished=false;
 const end=x=>{if(finished)return;finished=true;resolve({rounds:round,check,left,summary,...x})};
 const result=()=>{const d=collect(o.folder,o.before,o.allowed,o.skipped||[]);if(!d.files.length)return end({status:'failed',error:'AIが変更を作りませんでした'+(summary.trim()?'（AIの答え：'+summary.trim().slice(-300)+'）':'')});end({status:'done',...d})};
 function step(text,images){
  if(o.stopped())return end({status:'failed',error:'停止しました'});if(Date.now()>o.deadline)return result();
  round++;const c=require('./astra.cjs').wrap(command(o.provider,images),o.astra);let out='',tail='',over=false,timedOut=false,closed=false;
  const p=spawn(c.cmd,c.args,{env:{...o.env,...c.env},cwd:o.folder,stdio:['pipe','pipe','pipe'],detached:true});o.onChild(p,round===1);
  const stop=()=>{try{process.kill(-p.pid,'SIGKILL')}catch(_){}};
  const timer=setTimeout(()=>{timedOut=true;stop()},Math.max(60000,Math.min(15*60000,o.deadline-Date.now())));
  p.stdout.setEncoding('utf8');p.stdout.on('data',x=>{out+=x;if(out.length>300000){over=true;stop()}});
  p.stderr.setEncoding('utf8');p.stderr.on('data',x=>{tail=(tail+x).slice(-4000)});
  p.stdin.on('error',()=>{});p.stdin.end(text);
  const closedOnce=async ok=>{if(closed)return;closed=true;clearTimeout(timer);
   if(o.stopped())return end({status:'failed',error:'停止しました'});
   if(out.trim()&&!/^確認OK/.test(out.trim()))summary=out.trim();
   const d=collect(o.folder,o.before,o.allowed,o.skipped||[]),changed=d.files.map(f=>f.path);
   if(!ok&&o.astra&&o.provider==='chatgpt')return end({status:'failed',error:require('./ai-runner.cjs').failureMessage(o.provider,out+'\n'+tail,timedOut)});
   if(!ok&&!changed.length){
    if(o.limited(out+'\n'+tail))return end({status:'failed',error:'limit',tail});
    if(round===1&&!timedOut)return end({status:'fallback',tail});
    return end({status:'failed',error:timedOut?'timeout':o.label+'が途中で止まりました'+(tail.trim()?'（'+tail.trim().split('\n').pop().slice(0,160)+'）':''),tail});
   }
   const html=o.page&&fs.existsSync(path.join(o.folder,o.page))?o.page:changed.find(x=>x.endsWith('.html'))||null;
   const syn=syntax(o.folder,changed),scr=await screen(o.folder,html,o.mode,o.screenTimeout);
   check={syntax:syn,screen:scr};left=problems(syn,scr);
   const shotRel=scr.status==='ok'&&scr.shot?path.relative(o.folder,scr.shot):null,img=shotRel&&o.provider==='chatgpt'?[scr.shot]:[];
   if(left.length&&round<ROUNDS)return step(fixPrompt(left,shotRel,o.provider),img);
   if(!left.length&&shotRel&&!reviewed&&round<ROUNDS&&changed.length){reviewed=true;return step(reviewPrompt(o.request,shotRel,o.provider),img)}
   result();
  };
  p.on('error',()=>closedOnce(false));p.on('close',code=>closedOnce(code===0&&!over&&!timedOut));
 }
 try{step(o.text,o.images||[])}catch(e){end({status:'failed',error:String(e.message).slice(0,160)})}
})}
module.exports.loop=loop;
