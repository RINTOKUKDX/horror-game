'use strict';
// Isolated CI fixture for ChatGPT / Claude / 両方 / 話し合わせる. Fake CLIs only: no real AI, account, key or production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const AI=require('./ai-runner.cjs'),Cmp=require('./ai-compare.cjs');
// Pure checks first.
assert.equal(AI.planLogin('claude',{code:0,text:'{"loggedIn":true,"authMethod":"claude.ai","apiProvider":"firstParty"}'}),true);
for(const m of ['api_key','apiKey','console','none',''])assert.equal(AI.planLogin('claude',{code:0,text:JSON.stringify({loggedIn:true,authMethod:m,apiProvider:'firstParty'})}),false,m);
assert.equal(AI.planLogin('claude',{code:0,text:'{"loggedIn":true,"authMethod":"claude.ai","apiProvider":"bedrock"}'}),false);
assert.deepEqual(Object.keys(AI.cleanEnv({PATH:'x',ANTHROPIC_API_KEY:'k',ANTHROPIC_AUTH_TOKEN:'t',OPENAI_API_KEY:'o',CLAUDE_CODE_USE_BEDROCK:'1',HOME:'h'})).sort(),['HOME','PATH']);
const c=AI.command('claude');assert(c.args.includes('--restricted')&&c.args.includes('-p'));assert.equal(c.args[c.args.indexOf('--tools')+1],'');
assert.equal(AI.command('claude',['/tmp/x/a.png']).args[AI.command('claude',['/tmp/x/a.png']).args.indexOf('--tools')+1],'');
assert.match(AI.failureMessage('claude','Claude AI usage limit reached|123',false),/利用上限.*追加課金には切り替えていません/);
assert.equal(Cmp.summarizer([],{chatgpt:{status:'done'},claude:{status:'failed'}}),'chatgpt');
assert.equal(Cmp.summarizer([{ai:'both'}],{chatgpt:{status:'done'},claude:{status:'done'}}),'claude');
console.log('PASS: plan-only sign-in, key-free environment, restricted Claude command, limit message, alternating summarizer');

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-ai-test-')),bin=path.join(dir,'bin');fs.mkdirSync(bin);
fs.writeFileSync(path.join(bin,'codex'),'#!/bin/sh\ncase " $* " in\n*" login status "*) echo "Logged in using ChatGPT"; exit 0;;\nesac\nin=$(cat)\nsleep 1\ncase "$in" in\n*"同じ相談に ChatGPT と Claude"*) printf "compare by chatgpt";;\n*"改めた案から最も良い案"*) printf "decided by chatgpt";;\n*"改めた案を示して"*) printf "revised by chatgpt";;\n*) printf "chatgpt reply";;\nesac\n',{mode:0o700});
fs.writeFileSync(path.join(bin,'claude'),'#!/bin/sh\ncase " $* " in\n*" auth status "*) printf \'{"loggedIn":true,"authMethod":"%s","apiProvider":"firstParty"}\' "$(cat "$HOME/claude-method" 2>/dev/null || echo claude.ai)"; exit 0;;\nesac\ncase " $* " in *" --restricted "*) ;; *) printf "not restricted"; exit 3;; esac\nif [ -n "$ANTHROPIC_API_KEY$ANTHROPIC_AUTH_TOKEN" ]; then printf "KEY LEAK"; exit 4; fi\nin=$(cat)\nsleep 1\ncase "$in" in\n*iVBORw0KGgo*) echo \'{"type":"result","subtype":"success","result":"inline bytes"}\';;\n*LIMITTEST*) echo "Claude AI usage limit reached" >&2; exit 1;;\n*"同じ相談に ChatGPT と Claude"*) printf "compare by claude";;\n*"改めた案から最も良い案"*) printf "decided by claude";;\n*"改めた案を示して"*) printf "revised by claude";;\n*) printf "claude reply";;\nesac\n',{mode:0o700});
// AI_FIXTURE_MODE=vps runs the VPS runtime (two slots, parallel answers; must not run as root).
const vpsMode=process.env.AI_FIXTURE_MODE==='vps';
const origin=vpsMode?'https://example.tail123.ts.net':'https://example-8765.app.github.dev',base='http://127.0.0.1:8765';
const env={PATH:bin+':'+process.env.PATH,HOME:dir,USER:'fixture',LANG:'C.UTF-8',...(vpsMode?{HORROR_RUNTIME:'vps',HORROR_VPS_ORIGIN:origin}:{CODESPACES:'true',CODESPACE_NAME:'example'}),ANTHROPIC_API_KEY:'must-not-pass',ANTHROPIC_AUTH_TOKEN:'must-not-pass'};
let child,output='',cookie='';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=20000){const end=Date.now()+ms;while(Date.now()<end){const x=await fn();if(x)return x;await pause(100)}throw Error('fixture timeout')}
async function request(route,body){const headers={...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json','X-Horror-Request':'1',Origin:origin,'Sec-Fetch-Site':'same-origin'})};const res=await fetch(base+route,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(8000)});const raw=await res.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:res.status,data,headers:res.headers}}
async function main(){
 child=spawn(process.execPath,[path.join(__dirname,'server.cjs')],{env,stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
 const code=vpsMode?await until(()=>{try{return JSON.parse(fs.readFileSync(path.join(dir,'.horror-ai-workspace-v1','vps-session.json'),'utf8')).pair}catch(_){return null}}):await until(()=>output.match(/接続コード（本人のみ・15分有効）: ([A-F0-9]+)/)?.[1]);
 if(vpsMode)await until(()=>output.includes('PRIVATE PORT ONLY'));
 const pair=await request('/api/pair',{code});assert.equal(pair.status,200);cookie=pair.headers.get('set-cookie').split(';')[0];
 const state=async()=>(await request('/api/state')).data;
 const last=async k=>(await state()).streams[k].turns.at(-1);
 assert.equal((await state()).providers.claude,true);
 // A project without GitHub sources, so no network is needed in either runtime.
 const manage=body=>request('/api/registry',body);assert.equal((await manage({op:'project-add',name:'Fixture project'})).status,200);const project=(await state()).registry.projects.at(-1).id,keys=[];
 for(const name of ['A','B','C']){assert.equal((await manage({op:'tab-add',project,name})).status,200);keys.push((await state()).registry.projects.at(-1).tabs.at(-1).id)}
 const [E,B,N]=keys;
 // Single AIs.
 assert.equal((await request('/api/send',{stream:E,id:'fixture-ai-000001',message:'q1',ai:'claude'})).status,202);
 let t=await until(async()=>{const x=await last(E);return x?.status==='done'&&x});assert.equal(t.reply,'claude reply');assert.equal(t.ai,'claude');
 assert.equal((await request('/api/send',{stream:E,id:'fixture-ai-000002',message:'q2'})).status,202);
 t=await until(async()=>{const x=await last(E);return x?.id==='fixture-ai-000002'&&x.status==='done'&&x});assert.equal(t.reply,'chatgpt reply');assert.equal(t.ai,'chatgpt');
 assert.equal((await request('/api/send',{stream:E,id:'fixture-ai-000009',message:'q',ai:'gemini'})).status,400);
 // Both: two answers shown side by side, no comparison (v0.5.6).
 assert.equal((await request('/api/send',{stream:B,id:'fixture-ai-000003',message:'q3',ai:'both'})).status,202);
 if(vpsMode){const w=await until(async()=>{const x=(await state()).workers;return x.active.length===2&&x});assert.deepEqual(w.active.sort(),[B,B+'|2']);assert.equal((await request('/api/send',{stream:N,id:'fixture-ai-000010',message:'q',ai:'chatgpt'})).status,202);assert.deepEqual((await state()).workers.queued,[N]);await until(async()=>(await last(N))?.status==='done',30000)}
 t=await until(async()=>{const x=await last(B);return x?.status==='done'&&x},30000);
 assert.equal(t.answers.chatgpt.reply,'chatgpt reply');assert.equal(t.answers.claude.reply,'claude reply');assert.equal(t.summarizer,undefined);assert.equal(t.reply,'【ChatGPT】\nchatgpt reply\n\n【Claude】\nclaude reply');
 // Debate on the latest both turn: revised answers then a decision by the other AI (alternation).
 assert.equal((await request('/api/debate',{stream:B,base:'fixture-ai-000001',id:'fixture-ai-000004'})).status,409);
 assert.equal((await request('/api/debate',{stream:B,base:t.id,id:'fixture-ai-000004'})).status,202);
 t=await until(async()=>{const x=await last(B);return x?.id==='fixture-ai-000004'&&x.status==='done'&&x},30000);
 assert.equal(t.ai,'debate');assert.equal(t.answers.chatgpt.reply,'revised by chatgpt');assert.equal(t.answers.claude.reply,'revised by claude');assert.equal(t.summarizer,'claude');assert.equal(t.reply,'decided by claude');
 // Claude limit inside both: ChatGPT answer shown as is without comparison (v0.5.4), limit message recorded, no paid fallback.
 assert.equal((await request('/api/send',{stream:N,id:'fixture-ai-000005',message:'LIMITTEST',ai:'both'})).status,202);
 t=await until(async()=>{const x=await last(N);return x?.status==='done'&&x},30000);
 assert.equal(t.answers.claude.status,'failed');assert.match(t.answers.claude.reply,/利用上限/);assert.equal(t.summarizer,undefined);assert.match(t.reply,/^【ChatGPT】/);
 // Claude limit alone: failed with the limit message.
 assert.equal((await request('/api/send',{stream:N,id:'fixture-ai-000006',message:'LIMITTEST',ai:'claude'})).status,202);
 t=await until(async()=>{const x=await last(N);return x?.id==='fixture-ai-000006'&&x.status==='failed'&&x});assert.match(t.reply,/Claudeの利用上限.*追加課金には切り替えていません/);
 if(vpsMode){
  const a=await request('/api/attachment',{stream:E,name:'ref.png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='});
  assert.equal(a.status,200);
  const sendImage=(stream,id,message,attachments)=>request('/api/send',{stream,id,message,attachments,ai:'claude'});
  assert.equal((await sendImage(B,'fixture-img-000000', '別タブ',[a.data.id])).status,400);
  for(const [i,message] of ['画像です','さっきの画像を確認','こんにちは'].entries()){
   const id='fixture-img-00000'+i;
   assert.equal((await sendImage(E,id,message,i?[]:[a.data.id])).status,202);
   const x=await until(async()=>{const y=await last(E);return y?.id===id&&y.status==='done'&&y});
   assert.equal(x.reply,i===2?'claude reply':'inline bytes');
  }
  for(const enabled of [true,false]){
   assert.equal((await request('/api/astra',{enabled})).status,200);
   assert.equal((await state()).astra,enabled);
  }
 }
 // API-key sign-in is refused: Claude disabled, sends rejected.
 fs.writeFileSync(path.join(dir,'claude-method'),'api_key');
 assert.equal((await request('/api/send',{stream:E,id:'fixture-ai-000007',message:'q',ai:'claude'})).status,403);
 assert.equal((await request('/api/send',{stream:E,id:'fixture-ai-000008',message:'q',ai:'both'})).status,403);
 const d=(await request('/api/diagnostics',{})).data;assert.equal(d.claude.ok,false);assert.equal(d.claude.method,'api_key');
 assert.doesNotMatch(JSON.stringify(await state()),/KEY LEAK|not restricted|must-not-pass/);
 console.log('PASS ('+(vpsMode?'VPS, parallel':'single slot, sequential')+'): ChatGPT / Claude / both comparison / debate, limit stop without paid fallback, API-key sign-in refused, no key passed');
}
main().then(()=>{child.kill('SIGTERM')},e=>{console.error(e);console.error(output.slice(-2000));child?.kill('SIGKILL');process.exit(1)});
