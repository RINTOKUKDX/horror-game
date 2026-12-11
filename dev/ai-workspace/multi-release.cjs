'use strict';
// Owner-approved atomic fast-forward publication. Token is request-scoped, never persisted.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),Multi=require('./multi-draft.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
function prepare(stream,revision,changes){if(!sha(revision)||!changes.length||changes.length>100)throw Error('公開対象がありません、または上限超過');const rows=changes.map(c=>{if(!Multi.allowed(c.path)||hash(c.before)!==c.baseHash||hash(c.after)!==c.resultHash)throw Error('保存データ不一致');return {path:c.path,before:c.before,after:c.after,baseHash:c.baseHash,resultHash:c.resultHash}});return {id:crypto.randomUUID(),stream,revision,changes:rows,digest:hash(rows),status:'prepared',created:new Date().toISOString()}}
function store(dir){fs.mkdirSync(dir,{recursive:true,mode:0o700});function name(k){if(!id(k))throw Error('公開ID不正');return path.join(dir,k+'.json')}function set(j){const dest=name(j.id);fs.writeFileSync(dest+'.tmp',JSON.stringify(j),{mode:0o600});fs.renameSync(dest+'.tmp',dest);return j}function get(k){return JSON.parse(fs.readFileSync(name(k),'utf8'))}function list(stream){return fs.readdirSync(dir).filter(n=>id(n.slice(0,-5))&&n.endsWith('.json')).map(n=>get(n.slice(0,-5))).filter(j=>j.stream===stream).sort((a,b)=>b.created.localeCompare(a.created))}return {set,get,list}}
async function publish(j,api,record){if(!['prepared','uncertain'].includes(j.status)||hash(j.changes)!==j.digest)throw Error('公開対象不一致');let state=j;const set=x=>{state={...state,...x};record(state)};const head=async()=>{const r=await api('GET','/git/ref/heads/main');if(!sha(r.object?.sha))throw Error('正式版取得失敗');return r.object.sha};const content=async(p,rev)=>{const r=await api('GET','/contents/'+p.split('/').map(encodeURIComponent).join('/')+'?ref='+rev,undefined,true);if(r===null)return null;if(r.type!=='file'||r.encoding!=='base64')throw Error('公開ファイル検証失敗');return Buffer.from(r.content,'base64').toString('utf8')};
 try{const base=await head();if(state.commit){if(base===state.commit){for(const c of state.changes)if(hash(await content(c.path,base))!==c.resultHash)throw Error('登録内容不一致');set({status:'registered',finished:new Date().toISOString()});return state}if(base!==state.revision)throw Error('正式版が変化しました。公開履歴を確認してください')}
 if(base!==state.revision)throw Error('正式版が変化しました。再確認してください');
 for(const c of state.changes)if(hash(await content(c.path,base))!==c.baseHash)throw Error('正式ファイル競合：'+c.path);
 if(!state.commit){const info=await api('GET','/git/commits/'+base);if(!sha(info.tree?.sha))throw Error('基準ツリー取得失敗');const tree=await api('POST','/git/trees',{base_tree:info.tree.sha,tree:state.changes.map(c=>({path:c.path,mode:'100644',type:'blob',content:c.after}))});if(!sha(tree.sha))throw Error('ツリー作成失敗');const commit=await api('POST','/git/commits',{message:'Studio approved release '+state.id,tree:tree.sha,parents:[base]});if(!sha(commit.sha))throw Error('コミット作成失敗');set({commit:commit.sha,status:'uncertain'})}
 if(await head()!==base)throw Error('正式版が変化しました。再確認してください');
 await api('PATCH','/git/refs/heads/main',{sha:state.commit,force:false});
 if(await head()!==state.commit)throw Error('登録確認失敗');for(const c of state.changes)if(hash(await content(c.path,state.commit))!==c.resultHash)throw Error('登録内容不一致');
 set({status:'registered',finished:new Date().toISOString()});
 }catch(e){set({status:state.commit?'uncertain':'prepared',error:String(e.message).slice(0,160)})}return state}
async function pages(j,api){if(j.status!=='registered'||!sha(j.commit))throw Error('登録未確認');const r=await api('GET','/pages/builds/latest',undefined,true);return {status:r?.commit===j.commit&&r.status==='built'?'published':r?.commit===j.commit&&r.status==='errored'?'failed':'unconfirmed',checked:new Date().toISOString()}}
function summary(j){return {id:j.id,stream:j.stream,revision:j.revision,digest:j.digest,status:j.status,commit:j.commit||null,paths:j.changes.map(c=>c.path),error:j.error||null,pages:j.pages||null}}
module.exports={prepare,store,publish,pages,summary};
