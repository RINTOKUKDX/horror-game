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
  else if(t.includes('非公開アプリの index.html')){
   if(!t.includes('シンプルモード')||!fs.existsSync('index.html'))throw Error('missing private source');
   const body=fs.readFileSync('index.html','utf8');
   if(t.includes('新規の計算画面')&&body.includes('ここにアプリが表示されます')){
    fs.writeFileSync('index.html',body.replace(/<p>[\s\S]*?<\/p>/,'<button style="height:54px" onclick="this.textContent=2">計算を始める</button>'));
    console.log('計算画面を作成');
   }else{
    if(!body.includes('付せんを追加'))throw Error('wrong app');
    fs.writeFileSync('index.html',body.replace('付せんを追加','付せんを表示'));console.log('点を変更');
   }
  }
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
 }else if(t.includes('付せんを追加')&&t.includes('シンプルモード'))console.log('作図画面のボタン名を変更します。');
 else console.log('明るい緑色で画面を作ります。');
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
  await warm.locator('.home-project[data-project="horror"]').tap();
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
async function appTest(browser){
 const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(6500);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.context().addCookies([{name:'horror_session',value:cookie.split('=')[1],url:host,httpOnly:true}]);
 await page.route('**/*',async r=>{
  const req=r.request();
  if(!req.url().startsWith(host+'/'))return r.abort();
  if(req.method()!=='POST')return r.continue();
  const res=await request(req.url().slice(host.length+5),req.postDataJSON());
  await r.fulfill({status:res.status,json:res.data});
 });
 const q=s=>page.locator(s),tap=async s=>q(s).tap();
 const html='<!doctype html><html lang="ja"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><button style="height:50px" id="draw" onclick="this.textContent=123">付せんを追加</button><script>document.getElementById("draw").dataset.first=innerWidth+"x"+innerHeight</script></body></html>';
 const file={name:'付せん.html',mimeType:'text/html',buffer:Buffer.from(html)};
 const menu=async s=>{await tap('#tools-menu summary');await tap(s)};
 const manage=async()=>{await menu('#manage');await q('.app-list-entry').filter({hasText:/^付せん$/}).tap()};
 const mode=async v=>{await manage();await tap('.compact-gear[aria-label="付せん 設定"]');await tap('.compact-settings [data-view="'+v+'"]');await page.waitForFunction(v=>document.body.classList.contains('simple-tab')===(v==='simple'),v);await tap('.management-close');await q('#chat').waitFor()};
 const go=async()=>{await page.goto(host);await q('#workspace').waitFor()};
 const registryPosts=[],sends=[];
 page.on('request',req=>{
  if(req.method()!=='POST')return;
  if(req.url()===host+'/api/registry')registryPosts.push(req.postDataJSON());
  if(req.url()===host+'/api/send')sends.push(req.postDataJSON());
 });
 await go();await tap('#home-add');
 const name=q('.app-form input:not([type=file])'),upload=q('#app-source');
 assert.equal(await q('.app-form input').count(),1);
 assert.equal(await q('.app-form [type=file]').count(),0);
 assert(!/読み込|HTML|引き継|ファイル/.test(await q('.app-form').innerText()));
 await name.fill('キャンセル用');await name.press('Enter');
 await q('.app-form').getByRole('button',{name:'キャンセル'}).tap();
 assert.equal(registryPosts.length,0);
 await tap('#management .app-add');await name.fill('付せん');
 assert.equal(await q('.app-form [data-view="simple"]').getAttribute('aria-pressed'),'true');
 await q('.app-form').getByRole('button',{name:'アプリを登録'}).tap();
 await q('#chat #app-inherit').waitFor();
 assert.deepEqual(registryPosts,[{op:'app-add',name:'付せん',viewMode:'simple'}]);
 const project=(await ok('state')).registry.projects.find(x=>x.name==='付せん'),stream=project.tabs[0].id;
 assert.equal(project.tabs.length,2);assert(project.tabs[1].summary);assert(!project.sourceDigest);
 assert.equal((await request('registry',{op:'app-import',project:project.id,tab:project.tabs[1].id,html})).status,400);
 await tap('#app-inherit');await upload.setInputFiles(file);
 await tap('#app-return');assert.equal(registryPosts.length,1);
 await q('#message').fill('付せんを呼び出して');await tap('#submit');
 await upload.setInputFiles({...file,name:'図面.dxf'});
 assert(await q('#app-import-confirm').isDisabled());assert.equal(sends.length,0);
 await upload.setInputFiles(file);
 await tap('#app-import-confirm');
 await q('#app-view').waitFor();assert.equal(registryPosts.length,2);
 assert.deepEqual(registryPosts[1],{op:'app-import',project:project.id,tab:stream,html});
 assert.equal(sends.length,0);
 await tap('#app-view');
 const draw=page.frameLocator('#inline-preview').locator('#draw');
 await draw.waitFor();assert.equal(await draw.textContent(),'付せんを追加');
 assert.equal(await draw.getAttribute('data-first'),'360x740');
 assert(!(JSON.stringify(await ok('state'))).includes('付せんを追加'));
 assert.equal((await request('multi-release',{stream,op:'prepare'})).status,403);
 const url=await q('#inline-preview').getAttribute('src');
 const res=await fetch(host+url,{headers:{Cookie:cookie}});
 assert.equal(res.status,200);assert(!res.headers.get('content-security-policy').includes('https:'));
 assert.match(res.headers.get('content-security-policy'),/sandbox allow-scripts/);
 assert.equal(await q('#adjustment-frame:visible,#tune-menu:visible,#tune-open:visible,#draft-tab-open:visible').count(),0);
 const back=async()=>{await page.goBack();await q('#chat').waitFor();await q('#tabbar').waitFor()};
 for(const size of [{width:360,height:740},{width:740,height:360},{width:320,height:640},{width:360,height:740}]){
  await page.setViewportSize(size);
  await page.waitForFunction(({width,height})=>{
   const f=document.querySelector('#inline-preview'),r=f.getBoundingClientRect();
   return r.x===0&&r.y===0&&r.width===width&&r.height===height&&document.elementFromPoint(1,1)===f&&document.elementFromPoint(width-1,height-1)===f;
  },size);
  assert(!await q('header:visible,#tabbar:visible,#compose:visible,#notice:visible').count());
 }
 await draw.tap();
 await back();
 await q('#message').fill('作図テスト');
 await tap('#open-chat');
 assert.equal(await draw.textContent(),'123');
 await back();await mode('standard');assert(await q('#open-chat').isVisible());
 await menu('#open-workbench');await q('#tune-open').waitFor();await back();
 await mode('simple');await tap('#open-chat');assert.equal(await draw.textContent(),'123');
 await go();
 await tap('.home-project[data-project="'+project.id+'"]');await tap('#open-chat');await draw.waitFor();
 assert(await q('body.simple-tab').count());await back();
 assert.equal(await q('#message').inputValue(),'作図テスト');
 const writesBeforeSwitch=registryPosts.length;
 await tap('#streams [data-tab-id="cut"]');await q('#streams .active[data-tab-id="cut"]').waitFor();
 assert.equal(await q('#message').inputValue(),'');
 await tap('#streams [data-tab-id="'+stream+'"]');await tap('#open-chat');await draw.waitFor();await back();
 assert.equal(await q('#message').inputValue(),'作図テスト');
 assert.equal(sends.length,0);assert.equal(registryPosts.length,writesBeforeSwitch);
 await manage();await tap('.new-tab');
 await q('.app-form input:not([type=file])').fill('寸法');
 await tap('.app-form [data-view="standard"]');await tap('.app-confirm');
 await page.waitForFunction(()=>document.getElementById('app-title').textContent==='寸法');
 assert(!await q('body.simple-tab').count());
 const second=(await ok('state')).registry.projects.find(x=>x.id===project.id).tabs.at(-1);
 assert.equal(second.viewMode,'standard');await tap('#open-chat');
 await draw.waitFor();
 await ok('send',{stream,id:crypto.randomUUID(),message:'図面の作成画面を確認したい',ai:'chatgpt'});
 const chat=await until(async()=>{const t=(await ok('state')).streams[stream].turns.at(-1);if(t.status==='failed')throw Error(t.reply);return t.status==='done'&&t});
 assert.match(chat.reply,/作図画面のボタン名/);
 await ok('send',{stream,id:crypto.randomUUID(),message:'点のボタン名の変更を実装して',ai:'chatgpt'});
 const job=await until(async()=>{const j=(await ok('state')).gameDraft.jobs[stream];if(j?.status==='failed')throw Error(j.error+' '+JSON.stringify(j.agent));return j?.status==='accepted'&&j},60000);
 assert.deepEqual(job.changes,[{path:'index.html',privateChange:true,created:false}]);
 assert(!JSON.stringify(job).includes('<!doctype html>'));
 assert.equal(await draw.textContent(),'付せんを追加');
 await back();await tap('[data-tab-id="'+stream+'"]');await tap('#open-chat');
 await page.frameLocator('#inline-preview').getByText('付せんを表示').waitFor();
 assert.equal((await request('registry',{op:'app-import',project:project.id,tab:stream,html})).status,400);
 assert.equal(fs.readFileSync(path.join(root,'private-apps',project.id+'.html'),'utf8'),html);
 console.log('PASS: mocked consultation and implementation, private draft isolated from sibling and original');
 await back();await menu('#add-app');await name.fill('図面');
 await tap('.app-form [data-view="standard"]');await tap('.app-confirm');
 await tap('#app-create');assert(await q('#message').evaluate(n=>n===document.activeElement));
 assert.equal(sends.length,0);await q('#message').fill('製図用のアプリを相談したい');
 await tap('#submit');await q('#chat .message.user').waitFor();
 await until(async()=>{const s=await ok('state'),p=s.registry.projects.find(x=>x.name==='図面');return s.streams[p.tabs[0].id].turns.at(-1)?.status==='done'});
 assert.equal(sends.length,1);assert.equal(await q('#app-source').count(),0);
 await tap('#attach-plus');await tap('#app-import-open');
 await upload.setInputFiles(file);await tap('#app-import-confirm');await tap('#app-view');
 await draw.waitFor();
 const blank=(await ok('state')).registry.projects.find(x=>x.name==='図面');
 assert.equal((await request('registry',{op:'app-import',project:blank.id,tab:blank.tabs[0].id,html})).status,400);
 assert.equal((await request('registry',{op:'app-add',name:'直接',html})).status,400);
 console.log('PASS: name and mode only, import explicitly confirmed from the chat, new consultation, later import, blocked cross-tab write');
 await back();await menu('#add-app');await name.fill('計算');await tap('.app-confirm');await tap('#app-create');
 await q('#message').fill('新規の計算画面を実装して');await tap('#submit');
 const empty=(await ok('state')).registry.projects.find(x=>x.name==='計算'),key=empty.tabs[0].id;
 const created=await until(async()=>{const j=(await ok('state')).gameDraft.jobs[key];if(j?.status==='failed')throw Error(j.error+' '+JSON.stringify(j.agent));return j?.status==='accepted'&&j},60000);
 assert.equal(created.changes[0].path,'index.html');
 assert.equal((await request('registry',{op:'app-import',project:empty.id,tab:key,html})).status,400);
 await tap('#open-chat');
 await page.frameLocator('#inline-preview').getByText('計算を始める').waitFor();
 assert.equal(registryPosts.filter(x=>x.op==='app-import').length,2);
 assert(!fs.existsSync(path.join(root,'private-apps',empty.id+'.html')));
 console.log('PASS: first implementation from a blank chat and protection against later import');
 assert.equal((await request('registry',{op:'tab-view',project:project.id,tab:stream,viewMode:'unknown'})).status,400);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS: private HTML, blank app, mode selection and persistence, chat draft and live preview, disabled release');
}
async function privateSyncTest(browser){
 const fixture=require('./github-sync-test.cjs');
 // Run the real server with the network replaced only in this disposable test process.
 await stop();
 const preload=path.join(home,'fixture.cjs'),remote=path.join(home,'sample.html');
 fs.writeFileSync(remote,fixture.page('付せんを追加'));
 fs.writeFileSync(preload,`const fs=require('node:fs'),f=${JSON.stringify(remote)};
 const source={get text(){return fs.readFileSync(f,'utf8')},set text(v){fs.writeFileSync(f,v)},rev:'1'.repeat(40)};
 global.fetch=require(${JSON.stringify(require.resolve('./github-sync-test.cjs'))}).mock(source);`);
 env.NODE_OPTIONS='--require='+preload;
 await start();delete env.NODE_OPTIONS;
 await ok('astra',{enabled:true});
 const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
 const errors=[],q=s=>page.locator(s),tap=s=>q(s).tap();
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.context().addCookies([{name:'horror_session',value:cookie.split('=')[1],url:host,httpOnly:true}]);
 await page.route('**/*',async r=>{
  const req=r.request();
  if(!req.url().startsWith(host+'/'))return r.abort();
  if(req.method()!=='POST')return r.continue();
  const res=await request(req.url().slice(host.length+5),req.postDataJSON());
  await r.fulfill({status:res.status,json:res.data});
 });
 const action=n=>q('.gh-dialog').getByRole('button',{name:n,exact:true}).tap();
 const status=s=>q('.gh-message').filter({hasText:s}).waitFor();
 await page.goto(host);await tap('#home-add');
 await q('.app-form input').fill('同期ノート');await tap('.app-confirm');
 await q('#message').fill(fixture.fakeKey());
 assert.equal(await q('#message').inputValue(),'');
 assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(fixture.fakeKey()));
 await tap('#app-github');await q('.gh-dialog input').fill(fixture.fakeKey());
 await action('接続する');await action('notebook　›');
 await q('.gh-dialog').getByText(/460,000文字/).waitFor();
 await action('キャンセル');
 assert.equal(Object.keys((await ok('state')).github.links).length,0);
 await action('notebook　›');await action('この保存先に接続する');await status('接続しました');
 const d=await ok('state'),p=d.registry.projects.find(x=>x.name==='同期ノート'),k=p.tabs[0].id;
 assert.equal(d.github.links[p.id].name,'notebook');
 assert(!JSON.stringify(d).includes(fixture.fakeKey()));assert(!JSON.stringify(d).includes('付せんを追加'));
 await action('閉じる');await tap('#open-chat');
 const draw=page.frameLocator('#inline-preview').locator('#draw');
 await draw.waitFor();assert.equal(await draw.textContent(),'付せんを追加');
 await ok('send',{stream:k,id:crypto.randomUUID(),message:'点のボタン名の変更を実装して',ai:'chatgpt'});
 await until(async()=>{const j=(await ok('state')).gameDraft.jobs[k];if(j?.status==='failed')throw Error(j.error);return j?.reported&&j.status==='accepted'},75000);
 assert(fs.readFileSync(remote,'utf8').includes('付せんを追加'));
 await page.goBack();await tap('#tools-menu summary');await tap('#gh-open');
 await action('保存内容を確認');await q('.gh-dialog').getByText(/変更範囲/).waitFor();await action('非公開GitHubに保存');await status('読み戻して確認');
 assert(fs.readFileSync(remote,'utf8').includes('付せんを表示'));
 await action('閉じる');
 fs.writeFileSync(remote,fixture.page('外部で更新'));
 const held=await request('send',{stream:k,id:crypto.randomUUID(),message:'新しい版で相談',ai:'chatgpt'});
 assert.equal(held.status,409);assert.match(held.data.error,/新しい版/);
 assert((await ok('state')).streams[k].turns.every(t=>t.user!=='新しい版で相談'));
 await tap('#home-open');
 await tap('.home-project[data-project="'+p.id+'"]');await tap('#open-chat');
 await page.frameLocator('#inline-preview').getByText('外部で更新').waitFor();
 await page.goBack();await tap('#tools-menu summary');await tap('#gh-open');await action('GitHubの接続を終了');
 await q('.gh-dialog input').waitFor();
 assert(!(await ok('state')).github.connected);
 page.once('dialog',d=>d.dismiss());
 await action('連携を解除して手元で続ける');assert((await ok('state')).github.links[p.id]);
 page.once('dialog',d=>d.accept());
 await action('連携を解除して手元で続ける');await status('連携を解除しました');
 assert(!(await ok('state')).github.links[p.id]);
 assert(fs.readFileSync(remote,'utf8').includes('外部で更新'));
 await action('閉じる');await page.reload();await tap('#open-chat');
 await page.frameLocator('#inline-preview').getByText('外部で更新').waitFor();
 assert(!fs.readFileSync(path.join(root,'state.json'),'utf8').includes(fixture.fakeKey()));
 assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(fixture.fakeKey()));
 assert(!output.includes(fixture.fakeKey()));assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS: mobile private GitHub picker, cancel, connect, 460k preview, mocked implementation, explicit save, external refresh, logout without persisting credentials');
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
 await page.locator('.home-project[data-project="horror"]').tap();
 assert.deepEqual(errors,[]);
 await page.locator('#tools-menu summary').tap();await page.locator('#tune-menu').click();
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
 await page.locator('[data-tool=pick][aria-pressed=true]').waitFor();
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
 await page.locator('#codex-close').click();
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
 await appTest(browser);
 await require('./github-sync-test.cjs').unit();
 await privateSyncTest(browser);
 await launchTest(browser);
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop()});
