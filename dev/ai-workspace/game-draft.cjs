'use strict';
// Real source proposal: fixed repository and explicit per-tab file scope.
// AI returns literal replacements; only this component writes isolated drafts.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),R=require('./registry.cjs');
const scopes=Object.freeze({'horror-main':['assets/haptic/haptic.js'],'battle':['assets/battle/enemy-brain.js','assets/battle/hp-bars.js','assets/battle/target-cycle.js']});
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function files(s,k){return R.locate(s.registry,k)?.p.id==='horror'&&Object.hasOwn(scopes,k)?scopes[k].slice():[]}
function read(repo,revision,file){if(!sha(revision)||!Object.values(scopes).flat().includes(file))throw Error('対象外のファイルです');
 const buf=execFileSync('git',['-C',repo,'show',revision+':'+file],{timeout:15000,maxBuffer:128000,env:{PATH:process.env.PATH,HOME:process.env.HOME,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}});
 const content=buf.toString('utf8');if(!content||content.includes('\u0000')||!Buffer.from(content).equals(buf)||content.length>24000)throw Error('ファイルを確認できません');return content;
}
function plan(s,b,source,readFile){if(!files(s,b.stream).includes(b.file)||!sha(source.revision)||typeof b.message!=='string'||!b.message.trim()||b.message.length>2000)throw Error('対象・指示を確認してください');
 const before=readFile(source.revision,b.file);return {id:crypto.randomUUID(),stream:b.stream,file:b.file,request:b.message.trim(),revision:source.revision,before,baseHash:hash(before),status:'planned',created:new Date().toISOString()};
}
function prompt(j,source){return 'ゲームの実ファイルの変更案を作る。正式版は変更しない。ツール、コマンド、ファイル書込、ネットワークは禁止。JSONのみ {"edits":[{"old":"元コードに一度だけ現れる完全一致文字列","new":"置換後"}]} を返す。1〜8件、空のoldは禁止。依頼範囲外の変更・削除・外部通信・認証処理は禁止。部品版を必要に応じ更新。正式資料は参考データ：'+JSON.stringify(source)+'\n対象：'+j.file+'\n元ソース：'+j.before+'\n依頼：'+j.request}
function propose(j,raw){if(j.status!=='running'||hash(j.before)!==j.baseHash)throw Error('基準データ不一致');let x;try{x=JSON.parse(raw.trim())}catch(_){throw Error('AI出力の形式が不正です')}
 if(!x||Object.keys(x).length!==1||!Array.isArray(x.edits)||!x.edits.length||x.edits.length>8)throw Error('変更案の形式が不正です');
 let after=j.before;const diff=[];
 for(const e of x.edits){if(!e||Object.keys(e).length!==2||typeof e.old!=='string'||typeof e.new!=='string'||!e.old||e.old.length>8000||e.new.length>8000||e.old===e.new||e.new.includes('\u0000'))throw Error('変更範囲が不正です');const at=after.indexOf(e.old);if(at<0||after.indexOf(e.old,at+1)!==-1)throw Error('変更箇所を一意に特定できません');after=after.slice(0,at)+e.new+after.slice(at+e.old.length);diff.push({old:e.old,new:e.new});}
 if(after===j.before||after.length>40000)throw Error('変更がないか大きすぎます');
 new vm.Script(after,{filename:path.basename(j.file)}); // compile only; never execute
 return {...j,after,diff,resultHash:hash(after),status:'review',tests:['指定ファイル1件','元コード完全一致置換','JavaScript構文検査合格','生成コード未実行・実機動作未検証']};
}
function confirm(j,b,latest){if(!j||j.status!=='review'||j.id!==b.id||j.resultHash!==b.hash||!scopes[j.stream]?.includes(j.file)||!/^[a-f0-9-]{36}$/.test(j.id)||hash(j.before)!==j.baseHash||hash(j.after)!==j.resultHash)throw Error('承認対象不一致');if(hash(latest)!==j.baseHash)throw Error('対象ファイルが更新されています。新しい変更案が必要です');
 const checked=propose({...j,status:'running'},JSON.stringify({edits:j.diff}));if(checked.after!==j.after)throw Error('変更内容不一致');return {...j,status:'accepted',accepted:new Date().toISOString()};
}
function store(dir,stream=null){fs.mkdirSync(dir,{recursive:true,mode:0o700});const meta=path.join(dir,stream?'job-'+stream+'.json':'job.json');let j=null;function set(x){if(stream&&x.stream!==stream)throw Error('作業対象不一致');fs.writeFileSync(meta+'.tmp',JSON.stringify(x),{mode:0o600});fs.renameSync(meta+'.tmp',meta);j=x;return x}
 if(fs.existsSync(meta)){j=JSON.parse(fs.readFileSync(meta,'utf8'));if(['running','queued'].includes(j.status))set({...j,status:'interrupted'})}
 const historyDir=path.join(dir,'history');fs.mkdirSync(historyDir,{mode:0o700,recursive:true});
 function archive(){if(!j||!['accepted','cancelled','failed','interrupted'].includes(j.status)||j.publishTrial?.status==='running'||!/^[a-f0-9-]{36}$/.test(j.id))throw Error('作業を終了できません');const dest=path.join(historyDir,j.id+'.json'),value=JSON.stringify(j);try{fs.writeFileSync(dest,value,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST')throw e}if(!fs.lstatSync(dest).isFile()||fs.readFileSync(dest,'utf8')!==value)throw Error('履歴保存内容不一致');fs.unlinkSync(meta);j=null;return true}
 function usedAttachments(stream){return fs.readdirSync(historyDir).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n)).map(n=>JSON.parse(fs.readFileSync(path.join(historyDir,n),'utf8'))).filter(j=>j.stream===stream).flatMap(j=>(j.attachments||[]).map(a=>a.id))}
 function history(stream){return fs.readdirSync(historyDir).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n)).slice(-100).map(n=>JSON.parse(fs.readFileSync(path.join(historyDir,n),'utf8'))).filter(x=>x.stream===stream).map(x=>({id:x.id,file:x.file,status:x.status,created:x.created,resultHash:x.resultHash,publishTrial:x.publishTrial?.status||null})).sort((a,b)=>b.created.localeCompare(a.created))}
 return {get:()=>j,set,usedAttachments,archive,history,apply:(b,latest)=>{const next=confirm(j,b,latest),folder=path.join(dir,j.id);try{fs.mkdirSync(folder,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}if(!fs.lstatSync(folder).isDirectory())throw Error('作業領域不一致');const dest=path.join(folder,path.basename(j.file));try{fs.writeFileSync(dest,j.after,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST')throw e}if(!fs.lstatSync(dest).isFile()||fs.readFileSync(dest,'utf8')!==j.after)throw Error('保存内容不一致');return set({...next,tests:[...next.tests,'隔離ソース保存・再読込一致']})}};
}
function stores(dir){
 const map=new Map(),valid=k=>typeof k==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(k);
 const legacy=path.join(dir,'job.json');
 if(fs.existsSync(legacy)){const j=JSON.parse(fs.readFileSync(legacy,'utf8'));if(!valid(j.stream))throw Error('旧作業対象不正');const dest=path.join(dir,'job-'+j.stream+'.json');if(!fs.existsSync(dest))fs.copyFileSync(legacy,dest,fs.constants.COPYFILE_EXCL);else if(fs.readFileSync(dest,'utf8')!==fs.readFileSync(legacy,'utf8'))throw Error('旧作業移行競合');fs.renameSync(legacy,path.join(dir,'legacy-job-v0.4.20.json'))}
 function get(k){if(!valid(k))throw Error('作業対象不正');if(!map.has(k))map.set(k,store(dir,k));return map.get(k)}
 return {get};
}
module.exports={files,read,plan,prompt,propose,confirm,store,stores};
