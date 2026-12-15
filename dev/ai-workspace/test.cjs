'use strict';
const assert=require('node:assert/strict'),M=require('./state.cjs');
const s=M.fresh(),id='a1234567890123456';const a=M.prepare(s,'evidence',id,'写真を調整したい');assert.equal(a.duplicate,false);assert.equal(M.prepare(s,'evidence',id,'写真を調整したい').duplicate,true);assert.throws(()=>M.prepare(s,'evidence','b1234567890123456','重複'));const parallel=M.prepare(s,'battle','p1234567890123456','並行');assert.equal(parallel.turn.status,'running');M.finish(s,'battle',parallel.turn.id,'done','独立回答');assert(M.finish(s,'evidence',id,'done','写真の回答'));const b=M.prepare(s,'battle','b1234567890123456','戦闘');assert(!M.prompt(s,'battle',b.turn).includes('写真の回答'));M.recover(s);assert.equal(b.turn.status,'interrupted');assert.throws(()=>M.prepare(s,'__proto__',id,'x'));assert.throws(()=>M.prepare(s,'novel',id,'x'.repeat(4001)));console.log('PASS: state, duplicate guard, stream separation, interruption recovery');

const R=require('./registry.cjs');
const legacy={schema:1,streams:{evidence:{turns:[{id:'legacy',user:'以前の相談',status:'done',reply:'以前の回答'}],unread:true},novel:{turns:[],unread:false},battle:{turns:[],unread:false}}};
M.recover(legacy);assert.equal(legacy.streams.evidence.turns[0].reply,'以前の回答');assert(legacy.streams.evidence.unread);assert.equal(legacy.registry.projects[0].tabs[0].id,'baku-main');
let r=R.change(legacy.registry,{op:'tab-rename',project:'horror',tab:'evidence',name:'資料'},'unused');assert.equal(R.locate(r,'evidence').t.name,'資料');
r=R.change(r,{op:'pin',project:'horror',tab:'evidence',pinned:false},'unused');assert(!R.locate(r,'evidence').t.pinned);
assert.throws(()=>R.change(r,{op:'pin',project:'horror',tab:'horror-main',pinned:false},'unused'));
assert.throws(()=>R.change(r,{op:'move',project:'horror',tab:'battle',direction:-1},'unused'));
assert.throws(()=>R.change(r,{op:'tab-rename',project:'bakusoku',tab:'evidence',name:'x'},'unused'));
assert.throws(()=>R.change(r,{op:'delete',project:'horror',tab:'evidence'},'unused'));
r=R.change(r,{op:'project-add',name:'別アプリ'},'item-test');r=R.change(r,{op:'tab-add',project:'item-test',name:'企画'},'item-plan');legacy.registry=r;R.init(legacy);
const turn=M.prepare(legacy,'item-plan','1234567890123456','企画相談').turn;
assert(M.prompt(legacy,'item-plan',turn).includes('別アプリ / 企画'));assert(!M.prompt(legacy,'item-plan',turn).includes('以前の回答'));assert.equal(legacy.streams.evidence.turns.length,1);assert.equal(R.locate(r,'item-plan').p.id,'item-test');
console.log('PASS: registry migration, pinned main, scope, metadata edits, history preservation');

const before=JSON.stringify(legacy.registry);assert.throws(()=>R.change(legacy.registry,{op:'tab-add',project:'horror',main:true,name:'本体2'},'item-two'));assert.equal(JSON.stringify(legacy.registry),before);assert.throws(()=>R.change(legacy.registry,{op:'tab-add',project:'horror',name:'悪いID'},'constructor'));assert.throws(()=>R.change(legacy.registry,{op:'tab-add',project:'horror',name:'x'.repeat(41)},'item-too-long'));const restored=JSON.parse(JSON.stringify(legacy));M.recover(restored);assert.equal(restored.streams['item-plan'].turns[0].status,'interrupted');assert.equal(restored.streams.evidence.turns[0].reply,'以前の回答');console.log('PASS: registry invalid edits and recovery');

