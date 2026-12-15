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
