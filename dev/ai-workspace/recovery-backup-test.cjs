'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),R=require('./recovery-backup.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'recovery-trial-')),data=path.join(root,'data'),back=path.join(root,'back');fs.mkdirSync(data);fs.mkdirSync(back);
try{
 fs.writeFileSync(path.join(data,'state.json'),'original');fs.writeFileSync(path.join(data,'vps-session.json'),'fixture session');
 for(const n of ['game-drafts','attachments','multi-releases','release-handoffs','implementation-trial']){fs.mkdirSync(path.join(data,n));fs.writeFileSync(path.join(data,n,'fixture'),Buffer.from([0,1,255]))}
 const b=R.snapshot(data,back);
 fs.writeFileSync(path.join(data,'state.json'),'damaged');fs.rmSync(path.join(data,'attachments'),{recursive:true});fs.mkdirSync(path.join(data,'bakusoku-releases'));fs.writeFileSync(path.join(data,'game-drafts','fixture'),'damaged');
 const q=R.restore(data,b);assert.equal(fs.readFileSync(path.join(data,'state.json'),'utf8'),'original');assert.equal(fs.readFileSync(path.join(data,'vps-session.json'),'utf8'),'fixture session');
 for(const n of ['game-drafts','attachments','multi-releases','release-handoffs','implementation-trial'])assert.deepEqual(fs.readFileSync(path.join(data,n,'fixture')),Buffer.from([0,1,255]));
 assert(!fs.existsSync(path.join(data,'bakusoku-releases')));assert.equal(fs.readFileSync(path.join(q,'state.json'),'utf8'),'damaged');
 // Simulate interruption after live data is moved but before replacement is installed.
 const rename=fs.renameSync;let injected=false;
 fs.renameSync=function(src,dst){if(!injected&&src.includes('.restore-stage-')&&dst===path.join(data,'state.json')){injected=true;throw Error('fixture interruption')}return rename(src,dst)};
 try{assert.throws(()=>R.restore(data,b),/fixture interruption/)}finally{fs.renameSync=rename}
 assert(injected);assert.equal(R.pending(data),b);assert(!fs.existsSync(path.join(data,'state.json')));
 R.restore(data,R.pending(data));assert.equal(R.pending(data),null);assert.equal(fs.readFileSync(path.join(data,'state.json'),'utf8'),'original');
 console.log('PASS: interrupted restore marker and retry');
 const generations=[];
 for(let i=0;i<3;i++){const g=R.snapshot(data,back);generations.push(g);R.retainSuccessful(back,g)}
 assert.equal(generations.filter(g=>fs.existsSync(g)).length,2);assert(fs.existsSync(generations[2]));assert(fs.existsSync(b));assert(fs.existsSync(q));
 console.log('PASS: retain two successful generations, preserve unmarked backups and quarantine');
 fs.writeFileSync(path.join(b,'data','state.json'),'bad backup');assert.throws(()=>R.restore(data,b));assert.equal(fs.readFileSync(path.join(data,'state.json'),'utf8'),'original');
 fs.symlinkSync(path.join(data,'state.json'),path.join(data,'attachments','link'));assert.throws(()=>R.snapshot(data,back));
 console.log('PASS: restore binary and text data, absent entries, quarantine, corrupt backup rejection, symlink rejection');

 // v1.7: entries are protected by exclusion, so data folders added by later versions are included.
 fs.mkdirSync(path.join(data,'future-store'));fs.writeFileSync(path.join(data,'future-store','x.json'),'future');
 fs.mkdirSync(path.join(data,'supervisor'));fs.writeFileSync(path.join(data,'supervisor','current'),'keep');
 fs.mkdirSync(path.join(data,'update-repo.git'));fs.writeFileSync(path.join(data,'update-repo.git','HEAD'),'cache');
 fs.rmSync(path.join(data,'attachments','link'));
 const f=R.snapshot(data,back);
 assert(fs.existsSync(path.join(f,'data','future-store','x.json')));assert(!fs.existsSync(path.join(f,'data','supervisor')));assert(!fs.existsSync(path.join(f,'data','update-repo.git')));
 fs.writeFileSync(path.join(data,'future-store','x.json'),'changed');fs.mkdirSync(path.join(data,'created-after'));fs.writeFileSync(path.join(data,'created-after','y'),'new');
 const q2=R.restore(data,f);
 assert.equal(fs.readFileSync(path.join(data,'future-store','x.json'),'utf8'),'future');assert(!fs.existsSync(path.join(data,'created-after')));
 assert.equal(fs.readFileSync(path.join(q2,'created-after','y'),'utf8'),'new');
 assert.equal(fs.readFileSync(path.join(data,'supervisor','current'),'utf8'),'keep');assert.equal(fs.readFileSync(path.join(data,'update-repo.git','HEAD'),'utf8'),'cache');
 console.log('PASS: unknown data folders protected, later entries quarantined, caches and supervisor untouched');
 // Insufficient space is detected before any change to live data or the backup set.
 const stages=()=>fs.readdirSync(data).filter(n=>n.startsWith('.restore-stage-')).length,stagesBefore=stages();
 const statfs=fs.statfsSync,before=fs.readdirSync(back).length,live=fs.readFileSync(path.join(data,'state.json'),'utf8');
 fs.statfsSync=()=>({bavail:1n,bsize:4096n});
 try{assert.throws(()=>R.snapshot(data,back),/Insufficient backup space/);assert.throws(()=>R.restore(data,f),/Insufficient restore space/)}finally{fs.statfsSync=statfs}
 assert.equal(fs.readdirSync(back).length,before);assert.equal(R.pending(data),null);assert.equal(fs.readFileSync(path.join(data,'state.json'),'utf8'),live);
 assert.equal(stages(),stagesBefore);
 console.log('PASS: insufficient backup and restore space refused before changes');
 // A crash while copying leaves no half backup and no change to live data.
 const copyFile=fs.copyFileSync;let calls=0;fs.copyFileSync=function(...a){if(++calls===2)throw Error('fixture copy crash');return copyFile.apply(this,a)};
 try{assert.throws(()=>R.snapshot(data,back),/fixture copy crash/)}finally{fs.copyFileSync=copyFile}
 assert.equal(fs.readdirSync(back).length,before);assert.equal(fs.readFileSync(path.join(data,'state.json'),'utf8'),live);
 // Leftovers of a killed process (no cleanup ran) are removed by sweep; complete backups and the kept one stay.
 const half=fs.mkdtempSync(path.join(back,'data-backup-'));fs.writeFileSync(path.join(half,'partial'),'x');
 const kept=fs.mkdtempSync(path.join(back,'data-backup-'));
 const stage=fs.mkdtempSync(path.join(data,'.restore-stage-'));fs.writeFileSync(path.join(stage,'state.json'),'stale');
 assert.equal(R.sweep(data,back,kept),2+stagesBefore);assert(!fs.existsSync(half));assert(fs.existsSync(kept));assert(!fs.existsSync(stage));assert(fs.existsSync(f));assert(fs.existsSync(q2));
 console.log('PASS: crash during snapshot leaves no partial backup; startup sweep removes only data-free leftovers');
 // A tampered manifest that points outside the backup or at excluded names is refused.
 const mf=path.join(f,'manifest.json'),orig=fs.readFileSync(mf,'utf8');fs.chmodSync(mf,0o600);
 fs.writeFileSync(mf,JSON.stringify([['../x',null]]));assert.throws(()=>R.restore(data,f),/Invalid manifest/);
 fs.writeFileSync(mf,JSON.stringify([['supervisor',[]]]));assert.throws(()=>R.restore(data,f),/Invalid manifest/);
 fs.writeFileSync(mf,orig);
 console.log('PASS: tampered manifest refused');
}finally{fs.rmSync(root,{recursive:true,force:true})}
