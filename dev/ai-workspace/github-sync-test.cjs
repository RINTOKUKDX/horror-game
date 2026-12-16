'use strict';
// All fixtures use a fake in-memory GitHub. No private account or network.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const Git=require('./private-github.cjs'),App=require('./private-app.cjs'),Multi=require('./multi-draft.cjs'),R=require('./registry.cjs');
const fakeKey=()=>['github','pat','test'.repeat(11)].join('_');
function page(label,n=460000){
 const lead='<!doctype html><html lang="ja"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><!--';
 const end='--><button style="height:50px" id="draw" onclick="this.textContent=123">'+label+'</button></body></html>';
 return lead+'記'.repeat(n-lead.length-end.length)+end;
}
function mock(remote){
 const owner='RINTOKUKDX',name='notebook',tree='a'.repeat(40);
 const result=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
 return async (url,o)=>{
  assert.equal(o.headers.Authorization,'Bearer '+fakeKey());
  assert.equal(o.redirect,'error');
  const prefix='https://api.github.com',base=prefix+'/repos/'+owner+'/'+name;
  const repo={name,owner:{login:owner},id:42,full_name:owner+'/'+name,default_branch:'main',private:true,archived:false,fork:false,has_pages:false,...remote.extra};
  if(url===prefix+'/user')return result({login:owner});
  if(url.startsWith(prefix+'/user/repos?'))return result([repo,{...repo,name:'irrelevant',private:false}]);
  if(url===base)return result(repo);
  const rev=remote.rev,html=remote.text,hash=html?Git.blob(html):null;
  if(url===base+'/git/ref/heads/main')return rev?result({object:{type:'commit',sha:rev}}):result({},409);
  if(url===base+'/branches?per_page=1')return result([]);
  if(url===base+'/git/commits/'+rev)return result({sha:rev,tree:{sha:tree}});
  if(url===base+'/git/trees/'+tree)return result({tree:html?[{mode:'100644',path:'index.html',type:'blob',sha:hash,size:Buffer.byteLength(html)}]:[]});
  if(url===base+'/git/blobs/'+hash)return result({encoding:'base64',content:Buffer.from(html).toString('base64')});
  if(url===base+'/contents/index.html'&&o.method==='PUT'){
   const b=JSON.parse(o.body);
   if(remote.race||hash!==(b.sha??null))return result({},409);
   assert.equal(b.branch,rev?'main':undefined);
   remote.text=Buffer.from(b.content,'base64').toString();
   remote.rev=Git.blob('version'+remote.text);
   if(remote.drop)throw Error('response lost');
   return result({content:{sha:Git.blob(remote.text)},commit:{sha:remote.rev}});
  }
  throw Error('unexpected mock endpoint');
 };
}
async function unit(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-shared-test-'));
 const drafts=path.join(dir,'drafts'),remote={rev:'1'.repeat(40),text:page('付せんを追加')};
 const state=require('./state.cjs').fresh(),id='item-'+crypto.randomUUID(),k='main-'+id;
 state.registry=R.change(state.registry,{op:'app-add',name:'本文'},id);R.init(state);
 const sibling='item-'+crypto.randomUUID();
 state.registry=R.change(state.registry,{op:'tab-add',project:id,name:'補助'},sibling);R.init(state);
 let now=0;
 const github=Git.connect({fetcher:mock(remote),now:()=>now});
 const sync=require('./app-sync.cjs').service({github,dir,drafts,state:()=>state,save:()=>{},busy:()=>false,now:()=>now});
 const run=(op,b={})=>sync.run({op,stream:k,...b}),plan=()=>run('plan',{name:'notebook'});
 const accept=({ticket,action},opt={})=>run('confirm',{ticket,action,confirmed:true,...opt});
 const current=(key=k)=>Multi.overlay(drafts,key)[0]?.after||App.blank;
 const history=require('./draft-history.cjs');
 const edit=async text=>{
  await new Promise(r=>setTimeout(r,4));
  const source=new App.Source(dir,{id});
  const j={...Multi.plan(state,{stream:k,message:'test'},{revision:source.revision}),status:'running'};
  const patch=Multi.propose(j,{files:[{path:'index.html',edits:[{old:current(),new:text}]}]},()=>current());
  Multi.save(drafts,Multi.confirm(patch,{id:j.id,hash:patch.resultHash},()=>current()));
 };
 try{
  assert.equal(App.validate(page('試験',1000000)).length,64);
  assert.throws(()=>App.validate(page('試験',1000001)));
  assert.throws(()=>App.validate('<html><script src="other.js"></script></html>'));
  assert.throws(()=>Multi.validateText('index.html',remote.text));
  const target=remote.text.replace('記'.repeat(6),'細かな目盛り');
  assert(App.excerpt(target.slice(0,330000)+'拡大図形'+target.slice(330004),'拡大図形を変更').includes('拡大図形'));
  const tmp=path.join(dir,'ui');fs.mkdirSync(tmp);
  const Agent=require('./agent-loop.cjs'),Core=require('./studio-core.cjs'),cp=Core.store(dir);
  const filename=path.join(tmp,'index.html');fs.writeFileSync(filename,remote.text);
  const before=Agent.snapshot(tmp,true);fs.writeFileSync(filename,target);
  const files=Agent.collect(tmp,before,Multi.allowed,[],true).files;
  assert.equal(files.length,1);assert.equal(before.get('index.html').length,460000);
  const task={id:crypto.randomUUID(),privateApp:true,stream:k,revision:remote.rev};
  cp.write(task,'start',files,'resume');fs.writeFileSync(filename,remote.text);
  assert.equal(cp.restore(task,'start',tmp,before,Multi.allowed),'resume');assert.equal(fs.readFileSync(filename,'utf8'),target);
  await assert.rejects(plan(),/接続/);
  const auth=await run('login',{key:fakeKey()});assert.deepEqual(auth.names,['notebook']);
  await assert.rejects(run('plan',{name:'horror-game'}),/本人/);
  await assert.rejects(run('plan',{stream:'battle',name:'notebook'}),/制作タブ/);
  const p=await plan();assert.equal(p.action,'link');assert.equal(current(),App.blank);
  await assert.rejects(accept(p,{confirmed:false}));await assert.rejects(accept(p,{stream:sibling}));
  await accept(p);assert.equal(current(),remote.text);assert(!JSON.stringify(state).includes('付せんを追加'));
  assert(!JSON.stringify(sync.summary()).includes(fakeKey()));assert(!JSON.stringify(state).includes(fakeKey()));
  await assert.rejects(accept(p));
  assert.equal((await run('check',{stream:sibling})).kind,'in');
  const prior=current();
  remote.text=page('新しい版');remote.rev='2'.repeat(40);
  assert.equal((await run('peek')).kind,'newer');assert.equal((await plan()).kind,'newer');
  assert.equal(current(),prior);
  assert.equal((await run('check')).kind,'in');assert.equal(current(),remote.text);assert.equal(current(sibling),prior);
  await edit(page('手元の版'));const offer=await plan();assert.equal(offer.action,'push');assert(offer.span.oldChars<50&&offer.span.newChars<50&&offer.span.offset>450000);
  remote.rev='3'.repeat(40);remote.text=page('相手の版');
  await assert.rejects(accept(offer),/上書き/);
  assert.equal((await run('check')).kind,'conflict');assert.equal(current(),page('手元の版'));
  assert.equal(remote.text,page('相手の版'));
  const protect=await plan();assert.equal(protect.action,'backup');
  await accept(protect);assert.equal(current(),remote.text);
  const entries=history.list(drafts,k),repo=new App.Source(dir,{id});
  const saved=history.plan(drafts,k,{id:entries.entries[0].id,side:'before',head:entries.head},{repo,revision:repo.revision,paths:['index.html']});
  assert.equal(saved.changes[0].after,page('手元の版'));
  await edit(page('上書きしない'));const conflict=await plan();remote.race=true;
  await assert.rejects(accept(conflict),/別の更新/);assert.equal(remote.text,page('相手の版'));
  remote.race=false;const protect2=await plan();remote.extra={private:false};
  await assert.rejects(accept(protect2),/非公開/);remote.extra={id:43};await assert.rejects(plan(),/識別番号/);
  remote.extra={};remote.drop=true;
  await assert.rejects(accept(await plan()),/未確認/);remote.drop=false;
  assert.equal((await run('check')).kind,'same');assert.equal(current(),remote.text);
  await edit(page('確認後の保存'));const confirmed=await accept(await plan());assert.equal(confirmed.kind,'saved');
  assert.equal(current(),remote.text);assert.equal((await run('check',{stream:sibling})).kind,'in');
  await run('unlink',{name:'notebook',confirmed:true});
  assert.equal(current(),page('確認後の保存'));
  remote.text=null;remote.rev=null;
  assert.equal((await accept(await plan())).kind,'empty');assert.equal(remote.text,null);
  assert.equal((await accept(await plan())).kind,'saved');assert.equal(remote.text,current());
  now+=9*3600000;assert.equal(sync.summary().connected,false);await assert.rejects(plan(),/接続/);
  console.log('PASS: private repo filtering, 460k HTML, 1m boundary, checkpoint and restore, independent tabs, verified save, stale approval, concurrent change, response loss and expiry');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={mock,unit,page,fakeKey};
if(require.main===module)unit().catch(e=>{console.error(String(e.message).slice(0,150),e.stack.split('\n').filter(l=>l.startsWith('    at ')).slice(0,3));process.exitCode=1});
