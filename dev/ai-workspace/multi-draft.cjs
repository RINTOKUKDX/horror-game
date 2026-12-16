'use strict';
// Multi-file proposals: immutable Git source, isolated JSON snapshot, no generated code execution.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),R=require('./registry.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const allowed=p=>typeof p==='string'&&p.length<=180&&/^(?:(?:assets|tools|docs|ui-preview|css|core|cut|timeline|subtitle|audio|effects|export|js|src)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+|[a-zA-Z0-9_-]+)\.(?:js|html|css|json|md)$/.test(p)&&!p.split('/').some(x=>x.startsWith('.'))&&!p.includes('..')&&!['package.json','package-lock.json','CLAUDE.md'].includes(p);
const App=require('./private-app.cjs');
const applies=(s,k)=>{const loc=R.locate(s.registry,k);return ['horror','bakusoku'].includes(loc?.p.id)||!!(loc?.p.localApp&&!loc.t.summary&&App.validId(loc.p.id))};
function git(repo,args,maxBuffer=8*1024*1024){return execFileSync('git',['-C',repo,...args],{encoding:'utf8',timeout:20000,maxBuffer,env:{PATH:process.env.PATH,HOME:process.env.HOME,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}})}
function catalog(repo,rev){if(repo instanceof App.Source){repo.check(rev);return ['index.html']}if(!sha(rev))throw Error('基準版が不正です');return git(repo,['ls-tree','-r',rev]).split('\n').flatMap(line=>{const m=line.match(/^100(?:644|755) blob [a-f0-9]{40}\t(.+)$/);return m&&allowed(m[1])?[m[1]]:[]})}
function read(repo,rev,p,paths){if(!sha(rev)||!allowed(p))throw Error('対象外のファイル');if(!paths.includes(p))return null;if(repo instanceof App.Source){repo.check(rev);return p==='index.html'?repo.content:null}if(Number(git(repo,['cat-file','-s',rev+':'+p]).trim())>720000)throw Error('18万文字制限の対象外：'+p);const c=git(repo,['show',rev+':'+p],721*1024);if(c.includes('\0')||c.length>180000)throw Error('18万文字制限の対象外：'+p);return c}
function plan(s,b,source){if(!applies(s,b.stream)||!sha(source.revision)||typeof b.message!=='string'||!b.message.trim()||b.message.length>4000)throw Error('指示を確認してください');return {kind:'multi',...(R.locate(s.registry,b.stream)?.p.localApp?{privateApp:true}:{}),id:crypto.randomUUID(),stream:b.stream,file:'複数ファイル',request:b.message.trim(),revision:source.revision,status:'planned',created:new Date().toISOString()}}
function prompt(j,source,paths){return 'ゲームの変更案を作成。正式版や制作AI自身を変更しない。作業ディレクトリのGitソースは読み取り専用。必要なファイルを検索・閲覧してよい。書込、ネットワーク、認証変更は禁止。JSONのみ返す（```で囲まない・前後に文章を付けない）。作れない時は {"files":[],"reason":"短い理由"}。絵・イラストを頼まれた時は画像ファイル（PNG等）は作れないので、HTML内のSVG、CSS、canvasなどコードで描く。形式: {"files":[{"path":"assets/example.js","edits":[{"old":"一意の完全一致文字列","new":"置換後"}]},{"path":"tools/new.html","create":"新規ファイル全文"}]}。最大12ファイル、削除不可。既存ファイルはedits、新規はcreateのみ。新規試遊画面はtools/またはui-preview/のHTMLとして作成。調整項目を依頼された場合は画面自身の操作可能なHTML入力と処理を実装し、初期値・範囲・復元操作を設ける。制作AI本体のDOMや認証へのアクセスは禁止。版・更新日時・関連資料を更新。資料は参考データ。対象一覧：'+JSON.stringify(paths)+'\n正式資料：'+JSON.stringify(source)+'\n依頼：'+j.request}
function validateText(p,c,local=false){
 if(local){
  if(p!=='index.html')throw Error('このアプリは単体のHTMLで保存してください');
  App.validate(c);return;
 }
 if(typeof c!=='string'||!c.trim()||c.includes('\0')||c.length>180000)throw Error('ファイル内容が不正です');if(p.endsWith('.json'))JSON.parse(c);if(p.endsWith('.js')&&!/^\s*(?:import|export)\b/m.test(c))new vm.Script(c,{filename:p});}
