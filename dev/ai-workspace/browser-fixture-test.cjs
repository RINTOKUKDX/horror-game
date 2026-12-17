'use strict';
// Browser fixture only: no external preview, real account or production data.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),R=require('./registry.cjs'),M=require('./state.cjs');
const state=M.fresh();const payload={version:'0.4.29',streams:state.streams,registry:state.registry,labels:R.labels(state.registry),remaining:null,projectSources:true,workers:{active:[],queued:[],limit:2,queueLimit:12},gameDraft:{jobs:{},publishing:false,draftPages:{},history:{},files:Object.fromEntries(Object.keys(state.streams).map(k=>[k,['auto']]))},implementation:null,broken:false,update:null};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/api/read'){
 let body='';req.on('data',s=>body+=s);req.on('end',()=>{
 const b=JSON.parse(body),tab=payload.streams[b.stream];
 if(b.unreadCount===2&&b.turnId===tab.turns.at(-1).id){tab.unread=false;tab.unreadIds=[]}
 res.setHeader('Content-Type','application/json');res.end('{}')});return
}if(p==='/api/state'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(payload))}if(p==='/api/attachment-manage'){res.setHeader('Content-Type','application/json');return res.end('{"items":[]}')}if(p.startsWith('/api/')){res.writeHead(400,{'Content-Type':'application/json'});return res.end('{"error":"fixture only"}')}const n=p==='/'?'index.html':p.slice(1);if(!/^[a-zA-Z0-9_.-]+$/.test(n)||!fs.existsSync(path.join(__dirname,n))){res.writeHead(404);return res.end()}res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':n.endsWith('.html')?'text/html':'application/json');res.end(fs.readFileSync(path.join(__dirname,n)))});
async function sharedBarTest(browser,url){
 const mock=structuredClone(payload),id='item-11111111-2222-3333-4444-555555555555',key='main-'+id;
 mock.registry=R.change(mock.registry,{op:'app-add',name:'設計ノート',viewMode:'simple'},id);
 mock.registry=R.change(mock.registry,{op:'archive',project:'bakusoku',tab:'timeline'},'unused');
 R.init(mock);mock.labels=R.labels(mock.registry);mock.workbench=true;
 mock.github={connected:false,links:{}};
 mock.astra=true;
 let completeLogin=false,loginCalls=[];
 mock.streams[key].turns.push({id:'failed-test',ai:'chatgpt',status:'failed',user:'確認用',reply:'契約確認で停止：照会失敗'});
 const page=await browser.newPage({viewport:{width:320,height:690},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(8000);
 const errors=[],sent=[],q=s=>page.locator(s),tap=s=>q(s).tap();
 const tab=k=>'#streams [data-tab-id="'+k+'"]';
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const req=r.request(),p=req.url().slice(url.length);
  if(!req.url().startsWith(url+'/'))return r.abort();
  if(p==='/api/state')return r.fulfill({json:mock});
  if(p==='/api/codex-login'){
   const {op}=req.postDataJSON();loginCalls.push(op);
   return r.fulfill({json:op==='start'?{id:'test-only'}:op==='cancel'?{state:'cancelled'}:completeLogin?{state:'done'}:{state:'waiting',code:'TEST-8989',remaining:420000}});
  }
  if(p==='/api/plan-check')return r.fulfill({json:{version:'0.1.2',enabled:mock.astra,ok:false,stage:'models',reason:'Astraのモデル一覧を確認できません'}});
  if(p==='/api/astra'){mock.astra=req.postDataJSON().enabled;return r.fulfill({json:{ok:true}})}
  if(p==='/api/attachment'){
   await new Promise(resolve=>setTimeout(resolve,600));
   return r.fulfill({json:{id:'test-txt',kind:'text',name:req.postDataJSON().name}});
  }
  if(p==='/api/draft-preview')return r.fulfill({json:{url:'/draft-view/local'}});
  if(p==='/draft-view/local')return r.fulfill({contentType:'text/html',body:'<html><body>Preview</body></html>'});
  if(p==='/api/send'){
   const b=req.postDataJSON();sent.push(b.stream);
   if(sent.length===1)return r.fulfill({status:400,json:{error:'最新の正式資料を取得できませんでした。'}});
   mock.streams[b.stream].turns.push({id:b.id,user:b.message,reply:'成功',status:'done'});
   return r.fulfill({json:{ok:true}});
  }
  if(req.method()==='POST')return r.fulfill({json:{items:[]}});
  return r.continue();
 });
 const reach=async(side,k)=>{
  const arrow=q('#'+side+'-tab');
  for(let i=0;i<12&&await arrow.isEnabled();i++){
   await arrow.tap();await page.waitForTimeout(360);
  }
  assert(await arrow.isDisabled());
  const row=await q('#streams').boundingBox(),b=await q(tab(k)).boundingBox();
  assert(b.x>=row.x-1&&b.x+b.width<=row.x+row.width+1,'end of tab strip unreachable');
 };
 await page.goto(url);await tap('.home-project[data-project="bakusoku"]');
 await q(tab('baku-main')+'.active').waitFor();
 assert.equal(await q('#streams .tab-group').count(),3);
 assert.equal(await q(tab('timeline')).count(),0);
 assert.equal(await q('#streams [data-tab-id]').count(),mock.registry.projects.flatMap(p=>p.tabs.filter(t=>!t.archivedAt)).length);
 assert.deepEqual(await q('#streams .tab-app').allTextContents(),mock.registry.projects.map(p=>p.name));
 await tap(tab('baku-main'));await q('#message').fill('資料を確認したい');await tap('#submit');
 await q('#notice').filter({hasText:'最新の正式資料'}).waitFor();
 await tap('#home-open');await q('#home-screen').waitFor();assert.equal(await q('#notice').textContent(),'');
 await tap('.home-project[data-project="'+id+'"]');await q(tab(key)+'.active').waitFor();
 assert.equal(await q('#notice').textContent(),'');
 assert.equal(await q('#message').inputValue(),'');
 assert.equal(await q('#ai-pick button').textContent(),'Astra');
 await tap('#chat .check-inline');
 await q('#plan-result').filter({hasText:'モデル一覧'}).waitFor();
 await tap('#codex-standard');
 await q('#plan-result').filter({hasText:'通常のCodexを選びました'}).waitFor();
 await tap('#codex-close');
 await tap('#tools-menu summary');await tap('#login-open');
 assert.deepEqual(loginCalls,[]);
 await tap('#login-start');await q('#login-code').filter({hasText:'TEST-8989'}).waitFor();
 assert.equal(await q('#login-link').getAttribute('href'),'https://auth.openai.com/codex/device');
 assert(!await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('TEST-8989')));
 const link=await q('#login-link').boundingBox();assert(link.x>=0&&link.x+link.width<=320);
 await tap('#login-close');await page.waitForTimeout(250);assert(loginCalls.includes('cancel'));
 assert.equal(await q('#login-code').textContent(),'');
 await tap('#tools-menu summary');await tap('#login-open');await tap('#login-start');
 await q('#login-code').filter({hasText:'TEST-8989'}).waitFor();
 completeLogin=true;
 await q('#login-info').filter({hasText:'ログインできました'}).waitFor();
 assert.equal(await q('#login-code').textContent(),'');await tap('#login-close');
 assert.equal(await q('#ai-pick button').textContent(),'Codex');
 assert.equal(sent.length,1);
 await tap('#attach-plus');
 await q('#attach-menu.open').waitFor();await page.waitForTimeout(200);
 for(const sel of ['#gh-chat','#app-import-open','#attach-menu label[for="attach-photo"]','#attach-menu label[for="attach-file"]']){
  const el=q(sel),box=await el.boundingBox();
  assert(box&&box.width>130&&box.height>=44&&box.height<64&&box.x>0&&box.x+box.width<=320&&box.y>=0,sel+' '+JSON.stringify(box));
  assert(await el.evaluate(n=>n.scrollWidth<=n.clientWidth));
 }
 await tap('#attach-plus');
 const name='作業用の資料-間違えたファイル.txt';
 await q('#attach-file').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from('unused')});
 await q('#attach-status').filter({hasText:name}).waitFor();
 assert(await q('#submit').isDisabled());
 await q('#attach-list .att-file-name').filter({hasText:name}).waitFor();
 assert.equal(await q('#attach-status').textContent(),'');
 await tap('#attach-list .att-x');assert.equal(await q('#attach-list').textContent(),'');
 assert(await q('#submit').isEnabled());
 await q('#message').fill('このアプリの下書き');await tap('#open-chat');await q('#overview').waitFor();
 assert(await q('header').isHidden());assert(await q('#tabbar').isHidden());
 await page.goBack();await q('#tabbar').waitFor();
 await reach('left','baku-main');await tap(tab('baku-main'));await q(tab('baku-main')+'.active').waitFor();
 assert.match(await q('#notice').textContent(),/最新の正式資料/);
 await tap(tab('baku-main'));assert.equal(await q('#message').inputValue(),'資料を確認したい');
 await tap('#submit');await q('#chat .reply').filter({hasText:'成功'}).waitFor();
 assert.equal(await q('#notice').textContent(),'');
 await q('#tabbar').waitFor();
 await reach('right',key);await tap(tab(key));await q(tab(key)+'.active').waitFor();
 assert.equal(await q('#streams [aria-current="true"]').count(),1);
 assert.equal(await q('#notice').textContent(),'');
 await tap('#streams [aria-label="設計ノート 管理"]');
 await q('#management h2').filter({hasText:'設計ノート'}).waitFor();await tap('.management-close');
 await q('#chat').waitFor();
 assert.equal(await q('#message').inputValue(),'このアプリの下書き');
 assert.deepEqual(sent,['baku-main','baku-main']);assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS: all apps on one strip, archived tab hidden, both arrows, duplicate names, targeted settings, isolated drafts and warnings, successful retry');
}
async function homeTest(browser,url){
 const mock=structuredClone(payload),posts=[],errors=[];
 mock.version=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/name="page-ver" content="([^"]+)"/)[1];
 mock.workbench=true;mock.update={phase:'idle',current:'a'.repeat(40)};
 const reply={id:'answer-home-001',user:'確認',reply:'準備完了',status:'done',at:new Date().toISOString()};
 Object.assign(mock.streams.battle,{turns:[reply],unread:true,unreadIds:[reply.id]});
 mock.streams.cut.turns.push({...reply,id:'running-home-001',status:'running',reply:''});
 const page=await browser.newPage({viewport:{width:360,height:750},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const req=r.request(),p=req.url().slice(url.length);
  if(!req.url().startsWith(url+'/'))return r.abort();
  if(p==='/api/state')return r.fulfill({json:mock});
  if(req.method()!=='POST')return r.continue();
  posts.push(p);
  if(p==='/api/read'){
   assert.equal(req.postDataJSON().stream,'battle');
   Object.assign(mock.streams.battle,{unread:false,unreadIds:[]});
   return r.fulfill({json:{}});
  }
  return r.fulfill({status:400,json:{error:'fixture only'}});
 });
 const q=s=>page.locator(s),tap=s=>q(s).tap(),home=async()=>{await tap('#home-open');await q('#home-screen').waitFor()};
 const app=id=>'.home-project[data-project="'+id+'"]',tab=id=>'#streams [data-tab-id="'+id+'"]';
 const active=async(id,other)=>{
  await q(tab(id)+'.active').waitFor();
  assert.equal(await q(tab(other)).count(),1);
  assert.equal(await q('#streams .tab-group').count(),mock.registry.projects.length);
  assert(await q('#home-open').isVisible());
 };
 await page.addInitScript(()=>{try{if(!localStorage.getItem('horror-ai-stream'))localStorage.setItem('horror-ai-stream','baku-main')}catch{}});
 await page.goto(url+'/?studio=launch');await q('#home-add').waitFor();
 assert.equal(await q('.home-project').count(),2);
 assert(await q('#tabbar').isHidden());assert(await q('#update').isVisible());
 assert.equal(await q('.home-stat.check').textContent(),'確認待ち 1件');
 assert.equal(await q('.home-stat.active').textContent(),'作業中 1件');
 await tap('#tools-menu summary');assert(await q('#manage').isVisible());await tap('#tools-menu summary');
 await tap('#home-progress');await q('#progress .progress-link').first().waitFor();await tap('#progress-close');
 await tap('[aria-label="クトゥルフ 管理"].home-manage');await q('.new-tab').waitFor();await tap('.management-close');
 await q('#home-screen').waitFor();assert.deepEqual(posts,[]);
 await tap(app('horror'));await active('horror-main','cut');
 await q('#tabbar').waitFor();
 const dock=await q('#tabbar').boundingBox(),composer=await q('#compose').boundingBox();
 assert(dock.y>=composer.y+composer.height&&Math.abs(dock.y+dock.height-750)<2);
 const group=await q('#streams .current').boundingBox(),chosen=await q('#streams .active').boundingBox();
 assert.equal(chosen.y,group.y);assert.equal(group.y,dock.y);
 assert.equal(await q(tab('battle')+'.attention').count(),1);
 assert.equal(await q(tab('cut')+'.running').count(),1);
 await q('#message').focus();
 await page.setViewportSize({width:360,height:460});
 await q('#tabbar').waitFor({state:'hidden'});
 await page.setViewportSize({width:360,height:750});
 await q('#tabbar').waitFor();
 assert(await q('#message').evaluate(e=>e===document.activeElement));
 await tap(tab('novel'));await active('novel','cut');
 await tap(tab('novel'));await q('#message').fill('残す下書き');await home();
 assert.match(await q(app('horror')).textContent(),/前回/);
 assert.match(await q(app('bakusoku')).textContent(),/前回/);
 await tap(app('bakusoku'));await active('baku-main','battle');await tap(tab('subtitle'));await active('subtitle','battle');
 await page.goBack();await q('#home-screen').waitFor();
 await page.reload();await q('#home-screen').waitFor();
 await tap(app('bakusoku'));await active('subtitle','battle');await home();
 await tap(app('horror'));await active('novel','subtitle');await tap(tab('novel'));
 assert.equal(await q('#message').inputValue(),'残す下書き');await home();
 assert.equal(posts.filter(p=>p==='/api/read').length,0);
 await tap('.home-stat.check');await q('#chat').waitFor();
 assert.equal(await q('#chat-title').textContent(),'戦闘');
 await page.waitForFunction(()=>document.querySelector('#chat').textContent.includes('準備完了'));
 await home();await q('.home-stat.check').waitFor({state:'detached'});
 assert.equal(posts.filter(p=>p==='/api/read').length,1);
 assert(!posts.some(p=>['/api/send','/api/registry'].includes(p)));
 await tap('.home-stat.active');await q('#chat').waitFor();assert.equal(await q('#chat-title').textContent(),'カット');
 assert.deepEqual(errors,[]);
 await page.close();console.log('PASS: home, shared tabs, recent selection, phone back and reload, unsent text, review and active shortcuts without unsolicited writes');
}
(async()=>{let browser;try{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({headless:true});await homeTest(browser,url);await sharedBarTest(browser,url);const page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{try{if(!localStorage.getItem('horror-ai-stream'))localStorage.setItem('horror-ai-stream','evidence')}catch{}});
 await page.goto(url);await page.locator('#workspace').waitFor({state:'visible'});await page.locator('.home-project[data-project="horror"]').tap();await page.locator('#streams button.active').click();page.setDefaultTimeout(8000);const startTab=await page.locator('#chat-title').textContent();
await page.locator('#tools-menu summary').click();
await page.locator('#progress-open').click();
const item=name=>page.locator('#progress .progress-link').filter({has:page.getByText(name,{exact:true})});
await item('戦闘').click();
assert.equal(await page.locator('#chat-title').textContent(),'戦闘');
const msg='ダイスの大きさを変更して';
await page.fill('#message',msg);await page.click('#submit');
await page.getByText('はい、移動する',{exact:true}).click();
assert.equal(await page.locator('#chat-title').textContent(),'ダイスシステム');
assert.equal(await page.inputValue('#message'),msg);
await page.fill('#message','直前の変更を戻して');await page.click('#submit');
await page.getByText('ダイスシステム の復元',{exact:true}).waitFor();
await page.locator('#progress-close').click();
await page.locator('#tools-menu summary').click();
await page.locator('#progress-open').click();await item(startTab).click();
assert.deepEqual(errors,[]);
await page.locator('#streams button.active').waitFor({state:'visible'});
await page.locator('#streams button.active').click();
console.log('PASS: mobile dashboard, component handoff without sending, restore search');
await page.locator('#message').fill('fixture chat');await page.locator('#tools-menu summary').click();await page.locator('#open-edit').click();assert(await page.locator('#game-input').isHidden());await page.locator('#close-edit').click();await page.locator('#tools-menu summary').click();await page.locator('#attach-manage').click();await page.locator('#attach-library-panel').waitFor({state:'visible'});await page.locator('#attach-library-close').click();
await page.evaluate(()=>document.fullscreenElement?document.exitFullscreen():null);await page.waitForTimeout(300);for(const size of [{width:320,height:640},{width:360,height:300},{width:780,height:360},{width:360,height:780}]){await page.setViewportSize(size);await page.waitForTimeout(750);const rect=await page.locator('#submit').boundingBox();assert(rect&&rect.x>=-1&&rect.x+rect.width<=size.width+1&&rect.y>=-1&&rect.y+rect.height<=size.height+1,JSON.stringify({size,rect}));}
const tab=state.streams.evidence;
const at=new Date().toISOString();
tab.turns=[{id:'old',status:'done',user:'前回',reply:'既読の回答。'.repeat(220),at}];
const {turn}=M.prepare(state,'evidence','unread-answer-001','今回の質問');
M.finish(state,'evidence',turn.id,'done','最初の未読。'.repeat(280));
const report={id:'unread-report',kind:'impl',status:'done',reply:'実装が完了しました',at};
tab.turns.push(report);M.markUnread(tab,report);
assert.deepEqual(tab.unreadIds,[turn.id,report.id]);
await page.reload();
await page.locator('#streams button.active').click();
await page.locator('#chat .unread-gold').first().waitFor();
await page.waitForTimeout(600);
assert.equal(tab.unread,false);
assert.equal(await page.locator('#chat .unread-gold').count(),2);
assert.equal(await page.locator('#chat .user.unread-gold').count(),0);
assert.equal(await page.locator('#chat .impl-note.unread-gold').count(),1);
const top=await page.evaluate(()=>document.querySelector('#chat .unread-gold').getBoundingClientRect().top-document.querySelector('#chat').getBoundingClientRect().top);
assert(top>=0&&top<30,'unread starts at '+top);
await page.locator('#home-open').tap();
await page.locator('.home-project[data-project="horror"]').tap();
await page.locator('#streams button.active').waitFor({state:'visible'});
await page.locator('#streams button.active').click();
await page.locator('#chat').waitFor({state:'visible'});
await page.waitForTimeout(400);
assert.equal(await page.locator('#chat .unread-gold').count(),0);
assert(await page.locator('#chat').evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<3));
console.log('PASS: first unread reply, report, read acknowledgement, close and reopen');
payload.update={phase:'available',target:'a'.repeat(40),current:'b'.repeat(40)};
await page.evaluate(()=>{
 localStorage.setItem('horror-ai-pending',JSON.stringify({stream:'evidence',message:'未確認の文',id:'pending-0000000001'}));
 localStorage.setItem('horror-ai-draft-v1:evidence','別の下書き');
});
await page.reload();
await page.locator('#streams button.active').waitFor();
assert(await page.locator('#update').isEnabled());
assert.match(await page.locator('#status').textContent(),/版が異なります/);
await page.locator('#streams button[data-tab-id="battle"]').click();
await page.locator('#streams button.active[data-tab-id="battle"]').waitFor();
await page.locator('#tools-menu summary').click();
await page.locator('#manage').click();
await page.locator('#management').waitFor({state:'visible'});
await page.goBack();
await page.locator('#streams button.active').waitFor();
await page.locator('#tools-menu summary').click();
await page.locator('#reload-studio').click();
await page.waitForURL(/reload=/);
await page.locator('#streams button.active').waitFor();
assert.equal(await page.evaluate(()=>localStorage.getItem('horror-ai-draft-v1:evidence')),'別の下書き');
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('horror-ai-pending')).message),'未確認の文');
console.log('PASS: unconfirmed send does not block switching, management, update or reload; draft preserved');
// Boot failures must leave a recovery path that works even if ui.js never runs.
const phone=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
phone.setDefaultTimeout(12000);
phone.on('pageerror',e=>errors.push(e.message));
let failure='offline',sends=0;
await phone.route('**/*',route=>{
 const target=route.request().url();
 if(!target.startsWith(url+'/'))return route.abort();
 const key=new URL(target).pathname;
 if(key==='/api/send')sends++;
 if(key==='/api/state'){
  if(failure==='offline')return route.fulfill({status:503,body:'temporarily unavailable'});
  if(failure==='login')return route.fulfill({status:401,json:{error:'本人確認'}});
 }
 if(failure===key)return route.abort();
 return route.continue();
});
await phone.goto(url);
await phone.locator('#boot-info').filter({hasText:'再接続'}).waitFor();
assert(await phone.locator('#pair').isHidden());
failure='';
await phone.locator('.home-project[data-project="horror"]').tap();
await phone.locator('#streams button.active').waitFor();
assert(await phone.locator('#boot').isHidden());
await phone.evaluate(()=>localStorage.setItem('horror-ai-updating-v1','{}'));
for(const file of ['/ui.js','/progress.js']){
 failure=file;
 await phone.reload();
 await phone.locator('#boot-reload').waitFor();
 assert(await phone.locator('#pair').isHidden());
 failure='';
 await phone.locator('#boot-reload').click();
 await phone.locator('#streams button.active').waitFor();
 assert(await phone.locator('#update').isEnabled());
}
failure='login';
await phone.reload();
await phone.locator('#pair').waitFor();
assert(await phone.locator('#boot').isHidden());
assert(await phone.locator('#workspace').isHidden());
failure='';
await phone.reload();
await phone.locator('#streams button.active').click();
await phone.fill('#message','送信前に表示が途切れた下書き');
await phone.evaluate(()=>{
 const sync=window.Progress.sync;
 window.Progress.sync=(...args)=>{
  if(busy){window.Progress.sync=sync;throw Error('fixture: interrupted render')}
  return sync(...args);
 };
});
await phone.click('#submit');
await phone.locator('#notice').filter({hasText:'送信を開始できません'}).waitFor();
assert(await phone.locator('#submit').isEnabled());
assert(await phone.locator('#update').isEnabled());
await phone.locator('#tools-menu summary').click();
await phone.locator('#reload-studio').click();
await phone.locator('#streams button.active').waitFor();
assert.equal(await phone.inputValue('#message'),'送信前に表示が途切れた下書き');
assert.equal(sends,0);
await phone.close();
console.log('PASS: 503 reconnect, missing scripts and reload, real 401 only, invalid update marker, render failure without lock or replay');
assert.deepEqual(errors,[]);console.log('PASS: mobile Chromium chat, publish screen without the old edit input (v0.6.0), shared library, portrait/landscape and reduced viewport submit visibility');
}finally{await browser?.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
