'use strict';
// Keep the plan check in the same process group as the tracked request.
const {spawn}=require('node:child_process');
const model='gpt-6.3-astra';
function check(account,usage,catalog,planOnly=false){
 if(account?.type!=='chatgpt'||!['plus','pro','prolite','promax'].includes(account.planType))return 'ChatGPTの個人向け対象プランを確認できません';
 const r=usage?.rateLimits,c=r?.credits;
 if(usage?.ordinaryUsageAllowed!==true||!r||r.rateLimitReachedType||[r.primary,r.secondary].some(x=>x?.usedPercent>=100))return '契約内の利用枠を確認できません。利用状況を確認してください';
 if(!c||c.hasCredits!==false||c.unlimited!==false)return '追加クレジットを使わずに実行できることを確認できません';
 if(planOnly)return '';
 const m=catalog?.data?.find(x=>x.model===model&&!x.hidden);
 if(!m)return 'この契約のモデル一覧にAstraがありません。VPSのCodexの版と提供状況を確認してください';
 if(!m.supportedReasoningEfforts?.some(x=>x.reasoningEffort==='medium'))return 'この契約でAstraの標準推論を確認できません';
 return '';
}
function wrap(command,enabled,auto=false,effort="medium"){
 return (enabled||auto)&&command.cmd==='codex'?{...command,cmd:process.execPath,args:[__filename,enabled?effort:'plan',...command.args]}:command;
}
function probe(env,cwd,astra=true){
 return new Promise(resolve=>{
  const p=spawn(process.execPath,[__filename,astra?'probe':'plan-probe'],{env,cwd,stdio:['ignore','pipe','ignore']});
  let output='';p.stdout.on('data',x=>output+=x);
  p.on('error',()=>resolve({ok:false,reason:'契約照会を起動できません'}));
  p.on('close',()=>{try{resolve(JSON.parse(output))}catch{resolve({ok:false,reason:'契約照会に失敗しました'})}});
 });
}
module.exports={check,wrap,probe};
if(require.main===module){
 const mode=process.argv[2],probing=['probe','plan-probe'].includes(mode),planOnly=['plan','plan-probe'].includes(mode);
 let wait=false,effort='medium';
 const opts=['-c','forced_login_method="chatgpt"'];
 const child=spawn('codex',[...opts,'app-server'],{stdio:['pipe','pipe','ignore'],cwd:require('node:os').tmpdir()});
 let done=false;
 const timer=setTimeout(()=>finish('契約照会が時間切れになりました'),20000);
 function finish(reason){
  if(done)return;done=true;clearTimeout(timer);child.kill('SIGKILL');
  if(probing){console.log(JSON.stringify({ok:!reason,reason,wait}));return}
  if(reason){console.error((wait?'Astra待機：':'契約確認で停止：')+reason);process.exitCode=1;return}
  const run=spawn('codex',[...(planOnly?[]:['-m',model,'-c','model_reasoning_effort='+JSON.stringify(effort)]),...process.argv.slice(3)],{stdio:'inherit'});
  run.on('error',()=>{process.exitCode=1});run.on('exit',code=>{process.exitCode=code??1});
 }
 const failed=()=>finish('契約照会に失敗しました。VPSのCodexの更新・ログイン状態を確認してください');
 child.on('error',failed);child.on('exit',failed);child.stdin.on('error',failed);
 const send=(id,method,params)=>child.stdin.write(JSON.stringify({id,method,params})+'\n');
 send(1,'initialize',{clientInfo:{name:'studio',version:'1.0.0'}});
 const replies={};
 require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
  if(done)return;
  try{
   const {id,result,error}=JSON.parse(line);
   if(!id)return;
   if(error)return failed();
   if(id===1){
    send(undefined,'initialized',undefined);
    send(2,'account/read',{});send(3,'account/rateLimits/read',{});send(4,'model/list',{});
   }else replies[id]=result;
   if(replies[2]&&replies[3]&&replies[4]){
    const usage=replies[3],r=usage.rateLimits;
    wait=usage.ordinaryUsageAllowed===false&&!!(r?.rateLimitReachedType||[r?.primary,r?.secondary].some(x=>x?.usedPercent>=100));
    if(mode==='low'&&replies[4].data?.find(x=>x.model===model)?.supportedReasoningEfforts?.some(x=>x.reasoningEffort==='low'))effort='low';
    finish(check(replies[2].account,usage,replies[4],planOnly));
   }
  }catch{failed()}
 });
}
