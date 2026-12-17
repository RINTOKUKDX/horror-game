'use strict';
// Device authorization only. The CLI owns credentials. Never log or forward raw RPC output.
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {randomUUID}=require('node:crypto');
function create({env,cwd,verified,launch=spawn,expiry=9*60000,setup=30000}){
 let current;
 function active(){return ['starting','waiting'].includes(current?.state)}
 function finish(job,state){
  if(job!==current||!active())return;
  clearTimeout(job.timer);
  job.state=state;
  delete job.code;
  const p=job.process;
  delete job.process;
  delete job.loginId;
  if(p&&!p.killed)p.kill('SIGKILL');
 }
 function cancel(){if(active())finish(current,'cancelled')}
 function start(){
  if(active())return null;
  const job=current={id:randomUUID(),state:'starting'};
  const fail=()=>finish(job,'failed');
  try{
   const p=job.process=launch('codex',['-c','forced_login_method="chatgpt"','app-server'],{env,cwd,stdio:['pipe','pipe','ignore']});
   p.on('error',fail);p.on('close',fail);p.stdin.on('error',fail);p.stdout.on('error',fail);
   job.timer=setTimeout(()=>finish(job,'timeout'),setup);
   const write=(id,method,params)=>p.stdin.write(JSON.stringify({id,method,params})+'\n');
   let next=1;
   createInterface({input:p.stdout}).on('line',line=>{
    if(job!==current||!active())return;
    let m;try{m=JSON.parse(line)}catch{return}
    try{
     if(m?.method==='account/login/completed'){
      if(job.state!=='waiting'||m.params?.loginId!==job.loginId)return;
      finish(job,m.params.success===true&&verified()?'done':'failed');
      return;
     }
     if(m?.method||!next||String(m?.id)!==String(next))return;
     const r=m.result;
     if(m.error||!r)return finish(job,m.error?.code===-32601||m.error?.code===-32602?'unsupported':'failed');
     if(next===1){
      next=2;write(undefined,'initialized');
      return write(2,'account/login/start',{type:'chatgptDeviceCode'});
     }
     next=0;
     if(r.type!=='chatgptDeviceCode'||typeof r.loginId!=='string'||!r.loginId||
        !['https://auth.openai.com/codex/device','https://auth.openai.com/codex/device/'].includes(r.verificationUrl)||
        typeof r.userCode!=='string'||!/^[A-Z0-9-]{6,24}$/i.test(r.userCode))return fail();
     job.loginId=r.loginId;job.code=r.userCode;job.state='waiting';
     clearTimeout(job.timer);
     job.expires=Date.now()+expiry;
     job.timer=setTimeout(()=>finish(job,'timeout'),expiry);
    }catch{fail()}
   });
   write(1,'initialize',{clientInfo:{name:'studio',version:'1.0.0'}});
  }catch{fail()}
  return {id:job.id,state:job.state};
 }
 function read(id,stop=false){
  if(!current||current.id!==id)return {state:'expired'};
  if(stop)cancel();
  const {state,code,expires}=current;
  return state==='waiting'?{state,code,remaining:Math.max(0,expires-Date.now())}:{state};
 }
 return {active,start,read,cancel};
}
module.exports={create};
