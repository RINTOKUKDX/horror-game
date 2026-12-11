'use strict';
// Local release handoff only. No GitHub credentials, network writes or generated code execution.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),C=require('./game-check.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function prepare(j,latest,revision){
 if(!/^[a-f0-9]{40}$/.test(revision)||!j||j.verification?.status!=='passed'||j.verification.hash!==j.resultHash)throw Error('検査済みの作業が必要です');
 C.verify(j);if(hash(latest)!==j.baseHash)throw Error('正式版の対象ファイルが変更されています');
 return {id:j.id,file:j.file,baseRevision:revision,baseHash:j.baseHash,resultHash:j.resultHash,kind:'local-handoff',status:'ready',created:new Date().toISOString()};
}
function save(dir,j,latest,revision){
 const p=prepare(j,latest,revision);
 if(!/^[a-f0-9-]{36}$/.test(p.id))throw Error('作業ID不一致');
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const folder=path.join(dir,p.id);try{fs.mkdirSync(folder,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
 if(!fs.lstatSync(folder).isDirectory())throw Error('保存先不一致');
 const put=(name,value)=>{const f=path.join(folder,name);try{fs.writeFileSync(f,value,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST')throw e}if(!fs.lstatSync(f).isFile()||fs.readFileSync(f,'utf8')!==value)throw Error('保存内容不一致')};
 put('before.js',j.before);put('after.js',j.after);
 const meta=path.join(folder,'manifest.json');if(fs.existsSync(meta)){const old=JSON.parse(fs.readFileSync(meta,'utf8'));if(old.id!==p.id||old.file!==p.file||old.baseHash!==p.baseHash||old.resultHash!==p.resultHash||old.kind!==p.kind)throw Error('既存記録不一致');return old}
 put('manifest.json',JSON.stringify(p));return p;
}
module.exports={prepare,save};