const L=require('./project-library.cjs');
const bundle={revision:'a'.repeat(40),docs:L.PATHS.map(path=>({path,text:'fixture source '+path}))};
let calls=0;const read=()=>{calls++;return bundle};
assert.equal(L.context(legacy,'item-plan',read),null);assert.equal(calls,0);
assert.equal(L.context(legacy,'evidence',read),bundle);assert.equal(calls,1);
assert.throws(()=>L.context(legacy,'evidence',()=>({...bundle,docs:[]})));
assert.throws(()=>L.context(legacy,'evidence',()=>({...bundle,revision:'bad'})));
assert(M.prompt(legacy,'evidence',{},bundle).includes(bundle.revision));
assert(!M.prompt(legacy,'item-plan',turn).includes('fixture source'));
console.log('PASS: project source scope, revision and missing-source guard');

const I=require('./implementation-trial.cjs');
const p=I.plan(M.fresh(),{stream:'horror-main',file:I.FILE,message:'文を変える'},'a'.repeat(40));
assert.throws(()=>I.plan(M.fresh(),{stream:'baku-main',file:I.FILE,message:'x'},'a'.repeat(40)));
assert.throws(()=>I.plan(M.fresh(),{stream:'horror-main',file:'../state.json',message:'x'},'a'.repeat(40)));
const runningTrial={...p,status:'running'};
assert.throws(()=>I.result(runningTrial,'{"message":"x","command":"bad"}'));
assert.throws(()=>I.result(runningTrial,'{"message":"制作テスト"}'));
const proposed=I.result(runningTrial,'{"message":"変更完了"}');
assert.equal(proposed.status,'review');
assert.throws(()=>I.confirm(proposed,{id:p.id,hash:'bad'}));
assert.equal(I.confirm(proposed,{id:p.id,hash:proposed.resultHash}).status,'accepted');
console.log('PASS: implementation trial scope, output validation and approval binding');

assert.equal(I.safeError({code:'EACCES'}),'試験領域の保存に失敗しました（EACCES）');assert(!I.safeError(Error('private path')).includes('private path'));console.log('PASS: safe implementation diagnostics');

const fsTrial=require('node:fs'),osTrial=require('node:os'),pathTrial=require('node:path');
const tempTrial=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'studio-test-'));
try{const st=I.store(tempTrial);st.set(proposed);assert.throws(()=>st.apply({id:p.id,hash:'wrong'}));assert.equal(fsTrial.existsSync(pathTrial.join(tempTrial,p.id)),false);const accepted=st.apply({id:p.id,hash:proposed.resultHash});assert.equal(accepted.status,'accepted');assert.equal(fsTrial.readFileSync(pathTrial.join(tempTrial,p.id,I.FILE),'utf8'),proposed.after);assert.equal(I.store(tempTrial).get().status,'accepted');assert.throws(()=>I.confirm({...proposed,file:'../state.json'},{id:p.id,hash:proposed.resultHash}));console.log('PASS: real isolated file write, readback, reload and scope guard')}finally{fsTrial.rmSync(tempTrial,{recursive:true,force:true})}

const G=require('./game-draft.cjs');const fixture='var VERSION = "1.0.0"; var click = 14;';
const gp=G.plan(M.fresh(),{stream:'horror-main',file:'assets/haptic/haptic.js',message:'変更'},bundle,()=>fixture);
assert.throws(()=>G.plan(M.fresh(),{stream:'battle',file:gp.file,message:'x'},bundle,()=>fixture));
assert.throws(()=>G.plan(M.fresh(),{stream:'horror-main',file:'../state.json',message:'x'},bundle,()=>fixture));
const gr={...gp,status:'running'};
assert.throws(()=>G.propose(gr,'{"edits":[{"old":"missing","new":"x"}]}'));
assert.throws(()=>G.propose(gr,'{"edits":[{"old":"14","new":"("}]}'));
const gd=G.propose(gr,'{"edits":[{"old":"14","new":"16"}]}');
assert.throws(()=>G.confirm(gd,{id:gd.id,hash:gd.resultHash},fixture+' '));
assert.throws(()=>G.confirm(gd,{id:gd.id,hash:'wrong'},fixture));
const gtemp=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'game-draft-test-'));
try{const gs=G.store(gtemp);gs.set(gd);assert.equal(gs.apply({id:gd.id,hash:gd.resultHash},fixture).status,'accepted');assert.equal(fsTrial.readFileSync(pathTrial.join(gtemp,gd.id,'haptic.js'),'utf8'),gd.after);assert.equal(G.store(gtemp).get().status,'accepted')}finally{fsTrial.rmSync(gtemp,{recursive:true,force:true})}
console.log('PASS: real source draft scope, syntax, conflict, approval and disk persistence');

