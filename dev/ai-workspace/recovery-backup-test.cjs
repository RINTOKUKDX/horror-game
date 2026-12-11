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
 fs.writeFileSync(path.join(b,'state.json'),'bad backup');assert.throws(()=>R.restore(data,b));assert.equal(fs.readFileSync(path.join(data,'state.json'),'utf8'),'original');
 fs.symlinkSync(path.join(data,'state.json'),path.join(data,'attachments','link'));assert.throws(()=>R.snapshot(data,back));
 console.log('PASS: restore binary and text data, absent entries, quarantine, corrupt backup rejection, symlink rejection');
}finally{fs.rmSync(root,{recursive:true,force:true})}
