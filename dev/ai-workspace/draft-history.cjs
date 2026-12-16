'use strict';
const crypto=require('node:crypto');
const Multi=require('./multi-draft.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
function inspect(dir,k){
 const jobs=Multi.activeSnapshots(dir,k), seen=new Map();
 for(const j of jobs){
  if(!Array.isArray(j.changes)||hash(j.changes)!==j.resultHash||!Number.isFinite(Date.parse(j.accepted)))throw Error('履歴不一致');
  for(const c of j.changes){
   if(!Multi.allowed(c.path)||hash(c.before)!==c.baseHash||hash(c.after)!==c.resultHash||
      (seen.has(c.path)&&seen.get(c.path)!==c.before))throw Error('履歴不一致');
   seen.set(c.path,c.after);
  }
 }
 return {jobs,head:hash([k,jobs.map(j=>[j.id,j.resultHash,j.accepted])])};
}
function list(dir,k,stars={}){
 const {head,jobs}=inspect(dir,k);
 return {head,entries:jobs.map(j=>({id:j.id,image:j.baseline?.image,at:j.accepted,restore:!!j.restore,
  label:String(j.items?.join('・')||j.request||'画面の調整').slice(0,140),
  star:Object.hasOwn(stars,j.id)?stars[j.id]:'',paths:j.changes.map(c=>c.path)})).reverse()};
}
// Reconstruct a point in the unregistered history. Keep the original log intact.
function plan(dir,k,b,{repo,revision,paths}){
 const {head,jobs}=inspect(dir,k),idx=jobs.findIndex(j=>j.id===b.id);
 if(idx<0||head!==b.head||!['before','after'].includes(b.side))throw Error('履歴が変わりました。開き直してください');
 const cutoff=idx+Number(b.side==='after'),now=Multi.overlay(dir,k);
 for(const c of now)Multi.working(repo,revision,paths,now,c.path);
 const target=new Map(),base=new Map();
 for(const job of jobs)for(const c of job.changes)if(!base.has(c.path))base.set(c.path,c.before);
 for(const job of jobs.slice(cutoff))for(const c of job.changes)if(!target.has(c.path))target.set(c.path,c.before);
 const files=[];
 for(const [p,after] of target){
  const before=Multi.working(repo,revision,paths,now,p);
  if(Multi.read(repo,revision,p,paths)!==base.get(p))throw Error('正式版が変わったため復元できません');
  if(before===after)continue;
  if(after===null&&base.get(p)!==null)throw Error('正式ファイルの削除はできません');
  if(after!==null)Multi.validateText(p,after,repo instanceof require('./private-app.cjs').Source);
  files.push({path:p,before,after,baseHash:hash(before),resultHash:hash(after),edits:null});
 }
 if(b.only!==undefined&&(!Array.isArray(b.only)||!b.only.length||new Set(b.only).size!==b.only.length||!b.only.every(p=>files.some(c=>c.path===p))))throw Error('復元内容を再確認してください');
 const changes=files.filter(c=>b.only===undefined||b.only.includes(c.path));
 if(!changes.length)throw Error('現在と同じ状態です。別の候補を選んでください');
 const touched=new Set(changes.map(c=>c.path));
 const affected=jobs.slice(cutoff).filter(j=>j.changes.some(c=>touched.has(c.path))).map(j=>({
  at:j.accepted,label:String(j.items?.join('・')||j.request||'画面の調整').slice(0,120)
 }));
 const token=hash([k,head,revision,b.id,b.side,changes]);
 const preview=new Map(now.map(c=>[c.path,c]));
 for(const c of changes){
  const orig=base.get(c.path);
  if(c.after===orig)preview.delete(c.path);
  else preview.set(c.path,{...c,before:orig,baseHash:hash(orig)});
 }
 return {token,affected,preview:[...preview.values()],changes,files:files.map(c=>({path:c.path,removed:c.after===null})),
  at:jobs[idx].accepted,last:jobs.at(-1).accepted};
}
function apply(dir,k,b,plan){
 if(b.confirmed!==true||b.token!==plan.token||b.head!==inspect(dir,k).head)throw Error('復元内容をもう一度確認してください');
 if(Date.parse(plan.last)>=Date.now())throw Error('保存時刻を確認して再試行してください');
 const stamp=new Date().toISOString();
 return Multi.save(dir,{id:crypto.randomUUID(),kind:'multi',stream:k,created:stamp,accepted:stamp,
  status:'accepted',restore:{id:b.id,side:b.side},request:'復元：'+new Date(plan.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+(b.side==='before'?' の変更前':' の変更後'),
  changes:plan.changes,resultHash:hash(plan.changes)});
}
module.exports={list,plan,apply};
