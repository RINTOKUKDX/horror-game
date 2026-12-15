'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const M=require('./multi-draft.cjs'),H=require('./draft-history.cjs'),R=require('./registry.cjs'),S=require('./state.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-history-'));
const git=(...args)=>require('node:child_process').execFileSync('git',args,{cwd:root,env:{PATH:process.env.PATH,HOME:root,GIT_CONFIG_NOSYSTEM:'1'},encoding:'utf8'}).trim();
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const tab='battle',p='tools/demo.html',q='tools/sample.css';
function snapshot(stream,stamp,rows){
 const changes=rows.map(([path,before,after])=>({path,before,after,baseHash:hash(before),resultHash:hash(after),edits:null}));
 return M.save(root,{id:crypto.randomUUID(),stream,status:'accepted',accepted:new Date(stamp).toISOString(),changes,resultHash:hash(changes)});
}
try{
 const state=S.fresh();R.init(state);R.init(state);
 for(const project of state.registry.projects)assert.equal(project.tabs.filter(t=>t.summary).length,1);
 git('init','-q');fs.mkdirSync(path.join(root,'tools'));fs.writeFileSync(path.join(root,p),'base');
 const commit=()=>{git('add',p);git('-c','user.name=test','-c','user.email=test@example.invalid','commit','-qm','fixture');return git('rev-parse','HEAD')};
 const revision=commit(),source={repo:root,revision,paths:M.catalog(root,revision)};
 // A component save changes only its typed settings, never its host or game rules.
 {
  const T=require('./tune.cjs'),dir=path.join(root,'parts'),file='assets/settings/battle-production.js';
  fs.mkdirSync(dir);fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
  fs.writeFileSync(path.join(root,file),'GameParts.define("battle",{"version":"","values":{},"objects":[]});\n');
  git('add',file);const rev=git('write-tree');
  const call=b=>T.handle({b:{stream:'battle',page:'tools/battle3d-sample.html',version:'',...b},s:state,dir,repo:root,source:{revision:rev},save(){}});
  const read=()=>call({op:'part-read'}),{digest,draft}=read();assert.equal(draft,null);
  const values={moveSpeed:1,lookFrame:.35,ringSpin:6,introWide:1,shootSens:.9,film:.67,vignette:.4,sky:'clear',floor:'none',wall:'none',bright:1,haze:1,mist:1,mistH:1,wind:1};
  const req={op:'part-save',digest,part:{values,objects:[]}};
  assert.throws(()=>call({...req,page:'tools/dice-sample.html'}));
  assert.throws(()=>call({...req,version:'outdated'}));
  assert.throws(()=>call({...req,part:{values:{...values,film:2},objects:[]}}));
  assert.throws(()=>call({...req,part:{values,objects:[['#other',{}]]}}));
  const saved=call(req);assert(saved.ok);assert.equal(read().digest,saved.digest);
  assert.throws(()=>call(req));assert(call({...req,digest:saved.digest}).same);
  assert.deepEqual(read().draft.values,values);
  assert.deepEqual(M.overlay(dir,tab).map(c=>c.path),[file]);
  assert.deepEqual(M.overlay(dir,'dice'),[]);
  console.log('PASS: typed component settings, same-save guard, stale edit and tab isolation');
 }
 // An editor view must contain the tab's private overlay without writing to its source.
 {
  const page='tools/evidence-board-lab.html',file='assets/settings/evidence-production.js',dir=path.join(root,'view');
  fs.mkdirSync(dir);
  const original='<html><head><title>base</title></head><body><main id="stage"></main></body></html>';
  fs.writeFileSync(path.join(root,page),original);
  fs.writeFileSync(path.join(root,file),'GameParts.define("evidence",{"version":"","values":{},"objects":[]});\n');
  fs.mkdirSync(path.join(root,'assets/store'),{recursive:true});
  fs.writeFileSync(path.join(root,'assets/store/device-parts.js'),'// read-only fixture');
  git('add',file,page,'assets/store/device-parts.js');const rev=git('write-tree');
  const tickets=require('./draft-view.cjs').tickets();
  const load=(device=false)=>require('./tune.cjs').handle({b:{stream:'evidence',op:'part-open',page,device},s:state,repo:root,source:{revision:rev},dir,target:{root:'https://rintokukdx.github.io/horror-game/'},tickets,save(){throw Error('unexpected write')}});
  const a=load();
  assert(a.deviceAvailable);
  assert.match(tickets.get(load(true).url.slice(12)),/studio-device-init/);
  assert(!a.hasDraft);assert.equal(M.overlay(dir,'evidence').length,0);
  assert.match(tickets.get(a.url.slice(12)),/sr-panel/);
  const updated=original.replace('base','changed');
  M.save(dir,{id:crypto.randomUUID(),stream:'evidence',status:'accepted',accepted:new Date().toISOString(),...(()=>{
    const changes=[{path:page,before:original,after:updated,baseHash:hash(original),resultHash:hash(updated)}];
    return {changes,resultHash:hash(changes)};
  })()});
  const b=load();
  assert(!b.deviceAvailable&&b.deviceBlocked);
  assert.doesNotMatch(tickets.get(load(true).url.slice(12)),/studio-device-init/);
  assert(b.hasDraft);assert.notEqual(a.digest,b.digest);assert.notEqual(a.token,b.token);
  assert.match(tickets.get(b.url.slice(12)),/<title>changed<\/title>/);
  assert.equal(fs.readFileSync(path.join(root,page),'utf8'),original);
  assert.equal(M.overlay(dir,'evidence')[0].after,updated);
  console.log('PASS: Studio injects controls only in the private view, never in the game or draft');
 }
 const a=snapshot(tab,5,[[p,'base','first'],[q,null,'a{}']]);
 const b=snapshot(tab,10,[[p,'first','second']]);
 snapshot('dice',20,[[p,'base','other']]);
 const list=H.list(root,tab,{[a.id]:'保存した画面'});
 assert.equal(list.entries[1].star,'保存した画面');assert.equal(list.entries.length,2);
 const request={head:list.head,id:a.id,side:'before'};
 const plan=opts=>H.plan(root,tab,opts,source);
 const run=(opts,preview)=>H.apply(root,tab,{...opts,confirmed:true,token:preview.token},preview);
 const all=plan(request);assert.equal(all.preview.length,0);assert.equal(all.affected.length,2);assert.throws(()=>plan({...request,only:[p,'tools/missing.html']}));
 assert.throws(()=>H.apply(root,tab,{...request,token:all.token},all));
 assert.throws(()=>plan({...request,only:[]}));
 assert.throws(()=>plan({...request,id:'unknown'}));
 assert.throws(()=>H.plan(root,'dice',request,source));
 const subset={...request,only:[p]},one=plan(subset);
 assert.deepEqual(one.preview.map(x=>x.path),[q]);
 assert.throws(()=>H.apply(root,tab,{...subset,confirmed:true,token:all.token},one));
 assert.equal(plan({...request,side:'after'}).preview.find(c=>c.path===p).after,'first');
 const restored=run(request,all);
 assert.equal(M.overlay(root,tab).length,0);assert.equal(M.overlay(root,'dice')[0].after,'other');
 assert.throws(()=>run(request,all));assert.throws(()=>plan(request));
 const undo={...request,id:restored.id,head:H.list(root,tab).head};
 const inverse=plan(undo);assert.equal(inverse.changes.length,2);
 if(Date.parse(inverse.last)>=Date.now())Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5);
 run(undo,inverse);
 assert.deepEqual(M.overlay(root,tab).map(x=>x.after),['second','a{}']);
 assert.equal(H.list(root,tab).entries.at(-2).id,b.id);
 fs.writeFileSync(path.join(root,p),'different');const changed=commit();
 assert.throws(()=>H.plan(root,tab,{...request,head:H.list(root,tab).head},{...source,revision:changed}));
 const file=path.join(root,'multi-snapshots',a.id+'.json');
 fs.writeFileSync(file,JSON.stringify({...a,resultHash:'incorrect'}));assert.throws(()=>H.list(root,tab));
 console.log('PASS: summary tabs, history, named entries, partial preview, consent, undo, conflict and isolation');
}finally{fs.rmSync(root,{recursive:true,force:true})}
