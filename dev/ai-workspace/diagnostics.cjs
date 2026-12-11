'use strict';
// v0.4.30 2026-12-12 JST: adds disk space, update-backup counts/size and PDF tool presence. No paths are reported.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
function bytes(p,budget){let total=0;const stack=[p];while(stack.length&&budget.n-->0){const q=stack.pop();let st;try{st=fs.lstatSync(q)}catch(_){continue}if(st.isDirectory()){try{for(const n of fs.readdirSync(q))stack.push(path.join(q,n))}catch(_){}}else total+=st.size}return total}
function storageInfo(dir){
 const out={freeMiB:null,backups:{successful:0,other:0,sizeMiB:0},quarantines:0};
 try{const st=fs.statfsSync(dir);out.freeMiB=Math.floor(st.bavail*st.bsize/1048576)}catch(_){}
 const budget={n:200000};let size=0;
 try{const root=path.join(dir,'supervisor');for(const n of fs.readdirSync(root)){if(!/^data-backup-[A-Za-z0-9]+$/.test(n))continue;const p=path.join(root,n);if(fs.existsSync(path.join(p,'success.json')))out.backups.successful++;else out.backups.other++;size+=bytes(p,budget)}}catch(_){}
 try{for(const n of fs.readdirSync(dir))if(/^\.restore-original-/.test(n)){out.quarantines++;size+=bytes(path.join(dir,n),budget)}}catch(_){}
 out.backups.sizeMiB=Math.round(size/1048576);return out;
}
function pdfTool(){const r=spawnSync('pdftotext',['-v'],{timeout:3000,stdio:'ignore',env:{PATH:process.env.PATH}});return r.error?.code==='ENOENT'?'missing':r.error?'unknown':'present'}
function collect(x){const mem=process.memoryUsage(),total=os.totalmem(),free=os.freemem();let storage='unconfirmed';try{const st=fs.statSync(x.stateFile);storage=st.isFile()?'readable':'invalid'}catch(_){storage='unavailable'}
 const disk=x.dataDir?storageInfo(x.dataDir):null;const low=disk&&disk.freeMiB!==null&&disk.freeMiB<1024;
return {version:x.version,checked:new Date().toISOString(),uptimeSeconds:Math.floor(process.uptime()),supervised:!!x.supervised,authentication:x.authentication,storage:x.broken?'error':storage,workers:{active:x.active,queued:x.queued,limit:x.limit},publishing:!!x.publishing,updating:!!x.updating,updatePhase:x.updatePhase||'unknown',memory:{totalMiB:Math.round(total/1048576),availableEstimateMiB:Math.round(free/1048576),serverRssMiB:Math.round(mem.rss/1048576)},disk,pdf:x.dataDir?pdfTool():'unchecked',recovery:x.broken?'保存停止。履歴を消さず管理側で確認してください':x.updating?'更新管理の結果を確認してください':low?'ディスク空きが1GB未満です。更新時のバックアップが作れず更新が止まる場合があります':x.authentication==='failed'?'既存のChatGPT認証を確認してください':'問題が続く場合は診断結果と症状を保守担当へ共有してください'};
}
module.exports={collect};
