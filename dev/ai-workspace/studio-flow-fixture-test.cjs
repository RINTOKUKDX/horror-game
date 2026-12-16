'use strict';
// Private, empty HOME with fake Codex, Claude and Git. No API keys, git remote or actual inference.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),crypto=require('node:crypto');
const {chromium}=require('playwright'),Core=require('./studio-core.cjs'),M=require('./state.cjs'),Tune=require('./tune.cjs'),Art=require('./art.cjs'),Lab=require('./studio-lab.cjs');
const home=fs.mkdtempSync(path.join(os.tmpdir(),'studio-e2e-')),bin=path.join(home,'bin'),root=path.join(home,'.horror-ai-workspace-v1');
fs.mkdirSync(bin);
const fake=(name,body)=>fs.writeFileSync(path.join(bin,name),'#!/usr/bin/env node\n'+body,{mode:0o700});
const origin='https://test.private.ts.net',host='http://127.0.0.1:8765';
const env={USER:'fixture',HOME:home,PATH:bin+':'+process.env.PATH,LANG:'C.UTF-8',HORROR_RUNTIME:'vps',HORROR_VPS_ORIGIN:origin,PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH||path.join(os.homedir(),'.cache/ms-playwright')};
const sleep=n=>new Promise(r=>setTimeout(r,n));
let child,cookie,output='',browser;
async function until(fn,timeout=30000){
 const end=Date.now()+timeout;
 while(Date.now()<end){const x=await fn();if(x)return x;await sleep(120)}
 throw Error('fixture timed out '+output.slice(-500))
}
async function request(route,body){
 const res=await fetch(host+'/api/'+route,{method:body?'POST':'GET',headers:{Cookie:cookie||'',Origin:origin,'Content-Type':'application/json','X-Horror-Request':'1','Sec-Fetch-Site':'same-origin'},body:body?JSON.stringify(body):undefined});
 if(route==='pair')cookie=res.headers.get('set-cookie').split(';')[0];
 return {status:res.status,data:await res.json()};
}
async function ok(route,body){
 const r=await request(route,body);assert(r.status<300,route+' '+JSON.stringify(r.data).slice(0,250));return r.data;
}
async function start(){
 output='';child=cp.spawn(process.execPath,[path.join(__dirname,'server.cjs')],{env,stdio:['ignore','pipe','pipe']});
 for(const p of [child.stdout,child.stderr])p.on('data',x=>output+=x);
 await until(()=>output.includes('PRIVATE PORT ONLY'),12000);
 if(!cookie)await ok('pair',{code:JSON.parse(fs.readFileSync(path.join(root,'vps-session.json'))).pair});
}
async function stop(){
 if(child&&child.exitCode==null&&child.signalCode==null)await new Promise(r=>{child.once('exit',r);child.kill()});
}
const pageText='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><button id="start" style="height:48px">試す</button><p id="counter">0</p><input id="fog" type="range" data-studio-label="霧"><script>document.querySelector("#start").onclick=()=>document.querySelector("#counter").textContent++</script><script id="studio-tests" type="application/json">[{"tap":"#start","changes":"#counter"}]</script></body></html>';
fake('git',String.raw`const a=process.argv;
if(a.includes('rev-parse'))console.log('a'.repeat(40));
if(a.includes('show'))console.log('# 正式資料 テスト');
if(a.includes('ls-tree'))console.log('');`);
fake('claude',String.raw`const a=process.argv;if(a.includes('auth')){console.log(JSON.stringify({loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty'}));process.exit(0)}
const t=require('fs').readFileSync(0,'utf8');
if(a.includes('stream-json')){
 const parts=JSON.parse(t).message.content;
 const png=Buffer.from(parts[0].source.data,'base64');
 if(parts[0].source.media_type!=='image/png'||!parts[1].text.includes('2行4列'))throw Error('missing image');
 const pixels=require('node:zlib').inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
 let answer='';
 for(const y of [56,168])for(const x of [56,168,280,392]){
  const pos=y*(448*3+1)+1+x*3;
  answer+=pixels[pos+2]>200?'B':pixels[pos]>200?pixels[pos+1]>200?'Y':'R':'G';
 }
 if(parts[1].text.includes(answer))throw Error('answer in prompt');
 console.log(JSON.stringify({type:'result',subtype:'success',result:answer}));
}else console.log(t.includes('独立検査')?'確認OK':'相談');`);
fake('codex',String.raw`const fs=require('node:fs'),a=process.argv,h=process.env.HOME;
if(a.includes('login')){console.log('Logged in using ChatGPT');process.exit(0)}
if(a.includes('--version')){console.log('codex-cli 0.177.4');process.exit(0)}
if(a.includes('app-server')){
 const denied=fs.existsSync(h+'/denied');
 const replies=[null,{}, {account:{type:'chatgpt',planType:'plus'}},{ordinaryUsageAllowed:!denied,rateLimits:{primary:{usedPercent:denied?100:20,windowDurationMins:300,resetsAt:2000000000},secondary:{usedPercent:31,windowDurationMins:10080},credits:{hasCredits:false,unlimited:false}}},{data:[{model:'gpt-6.3-astra',hidden:false,supportedReasoningEfforts:[{reasoningEffort:'medium'}]}]}];
 require('readline').createInterface({input:process.stdin}).on('line',line=>{const {id,method,params}=JSON.parse(line);
  if(!id)return;
  const result=method==='model/list'?(params.cursor==='next'?replies[4]:{data:[],nextCursor:'next'}):replies[id];
  console.log(JSON.stringify({id,result}))});
}else{
 const t=fs.readFileSync(0,'utf8');
 if(t.includes('スマホ専用の制作AIの画面だけ'))console.log(JSON.stringify({edits:[{file:'ui.css',old:'color-scheme:dark',new:'color-scheme:dark;letter-spacing:1px'}]}));
 else if(a.includes('workspace-write')){
  if(t.includes('見た目の確認'))console.log('確認OK');
  else if(t.includes('工程 2/')){
   if(!fs.existsSync('tools/scene.html'))throw Error('checkpoint missing');
   if(!fs.existsSync(h+'/resumed')){fs.writeFileSync(h+'/resumed','1');setTimeout(()=>{},20000)}
   else {fs.writeFileSync('tools/second.js','const x=1;');console.log('次の工程')}
  }else{
   if(!t.includes('明るい緑色で画面を作ります。'))throw Error('missing proposal');fs.mkdirSync('tools',{recursive:true});fs.appendFileSync(h+'/edits','!');
   const art=fs.existsSync('assets/studio')?fs.readdirSync('assets/studio')[0]:null;
   const html=fs.readFileSync(h+'/page','utf8');
   fs.writeFileSync('tools/scene.html',art?html.replace('</body>','<script src="../assets/studio/'+art+'"></script><script>const icon=new Image();icon.src=window.studioArt.'+art.slice(0,-3)+';document.body.append(icon)</script></body>'):html);
   console.log('最初の工程');
  }
 }else console.log('明るい緑色で画面を作ります。');
}`);
function unit(){
 const s=M.fresh(),k='map';
 const Agent=require('./agent-loop.cjs');
 assert.deepEqual(Agent.relatedPages(new Map([['tools/map.html','<script src="../assets/map.js?v=2"></script>'],['assets/map.js','']]),['assets/map.js'],'index.html'),['tools/map.html']);
 const proof=require('./vision-proof.cjs').challenge();
 const n=proof.image.readUInt32BE(33);
 const pixels=require('node:zlib').inflateSync(proof.image.subarray(41,41+n));
 let answer='';
 for(const y of [56,168])for(const x of [56,168,280,392]){
  const pos=y*(448*3+1)+1+x*3;
  answer+=pixels[pos+2]>200?'B':pixels[pos]>200?pixels[pos+1]>200?'Y':'R':'G';
 }
 assert(proof.match(answer));assert(!proof.match('RRRRRRRR'));assert(!proof.prompt.includes(answer));
 for(let i=0;i<120;i++){const t=M.prepare(s,k,'message-number-'+String(i).padStart(4,'0'),'ok');M.finish(s,k,t.turn.id,'done','ok')}
 Core.remember(s,k,{user:'覚えて：白い扉\n作品の決定：霧の森\n全体の好み：音は静か'});
 assert.match(Core.context(s,k,'扉'),/白い扉/);assert.doesNotMatch(Core.context(s,'battle','扉'),/白い扉/);
 assert.match(Core.context(s,'battle','霧の森'),/霧の森/);assert.doesNotMatch(Core.context(s,'cut','霧の森'),/霧の森/);
 assert.match(Core.context(s,'cut','音'),/音は静か/);
 assert.equal(Core.route('auto','シナリオ',false,true),'claude');
 const rows=[{sel:'#start',x:14,scale:130},{sel:'#fog',value:20}];
 assert.deepEqual(Tune.read(Tune.patch(pageText,rows)),rows);
 assert.equal(Tune.patch(Tune.patch(pageText,rows),[]),pageText);
 assert.throws(()=>Tune.clean([{sel:'body{}<script>'}]));
 assert.throws(()=>Tune.clean([{sel:'#id',x:1e9}]));
 assert.throws(()=>Lab.build('{"edits":[{"file":"server.cjs","old":"a","new":"b"}]}','a'.repeat(40)));
 assert.throws(()=>Lab.build('{"edits":[{"file":"ui.css","old":"color-scheme:dark","new":"url(external)"}]}','a'.repeat(40)));
 const j={id:crypto.randomUUID(),revision:'a'.repeat(40),stream:k},c=Core.store(home);
 c.write(j,'base',[{path:'tools/a.html',create:'a'}],{index:1});
 assert.throws(()=>c.restore(j,'new base',home,new Map(),()=>true));
 assert.throws(()=>c.restore({...j,stream:'other'},'base',home,new Map(),()=>true));
 const png=cp.execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=green:s=96x48','-frames:v','1','-threads','1','-f','image2pipe','-c:v','png','pipe:1']);
 assert.equal(Art.variant(png,1).readUInt32BE(16),32);assert.match(Art.pack(png,true).code,/image\/webp/);
 fs.writeFileSync(path.join(home,'page'),pageText);
 console.log('PASS: scoped long-term memory, preferences, safety, adjustment serialization and image conversion');
 return png;
}
async function labTest(){
 const rev='a'.repeat(40),commit='b'.repeat(40);
 const proposal=Lab.build(JSON.stringify({edits:[{file:'ui.css',old:'color-scheme:dark',new:'color-scheme:dark;letter-spacing:1px'}]}),rev);
 let current=rev,ci='failure';
 async function api(verb,target,data){
  if(target.startsWith('/git/ref/heads/'))return {object:{sha:target.endsWith('vps-studio-preview')?current:commit}};
  if(verb==='GET'&&target.startsWith('/git/commits/'))return {tree:{sha:rev}};
  if(target==='/git/trees'){assert.deepEqual(data.tree.map(x=>x.path),['dev/ai-workspace/ui.css']);return {sha:rev}}
  if(target==='/git/commits')return {sha:commit};
  if(target==='/git/refs'){assert.match(data.ref,/^refs\/heads\/studio-ui-/);return {}}
  if(target.startsWith('/actions/'))return {workflow_runs:[{head_branch:'studio-ui-'+proposal.id,head_sha:commit,conclusion:ci}]};
  if(target.startsWith('/contents/'))return {encoding:'base64',content:Buffer.from(proposal.files['ui.css']).toString('base64')};
  if(verb==='PATCH'){assert.equal(data.force,false);assert.equal(target,'/git/refs/heads/vps-studio-preview');current=data.sha;return {}}
  throw Error(target);
 }
 const candidate=await Lab.register(proposal,api,false);
 assert.equal(current,rev);await assert.rejects(Lab.register(candidate,api,true),/総合CI/);
 ci='success';assert((await Lab.register(candidate,api,true)).registered);assert.equal(current,commit);
 console.log('PASS: simulated lab branch, failed CI block and approved fast-forward');
}
// Exercise a real worker and the actual server on loopback. There is no device,
// external network, VPN, or real account here. Disconnect before the first byte.
async function launchTest(browser){
 const context=await browser.newContext({viewport:{width:360,height:760},isMobile:true,hasTouch:true});
 const errors=[],posts=[];
 try{
  const manifest=await (await fetch(host+'/studio-manifest.json')).json();
  assert.equal(manifest.id,'/');
  assert.equal(manifest.start_url,'/?studio=launch');
  await context.addCookies([{name:'horror_session',value:cookie.split('=')[1],url:host,httpOnly:true}]);
  await context.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():r.abort());
  context.on('request',r=>{if(r.method()==='POST')posts.push(new URL(r.url()).pathname)});
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  const warm=await context.newPage();
  await warm.goto(host);
  await warm.waitForFunction(()=>window.StudioPWA?.protection()==='有効'&&navigator.serviceWorker.controller);
  await warm.locator('#streams button[data-tab-id="map"]').click();
  await warm.locator('#streams button.active[data-tab-id="map"]').click();
  await warm.fill('#message','端末だけの下書き');
  await warm.evaluate(()=>{
   localStorage.setItem('horror-ai-pending:map',JSON.stringify({stream:'map',message:'未確認の依頼',id:'no-replay-000001'}));
  });
  await warm.close();
  await stop();
  // Previously installed icons still navigate to /. New icons use a different launch URL.
  const phone=await context.newPage();
  phone.setDefaultTimeout(18000);
  for(const launch of ['/',manifest.start_url]){
   await phone.goto(host+launch);
   await phone.locator('#waiting').waitFor();
   assert.equal(await phone.locator('#pair,#workspace,input,textarea').count(),0);
   assert.doesNotMatch(await phone.content(),/端末だけの下書き|未確認の依頼|明るい緑色/);
   assert.deepEqual(await phone.evaluate(()=>caches.keys()),[]);
   assert(await phone.evaluate(()=>fetch('/api/state').then(()=>false,()=>true)));
  }
  await start();
  // VPN recovery will not necessarily trigger an online event.
  await phone.locator('#streams button.active').waitFor();
  assert.equal(await phone.inputValue('#message'),'端末だけの下書き');
  assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('horror-ai-pending:map')).id),'no-replay-000001');
  assert.deepEqual(posts.filter(x=>x==='/api/send'||x.startsWith('/api/update/')),[]);
  await context.clearCookies();
  await phone.goto(host+manifest.start_url);
  await phone.locator('#pair').waitFor();
  assert(await phone.locator('#workspace').isHidden());
  assert.deepEqual(errors,[]);
  console.log('PASS: installed and legacy launches offline, live reconnect, no cache/replay, draft and sign-in guard');
 }finally{await context.close()}
}
async function run(){
 const CI=require('./chat-implement.cjs');
 for(const msg of ['実装できる？','実装していいですか','まだ実装しないで','それでお願いします','「実装して」と書いて','相談だけ','この内容で実装もいらない','制作AIの画面を実装して','実装してほしいけど、まず相談'])assert.equal(CI.intent(msg),'',msg);
 for(const msg of ['その案で実装して','実装してください。','この内容で実装して！'])assert.equal(CI.intent(msg),'previous');
 assert.equal(CI.intent('マップの画面を実装して'),'direct');
 const png=unit();await labTest();
 await start();
 const stream='map',turn=crypto.randomUUID();
 const meta=await ok('attachment',{stream,name:'art.png',data:png.toString('base64')});
 await ok('astra',{enabled:true});
 const plan=await ok('plan-check',{stream});
 assert(plan.ok&&plan.enabled);assert.equal(plan.version,'0.177.4');
 assert.deepEqual(plan.quota,[{slot:1,used:20,minutes:300,reset:2000000000000},{slot:2,used:31,minutes:10080}]);
 assert.equal((await request('send',{stream,id:crypto.randomUUID(),message:'その案で実装して',ai:'chatgpt'})).status,409);
 await ok('send',{stream,id:turn,ai:'chatgpt',message:'・光る森を作って\n・画面を作って\n・操作を追加\n・背景を調整\n・表示を調整',attachments:[meta.id],art:{id:meta.id}});
 const state=()=>ok('state'),job=async()=>(await state()).gameDraft.jobs.map;
 await until(async()=>{const x=(await state()).streams.map.turns.at(-1);if(x.status==='failed')throw Error(x.reply);return x.status==='done'});
 fs.writeFileSync(path.join(home,'denied'),'1');
 assert(!fs.existsSync(path.join(home,'edits')));
 assert.equal((await request('chat-implement',{op:'start',turn,stream})).status,409);
 const approval={stream,id:crypto.randomUUID(),message:'その案で実装して',ai:'auto'};
 await ok('send',approval);
 assert((await ok('send',approval)).duplicate);
 assert.equal((await request('send',{...approval,id:crypto.randomUUID()})).status,409);
 await until(async()=>{const j=await job();if(j?.status==='failed')throw Error(j.error);return j?.status==='waiting'});
 assert(!fs.existsSync(path.join(home,'edits')));
 fs.unlinkSync(path.join(home,'denied'));
 await ok('job-retry',{stream,id:(await job()).id});
 await until(async()=>{const j=await job();if(j?.status==='failed')throw Error(j.error);return fs.existsSync(path.join(home,'resumed'))});
 await stop();await start();
 const done=await until(async()=>{const j=await job();if(j?.status==='failed')throw Error(j.error+' '+JSON.stringify(j.agent));return j?.status==='accepted'&&j},80000);
 assert.equal(fs.readFileSync(path.join(home,'edits'),'utf8'),'!');assert.equal(done.changes.length,3);
 assert.match(done.tests.join(' '),/操作 1件/);assert.match(done.tests.join(' '),/独立検査/);
 assert.equal((await state()).gameDraft.draftPages.map,'tools/scene.html');
 console.log('PASS: plan stop before inference, retry, two stages with server restart, no replay, asset handoff, two viewports, tap assertion and independent review');
 const saved=(await state()).streams.map.baseline;
 assert(saved.image);
 assert.equal((await fetch(host+'/api/check-image?stream=battle&id='+saved.image,{headers:{Cookie:cookie}})).status,404);
 assert.equal((await fetch(host+'/api/check-image?stream=map&id='+saved.image,{headers:{Cookie:cookie}})).status,200);
 assert.equal((await ok('vision-proof',{stream,ai:'chatgpt'})).matched,false);
 async function follow(message,extra={}){
  const id=crypto.randomUUID();
  await ok('send',{id,message,stream,ai:'chatgpt',...extra});
  return until(async()=>{const x=(await state()).streams.map.turns.find(t=>t.id===id);if(x?.status==='failed')throw Error(x.reply);return x?.status==='done'&&x});
 }
 const yes=await follow('それでお願いします');
 assert.deepEqual(yes.forImplementation,[meta.id]);assert.equal(yes.art.id,meta.id);
 const no=await follow('それで、その画像はいらない');
 assert(!no.forImplementation&&!no.attachments&&!no.art);
 const yesAgain=await follow('その画像を参考にして');
 assert.equal(yesAgain.attachments[0].id,meta.id);
 const off=await follow('それでお願いします',{reuse:false});
 assert(!off.forImplementation&&!off.attachments);
 console.log('PASS: scoped image handoff and explicit refusal for both chat and implementation');
 const current=await ok('tune',{stream,op:'open'});
 assert.equal((await request('tune',{stream,op:'save',digest:'stale',rows:[]})).status,400);
 await ok('tune',{stream,op:'save',digest:current.digest,rows:[{sel:'#start',x:15}]});
 assert.equal((await ok('tune',{stream,op:'open'})).rows[0].x,15);
 const first=await ok('lab',{op:'build',digest:null,request:'文字を調整'});
 const lab=await until(async()=>{const r=await ok('lab',{op:'show'});if(r.error)throw Error(r.error);return !r.running&&r});
 assert.equal(lab.item.edits.length,1);
 const html=await (await fetch(host+lab.url,{headers:{Cookie:cookie}})).text();
 assert(!html.includes('光る森'));assert(!html.includes(cookie.split('=')[1]));
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(10000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.context().addCookies([{name:'horror_session',value:cookie.split('=')[1],url:host,httpOnly:true}]);
 await page.route('**/*',async r=>{
  const req=r.request();
  if(!req.url().startsWith(host+'/'))return r.abort();
  if(req.method()!=='POST')return r.continue();
  // Represent the same-origin private HTTPS proxy, without turning off the production Origin guard.
  const res=await request(req.url().slice(host.length+5),req.postDataJSON());
  await r.fulfill({status:res.status,json:res.data});
 });
 await page.addInitScript(()=>{try{localStorage.setItem('horror-ai-stream','map')}catch{}});
 await page.goto(host);
 await page.locator('#workspace').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
 await page.locator('#tune-open').click();
 await page.locator('#tune-save:enabled').waitFor();
 const embedded=page.frameLocator('#tune-screen');
 await page.locator('[data-tool=play]').click();
 const frame=await (await page.locator('#tune-screen').elementHandle()).contentFrame();
 await frame.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  document.body.append(canvas);const c=canvas.getContext('2d');window.ticks=0;
  function draw(){window.ticks++;c.fillStyle='gold';c.fillRect(0,0,canvas.width,canvas.height);requestAnimationFrame(draw)}
  draw();
 });
 await page.locator('#review-wide').click();
 await page.locator('#review-float').click();
 await page.waitForFunction(()=>document.querySelector('#tune-state').textContent.includes('タップ'));
 const beforeFreeze=await frame.evaluate(()=>window.ticks);
 const screenRect=await page.locator('#tune-screen').boundingBox();
 await page.touchscreen.tap(screenRect.x+screenRect.width/2,screenRect.y+screenRect.height/2);
 await page.locator('#review-photo:enabled').waitFor();
 assert.equal(await frame.evaluate(()=>window.ticks),beforeFreeze);
 await page.locator('#review-resume').click();
 await frame.waitForFunction(n=>window.ticks>n,beforeFreeze);
 await frame.evaluate(()=>document.querySelector('canvas').remove());
 await page.locator('#review-float').click();
 await page.locator('#review-wide').click();
 await page.locator('[data-tool=pick]').click();
 console.log('PASS: pause, screen position, photo readiness and resume');
 const btn=await embedded.locator('#start').boundingBox();assert(btn);
 await page.mouse.move(btn.x+8,btn.y+8);await page.mouse.down();await page.mouse.move(btn.x+28,btn.y+8,{steps:4});await page.mouse.up();
 await page.locator('[data-prop=x]').waitFor();
 await page.waitForFunction(()=>document.querySelector('[data-prop=x]')?.value==='35');
 await page.locator('[data-tool=screen]').click();
 const light=page.locator('[data-prop=light]');await light.waitFor();
 await light.evaluate(x=>{x.value=75;x.dispatchEvent(new Event('input'))});
 await page.locator('#tune-save').click();
 await page.locator('#tune-dialog').waitFor({state:'hidden'});
 assert.equal((await ok('tune',{stream,op:'open'})).rows.find(x=>x.sel==='body').light,75);
 await page.locator('#tools-menu summary').click();
 const openHistory=async()=>{
  await page.locator('#tools-menu[open] #history-open').waitFor();
  // Let the embedded game finish compositing below the menu before tapping.
  await page.waitForTimeout(250);
  await page.locator('#history-open').tap();
  await page.locator('#progress[open]').waitFor();
 };
 await openHistory();
 await page.locator('#progress article').first().waitFor();
 const history=()=>ok('draft-history',{stream,op:'list'});
 const initial=await history(), undo={stream,id:initial.entries[0].id,head:initial.head,side:'before'};
 assert.equal((await request('draft-history',{...undo,op:'apply',confirmed:true,token:'bad'})).status,409);
 assert.equal((await history()).head,initial.head);
 const restore=async label=>{
  await page.locator('#progress article').first().getByText(label).click();
  await page.locator('#progress .restore-action').waitFor();
  await page.getByText('復元後を試遊する',{exact:true}).click();
  await page.frameLocator('#progress iframe').locator('#start').waitFor();
  page.once('dialog',d=>d.accept());
  await page.locator('#progress .restore-action').click();
  await page.locator('#progress').waitFor({state:'hidden'});
  await page.locator('#tools-menu summary').click();
 };
 await restore('変更前を見る');
 assert.equal((await ok('tune',{stream,op:'open'})).rows[0].x,15);
 await openHistory();
 await restore('この復元を取り消す');
 assert.equal((await ok('tune',{stream,op:'open'})).rows.find(x=>x.sel==='body').light,75);
 assert.equal((await history()).entries.length,initial.entries.length+2);
 console.log('PASS: authenticated history, stale token, mobile preview, restore and undo');
 await page.locator('#tools-menu[open] #studio-open').waitFor();
 // Wait for Chromium to composite the menu above the sandboxed game frame.
 await page.waitForTimeout(250);await page.locator('#studio-open').click();
 await page.locator('#plan-probe').click();
 await page.waitForFunction(()=>document.querySelector('#plan-result').textContent.includes('使用済み 20%'));
 assert.match(await page.locator('#plan-result').textContent(),/7日枠.*31%/);
 await page.locator('#studio-tools summary').filter({hasText:'画像の読み取り検査'}).click();
 await page.locator('#vision-claude').click();
 await page.waitForFunction(()=>document.querySelector('#vision-result').textContent.includes('8マスの色と順番が一致'));
 assert.match(await page.locator('#vision-result').textContent(),/Astra.*正解と一致しません/);
 console.log('PASS: two quota windows and simultaneous results for mock GPT failure and mock Claude PNG decoding');
 await page.locator('#lab-open').click();
 await page.frameLocator('#lab-screen').locator('#workspace').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
 console.log('PASS: stale save blocked, actual mobile editor save, opaque lab with mock data only');
 await page.close();
 await launchTest(browser);
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop()});