const C=require('./game-check.cjs');const sourceCheck="// 振動（Haptic）\n// スマホをブルッと震わせるだけの小さな部品。ほかの部品から「コツッ」「カチッ」と頼むだけで使う。\n//   Haptic.tick()   かすかな刻み（ドラムを回す時のコリコリ・タブ切替）\n//   Haptic.click()  カチッ（スイッチの切替・ボタンを押した時）\n//   Haptic.thud()   ドンッ（決定・重い動き）\n//   Haptic.warn()   ブブッ（押せない・失敗）\n//   Haptic.set(false)  振動を切る（端末に覚える）   Haptic.on()  今の入り切り\n// 振動に対応していない端末（iPhoneなど）では何も起きない。\n(function(){\n  var VERSION = '1.0.0', KEY = 'hapticOn';\n  var DEFAULTS = { tick:6, click:[14], thud:[30], warn:[24, 40, 24] };   // 振動の長さ(ms)。配列は「震える・止まる」の繰り返し\n  var enabled = true;\n  try { enabled = localStorage.getItem(KEY) !== '0'; } catch(_){}\n  function go(p){ if (!enabled) return; try { if (navigator.vibrate) navigator.vibrate(p); } catch(_){} }\n  window.Haptic = {\n    VERSION: VERSION, DEFAULTS: DEFAULTS,\n    tick: function(){ go(DEFAULTS.tick); }, click: function(){ go(DEFAULTS.click); },\n    thud: function(){ go(DEFAULTS.thud); }, warn: function(){ go(DEFAULTS.warn); },\n    on: function(){ return enabled; },\n    set: function(v){ enabled = !!v; try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch(_){} }\n  };\n})();\n";const cp=G.plan(M.fresh(),{stream:'horror-main',file:'assets/haptic/haptic.js',message:'test'},bundle,()=>sourceCheck);const cr=G.propose({...cp,status:'running'},JSON.stringify({edits:[{old:"VERSION = '1.0.0'",new:"VERSION = '1.0.1'"},{old:'click:[14]',new:'click:[16]'}]}));const ca=G.confirm(cr,{id:cr.id,hash:cr.resultHash},sourceCheck);assert.equal(C.verify(ca).status,'passed');assert.throws(()=>C.verify({...ca,after:ca.after+'x'}));assert.throws(()=>C.verify({...ca,status:'review'}));console.log('PASS: exact haptic change verification');

const H=require('./release-handoff.cjs');const verified={...ca,verification:C.verify(ca)};assert.throws(()=>H.prepare(verified,sourceCheck+'x',bundle.revision));const ht=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'handoff-test-'));try{const h=H.save(ht,verified,sourceCheck,bundle.revision);assert.equal(h.status,'ready');assert.equal(fsTrial.readFileSync(pathTrial.join(ht,h.id,'before.js'),'utf8'),sourceCheck);assert.equal(fsTrial.readFileSync(pathTrial.join(ht,h.id,'after.js'),'utf8'),verified.after);assert.deepEqual(H.save(ht,verified,sourceCheck,bundle.revision),h)}finally{fsTrial.rmSync(ht,{recursive:true,force:true})}console.log('PASS: local release handoff, conflict and recovery source preservation');

const P=require('./github-release-trial.cjs');assert.throws(()=>P.validate(ca));assert.throws(()=>P.client('not-a-token'));console.log('PASS: release trial requires exact approved source and fine-grained token');

const archiveTemp=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'draft-history-'));try{const as=G.store(archiveTemp);as.set(gd);assert.throws(()=>as.archive());as.apply({id:gd.id,hash:gd.resultHash},fixture);assert.equal(as.archive(),true);assert.equal(as.get(),null);assert.equal(G.store(archiveTemp).get(),null);assert.equal(as.history('horror-main')[0].id,gd.id);assert.equal(as.history('battle').length,0);assert.equal(JSON.parse(fsTrial.readFileSync(pathTrial.join(archiveTemp,'history',gd.id+'.json'),'utf8')).after,gd.after)}finally{fsTrial.rmSync(archiveTemp,{recursive:true,force:true})}console.log('PASS: archive preserves full source and allows next job');


