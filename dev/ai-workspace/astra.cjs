'use strict';
// Keep the plan check in the same process group as the tracked request.
const {spawn}=require('node:child_process');
const planError='ChatGPTの個人向け対象プランを確認できません';
const limitReached='契約内の利用枠の上限に達しています';
const eligible=a=>a?.type==='chatgpt'&&['plus','pro','prolite','promax'].includes(a.planType);
const model='gpt-6.3-astra';
// Expose only the numeric windows. Never infer permission from a reset time.
function windows(r){
 return [r?.primary,r?.secondary].flatMap((x,i)=>{
  if(!Number.isInteger(x?.usedPercent)||x.usedPercent<0||x.usedPercent>100)return [];
  const v={slot:i+1,used:x.usedPercent};
  if(Number.isSafeInteger(x.windowDurationMins)&&x.windowDurationMins>0)v.minutes=x.windowDurationMins;
  if(Number.isSafeInteger(x.resetsAt)&&x.resetsAt>0&&x.resetsAt<1e11)v.reset=x.resetsAt*1000;
  return [v];
 });
}
function check(account,usage,catalog,planOnly=false){
 if(!eligible(account))return planError;
 const r=usage?.rateLimits,c=r?.credits;
 if(!r||usage?.ordinaryUsageAllowed==null)return 'Codexから契約内の利用可否を取得できません。ログイン状態とCLIの対応状況を確認してください';
 if(r.spendControlReached===true)return '利用額の制限に達しています。追加課金には切り替えません';
 if(r.rateLimitReachedType||[r.primary,r.secondary].some(x=>x?.usedPercent>=100))return limitReached;
 if(usage.ordinaryUsageAllowed!==true)return '現在、契約内の通常利用が許可されていません';
 if(!c||c.hasCredits!==false||c.unlimited!==false)return '追加クレジットを使わずに実行できることを確認できません';
 if(planOnly)return '';
 const m=catalog?.data?.find(x=>x.model===model&&!x.hidden);
 if(!m)return 'この契約のモデル一覧にAstraがありません。VPSのCodexの版と提供状況を確認してください';
 if(!m.supportedReasoningEfforts?.some(x=>x.reasoningEffort==='medium'))return 'この契約でAstraの標準推論を確認できません';
 return '';
}
function wrap(command,enabled,auto=false){
 return (enabled||auto)&&command.cmd==='codex'?{...command,cmd:process.execPath,args:[__filename,enabled?'medium':'plan',...command.args]}:command;
}
function probe(env,cwd,astra=true){
 return new Promise(resolve=>{
  const p=spawn(process.execPath,[__filename,astra?'probe':'plan-probe'],{env,cwd,stdio:['ignore','pipe','ignore']});
  let output='';p.stdout.on('data',x=>output+=x);
  p.on('error',()=>resolve({ok:false,reason:'契約照会を起動できません'}));
  p.on('close',()=>{try{resolve(JSON.parse(output))}catch{resolve({ok:false,reason:'契約照会に失敗しました'})}});
 });
}
module.exports={check,wrap,probe,windows};
if(require.main===module){
 const mode=process.argv[2],probing=['probe','plan-probe'].includes(mode),planOnly=['plan','plan-probe'].includes(mode);
 let wait=false,effort='medium',quota=[];
 const opts=['-c','forced_login_method="chatgpt"'];
 const child=spawn('codex',[...opts,'app-server'],{stdio:['pipe','pipe','ignore'],cwd:require('node:os').tmpdir()});
 let done=false,stage='init';
 const timer=setTimeout(()=>failure('時間切れです。接続確認をお試しください'),20000);
 function finish(reason){
  if(done)return;done=true;clearTimeout(timer);clearTimeout(retryTimer);child.kill('SIGKILL');
  if(probing){console.log(JSON.stringify({ok:!reason,reason,wait,quota,stage}));return}
  if(reason){console.error((wait?'通常枠待機：':'契約確認で停止：')+reason);process.exitCode=wait?75:1;return}
  const run=spawn('codex',[...(planOnly?[]:['-m',model,'-c','model_reasoning_effort='+JSON.stringify(effort)]),...process.argv.slice(3)],{stdio:'inherit'});
  run.on('error',()=>{process.exitCode=1});run.on('exit',code=>{process.exitCode=code===75?1:(code??1)});
 }
 // Wait for each reply. An unauthenticated usage lookup can fail before
 // account/read, and an ordinary check does not need the Astra catalogue.
 const errors={init:'Codexの起動',account:'ChatGPTのログイン',usage:'契約内の利用枠',models:'Astraのモデル一覧'};
 let active,account,usage,refreshed=false,retried=false,compat=0,nextId=4,retryTimer;
 const cursors=new Set();
 function failure(text){finish(errors[stage]+'を確認できません。'+text)}
 child.on('error',()=>failure('VPSのCodexのインストールを確認してください'));
 child.on('close',()=>failure('照会中にCodexが終了しました。接続確認をお試しください'));
 child.stdin.on('error',()=>failure('Codexと通信できません'));
 function write(msg){if(!done)child.stdin.write(JSON.stringify(msg)+'\n')}
 function request(key,id,method,params){
  stage=key;
  active={id,method,params};
  write(active);
 }
 function login(refreshToken=false){request('account',2,'account/read',refreshToken?{refreshToken:true}:{})}
 function limits(){request('usage',3,'account/rateLimits/read',[{excludeResetCreditDetails:true},{},null][compat])}
 function onError(error,req){
  // Never relay raw provider error text, response bodies, paths or credentials.
  const code=Number(error.code),msg=String(error.message||'');
  if(code===-32602&&stage==='usage'&&compat<2){compat++;return limits()}
  if(code===-32601||code===-32602)return failure('この版のCodexは照会形式に対応していません。VPSのCodexを更新してください');
  if(code===401||/\b401\b|unauthori[sz]ed|authenticat|log[ -]?in|sign[ -]?in|refresh token/i.test(msg)){
   if(stage!=='init'&&!refreshed){
    refreshed=true;cursors.clear();quota=[];
    return login(true);
   }
   return failure('VPSでChatGPTへの再ログインが必要です');
  }
  if(code===429||/\b429\b|too many requests/i.test(msg))return failure('照会が集中しています。時間をおいて接続確認をお試しください');
  if(code===403||/\b403\b|forbidden/i.test(msg))return failure('アクセスが拒否されました。VPSの接続と契約をご確認ください');
  if(code===-32001||[500,502,503,504].includes(code)||/timed? ?out|network|connection reset|temporarily unavailable|\b50[0234]\b/i.test(msg)){
   if(!retried&&stage!=='init'){
    retried=true;
    retryTimer=setTimeout(()=>request(stage,req.id,req.method,req.params),450);
    return;
   }
   return failure('通信が不安定です。少し待ってから接続確認をお試しください');
  }
  failure('「Codex接続確認」で再確認してください');
 }
 require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
  if(done||!active)return;
  let frame;
  try{frame=JSON.parse(line)}catch{return}
  if(!frame||frame.method||String(frame.id)!==String(active.id))return;
  const req=active;active=null;
  try{
   if(frame.error)return onError(frame.error,req);
   const r=frame.result;
   if(!r||typeof r!=='object')return failure('応答形式を確認できません');
   if(stage==='init'){
    write({method:'initialized'});
    return login();
   }
   if(stage==='account'){
    account=r.account;
    if(!account)return failure('VPSでChatGPTにログインしてください');
    if(!eligible(account))return finish(planError);
    return limits();
   }
   if(stage==='usage'){
    usage=r;quota=windows(usage.rateLimits);
    const reason=check(account,usage,null,true);
    wait=reason===limitReached;
    if(reason||planOnly)return finish(reason);
    return request('models',nextId,'model/list',{});
   }
   if(!Array.isArray(r.data))return failure('モデル一覧の形式が異なります');
   if(!r.data.some(x=>x?.model===model&&!x.hidden)&&r.nextCursor){
    if(typeof r.nextCursor!=='string'||cursors.has(r.nextCursor)||cursors.size>=16)return failure('モデル一覧の続きを取得できません');
    cursors.add(r.nextCursor);
    return request('models',++nextId,'model/list',{cursor:r.nextCursor});
   }
   finish(check(account,usage,r));
  }catch{failure('応答形式を確認できません')}
 });
 request('init',1,'initialize',{clientInfo:{name:'studio',version:'1.0.0'}});
}
