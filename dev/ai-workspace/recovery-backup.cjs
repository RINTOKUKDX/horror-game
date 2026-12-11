'use strict';
// Recovery component v1.7-trial, 2026-12-12 JST. Offline component; caller must stop writers.
// Every top-level entry of the private data folder is protected unless it is a rebuildable cache,
// the supervisor's own folder, or a temporary file of this component. New data folders added by
// later app versions are therefore protected without changing this list.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const VERSION='1.7-trial';
const MARGIN=64n*1024n*1024n;
function excluded(n){return n==='supervisor'||n.endsWith('.git')||n.endsWith('.tmp')||n.startsWith('.restore-')||n.startsWith('.recovery-')}
function exists(p){try{fs.lstatSync(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
function entries(dir){return fs.readdirSync(dir).filter(n=>!excluded(n)).sort()}
function inventory(p,rel='',out=[]){
 const st=fs.lstatSync(p);
 if(st.isSymbolicLink()||(!st.isFile()&&!st.isDirectory()))throw Error('Unsupported backup entry');
 if(st.isDirectory()){out.push([rel,'dir']);for(const n of fs.readdirSync(p).sort())inventory(path.join(p,n),path.join(rel,n),out)}
 else {const hash=crypto.createHash('sha256'),fd=fs.openSync(p,'r'),buf=Buffer.alloc(65536);try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null))>0)hash.update(buf.subarray(0,n))}finally{fs.closeSync(fd)}out.push([rel,'file',st.size,hash.digest('hex')])}
 return out;
}
function sync(p){let fd;try{fd=fs.openSync(p,'r');fs.fsyncSync(fd)}catch(_){}finally{if(fd!==undefined)fs.closeSync(fd)}}
// fsync reduces, but does not remove, the risk of loss on power failure or storage faults.
function copy(src,dst){const s=fs.lstatSync(src);if(s.isDirectory()){fs.mkdirSync(dst,{mode:0o700});for(const n of fs.readdirSync(src))copy(path.join(src,n),path.join(dst,n));sync(dst)}else if(s.isFile()&&!s.isSymbolicLink()){fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL);fs.chmodSync(dst,0o600);sync(dst)}else throw Error('Unsupported backup entry')}
function manifest(dir){return entries(dir).map(n=>[n,inventory(path.join(dir,n))])}
function present(m){return m.filter(x=>x[1])}
function verify(dir,m){if(JSON.stringify(manifest(dir))!==JSON.stringify(present(m)))throw Error('Backup verification failed')}
function size(m){return present(m).flatMap(x=>x[1]).reduce((a,x)=>a+(x[2]||0),0)}
function space(dir,bytes,label){const free=fs.statfsSync(dir,{bigint:true});if(free.bavail*free.bsize<BigInt(bytes)+MARGIN)throw Error('Insufficient '+label+' space')}
function writeNew(file,value){fs.writeFileSync(file,value,{mode:0o600,flag:'wx'});sync(file);sync(path.dirname(file))}
function snapshot(data,root){
 if(!exists(path.join(data,'state.json')))throw Error('Missing state');
 const m=manifest(data);
 space(root,size(m)*2,'backup');
 const folder=fs.mkdtempSync(path.join(root,'data-backup-'));fs.chmodSync(folder,0o700);
 // Backed-up data lives in its own subfolder so metadata files never mix with protected entries.
 try{const content=path.join(folder,'data');fs.mkdirSync(content,{mode:0o700});for(const [n] of m)copy(path.join(data,n),path.join(content,n));sync(content);verify(content,m);verify(data,m);writeNew(path.join(folder,'manifest.json'),JSON.stringify(m));return folder}catch(e){fs.rmSync(folder,{recursive:true,force:true});throw e}
}
function load(folder){const m=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));if(!Array.isArray(m)||m.some(x=>!Array.isArray(x)||typeof x[0]!=='string'||x[0].includes('/')||excluded(x[0])))throw Error('Invalid manifest');verify(path.join(folder,'data'),m);return m}
// Retry from immutable backup after an interrupted restore. Each attempt keeps its own quarantine.
// Process interruption is covered; filesystem durability across power loss is not guaranteed.
function restore(data,folder){
 const m=load(folder);
 const marker=path.join(data,'.recovery-pending.json');
 if(exists(marker)){const old=JSON.parse(fs.readFileSync(marker,'utf8'));if(old.backup!==folder)throw Error('Different restore already pending')}
 space(data,size(m),'restore');
 const staging=fs.mkdtempSync(path.join(data,'.restore-stage-'));
 try{for(const [n] of present(m))copy(path.join(folder,'data',n),path.join(staging,n));verify(staging,m)}catch(e){fs.rmSync(staging,{recursive:true,force:true});throw e}
 const quarantine=fs.mkdtempSync(path.join(data,'.restore-original-'));
 if(!exists(marker))writeNew(marker,JSON.stringify({backup:folder,version:VERSION}));
 // Entries created after the snapshot are moved aside, never deleted.
 const names=[...new Set([...entries(data),...present(m).map(x=>x[0])])];
 for(const n of names){const dst=path.join(data,n);if(exists(dst))fs.renameSync(dst,path.join(quarantine,n));if(exists(path.join(staging,n)))fs.renameSync(path.join(staging,n),dst)}
 sync(data);verify(data,m);fs.rmdirSync(staging);fs.unlinkSync(marker);sync(data);return quarantine;
}
function pending(data){const p=path.join(data,'.recovery-pending.json');return exists(p)?JSON.parse(fs.readFileSync(p,'utf8')).backup:null}
// Remove only leftovers that hold no unique data: incomplete snapshots without a manifest
// (the live data was never changed after them) and restore staging copies of immutable backups.
function sweep(data,root,keep){
 let removed=0;
 if(!pending(data))for(const n of fs.readdirSync(data))if(/^\.restore-stage-[A-Za-z0-9]+$/.test(n)){fs.rmSync(path.join(data,n),{recursive:true});removed++}
 for(const n of fs.readdirSync(root)){if(!/^data-backup-[A-Za-z0-9]+$/.test(n))continue;const p=path.join(root,n);if(p===keep||!fs.lstatSync(p).isDirectory()||exists(path.join(p,'manifest.json')))continue;fs.rmSync(p,{recursive:true});removed++}
 return removed;
}
// Only successful-update snapshots explicitly marked by this component are eligible for cleanup.
// Failed updates, unmarked snapshots and quarantines remain untouched.
function retainSuccessful(root,folder,keep=2){
 if(!Number.isInteger(keep)||keep<2)throw Error('Invalid retention');
 if(path.dirname(folder)!==root||!path.basename(folder).startsWith('data-backup-')||!fs.lstatSync(folder).isDirectory())throw Error('Invalid snapshot');
 load(folder);
 writeNew(path.join(folder,'success.json'),JSON.stringify({at:Date.now()}));
 const candidates=[];
 for(const n of fs.readdirSync(root)){if(!/^data-backup-[A-Za-z0-9]+$/.test(n))continue;const p=path.join(root,n);if(!fs.lstatSync(p).isDirectory())continue;
 try{const m=JSON.parse(fs.readFileSync(path.join(p,'success.json'),'utf8'));if(Number.isFinite(m.at))candidates.push({p,at:m.at})}catch(_){}}
 candidates.sort((a,b)=>b.at-a.at||a.p.localeCompare(b.p));
 const protectedSet=new Set([folder,...candidates.filter(c=>c.p!==folder).slice(0,keep-1).map(c=>c.p)]);
 for(const c of candidates)if(!protectedSet.has(c.p))fs.rmSync(c.p,{recursive:true,force:false});
}
module.exports={snapshot,restore,pending,sweep,retainSuccessful,excluded,VERSION};