const Multi=require('./multi-draft.cjs');
const mp=Multi.plan(M.fresh(),{stream:'evidence',message:'複数変更'},bundle);
assert.equal(Multi.plan(M.fresh(),{stream:'baku-main',message:'x'},bundle).stream,'baku-main');
for(const bad of ['../state.json','dev/ai-workspace/server.cjs','assets/../x.js','assets/.hidden/x.js','.github/x.js','assets/x.exe'])assert(!Multi.allowed(bad));
const mr={...mp,status:'running'},mf={'assets/a.js':'var n=1;','tools/a.html':'<p>old</p>'},mread=p=>mf[p]??null;
const proposal=JSON.stringify({files:[{path:'assets/a.js',edits:[{old:'n=1',new:'n=2'}]},{path:'tools/a.html',edits:[{old:'old',new:'new'}]},{path:'assets/new.js',create:'var x=3;'}]});
const md=Multi.propose(mr,proposal,mread);
assert.equal(md.changes.length,3);assert.throws(()=>Multi.confirm(md,{id:md.id,hash:'bad'},mread));assert.throws(()=>Multi.confirm(md,{id:md.id,hash:md.resultHash},p=>p==='assets/new.js'?'collision':mread(p)));
assert.throws(()=>Multi.propose(mr,JSON.stringify({files:[{path:'assets/a.js',create:'var z=2;'}]}),mread));
assert.throws(()=>Multi.propose(mr,JSON.stringify({files:[],reason:'画像は作れません'}),mread),/AIが変更を作りませんでした（理由：画像は作れません）/);assert.throws(()=>Multi.propose(mr,'not json',mread),/JSONではありません/);assert.equal(Multi.propose(mr,'```json\n'+proposal+'\n```',mread).status,'review');
assert.throws(()=>Multi.propose(mr,JSON.stringify({files:[{path:'assets/new.js',create:'var ='}]}),mread));
const mt=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'multi-test-'));try{const accepted=Multi.confirm(md,{id:md.id,hash:md.resultHash},mread);Multi.save(mt,accepted);assert.equal(JSON.parse(fsTrial.readFileSync(pathTrial.join(mt,'multi-snapshots',md.id+'.json'),'utf8')).changes.length,3);assert.deepEqual(Multi.save(mt,accepted),accepted)}finally{fsTrial.rmSync(mt,{recursive:true,force:true})}
console.log('PASS: multi-file create/edit, scope, conflict, approval, snapshot');

const releaseTest=require('./multi-release.cjs');const rt=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'release-retire-'));try{const accepted=Multi.confirm(md,{id:md.id,hash:md.resultHash},mread);Multi.save(rt,accepted);const ids=Multi.activeSnapshots(rt,'evidence').map(j=>j.id);assert.deepEqual(ids,[accepted.id]);const prepared=releaseTest.prepare('evidence',bundle.revision,Multi.overlay(rt,'evidence'),'RINTOKUKDX/horror-game',ids);assert.deepEqual(prepared.snapshotIds,ids);Multi.retire(rt,'evidence',ids);assert.equal(Multi.overlay(rt,'evidence').length,0);assert(fsTrial.existsSync(pathTrial.join(rt,'multi-snapshots',accepted.id+'.json')));Multi.retire(rt,'evidence',ids);assert.throws(()=>Multi.retire(rt,'battle',ids));assert.throws(()=>releaseTest.recovery({...prepared,status:'registered',commit:bundle.revision},bundle.revision,()=>''));}finally{fsTrial.rmSync(rt,{recursive:true,force:true})}console.log('PASS: registered snapshot retirement preserves originals and rejects wrong streams');

const qs=M.fresh();const qt=M.prepare(qs,'evidence','queue-test-0000001','待機').turn;qt.status='queued';assert.throws(()=>M.prepare(qs,'evidence','queue-test-0000002','重複'));M.recover(qs);assert.equal(qt.status,'interrupted');console.log('PASS: queued turn recovery and exclusion');
const at=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'attach-test-'));try{const A=require('./attachments.cjs').store(at);const a=A.put('evidence',{name:'test.txt',data:Buffer.from('fixture').toString('base64')});assert.equal(A.list('evidence')[0].id,a.id);assert.equal(A.list('battle').length,0);assert.throws(()=>A.remove('battle',a.id));A.remove('evidence',a.id);assert.equal(A.list('evidence').length,0)}finally{fsTrial.rmSync(at,{recursive:true,force:true})}console.log('PASS: attachment library scope and deletion');

