'use strict';
// Isolated CI fixture. No real Codex, credentials, public listener or production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-http-test-')),bin=path.join(dir,'bin');fs.mkdirSync(bin);
const fake=path.join(bin,'codex');
fs.writeFileSync(fake,'#!/bin/sh\ncase " $* " in\n*" login status "*) echo "Logged in using ChatGPT"; exit 0;;\nesac\ncat >/dev/null\nsleep 2\nprintf "fixture reply"\n',{mode:0o700});
const origin='https://example.tail123.ts.net',base='http://127.0.0.1:8765';
const env={PATH:bin+':'+process.env.PATH,HOME:dir,USER:'fixture',HORROR_RUNTIME:'vps',HORROR_VPS_ORIGIN:origin,LANG:'C.UTF-8'};
let child,output='',cookie='';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=12000){const end=Date.now()+ms;while(Date.now()<end){const x=await fn();if(x)return x;await pause(50)}throw Error('fixture timeout')}
async function request(route,body,auth=true,extra={}){const headers={...(auth&&cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json','X-Horror-Request':'1',Origin:origin,'Sec-Fetch-Site':'same-origin'}),...extra};const res=await fetch(base+route,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(5000)});const raw=await res.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:res.status,data,headers:res.headers}}
async function main(){
 child=spawn(process.execPath,[path.join(__dirname,'server.cjs')],{env,stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
 const code=await until(()=>{try{return JSON.parse(fs.readFileSync(path.join(dir,'.horror-ai-workspace-v1','vps-session.json'),'utf8')).pair}catch(_){return null}});
 await until(()=>output.includes('PRIVATE PORT ONLY'));
 assert.equal((await request('/api/state',undefined,false)).status,401);
 assert.equal((await request('/api/pair',{code},false,{'Sec-Fetch-Site':'cross-site'})).status,403);
 const pair=await request('/api/pair',{code},false);assert.equal(pair.status,200);cookie=pair.headers.get('set-cookie').split(';')[0];assert.match(pair.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/);
 const state=async()=>{const x=await request('/api/state');assert.equal(x.status,200);return x.data};
 assert.equal((await state()).workers.limit,2);
 const route='/api/codex-login',start=()=>request(route,{op:'start'});
 assert.equal((await request(route,{op:'start'},false)).status,401);
 assert.equal((await request(route,{op:'start'},true,{Origin:'https://example.org'})).status,403);
 const cli=fs.readFileSync(fake);
 fs.writeFileSync(fake,`#!/usr/bin/env node
if(process.argv.includes('login')){console.log('Logged in using ChatGPT');process.exit(0)}
const emit=x=>console.log(JSON.stringify(x));
require('node:readline').createInterface({input:process.stdin}).on('line',s=>{
 const {id,method,params}=JSON.parse(s);
 if(method==='initialize')emit({id,result:{}});
 if(method!=='account/login/start'||params.type!=='chatgptDeviceCode')return;
 emit({id,result:{type:'chatgptDeviceCode',loginId:'secret-session',userCode:'TEST-8989',verificationUrl:'https://auth.openai.com/codex/device'}});
 const complete=loginId=>emit({method:'account/login/completed',params:{loginId,success:true}});
 complete('wrong');
 setTimeout(()=>complete('secret-session'),1300);
});`);
 const a1=(await start()).data;
 assert.equal(a1.state,'starting');
 const read=async(id,op='status')=>(await request(route,{op,id})).data;
 assert.equal((await start()).status,409);
 assert.equal((await read('wrong')).state,'expired');
 assert.equal((await request('/api/send',{message:'test'})).status,409);
 await until(async()=>(await read(a1.id)).code==='TEST-8989');
 assert(!JSON.stringify(await state()).includes('TEST-8989'));
 assert.equal((await read(a1.id,'cancel')).state,'cancelled');
 const a2=(await start()).data;
 await until(async()=>(await read(a2.id)).state==='done');
 assert.deepEqual(await read(a2.id),{state:'done'});
 assert(!/TEST-8989|secret-session/.test(output+fs.readFileSync(path.join(dir,'.horror-ai-workspace-v1','state.json'),'utf8')));
 fs.writeFileSync(fake,cli);
 const ai=require('./ai-runner.cjs');
 assert(!ai.limited('time 14:02:01.429000Z'));
 assert(ai.limited('HTTP 429'));
 assert.match(ai.failureMessage('chatgpt','14:02:01.429000Z Failed to refresh token status=401 Unauthorized',false),/再ログイン/);
 console.log('PASS: paired device login, origin guard, wrong session, cancel, completion, no persisted code, 401 vs 429');
 const manage=body=>request('/api/registry',body);
 const created=await manage({op:'project-add',name:'Fixture project'});assert.equal(created.status,200);
 const project=(await state()).registry.projects.at(-1).id,keys=[];
 for(const name of ['A','B','C','D']){assert.equal((await manage({op:'tab-add',project,name})).status,200);keys.push((await state()).registry.projects.at(-1).tabs.at(-1).id)}
 const [a,b,c,d]=keys;
 const upload=await request('/api/attachment',{stream:a,name:'fixture.txt',data:Buffer.from('fixture text').toString('base64')});assert.equal(upload.status,200);
 const ref=upload.data.id;
 // v0.9.0: video upload as the raw file -> still pictures; JSON-typed or cross-site uploads refused.
 if(require('node:child_process').spawnSync('ffmpeg',['-version']).status===0){const v=path.join(dir,'clip.mp4');require('node:child_process').execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=duration=2:size=160x120:rate=10','-pix_fmt','yuv420p',v]);const raw=(h)=>fetch(base+'/api/attachment-video?stream='+encodeURIComponent(b)+'&name=clip.mp4',{method:'POST',headers:{Cookie:cookie,'X-Horror-Request':'1',Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/octet-stream',...h},body:fs.readFileSync(v)});
  assert.equal((await raw({'Content-Type':'application/json'})).status,403);assert.equal((await raw({'Sec-Fetch-Site':'cross-site'})).status,403);
  const vr=await raw({});const vm=await vr.json();assert.equal(vr.status,200,JSON.stringify(vm));assert.equal(vm.kind,'video');assert(vm.frames.length>=1);
  const th=await fetch(base+'/api/attachment-file?stream='+encodeURIComponent(b)+'&id='+vm.id+'&frame=1',{headers:{Cookie:cookie}});assert.equal(th.status,200);assert.equal(th.headers.get('content-type'),'image/jpeg');
  assert.equal((await request('/api/attachment-manage',{op:'delete',stream:b,id:vm.id})).status,200);console.log('PASS: video upload over HTTP, frame thumbnail, guard')}
 assert.equal((await request('/api/attachment-manage',{op:'list',stream:b})).data.items.length,0);
 const send=(stream,id,attachments)=>request('/api/send',{stream,id,message:'fixture',attachments});
 const ids=['fixture-turn-00001','fixture-turn-00002','fixture-turn-00003','fixture-turn-00004'];
 assert.equal((await send(a,ids[0],[ref])).status,202);
 assert.equal((await send(b,ids[1])).status,202);
 await until(async()=> (await state()).workers.active.length===2);
 assert.equal((await send(c,ids[2])).status,202);
 assert.equal((await send(d,ids[3])).status,202);
 assert.deepEqual((await state()).workers.queued,[c,d]);
 assert.equal((await manage({op:'project-rename',project,name:'blocked'})).status,409);
 assert.equal((await request('/api/attachment-manage',{op:'delete',stream:a,id:ref})).status,409);
 assert.equal((await request('/api/worker-cancel',{stream:d,id:ids[3]})).status,200);
 await until(async()=> (await state()).streams[c].turns.at(-1)?.status==='done');
 const done=await state();assert.equal(done.streams[a].turns.at(-1).reply,'fixture reply');assert.equal(done.streams[b].turns.at(-1).reply,'fixture reply');assert.equal(done.streams[d].turns.at(-1).status,'cancelled');assert.deepEqual(done.workers.active,[]);assert.deepEqual(done.workers.queued,[]);
 assert.equal((await request('/api/attachment-manage',{op:'delete',stream:a,id:ref})).status,409);
 assert.equal((await request('/api/attachment-manage',{op:'list',stream:a})).data.items[0].used,true);
 const diag=await request('/api/diagnostics',{});assert.equal(diag.status,200);assert.equal(diag.data.authentication,'verified');assert(!JSON.stringify(diag.data).includes(dir));
 console.log('PASS: isolated VPS-mode two workers, FIFO, cancellation, registry exclusion and attachment history protection');
}
(async()=>{try{await main()}finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),pause(2000)]);if(child.exitCode===null)child.kill('SIGKILL')}fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