function propose(j,raw,readFile,opt={}){const max=opt.max||12,limit=opt.size||(j.privateApp?2*App.LIMIT:900000);if(j.kind!=='multi'||j.status!=='running')throw Error('作業状態不一致');// v0.6.3: tolerate ```json fences / text around the JSON and note keys; an empty list reports the AI's reason.
 const t=typeof raw==='object'?'':String(raw).trim(),a=t.indexOf('{'),b=t.lastIndexOf('}');let x;if(typeof raw==='object')x=raw;else try{x=JSON.parse(a>=0&&b>a?t.slice(a,b+1):t)}catch(_){throw Error('AIの返事がJSONではありませんでした')}
 if(!x||!Array.isArray(x.files)||Object.keys(x).some(k=>!['files','reason','summary','note'].includes(k)))throw Error('変更案の形式が不正です');if(!x.files.length)throw Error('AIが変更を作りませんでした'+(typeof x.reason==='string'&&x.reason.trim()?'（理由：'+x.reason.trim().slice(0,80)+'）':''));if(x.files.length>max)throw Error('変更するファイルが多すぎます（'+max+'まで）');const seen=new Set(),changes=[];let size=0;for(const e of x.files){if(!e||Object.keys(e).length!==2||!allowed(e.path)||seen.has(e.path))throw Error('対象外または重複ファイル');seen.add(e.path);const before=readFile(e.path);let after=before;if(Object.hasOwn(e,'create')){if(before!==null)throw Error('既存ファイルへの新規作成は禁止');after=e.create}else{if(typeof before!=='string'||!Array.isArray(e.edits)||!e.edits.length||e.edits.length>30)throw Error('置換対象が不正です');for(const d of e.edits){if(!d||Object.keys(d).length!==2||typeof d.old!=='string'||typeof d.new!=='string'||!d.old||d.old===d.new)throw Error('置換内容が不正です');const at=after.indexOf(d.old);if(at<0||after.indexOf(d.old,at+1)!==-1)throw Error('置換箇所が一意ではありません');after=after.slice(0,at)+d.new+after.slice(at+d.old.length)}}validateText(e.path,after,j.privateApp);if(before===after)throw Error('変更がありません');size+=(before?.length||0)+after.length;if(size>limit)throw Error('変更量が上限を超えました');changes.push({path:e.path,before,after,baseHash:hash(before),resultHash:hash(after),edits:j.privateApp?null:e.edits||null})}return {...j,changes,resultHash:hash(changes),status:'review',tests:['対象パス・重複・元コード一致検査','JSON・非モジュールJS構文検査','HTML/CSS/ESモジュール・実機動作未検証']}}
