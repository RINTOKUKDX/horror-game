'use strict';
// Recovery prototype v1.6-trial, 2026-12-12 JST. Offline component; caller must stop writers.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const names=Object.freeze(['state.json','state-before-v0.2.0.json','vps-session.json','game-drafts','attachments','implementation-trial','multi-releases','bakusoku-releases','release-handoffs']);
function exists(p){try{fs.lstatSync(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
function inventory(p,rel='',out=[]){
 const st=fs.lstatSync(p);
 if(st.isSymbolicLink()||(!st.isFile()&&!st.isDirectory()))throw Error('Unsupported backup entry');
 if(st.isDirectory()){out.push([rel,'dir']);for(const n of fs.readdirSync(p).sort())inventory(path.join(p,n),path.join(rel,n),out)}
 else {const hash=crypto.createHash('sha256'),fd=fs.openSync(p,'r'),buf=Buffer.alloc(65536);try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null))>0)hash.update(buf.subarray(0,n))}finally{fs.closeSync(fd)}out.push([rel,'file',st.size,hash.digest('hex')])}
 return out;
}
function copy(src,dst){const s=fs.lstatSync(src);if(s.isDirectory()){fs.mkdirSync(dst,{mode:0o700});for(const n of fs.readdirSync(src))copy(path.join(src,n),path.join(dst,n))}else if(s.isFile()&&!s.isSymbolicLink()){fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL);fs.chmodSync(dst,0o600)}else throw Error('Unsupported backup entry')}
function manifest(dir){return names.map(n=>[n,exists(path.join(dir,n))?inventory(path.join(dir,n)):null])}
function verify(dir,m){if(JSON.stringify(manifest(dir))!==JSON.stringify(m))throw Error('Backup verification failed')}
function snapshot(data,root){
 if(!exists(path.join(data,'state.json')))throw Error('Missing state');
 const m=manifest(data),bytes=m.flatMap(x=>x[1]||[]).reduce((a,x)=>a+(x[2]||0),0);
 const free=fs.statfsSync(root,{bigint:true});if(free.bavail*free.bsize<BigInt(bytes)*2n+64n*1024n*1024n)throw Error('Insufficient backup space');
 const folder=fs.mkdtempSync(path.join(root,'data-backup-'));fs.chmodSync(folder,0o700);
 try{for(const [n,entries] of m)if(entries)copy(path.join(data,n),path.join(folder,n));verify(folder,m);verify(data,m);fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(m),{mode:0o600,flag:'wx'});return folder}catch(e){fs.rmSync(folder,{recursive:true,force:true});throw e}
}
// Retry from immutable backup after an interrupted restore. Each attempt keeps its own quarantine.
// Process interruption is covered; filesystem durability across power loss is not guaranteed.
function restore(data,folder){
 const m=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));verify(folder,m);
 const staging=fs.mkdtempSync(path.join(data,'.restore-stage-'));const quarantine=fs.mkdtempSync(path.join(data,'.restore-original-'));
 for(const [n,entries] of m)if(entries)copy(path.join(folder,n),path.join(staging,n));verify(staging,m);
 const marker=path.join(data,'.recovery-pending.json');
 const pending={backup:folder};
 if(exists(marker)){const old=JSON.parse(fs.readFileSync(marker,'utf8'));if(old.backup!==folder)throw Error('Different restore already pending')}
 else fs.writeFileSync(marker,JSON.stringify(pending),{mode:0o600,flag:'wx'});
 for(const n of names){const dst=path.join(data,n);if(exists(dst))fs.renameSync(dst,path.join(quarantine,n));if(exists(path.join(staging,n)))fs.renameSync(path.join(staging,n),dst)}
 verify(data,m);fs.rmdirSync(staging);fs.unlinkSync(marker);return quarantine;
}
function pending(data){const p=path.join(data,'.recovery-pending.json');return exists(p)?JSON.parse(fs.readFileSync(p,'utf8')).backup:null}
// Only successful-update snapshots explicitly marked by this component are eligible for cleanup.
// Failed updates, unmarked snapshots and quarantines remain untouched.
function retainSuccessful(root,folder,keep=2){
 if(!Number.isInteger(keep)||keep<2)throw Error('Invalid retention');
 if(path.dirname(folder)!==root||!path.basename(folder).startsWith('data-backup-')||!fs.lstatSync(folder).isDirectory())throw Error('Invalid snapshot');
 verify(folder,JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8')));
 fs.writeFileSync(path.join(folder,'success.json'),JSON.stringify({at:Date.now()}),{mode:0o600,flag:'wx'});
 const candidates=[];
 for(const n of fs.readdirSync(root)){if(!/^data-backup-[A-Za-z0-9]+$/.test(n))continue;const p=path.join(root,n);if(!fs.lstatSync(p).isDirectory())continue;
 try{const m=JSON.parse(fs.readFileSync(path.join(p,'success.json'),'utf8'));if(Number.isFinite(m.at))candidates.push({p,at:m.at})}catch(_){}}
 candidates.sort((a,b)=>b.at-a.at||a.p.localeCompare(b.p));
 const protectedSet=new Set([folder,...candidates.filter(c=>c.p!==folder).slice(0,keep-1).map(c=>c.p)]);
 for(const c of candidates)if(!protectedSet.has(c.p))fs.rmSync(c.p,{recursive:true,force:false});
}
module.exports={snapshot,restore,pending,names,retainSuccessful};
