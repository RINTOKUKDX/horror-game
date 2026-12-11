'use strict';
// Isolated CI fixture. No real Codex, credentials, public listener or production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-http-test-')),bin=path.join(dir,'bin');fs.mkdirSync(bin);
const fake=path.join(bin,'codex');
fs.writeFileSync(fake,'#!/bin/sh\ncase " $* " in\n*" login status "*) echo "Logged in using ChatGPT"; exit 0;;\nesac\ncat >/dev/null\nsleep 2\nprintf "fixture reply"\n',{mode:0o700});
const origin='https://example-8765.app.github.dev',base='http://127.0.0.1:8765';
const env={PATH:bin+':'+process.env.PATH,HOME:dir,USER:'fixture',CODESPACES:'true',CODESPACE_NAME:'example',LANG:'C.UTF-8'};
let child,output='',cookie='';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=12000){const end=Date.now()+ms;while(Date.now()<end){const x=await fn();if(x)return x;await pause(50)}throw Error('fixture timeout')}
async function request(route,body,auth=true,extra={}){const headers={...(auth&&cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json','X-Horror-Request':'1',Origin:origin,'Sec-Fetch-Site':'same-origin'}),...extra};const res=await fetch(base+route,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(5000)});const raw=await res.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:res.status,data,headers:res.headers}}
async function main(){
 child=spawn(process.execPath,[path.join(__dirname,'server.cjs')],{env,stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
 const code=await until(()=>output.match(/接続コード（本人のみ・15分有効）: ([A-F0-9]+)/)?.[1]);
 assert.equal((await request('/api/state',undefined,false)).status,401);
 assert.equal((await request('/api/pair',{code},false,{'Sec-Fetch-Site':'cross-site'})).status,403);
 const pair=await request('/api/pair',{code},false);assert.equal(pair.status,200);cookie=pair.headers.get('set-cookie').split(';')[0];assert.match(pair.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/);
 const state=async()=>{const x=await request('/api/state');assert.equal(x.status,200);return x.data};
 assert.equal((await state()).workers.limit,1);
 const send=(stream,id)=>request('/api/send',{stream,id,message:'fixture'});
 const ids=['fixture-turn-00001','fixture-turn-00002','fixture-turn-00003'];
 assert.equal((await send('evidence',ids[0])).status,202);
 await until(async()=> (await state()).workers.active.includes('evidence'));
 assert.equal((await send('battle',ids[1])).status,202);
 assert.equal((await send('novel',ids[2])).status,202);
 const waiting=await state();assert.deepEqual(waiting.workers.queued,['battle','novel']);
 assert.equal((await send('evidence',ids[0])).status,200);
 assert.equal((await send('battle','fixture-turn-00004')).status,409);
 assert.equal((await request('/api/worker-cancel',{stream:'novel',id:ids[2]})).status,200);
 await until(async()=> (await state()).streams.battle.turns.at(-1)?.status==='done');
 const done=await state();assert.equal(done.streams.evidence.turns.at(-1).reply,'fixture reply');assert.equal(done.streams.novel.turns.at(-1).status,'cancelled');assert.deepEqual(done.workers.active,[]);assert.deepEqual(done.workers.queued,[]);
 const diag=await request('/api/diagnostics',{});assert.equal(diag.status,200);assert.equal(diag.data.authentication,'verified');assert(!JSON.stringify(diag.data).includes(dir));
 console.log('PASS: isolated HTTP pairing, request guard, FIFO queue, duplicate guard, cancellation, mock reply and diagnostics');
}
(async()=>{try{await main()}finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),pause(2000)]);if(child.exitCode===null)child.kill('SIGKILL')}fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
