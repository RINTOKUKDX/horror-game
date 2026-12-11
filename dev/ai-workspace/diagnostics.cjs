'use strict';
const fs=require('node:fs'),os=require('node:os');
function collect(x){const mem=process.memoryUsage(),total=os.totalmem(),free=os.freemem();let storage='unconfirmed';try{const st=fs.statSync(x.stateFile);storage=st.isFile()?'readable':'invalid'}catch(_){storage='unavailable'}
return {version:x.version,checked:new Date().toISOString(),uptimeSeconds:Math.floor(process.uptime()),supervised:!!x.supervised,authentication:x.authentication,storage:x.broken?'error':storage,workers:{active:x.active,queued:x.queued,limit:x.limit},publishing:!!x.publishing,updating:!!x.updating,updatePhase:x.updatePhase||'unknown',memory:{totalMiB:Math.round(total/1048576),availableEstimateMiB:Math.round(free/1048576),serverRssMiB:Math.round(mem.rss/1048576)},recovery:x.broken?'保存停止。履歴を消さず管理側で確認してください':x.updating?'更新管理の結果を確認してください':x.authentication==='failed'?'既存のChatGPT認証を確認してください':'問題が続く場合は診断結果と症状を保守担当へ共有してください'};
}
module.exports={collect};