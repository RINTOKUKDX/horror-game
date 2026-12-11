'use strict';
// Exercise the actual independent supervisor against disposable local Git history.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const home=fs.mkdtempSync(path.join(os.tmpdir(),'studio-update-fixture-')),repo=path.join(home,'repo'),data=path.join(home,'.horror-ai-workspace-v1'),root=path.join(data,'supervisor');
const env={PATH:process.env.PATH,HOME:home,USER:'fixture',LANG:'C.UTF-8',HORROR_RUNTIME:'vps',HORROR_VPS_ORIGIN:'https://example.tail123.ts.net',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:path.join(home,'.gitconfig')};
const git=(...args)=>execFileSync('git',args,{cwd:repo,env,encoding:'utf8'}).trim();
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const v=fn();if(v)return v;await pause(100)}throw Error('supervisor fixture timeout')}
let child,log='';
const state=path.join(data,'state.json'),original=JSON.stringify({fixture:'must survive'});
const workspace=path.join(repo,'dev','ai-workspace');
const write=(name,content)=>fs.writeFileSync(path.join(workspace,name),content);
const commit=message=>{git('add','.');git('commit','-m',message);return git('rev-parse','HEAD')};
async function main(){
 fs.mkdirSync(workspace,{recursive:true});fs.mkdirSync(data,{recursive:true});fs.writeFileSync(state,original);fs.mkdirSync(path.join(data,'attachments'));fs.writeFileSync(path.join(data,'attachments','fixture.bin'),Buffer.from([0,1,255]));
 git('init','-b','vps-studio-preview');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture');
 // Git URL rewrite confines the supervisor's fixed fetch URL to this local repository.
 git('config','--global','url.'+repo+'.insteadOf','https://github.com/RINTOKUKDX/horror-game.git');
 for(const n of ['state.cjs','request-guard.cjs','test.cjs','request-guard-test.cjs','runtime-test.cjs','registry.cjs','registry-ui.js','ui.js','update-panel.js'])write(n,"'use strict';\n");
 for(const n of ['index.html','ui.css'])write(n,'');
 fs.copyFileSync(path.join(__dirname,'runtime.cjs'),path.join(workspace,'runtime.cjs'));
 // Child fixture uses the real supervisor IPC protocol, but never starts Codex.
 const old="const fs=require('node:fs');process.send({type:'ready'});process.on('message',m=>{if(m.type==='update-info'&&m.info.phase==='available')process.send({type:'apply',target:m.info.target});if(m.type==='update-info'&&m.info.phase==='error')console.log('FIXTURE ROLLBACK READY')});setInterval(()=>{},1000);";
 write('server.cjs',old);const initial=commit('initial');
 write('server.cjs',"const fs=require('node:fs'),path=require('node:path'),os=require('node:os');fs.writeFileSync(path.join(os.homedir(),'.horror-ai-workspace-v1','state.json'),'damaged by fixture');fs.rmSync(path.join(os.homedir(),'.horror-ai-workspace-v1','attachments'),{recursive:true});process.exit(1);");
 const candidate=commit('fails startup after modifying fixture history');
 child=spawn(process.execPath,[path.join(__dirname,'supervisor.cjs'),repo,initial],{env,stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>log+=x);child.stderr.on('data',x=>log+=x);
 await until(()=>log.includes('FIXTURE ROLLBACK READY'));
 assert(log.includes('UPDATE STAGE PASS '+candidate));
 assert(log.includes('UPDATE FAILURE switch'));
 assert.equal(fs.readFileSync(state,'utf8'),original);
 assert.equal(fs.readFileSync(path.join(root,'current'),'utf8'),initial);
 assert.deepEqual(fs.readFileSync(path.join(data,'attachments','fixture.bin')),Buffer.from([0,1,255]));
 assert(!fs.existsSync(path.join(root,'update-transaction.json')));
 assert.equal(child.exitCode,null);
 console.log('PASS: actual supervisor stage, failed child startup, history restoration and old revision restart');
}
(async()=>{try{await main()}finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),pause(6500)]);if(child.exitCode===null)child.kill('SIGKILL')}fs.rmSync(home,{recursive:true,force:true})}})().catch(e=>{console.error(e);console.error(log);process.exitCode=1});
