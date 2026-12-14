'use strict';
// Isolated front-end experiments only. No server, login, updater, workflows, or production data in the lab.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {hash}=require('./studio-core.cjs'),R=require('./registry.cjs'),M=require('./state.cjs');
const allow=['ui.css','chat-format.js','attachment-ui.js','impl-list-ui.js','ai-choice-ui.js','registry-ui.js','studio-layout.js','tune-ui.js','studio-tools.js'];
const base='vps-studio-preview',prefix='dev/ai-workspace/';
const source=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const sha=x=>/^[0-9a-f]{40}$/.test(x);
function prompt(request,prior){
 const files=['ui.css'];
 if(/添付|画像|資料|写真/.test(request))files.push('attachment-ui.js');
 if(/実装|一覧/.test(request))files.push('impl-list-ui.js');
 if(/管理|並べ替え|タブ/.test(request))files.push('registry-ui.js');
 if(/調整|試遊|配置/.test(request))files.push('tune-ui.js','studio-layout.js');
 if(/AI|切替|記録/.test(request))files.push('ai-choice-ui.js','studio-tools.js');
 if(/書式|チャット|表示/.test(request))files.push('chat-format.js');
 return 'スマホ専用の制作AIの画面だけを改善。外部通信・データ取得・認証・更新管理変更・既存機能の無効化は禁止。依頼文をコードに転記しない。指定ファイル内の一意な文字列を置換し、必ずJSONだけを返す。形式 {"edits":[{"file":"ui.css","old":"現在の該当箇所","new":"変更後"}]}。変更できなければ {"reason":"理由"}。\\n依頼：'+request+'\n参照HTML：'+source('index.html')+'\n対象：'+JSON.stringify(Object.fromEntries(files.map(f=>[f,prior?.files[f]??source(f)])));
}
function build(reply,revision,prior){
 let obj;
 try{obj=JSON.parse(reply.slice(reply.indexOf('{'),reply.lastIndexOf('}')+1))}catch{throw Error('試作の変更形式を読み取れません')}
 if(!Array.isArray(obj.edits)||!obj.edits.length||obj.edits.length>16)throw Error(String(obj.reason||'変更は1〜16箇所までです').slice(0,150));
 const files={...prior?.files},edits=[...(prior?.edits||[])];
 for(const {file,old,new:value} of obj.edits){
  if(!allow.includes(file)||typeof old!=='string'||!old||typeof value!=='string'||value===old||value.length>12000)throw Error('画面部品以外の変更、または変更量が対象外です');
  if(/(?:github_pat_|gh[pousr]_|sk-[a-z\d-]{10,}|https?:|@import|url\s*\(|fetch\s*\(|sendBeacon|XMLHttpRequest|WebSocket|\.cookie\b|localStorage|sessionStorage|indexedDB|document\.write|\.innerHTML|eval\s*\(|new Function|\/api\/|<script)/i.test(value))throw Error('通信・保存・機密情報を含む可能性があるため停止しました');
  const input=files[file]??source(file),at=input.indexOf(old);
  if(at<0||input.indexOf(old,at+1)!==-1)throw Error('試作の変更位置が一致しません');
  const out=input.slice(0,at)+value+input.slice(at+old.length);
  if(!out.trim()||out.length>90000)throw Error('試作のサイズが上限を超えました');
  if(file.endsWith('.js'))new vm.Script(out,{filename:file});
  else if(out.split('{').length!==out.split('}').length)throw Error('スタイルの括弧が一致しません');
  files[file]=out;edits.push({file,old,new:value});
 }
 const id=crypto.randomUUID();
 return {id,revision,created:new Date().toISOString(),files,edits,digest:hash({id,revision,files})};
}
function mock(j){
 const s=M.fresh();
 R.locate(s.registry,'evidence').t.preview={path:'',mode:'none'};
 s.streams.evidence.turns=[{id:'studio-sample-0001',at:new Date().toISOString(),ai:'chatgpt',user:'この画面の見た目を調整したい',status:'done',reply:'試作画面です。\\n[実装一覧]\\n✔ ボタンの配置を調整\\n[/実装一覧]'.replaceAll('\\n','\n')}];
 const data={...s,labels:R.labels(s.registry),version:'試作',projectSources:false,workbench:true,providers:{chatgpt:true,claude:true},remaining:null,workers:{active:[],queued:[],limit:2},gameDraft:{jobs:{},draftPages:{},history:{},files:{evidence:['auto']}}};
 // No real requests or cookies. An opaque, allow-scripts-only iframe contains the copy.
 const shim='<script>window.fetch=async p=>new Response(JSON.stringify(p==="/api/state"?'+JSON.stringify(data)+':{error:"試作では保存・送信できません"}),{status:p==="/api/state"?200:403});</script>';
 const scripts=[];
 const html=source('index.html').replace(/<link\b[^>]+>/gi,'').replace(/<script defer src="\/([a-z-]+\.js)\?[^"]+"><\/script>/g,(_,file)=>{
  const js=j.files[file]??source(file);
  scripts.push('<script>'+js.replace(/<\/script/gi,'<\\/script')+'\n</script>');return '';
 });
 return html.replace('</head>',()=>'<style>'+(j.files['ui.css']??source('ui.css')).replace(/<\/style/gi,'<\\/style')+'</style></head>')
 .replace('</body>',()=>shim+scripts.join('')+'</body>');
}
function store(dir){
 const filename=path.join(dir,'studio-lab.json');
 const get=()=>{
  if(!fs.existsSync(filename))return null;
  const j=JSON.parse(fs.readFileSync(filename,'utf8'));
  if(!j)return null;
  if(!Object.keys(j.files).every(f=>allow.includes(f))||j.digest!==hash({id:j.id,revision:j.revision,files:j.files}))throw Error('試作の内容が一致しません');
  return j;
 };
 function save(j){
  fs.writeFileSync(filename+'.tmp',JSON.stringify(j),{mode:0o600});fs.renameSync(filename+'.tmp',filename);return j;
 }
 return {get,save};
}
function summary(j){
 if(!j)return null;
 const {id,digest,edits,created,branch,commit,registered,revision}=j;
 return {id,digest,edits,created,branch,commit,registered,canPublish:sha(revision)};
}
// Publish only the reviewed diff to a new candidate branch. Promotion requires
// a second approval, matching head, identical file contents and a successful CI.
async function register(j,api,promote){
 if(!sha(j.revision)||!Object.keys(j.files).every(f=>allow.includes(f)))throw Error('稼働版のコミットを確認できません');
 const head=async ref=>(await api('GET','/git/ref/heads/'+ref)).object.sha;
 const branch='studio-ui-'+j.id;
 const current=await head(base);
 if(j.commit&&current===j.commit)return {...j,registered:true};
 if(current!==j.revision)throw Error('制作AIに新しい版があります。更新後に試作を作り直してください');
 if(!promote){
  if(j.commit)return j;
  const info=await api('GET','/git/commits/'+current);
  const tree=await api('POST','/git/trees',{base_tree:info.tree.sha,tree:Object.entries(j.files).map(([file,content])=>({path:prefix+file,mode:'100644',type:'blob',content}))});
  const commit=(await api('POST','/git/commits',{tree:tree.sha,message:'Studio UI candidate '+j.id,parents:[current]})).sha;
  if(!sha(commit))throw Error('試作登録に失敗しました');
  await api('POST','/git/refs',{ref:'refs/heads/'+branch,sha:commit});
  return {...j,commit,branch};
 }
 if(!sha(j.commit)||await head(branch)!==j.commit)throw Error('試験版が変わりました');
 const runs=await api('GET','/actions/workflows/studio-regression.yml/runs?event=push&head_sha='+j.commit);
 const run=runs.workflow_runs?.find(x=>x.head_sha===j.commit&&x.head_branch===branch);
 if(!run||run.conclusion!=='success')throw Error('試験版の総合CIが合格するまで更新できません');
 for(const [file,text] of Object.entries(j.files)){
  const x=await api('GET','/contents/'+prefix+file+'?ref='+j.commit);
  if(x.encoding!=='base64'||Buffer.from(x.content,'base64').toString('utf8')!==text)throw Error('登録済み試作の照合に失敗しました');
 }
 if(await head(base)!==current)throw Error('新版と競合したため停止しました');
 await api('PATCH','/git/refs/heads/'+base,{sha:j.commit,force:false});
 if(await head(base)!==j.commit)throw Error('登録確認が完了していません');
 return {...j,registered:true};
}
module.exports={prompt,build,mock,store,summary,register};