const diag=require('./diagnostics.cjs').collect({version:'test',stateFile:__filename,supervised:true,authentication:'verified',active:1,queued:2,limit:2});assert.equal(diag.storage,'readable');assert.equal(diag.workers.queued,2);assert(!JSON.stringify(diag).includes(__filename));assert.equal(require('./diagnostics.cjs').collect({stateFile:__filename,broken:true}).storage,'error');console.log('PASS: diagnostic status without private paths');
{const dd=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'diag-'));try{const sv=pathTrial.join(dd,'supervisor');fsTrial.mkdirSync(pathTrial.join(sv,'data-backup-a'),{recursive:true});fsTrial.writeFileSync(pathTrial.join(sv,'data-backup-a','success.json'),'{}');fsTrial.mkdirSync(pathTrial.join(sv,'data-backup-b','data'),{recursive:true});fsTrial.writeFileSync(pathTrial.join(sv,'data-backup-b','data','f'),Buffer.alloc(2*1048576));fsTrial.mkdirSync(pathTrial.join(dd,'.restore-original-x'));fsTrial.writeFileSync(pathTrial.join(dd,'state.json'),'{}');
const d=require('./diagnostics.cjs').collect({version:'test',stateFile:pathTrial.join(dd,'state.json'),dataDir:dd,active:0,queued:0,limit:2});
assert.equal(d.disk.backups.successful,1);assert.equal(d.disk.backups.other,1);assert.equal(d.disk.quarantines,1);assert.equal(d.disk.backups.sizeMiB,2);assert(Number.isInteger(d.disk.freeMiB));assert(['present','missing','unknown'].includes(d.pdf));assert(!JSON.stringify(d).includes(dd));
assert.equal(require('./diagnostics.cjs').collect({stateFile:__filename}).disk,null);console.log('PASS: diagnostic disk, backup generations and PDF tool without private paths')}finally{fsTrial.rmSync(dd,{recursive:true,force:true})}}

const mig=fsTrial.mkdtempSync(pathTrial.join(osTrial.tmpdir(),'studio-migration-'));try{G.store(mig).set({...gd,status:'running'});const stores=G.stores(mig);assert.equal(stores.get('horror-main').get().status,'interrupted');assert.equal(stores.get('battle').get(),null);assert(fsTrial.existsSync(pathTrial.join(mig,'legacy-job-v0.4.20.json')));stores.get('battle').set({...gd,id:require('node:crypto').randomUUID(),stream:'battle',status:'queued'});assert.equal(G.stores(mig).get('battle').get().status,'interrupted');assert.equal(stores.get('horror-main').get().id,gd.id)}finally{fsTrial.rmSync(mig,{recursive:true,force:true})}console.log('PASS: per-tab legacy migration and restart recovery');

// Compact registry archive tests
{const st={streams:{}};R.init(st);const before=JSON.stringify(st.streams);let x=R.change(st.registry,{op:'archive',project:'horror',tab:'evidence'},'unused');assert(R.locate(x,'evidence').t.archivedAt);assert(!R.activeTabs(x).some(t=>t.id==='evidence'));st.registry=x;R.init(st);assert.equal(JSON.stringify(st.streams),before);x=R.change(x,{op:'restore',project:'horror',tab:'evidence'},'unused');assert(!R.locate(x,'evidence').t.archivedAt);x=R.change(x,{op:'orientation',project:'horror',tab:'evidence',mode:'none'},'unused');x=R.change(x,{op:'orientation',project:'horror',tab:'evidence',mode:'portrait'},'unused');assert.equal(R.locate(x,'evidence').t.preview.path,'tools/evidence-board-lab.html');x=R.change(x,{op:'reorder',project:'horror',tab:'evidence',target:'battle'},'unused');assert.equal(x.projects.find(p=>p.id==='horror').tabs[1].id,'evidence');console.log('PASS: compact registry archive, restore, orientation and reorder')}

{const st={streams:{}};R.init(st);let r=R.change(st.registry,{op:'orientation',project:'horror',tab:'map',mode:'landscape'},'unused');assert.equal(R.locate(r,'map').t.preferredOrientation,'landscape');assert.equal(R.preview(R.locate(r,'map').p,R.locate(r,'map').t).path,'');r=R.change(r,{op:'bind-preview',project:'horror',tab:'map',path:'tools/map-lab.html'},'unused');assert.deepEqual(R.preview(R.locate(r,'map').p,R.locate(r,'map').t),{mode:'landscape',path:'tools/map-lab.html'});console.log('PASS: orientation before preview creation and automatic binding')}

require('./draft-history-test.cjs');
