'use strict';
// One-time owner token, used only for a fixed public-code branch trial. Never persisted.
const crypto=require('node:crypto'),C=require('./game-check.cjs');
const REPO='https://api.github.com/repos/RINTOKUKDX/horror-game',FILE='assets/haptic/haptic.js';
const EXPECTED='1d290fe78e3b3213ee883e6d12a7519df682a942551a4949b60e4f2776aa7306';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function validate(j){if(!j||j.file!==FILE||j.resultHash!==EXPECTED||j.handoff?.status!=='ready'||j.handoff.resultHash!==j.resultHash||j.handoff.baseHash!==j.baseHash||j.verification?.status!=='passed')throw Error('対象の検証済み変更が必要です');C.verify(j)}
function client(token,repository='RINTOKUKDX/horror-game'){if(!['RINTOKUKDX/horror-game','RINTOKUKDX/bakusoku'].includes(repository))throw Error('対象外');const REPO='https://api.github.com/repos/'+repository;if(typeof token!=='string'||!/^github_pat_[A-Za-z0-9_]{20,250}$/.test(token))throw Error('fine-grainedトークンを確認してください');return async(method,endpoint,data,missing=false)=>{
 const r=await fetch(REPO+endpoint,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json','User-Agent':'horror-studio-release-test'},...(data?{body:JSON.stringify(data)}:{})});
 if(missing&&r.status===404)return null;if(!r.ok)throw Error('GitHub応答 HTTP '+r.status);return r.json();
}}
async function run(j,api,record){
 validate(j);const branch='studio-release-trial-'+j.resultHash.slice(0,12),endpoint='/git/ref/heads/'+branch;
 let state={...(j.publishTrial||{}),branch,status:'running'};
 const save=x=>{state={...state,...x};record(state)};
 save({status:'running',error:null});
 const content=async rev=>{const x=await api('GET','/contents/'+FILE+'?ref='+rev);if(x.encoding!=='base64'||typeof x.content!=='string')throw Error('GitHubコードの検証失敗');return Buffer.from(x.content,'base64').toString('utf8')};
 const head=async()=>{const x=await api('GET','/git/ref/heads/main');if(!sha(x.object?.sha))throw Error('正式版取得失敗');return x.object.sha};
 try{
  let existing=await api('GET',endpoint,undefined,true);
  if(existing){if(!sha(state.changed)||!sha(state.restored)||![state.changed,state.restored].includes(existing.object?.sha))throw Error('試験ブランチ競合。既存ブランチは変更しません')}
  if(!existing){
   const base=await head();if(hash(await content(base))!==j.baseHash)throw Error('正式版の対象ファイルが変更されています');
   const info=await api('GET','/git/commits/'+base);if(!sha(info.tree?.sha))throw Error('基準ツリー取得失敗');
   const tree=await api('POST','/git/trees',{base_tree:info.tree.sha,tree:[{path:FILE,mode:'100644',type:'blob',content:j.after}]});if(!sha(tree.sha))throw Error('変更ツリー作成失敗');
   const changed=await api('POST','/git/commits',{message:'Studio release trial: haptic 16ms (not deployed)',tree:tree.sha,parents:[base]});if(!sha(changed.sha))throw Error('変更コミット作成失敗');
   const restored=await api('POST','/git/commits',{message:'Studio release trial: restore original code',tree:info.tree.sha,parents:[changed.sha]});if(!sha(restored.sha))throw Error('復元コミット作成失敗');
   save({base,changed:changed.sha,restored:restored.sha});
   await api('POST','/git/refs',{ref:'refs/heads/'+branch,sha:state.changed});
   existing=await api('GET',endpoint);
  }
  if(hash(await content(state.changed))!==j.resultHash)throw Error('登録コード不一致');
  if(hash(await content(state.restored))!==j.baseHash)throw Error('復元コード不一致');
  if(existing.object?.sha===state.changed)await api('PATCH','/git/refs/heads/'+branch,{sha:state.restored,force:false});
  else if(existing.object?.sha!==state.restored)throw Error('試験ブランチ競合');
  const final=await api('GET',endpoint);if(final.object?.sha!==state.restored)throw Error('復元確認失敗');
  save({status:'passed',checks:['変更コミット読取一致','復元コミット読取一致','試験ブランチ復元確認','mainへの書込なし'],finished:new Date().toISOString()});
 }catch(e){const m=String(e.message);const safe=/^GitHub応答 HTTP \d{3}$/.test(m)||['試験ブランチ競合。既存ブランチは変更しません','試験ブランチ競合','正式版の対象ファイルが変更されています','登録コード不一致','復元コード不一致','復元確認失敗'].includes(m);save({status:'failed',error:safe?m:'GitHub通信・検証に失敗。試験ブランチの状態は再確認が必要です'})}
 return state;
}
module.exports={validate,client,run};
