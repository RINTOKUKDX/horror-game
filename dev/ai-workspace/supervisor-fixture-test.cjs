'use strict';
// Exercise the actual independent supervisor against disposable local Git history (v1.7-trial; v1.8 background staging).
// Every scenario uses its own temporary HOME; no network, Codex, credentials or production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const ORIGINAL=JSON.stringify({fixture:'must survive'});
// Old fixture server: reports readiness, applies an offered update only while HOME/auto-apply exists.
const OLD="const fs=require('node:fs'),path=require('node:path'),os=require('node:os');console.log('FIXTURE OLD READY');process.send({type:'ready'});process.on('message',m=>{if(m.type==='update-info'&&m.info.phase==='available'&&fs.existsSync(path.join(os.homedir(),'auto-apply')))process.send({type:'apply',target:m.info.target});if(m.type==='update-info'&&m.info.phase==='error')console.log('FIXTURE ROLLBACK READY '+m.info.message)});setInterval(()=>{},1000);";
const DAMAGE="const fs=require('node:fs'),path=require('node:path'),os=require('node:os');const d=path.join(os.homedir(),'.horror-ai-workspace-v1');fs.writeFileSync(path.join(d,'state.json'),'damaged by fixture');fs.rmSync(path.join(d,'attachments'),{recursive:true,force:true});fs.mkdirSync(path.join(d,'new-version-store'),{recursive:true});fs.writeFileSync(path.join(os.homedir(),'new.pid'),String(process.pid));";
const NEW={
 startFail:DAMAGE+"process.exit(1);",
 probationCrash:DAMAGE+"console.log('FIXTURE NEW READY');process.send({type:'ready'});setTimeout(()=>process.exit(3),300);",
 healthy:"const fs=require('node:fs'),path=require('node:path'),os=require('node:os');fs.writeFileSync(path.join(os.homedir(),'new.pid'),String(process.pid));console.log('FIXTURE NEW READY');process.send({type:'ready'});setInterval(()=>{},1000);",
 damagingHealthy:DAMAGE+"console.log('FIXTURE NEW READY');process.send({type:'ready'});setInterval(()=>{},1000);"
};
function fixture(newServer){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'studio-update-fixture-')),repo=path.join(home,'repo'),data=path.join(home,'.horror-ai-workspace-v1'),root=path.join(data,'supervisor');
 const env={PATH:process.env.PATH,HOME:home,USER:'fixture',LANG:'C.UTF-8',HORROR_RUNTIME:'vps',HORROR_VPS_ORIGIN:'https://example.tail123.ts.net',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:path.join(home,'.gitconfig'),HORROR_UPDATE_PROBATION_MS:'2500'};
 const git=(...args)=>execFileSync('git',args,{cwd:repo,env,encoding:'utf8'}).trim();
 const workspace=path.join(repo,'dev','ai-workspace');const write=(n,c)=>fs.writeFileSync(path.join(workspace,n),c);
 const commit=m=>{git('add','.');git('commit','-q','-m',m);return git('rev-parse','HEAD')};
 fs.mkdirSync(workspace,{recursive:true});fs.mkdirSync(data,{recursive:true});fs.writeFileSync(path.join(data,'state.json'),ORIGINAL);fs.mkdirSync(path.join(data,'attachments'));fs.writeFileSync(path.join(data,'attachments','fixture.bin'),Buffer.from([0,1,255]));
 fs.writeFileSync(path.join(home,'auto-apply'),'');
 git('init','-q','-b','vps-studio-preview');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture');
 // Git URL rewrite confines the supervisor's fixed fetch URL to this local repository.
 git('config','--global','url.'+repo+'.insteadOf','https://github.com/RINTOKUKDX/horror-game.git');
 for(const n of ['state.cjs','request-guard.cjs','test.cjs','request-guard-test.cjs','runtime-test.cjs','registry.cjs','registry-ui.js','ui.js','update-panel.js'])write(n,"'use strict';\n");
 for(const n of ['index.html','ui.css'])write(n,'');
 fs.copyFileSync(path.join(__dirname,'runtime.cjs'),path.join(workspace,'runtime.cjs'));
 write('server.cjs',OLD);const initial=commit('initial');
 write('server.cjs',newServer);const candidate=commit('candidate');
 const f={home,data,root,initial,candidate,log:'',child:null,
  start(){f.child=spawn(process.execPath,[path.join(__dirname,'supervisor.cjs'),repo,initial],{env,stdio:['ignore','pipe','pipe']});f.child.stdout.on('data',x=>f.log+=x);f.child.stderr.on('data',x=>f.log+=x);return f.child},
  async until(fn,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const v=fn();if(v)return v;await pause(100)}throw Error('supervisor fixture timeout')},
  count:s=>f.log.split(s).length-1,
  state:()=>fs.readFileSync(path.join(data,'state.json'),'utf8'),
  current:()=>fs.readFileSync(path.join(root,'current'),'utf8'),
  tx:()=>fs.existsSync(path.join(root,'update-transaction.json')),
  backups:()=>fs.readdirSync(root).filter(n=>n.startsWith('data-backup-')),
  killNew(){try{process.kill(Number(fs.readFileSync(path.join(home,'new.pid'),'utf8')),'SIGKILL')}catch(_){}},
  async stop(){const c=f.child;if(c&&c.exitCode===null&&c.signalCode===null){c.kill('SIGTERM');await Promise.race([new Promise(r=>c.once('exit',r)),pause(6500)]);if(c.exitCode===null&&c.signalCode===null)c.kill('SIGKILL')}},
  async done(){await f.stop();f.killNew();fs.rmSync(home,{recursive:true,force:true})}
 };
 return f;
}
function restored(f){
 assert.equal(f.state(),ORIGINAL);
 assert.deepEqual(fs.readFileSync(path.join(f.data,'attachments','fixture.bin')),Buffer.from([0,1,255]));
 assert(!fs.existsSync(path.join(f.data,'new-version-store')),'entry created by failed version must be moved aside');
 assert(fs.readdirSync(f.data).some(n=>n.startsWith('.restore-original-')),'failed version data must be kept in quarantine');
 assert.equal(f.current(),f.initial);assert(!f.tx());
}
const scenarios={
 async 'failed child startup restores data and restarts old revision'(){const f=fixture(NEW.startFail);try{
  f.start();await f.until(()=>f.log.includes('FIXTURE ROLLBACK READY'));
  assert(f.log.includes('UPDATE STAGE PASS '+f.candidate));assert(f.log.includes('UPDATE FAILURE switch'));restored(f);assert.equal(f.child.exitCode,null);
 }finally{await f.done()}},
 async 'new version exiting during probation is rolled back'(){const f=fixture(NEW.probationCrash);try{
  f.start();await f.until(()=>f.log.includes('FIXTURE ROLLBACK READY'));
  assert(f.log.includes('UPDATE PROBATION '+f.candidate));assert(f.log.includes('UPDATE FAILURE probation'));assert(!f.log.includes('UPDATE SUCCESS'));
  assert(f.log.includes('新版の動作確認'));restored(f);assert.equal(f.child.exitCode,null);
  // The failed target is not offered again automatically within the same run.
  await pause(1500);assert.equal(f.count('UPDATE STAGE START'),1);
 }finally{await f.done()}},
 async 'healthy update commits after probation and keeps the backup generation'(){const f=fixture(NEW.healthy);try{
  f.start();await f.until(()=>f.log.includes('UPDATE SUCCESS '+f.candidate));
  assert(f.log.indexOf('UPDATE PRESTAGED '+f.candidate)>=0&&f.log.indexOf('UPDATE PRESTAGED '+f.candidate)<f.log.indexOf('UPDATE STAGE START'),'v1.8: staged in the background before apply');assert.equal(f.current(),f.candidate);assert(!f.tx());assert.equal(f.state(),ORIGINAL);
  // Retention marking runs right after the success log line.
  await f.until(()=>f.backups().some(n=>fs.existsSync(path.join(f.root,n,'success.json'))),5000);
  const b=f.backups();assert.equal(b.length,1);assert(fs.existsSync(path.join(f.root,b[0],'success.json')));assert(fs.existsSync(path.join(f.root,b[0],'data','attachments','fixture.bin')));
  assert(!fs.readdirSync(f.data).some(n=>n.startsWith('.restore-')));
  // Supervisor stop after commit does not roll back on the next start.
  await f.stop();f.killNew();fs.rmSync(path.join(f.home,'auto-apply'));f.log='';f.start();await f.until(()=>f.log.includes('FIXTURE NEW READY'));
  assert(!f.log.includes('STARTUP RECOVERY'));assert.equal(f.current(),f.candidate);
 }finally{await f.done()}},
 async 'supervisor killed during probation rolls back on next start'(){const f=fixture(NEW.damagingHealthy);try{
  f.start();await f.until(()=>f.log.includes('UPDATE PROBATION '+f.candidate));
  f.child.kill('SIGKILL');await new Promise(r=>f.child.once('exit',r));f.killNew();
  assert(f.tx());assert.equal(f.state(),'damaged by fixture');
  // Leftover of a killed snapshot is cleaned, the transaction's own backup is kept.
  fs.mkdirSync(path.join(f.root,'data-backup-halfdone'));
  fs.rmSync(path.join(f.home,'auto-apply'));f.log='';f.start();
  await f.until(()=>f.log.includes('FIXTURE ROLLBACK READY'));
  assert(f.log.includes('STARTUP RECOVERY RESTORED '+f.initial));assert(f.log.includes('RECOVERY SWEEP 1'));assert(!fs.existsSync(path.join(f.root,'data-backup-halfdone')));
  assert(f.log.includes('FIXTURE OLD READY'));restored(f);assert.equal(f.backups().length,1);
 }finally{await f.done()}},
 async 'supervisor SIGTERM during probation leaves transaction for rollback'(){const f=fixture(NEW.damagingHealthy);try{
  f.start();await f.until(()=>f.log.includes('UPDATE PROBATION '+f.candidate));
  f.child.kill('SIGTERM');const code=await new Promise(r=>f.child.once('exit',c=>r(c)));
  assert.equal(code,0);assert(f.tx());assert(!f.log.includes('UPDATE SUCCESS'));
  fs.rmSync(path.join(f.home,'auto-apply'));f.log='';f.start();await f.until(()=>f.log.includes('FIXTURE ROLLBACK READY'));restored(f);
 }finally{await f.done()}},
 async 'unfinished restore without transaction stops for inspection'(){const f=fixture(NEW.healthy);try{
  fs.writeFileSync(path.join(f.data,'.recovery-pending.json'),JSON.stringify({backup:path.join(f.root,'data-backup-x')}));
  f.start();const code=await new Promise(r=>f.child.once('exit',c=>r(c)));
  assert.equal(code,1);assert(f.log.includes('Unfinished recovery requires inspection'));assert(!f.log.includes('FIXTURE OLD READY'));assert.equal(f.state(),ORIGINAL);
 }finally{await f.done()}},
 async 'corrupted transaction record stops without guessing'(){const f=fixture(NEW.healthy);try{
  fs.mkdirSync(f.root,{recursive:true});fs.writeFileSync(path.join(f.root,'update-transaction.json'),'{"oldCommit":');
  f.start();const code=await new Promise(r=>f.child.once('exit',c=>r(c)));
  assert.equal(code,1);assert(f.log.includes('Supervisor startup failed'));assert.equal(f.state(),ORIGINAL);
 }finally{await f.done()}},
 async 'second supervisor refuses to run alongside the first'(){const f=fixture(NEW.healthy);try{
  fs.rmSync(path.join(f.home,'auto-apply'));f.start();await f.until(()=>f.log.includes('FIXTURE OLD READY'));
  const first=f.child;const second=f.start();const code=await new Promise(r=>second.once('exit',c=>r(c)));
  assert.notEqual(code,0);assert.equal(first.exitCode,null);f.child=first;
 }finally{await f.done()}}
};
(async()=>{
 const only=process.argv[2];let failed=0;
 for(const [name,fn] of Object.entries(scenarios)){if(only&&!name.includes(only))continue;try{await fn();console.log('PASS: '+name)}catch(e){failed++;console.error('FAIL: '+name);console.error(e)}}
 if(failed)process.exitCode=1;
})();
