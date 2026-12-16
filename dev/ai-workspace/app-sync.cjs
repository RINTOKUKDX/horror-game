'use strict';
// The immutable imported file stays in place. A fast-forward from GitHub becomes
// a reversible snapshot in this tab only. No draft, chat or drawing is pushed by polling.
const crypto=require('node:crypto'),R=require('./registry.cjs'),P=require('./project-source.cjs');
const Multi=require('./multi-draft.cjs'),App=require('./private-app.cjs');
const {fail,checkFile,blob}=require('./private-github.cjs');
const PAGE='index.html';
// Only the extent of the change goes to the confirmation screen, never the source.
function changeSpan(before,after){
 const n=before.length,m=after.length;
 let start=0,last=0,line=1;
 while(start<n&&start<m&&before[start]===after[start]){
  if(before[start]==='\n')line++;
  start++;
 }
 while(last<n-start&&last<m-start&&before[n-last-1]===after[m-last-1])last++;
 return {line,offset:start+1,oldChars:n-start-last,newChars:m-start-last};
}
function service({github,state,dir,drafts,save,busy,now=Date.now}){
 let offer=null;
 const links=()=>state().githubLinks||{};
 const summary=()=>({connected:github.info().connected,video:github.info().video,
  links:Object.fromEntries(Object.entries(links()).map(([id,x])=>[id,{name:x.name,file:x.file,versions:Object.fromEntries(Object.entries(x.tabs).map(([k,b])=>[k,b.rev]))}]))});
 function local(k){
  const s=state(),loc=R.locate(s.registry,k),p=loc?.p,t=loc?.t;
  if(!p?.localApp||!App.validId(p.id)||t.archivedAt||t.summary)fail('このアプリの制作タブを開いてください。');
  if(busy(k))fail('このタブの作業が終わってから確認してください。');
  const repo=P.repo(dir,P.target(s,k)),overlay=Multi.overlay(drafts,k);
  if(overlay.some(c=>c.path!==PAGE))fail('単体HTML以外の変更を保護するため停止しました。');
  const text=Multi.working(repo,repo.revision,[PAGE],overlay,PAGE);
  return {k,p,t,text,original:repo.content,empty:text===App.blank,hash:blob(text),revision:repo.revision,link:links()[p.id]};
 }
 function pull(a,r){
  if(!r.html||a.hash===r.hash)return false;
  const j={kind:'multi',id:crypto.randomUUID(),stream:a.k,request:'GitHubから取得 '+r.rev.slice(0,7),
   revision:a.revision,status:'running',privateApp:true,created:new Date().toISOString()};
  const review=Multi.propose(j,{files:[{path:PAGE,edits:[{old:a.text,new:r.html}]}]},()=>a.text);
  const job=Multi.confirm(review,{id:j.id,hash:review.resultHash},()=>a.text);
  const last=Multi.activeSnapshots(drafts,a.k).at(-1);
  if(last&&Date.parse(last.accepted)>=Date.parse(job.accepted))fail('保存中です。少し待ってもう一度確認してください。');
  Multi.save(drafts,job);
  const s=state();
  s.draftPages??={};s.draftPages[a.k]=PAGE;
  s.streams[a.k].restored=job.id;
  delete s.streams[a.k].baseline;
  return true;
 }
 function record(a,r,read=false){
  const changed=read&&pull(a,r);
  const s=state(),old=a.link?.tabs[a.k];
  if(!changed&&old&&old.hash===r.hash&&old.rev===r.rev)return;
  s.githubLinks??={};
  s.githubLinks[a.p.id]={name:r.name,id:r.id,file:r.file,
   tabs:{...a.link?.tabs,[a.k]:{hash:r.hash,rev:r.rev}}};
  save();
 }
 function classify(a,r){
  const base=a.link?.tabs[a.k];
  if(base?.hash&&!r.hash)fail('GitHub上のファイルが見つかりません。手元の版を保護しました。');
  if(a.hash===r.hash)return 'same';
  if(!r.hash)return a.empty?'blank':'out';
  if(!base)return a.empty||a.link&&a.text===a.original?'in':'conflict';
  if(base.hash===r.hash)return 'out';
  if(a.hash===base.hash||!base.hash&&a.empty)return 'in';
  return 'conflict';
 }
 async function inspect(k,selected){
  const a=local(k),link=a.link,name=link?.name||selected;
  if(!link&&!a.t.main)fail('最初の接続は本体タブから行ってください。');
  if(!link&&Object.values(links()).some(x=>x.name===name))fail('この保存先は別のアプリで使用中です。');
  const api=github.scope(name),r=await api.read(link?.id,link?.file,a);
  const fresh=local(k);
  if(a.hash!==fresh.hash||a.p.id!==fresh.p.id||link!==fresh.link)fail('作業中に版が変わりました。確認し直してください。');
  const kind=classify(a,r);
  if(!link&&kind==='conflict')fail('両方に異なるアプリがあります。空の保存先か、同じ内容の保存先を選んでください。両方とも変更していません。');
  const data={kind,name,id:r.id,file:r.file,rev:r.rev,localChars:a.text.length,remoteChars:r.html?.length||0};
  return {a,r,api,data,proof:JSON.stringify([a.p.id,k,a.hash,link?.tabs[k],r.name,r.id,r.rev,r.hash,r.file,kind])};
 }
 async function check(k,peek=false){
  const l=R.locate(state().registry,k);
  if(!l?.p.localApp||!links()[l.p.id]||l.t.summary)return {kind:'none'};
  const {a,r,data}=await inspect(k);
  if(peek&&data.kind==='in')return {...data,kind:'newer'};
  if(data.kind==='conflict')return data;
  if(data.kind==='in'||data.kind==='same'||data.kind==='blank')record(a,r,true);
  return data;
 }
 async function run(b){
  const k=b.stream;
  if(b.op==='login'){offer=null;return github.login(b.key)}
  if(b.op==='logout'){offer=null;github.clear();return {connected:false}}
  if(b.op==='list')return github.info();
  if(b.op==='check'||b.op==='peek')return check(k,b.op==='peek');
  if(b.op==='unlink'){
   const a=local(k);
   if(!a.t.main||!a.link||b.name!==a.link.name||b.confirmed!==true)fail('本体タブで接続先を確認してください。');
   offer=null;delete state().githubLinks[a.p.id];save();return {kind:'unlinked'};
  }
  if(b.op==='plan'){
   offer=null;
   const {a,r,data,proof}=await inspect(k,b.name);
   let action=!a.link?'link':data.kind==='conflict'?'backup':data.kind==='out'?'push':null;
   if(!action&&data.kind==='in')return {...data,kind:'newer'};
   if(!action){record(a,r,true);return data}
   if(action==='push'){
    checkFile(a.text);
    if(r.html)data.span=changeSpan(r.html,a.text);
   }
   const ticket=crypto.randomUUID();
   offer={ticket,proof,action,k,name:r.name,until:now()+120000};
   return {...data,ticket,action};
  }
  if(b.op!=='confirm')fail('対象外の操作です。');
  const q=offer;
  if(!q||q.k!==k||q.until<=now()||b.confirmed!==true||q.ticket!==b.ticket||q.action!==b.action)fail('保存前の確認をやり直してください。');
  offer=null;
  const {a,r,api,proof}=await inspect(k,q.name);
  if(proof!==q.proof)fail('確認後に変更がありました。上書きせず停止しました。');
  if(q.action==='push'){
   const remote=await api.write(r,a.text);
   const latest=local(k);
   if(a.hash!==latest.hash||a.link!==latest.link)fail('手元の版が変わりました。保存結果を確認してください。');
   record(a,remote);
   return {kind:'saved',rev:remote.rev};
  }
  record(a,r,true);
  return {kind:q.action==='backup'?'backed':r.hash?'linked':'empty',rev:r.rev};
 }
 return {run,summary,check};
}
module.exports={service};