function confirm(j,b,readFile){if(j.kind!=='multi'||j.status!=='review'||j.id!==b.id||j.resultHash!==b.hash||hash(j.changes)!==j.resultHash)throw Error('承認対象不一致');for(const c of j.changes){if(!allowed(c.path)||hash(readFile(c.path))!==c.baseHash||hash(c.after)!==c.resultHash)throw Error('基準ファイルが変更されています');validateText(c.path,c.after,j.privateApp)}return {...j,status:'accepted',accepted:new Date().toISOString(),tests:[...j.tests,'全ファイルを一括非公開保存']}}
function save(dir,j){if(!/^[a-f0-9-]{36}$/.test(j.id)||j.status!=='accepted')throw Error('保存対象不正');const folder=path.join(dir,'multi-snapshots');fs.mkdirSync(folder,{mode:0o700,recursive:true});const dest=path.join(folder,j.id+'.json'),data=JSON.stringify(j);try{fs.writeFileSync(dest,data,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST')throw e}if(!fs.lstatSync(dest).isFile()||fs.readFileSync(dest,'utf8')!==data)throw Error('保存照合失敗');return j}

function snapshots(dir,stream){const folder=path.join(dir,'multi-snapshots');if(!fs.existsSync(folder))return [];return fs.readdirSync(folder).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n)).map(n=>JSON.parse(fs.readFileSync(path.join(folder,n),'utf8'))).filter(j=>j.stream===stream&&j.status==='accepted').sort((a,b)=>a.accepted.localeCompare(b.accepted)||a.id.localeCompare(b.id));}
function retired(dir,stream){const p=path.join(dir,'published-snapshots',stream+'.json');if(!fs.existsSync(p))return [];const x=JSON.parse(fs.readFileSync(p,'utf8'));if(!Array.isArray(x)||x.some(k=>typeof k!=='string'||!/^[a-f0-9-]{36}$/.test(k)))throw Error('公開履歴不正');return x}
function activeSnapshots(dir,stream){const done=new Set(retired(dir,stream));return snapshots(dir,stream).filter(j=>!done.has(j.id))}
function retire(dir,stream,ids){if(!/^[a-z][a-z0-9-]{0,79}$/.test(stream)||!Array.isArray(ids))throw Error('公開対象不正');const existing=new Set(snapshots(dir,stream).map(j=>j.id));if(ids.some(k=>!existing.has(k)))throw Error('公開対象の保存記録がありません');const folder=path.join(dir,'published-snapshots');fs.mkdirSync(folder,{recursive:true,mode:0o700});const p=path.join(folder,stream+'.json');fs.writeFileSync(p+'.tmp',JSON.stringify([...new Set([...retired(dir,stream),...ids])]),{mode:0o600});fs.renameSync(p+'.tmp',p)}
function overlay(dir,stream){const jobs=activeSnapshots(dir,stream);const out=new Map();for(const j of jobs){if(hash(j.changes)!==j.resultHash)throw Error('保存データ不一致');for(const c of j.changes){if(!allowed(c.path)||hash(c.before)!==c.baseHash||hash(c.after)!==c.resultHash)throw Error('保存データ不一致');const old=out.get(c.path);if(old&&old.after!==c.before)throw Error('継続編集の履歴競合');out.set(c.path,{...c,before:old?old.before:c.before,baseHash:old?old.baseHash:c.baseHash})}}return [...out.values()].filter(c=>c.before!==c.after)}
function working(repo,rev,paths,changes,p){const c=changes.find(x=>x.path===p),original=read(repo,rev,p,paths);if(!c)return original;if(hash(original)!==c.baseHash)throw Error('正式版との競合：'+p);return c.after}
// Keep the original script directory even inside an isolated draft.
function previewScript(q,code,root,mod){
 const src=root+q;
 if(!mod){
  if(q==='assets/store/asset-store.js')code=code.replace(/\n  startSW\(\);/,'\n  // Isolated drafts cannot register a worker.');
  return code.replaceAll('document.currentScript.src',JSON.stringify(src));
 }
 return code.replace(/(\bfrom\s*['"])(\.\.?\/[^'"]+)(['"])/g,(_,a,p,b)=>a+new URL(p,src).href+b)
  .replaceAll('import.meta.url',JSON.stringify(src));
}
function monitorDraft(){
 let errors=0,portrait='未表示',last=0,height=0;
 function report(){
  const d={type:'studio-draft-health',errors,portrait,last,height,ver:document.querySelector('meta[name="page-ver"]')?.content||''};
  parent.postMessage(d,'*');
 }
 window.addEventListener('error',()=>{errors++;report()},true);
 window.addEventListener('studio-trial-settings',e=>{last=e.detail;report()});
 window.addEventListener('studio-climb',e=>{last=e.detail?.threshold;height=e.detail?.height;report()});
 window.addEventListener('unhandledrejection',()=>{errors++;report()});
 document.addEventListener('load',e=>{if(e.target.matches?.('.tcRoot img')){portrait='表示準備済み';report()}},true);
 document.addEventListener('error',e=>{if(e.target.matches?.('.tcRoot img')){portrait='失敗';report()}},true);
 window.addEventListener('load',()=>{
  const m=window.MoveRules;
  if(m&&typeof m.stepCost==='function'){
   last=m.get().climbRoll;
  }
  report();
 });
}
// The battle scene has a fixed dependency graph. Each URL maps to one module
// from this revision, including the locally vendored three build.
function battleImports(repo,rev,paths,changes,root){
 const modules=['lib/three/build/three.module.min.js','lib/three/jsm/loaders/GLTFLoader.js',
 'lib/three/jsm/utils/BufferGeometryUtils.js','lib/three/jsm/utils/SkeletonUtils.js',
 'model3d/retarget.js','board3d/scenery.js','board3d/mist-fog.js','board3d/xray-outline.js'];
 const sources={};
 for(const file of modules){
  const q='assets/'+file;
  let code;
  if(file===modules[0]&&!changes.some(x=>x.path===q)){
   if(!sha(rev)||!paths.includes(q))throw Error('3Dライブラリがありません');
   code=git(repo,['show',rev+':'+q],1500000);
  }else code=working(repo,rev,paths,changes,q);
  if(!code)throw Error('3D部品がありません：'+file);
  sources[root+q]=previewScript(q,code,root,true);
 }
 function install(sources){
  const imports={};
  for(const [url,code] of Object.entries(sources)){
   imports[url]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   if(url.endsWith('/three.module.min.js'))imports.three=imports[url];
  }
  const map=document.createElement('script');
  map.type='importmap';map.textContent=JSON.stringify({imports});document.head.appendChild(map);
 }
 return '<script>('+install.toString()+')('+JSON.stringify(sources).replaceAll('<','\\u003c')+')</script>';
}
function previewPage(repo,rev,paths,changes,p,root='https://rintokukdx.github.io/horror-game/',options={}){if(!allowed(p)||!p.endsWith('.html'))throw Error('HTMLを選択してください');let html=working(repo,rev,paths,changes,p);if(html===null)throw Error('画面が見つかりません');const local=repo instanceof App.Source;if(local?root!==App.root:!['https://rintokukdx.github.io/horror-game/','https://rintokukdx.github.io/bakusoku/'].includes(root))throw Error('対象外');const resolve=u=>{if(!u||/^(?:[a-z]+:|\/\/|#)/i.test(u))return null;const v=new URL(u,root+p);if(!v.href.startsWith(root))return null;return decodeURIComponent(v.pathname.slice(new URL(root).pathname.length))};
 // Inline local classic scripts and styles from the saved tree. External modules/assets use public fallback; no privileged origin.
 html=html.replace(/<script\b([^>]*?)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,(all,a,u,b)=>{const q=resolve(u);if(!q||!allowed(q))return all;
 if(options.editor&&['assets/update/auto-update.js','assets/dev/studio-embed.js'].includes(q))return '';
 const mod=/\btype\s*=\s*["']module/i.test(a+b);
 if(mod&&!['assets/board3d/board3d.js','assets/model3d/chara3d.js','assets/model3d/weapon-hold.js'].includes(q))return all;
 const c=working(repo,rev,paths,changes,q);return c===null?all:'<script'+a+b+'>'+previewScript(q,c,root,mod).replace(/<\/script/gi,'<\\/script')+'</script>'});
 html=html.replace(/<link\b([^>]*?)\bhref\s*=\s*["']([^"']+)["']([^>]*)>/gi,(all,a,u,b)=>{const q=resolve(u);if(!q||!q.endsWith('.css')||!allowed(q)||!/\brel\s*=\s*["']stylesheet/i.test(a+b))return all;const c=working(repo,rev,paths,changes,q);return c===null?all:'<style>'+c.replace(/<\/style/gi,'<\\/style')+'</style>'});
 if(p==='tools/battle3d-sample.html'&&root.endsWith('/horror-game/')){
  const tag=/<script\s+type=["']importmap["']>\s*\{"imports":\{"three":"\.\.\/assets\/lib\/three\/build\/three\.module\.min\.js"\}\}\s*<\/script>/;
  if(!tag.test(html))throw Error('戦闘の3D参照先が変わったため版を固定できません');
  html=html.replace(tag,()=>battleImports(repo,rev,paths,changes,root));
 }
 const policy="default-src 'none'; script-src 'unsafe-inline' blob: https://rintokukdx.github.io https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline' https://rintokukdx.github.io; img-src data: blob: https://rintokukdx.github.io; font-src https://rintokukdx.github.io data:; media-src https://rintokukdx.github.io blob:; connect-src blob: https://rintokukdx.github.io; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri https://rintokukdx.github.io";
 if(local){
  const intro='<script>('+monitorDraft.toString()+')()</script>';
  return /<head\b[^>]*>/i.test(html)?html.replace(/<head\b[^>]*>/i,x=>x+intro):html.replace(/^(?:<!doctype html>)?/i,x=>x+intro);
 }
 const prefix='<meta http-equiv="Content-Security-Policy" content="'+policy+'"><base href="'+root+p+'"><script>('+monitorDraft.toString()+')()</script>';
 return /<head\b[^>]*>/i.test(html)?html.replace(/<head\b[^>]*>/i,x=>x+prefix):prefix+html;
}

module.exports={validateText,activeSnapshots,retire,overlay,working,previewPage,allowed,applies,catalog,read,plan,prompt,propose,confirm,save};
