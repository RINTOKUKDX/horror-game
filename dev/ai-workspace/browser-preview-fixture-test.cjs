'use strict';
// Browser fixture only: preview layout, embedded-fullscreen guard and diagnostics panel. No external page, account or production data.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),R=require('./registry.cjs'),M=require('./state.cjs');
const state=M.fresh();
// v0.5.0: a finished 両方 turn on the first tab, Claude signed in.
for(const k of Object.keys(state.streams))state.streams[k].turns.push({id:'fixture-both-0001',user:'fixture question',status:'done',ai:'both',summarizer:'chatgpt',reply:'## 一致している点\n- 一点目 **重要**\n- 二点目 `<b>x</b>`\n\n1. 手順\n```\nプロンプト本文\n```',answers:{chatgpt:{status:'done',reply:'gpt answer'},claude:{status:'done',reply:'claude answer'}},at:'2026-12-12T00:00:00Z'});
const payload={tunable:['evidence'],version:'fixture',streams:state.streams,registry:state.registry,labels:R.labels(state.registry),remaining:null,projectSources:true,workers:{active:[],queued:[],limit:2,queueLimit:12},gameDraft:{jobs:{},publishing:false,draftPages:{evidence:'tools/evidence-board-lab.html'},history:{},files:Object.fromEntries(Object.keys(state.streams).map(k=>[k,['auto']]))},implementation:null,broken:false,update:null,providers:{chatgpt:true,claude:true}};
const diag={version:'fixture',checked:'fixture-time',uptimeSeconds:5,authentication:'verified',storage:'readable',supervised:true,updatePhase:'idle',workers:{active:0,limit:2,queued:0},publishing:false,memory:{availableEstimateMiB:3000,totalMiB:3900,serverRssMiB:60},disk:{freeMiB:42000,backups:{successful:1,other:0,sizeMiB:0},quarantines:0},pdf:'present',recovery:'fixture recovery'};
const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/api/state')return send(res,200,payload);if(p==='/api/diagnostics')return send(res,200,diag);if(p==='/api/attachment-manage')return send(res,200,{items:[]});if(p.startsWith('/api/'))return send(res,400,{error:'fixture only'});const n=p==='/'?'index.html':p.slice(1);if(!/^[a-zA-Z0-9_.-]+$/.test(n)||!fs.existsSync(path.join(__dirname,n))){res.writeHead(404);return res.end()}res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':n.endsWith('.html')?'text/html':'application/json');res.end(fs.readFileSync(path.join(__dirname,n)))});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const drafts=[];page.on('request',r=>{if(r.url().endsWith('/api/draft-preview'))drafts.push(r.url())});
 // External preview pages are blocked: only layout and attributes are checked.
 await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 const tickets=require('./draft-view.cjs').tickets(),opens=[];
 const part='tools/evidence-board-lab.html',partHTML='<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>#stage{position:absolute}</style></head><body><main id="stage"><div id="scene"><p>game</p></div></main><section id="panel"><input value="32"></section></body></html>';
 const change={path:part,baseHash:require('node:crypto').createHash('sha256').update('null').digest('hex'),after:partHTML};
 const partView=require('./part-view.cjs').assemble({id:'evidence',page:part,repo:null,rev:'c'.repeat(40),paths:[],changes:[change],target:{root:'https://rintokukdx.github.io/horror-game/'},tickets});
 const privateSrc=partView.url;
 await page.route('**/api/tune',route=>{
  opens.push(route.request().postDataJSON());
  return route.fulfill({json:{url:privateSrc,token:partView.token,revision:'c'.repeat(40),digest:'d'.repeat(64)}});
 });
 await page.route('**/draft-view/*',route=>route.fulfill({contentType:'text/html',body:tickets.get(privateSrc.slice(12))}));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{try{localStorage.setItem('horror-ai-stream','evidence')}catch{}});
 await page.goto(url);await page.locator('#workspace').waitFor({state:'visible'});
 await page.locator('.home-project[data-project="horror"]').tap();
 const adjust=async()=>{await page.locator('#tools-menu summary').tap();await page.locator('#open-workbench').tap()};
 await adjust();
 // v0.4.7/0.4.8/0.4.10: main tab shows a landscape preview, full viewport width, 16:9, no embedded fullscreen permission.
 await page.locator('#preview-frame').waitFor({state:'visible'});await page.waitForTimeout(400);
 const box=await page.locator('#preview-slot').boundingBox();
 assert(box&&Math.abs(box.width-360)<=1,'preview width '+JSON.stringify(box));
 // horror pages use the integrated layout (preview plus in-page adjustment below), so the area is at least 16:9 tall.
 const integrated=await page.evaluate(()=>document.body.classList.contains('integrated-adjustment'));
 if(integrated)assert(box.height>=box.width*9/16-1,'preview height '+JSON.stringify(box));else assert(Math.abs(box.width/box.height-16/9)<0.02,'preview ratio '+JSON.stringify(box));
 const allow=await page.locator('#preview').getAttribute('allow');assert.match(allow,/fullscreen 'none'/);
 await page.waitForFunction(src=>document.getElementById('preview').getAttribute('src')===src,privateSrc);
 assert(integrated);assert.deepEqual(opens,[{op:'part-open',stream:'evidence',page:'tools/evidence-board-lab.html'}]);
 assert.equal(await page.locator('#preview').getAttribute('sandbox'),'allow-scripts');
 assert.equal(await page.frameLocator('#preview').locator('p').evaluate(()=>self.origin),'null');
 assert(await page.locator('#tune-open').isHidden());assert(await page.locator('#tune-menu').isHidden());
 assert(await page.locator('#inline-preview').isHidden());assert.deepEqual(drafts,[]);
 assert(await page.locator('#tools-menu #draft-tab-open').evaluate(n=>n.hidden));
 await page.evaluate(()=>window.postMessage({type:'studio-review-selection',parts:[{selector:'#wrong',label:'wrong',x:1,y:1}],events:[]},location.origin));
 await page.waitForTimeout(50);assert(await page.locator('#tune-target').isHidden());
 // Use the real private editor and the same iframe for both modes.
 const inside=page.frameLocator('#preview');
 const changeMode=async mode=>{
  // Reflect a persisted mode in subsequent /api/state polls as well as the first render.
  R.locate(payload.registry,'evidence').t.viewMode=mode;
  await page.evaluate(mode=>{
   const project=data.registry.projects.find(p=>p.id==='horror');
   project.tabs.find(t=>t.id===stream).viewMode=mode;render();
  },mode);
 };
 await inside.locator('#sr-stop').waitFor();
 await inside.locator('#panel input').evaluate(n=>n.value='83');
 await inside.locator('#sr-stop').tap();
 await inside.locator('#sr-resume').waitFor();
 await page.locator('#home-open').tap();await page.locator('#home-screen').waitFor();
 await page.locator('.home-project[data-project="horror"]').tap();
 await adjust();await inside.locator('#sr-resume').waitFor();
 assert.equal(await inside.locator('#panel input').inputValue(),'83');assert.equal(opens.length,1);
 await changeMode('simple');
 await inside.locator('html.studio-simple').waitFor({state:'attached'});
 for(const id of ['panel','sr-panel','sr-float','sr-overlay','sr-history'])assert(await inside.locator('#'+id).isHidden(),id);
 assert((await inside.locator('#stage').boundingBox()).height>400);
 await page.locator('#open-chat').tap();await page.locator('#message').waitFor();
 await page.locator('#open-chat').tap();await page.locator('#overview').waitFor();
 assert(await page.locator('header').isHidden());assert(await page.locator('#tabbar').isHidden());
 await page.goBack();await page.locator('#message').waitFor();
 await changeMode('standard');await adjust();await inside.locator('#sr-stop').waitFor();
 assert(await inside.locator('#panel').isVisible());
 assert.equal(await inside.locator('#panel input').inputValue(),'83');
 assert.equal(opens.length,1);assert.deepEqual(errors,[]);
 console.log('PASS: integrated editor switches from pause to simple and back on the same live component, preserving controls');
 // v0.4.26/0.4.30: diagnostics panel shows disk, backup and PDF lines, then closes.
 await page.locator('#tools-menu summary').click();await page.locator('#diagnostic-open').click();
 await page.locator('#diagnostic-box').waitFor({state:'visible'});
 await page.waitForFunction(()=>document.getElementById('diagnostic-text').value.includes('PDF抽出'));
 const text=await page.locator('#diagnostic-text').inputValue();
 for(const s of ['認証：verified','ディスク空き：42000 MiB','更新バックアップ：成功 1','PDF抽出：あり'])assert(text.includes(s),s+' missing in '+text);
 await page.locator('#diagnostic-close').click();assert(await page.locator('#diagnostic-box').isHidden());
 // v0.5.0: AI picker by the input, both-answer details, 話し合わせる, implementer select; all inside a 320px screen.
 await page.close();const page2=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2});await page2.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());page2.on('pageerror',e=>errors.push(e.message));await page2.goto(url);await page2.locator('#workspace').waitFor({state:'visible'});await page2.locator('.home-project[data-project="horror"]').tap();await page2.locator('#streams button.active').click();
 for(const sel of ['#ai-pick','#submit']){const r=await page2.locator(sel).boundingBox();assert(r&&r.x>=-1&&r.x+r.width<=321,sel+' '+JSON.stringify(r))}
 // v0.6.8: one toggle GPT ⇄ Claude, no 両方.
 assert.equal(await page2.locator('#ai-pick button').count(),1);const before=await page2.evaluate(()=>window.AIChoice.value());await page2.locator('#ai-pick button').click();const after=await page2.evaluate(()=>window.AIChoice.value());assert.notEqual(before,after);assert(['chatgpt','claude'].includes(after));assert.equal(await page2.evaluate(()=>window.AIChoice.implementer()),after);
 assert.equal(await page2.locator('#chat .ai-answer').count(),2);assert.match(await page2.locator('#chat .ai-tag').last().textContent(),/両方（まとめ：ChatGPT）/);
 assert.equal(await page2.locator('#chat .ai-debate:visible').count(),0);
 // v0.5.1: light Markdown is formatted safely (no raw ** / ## and no injected markup).
 const md=page2.locator('#chat .message.formatted').last();assert.equal(await md.locator('.md-h').count(),1);assert.equal(await md.locator('ul li').count(),2);assert.equal(await md.locator('ol li').count(),1);assert.equal(await md.locator('strong').first().textContent(),'重要');assert.equal(await md.locator('b').count(),0);const mdText=await md.locator('.md').first().textContent();assert(!mdText.includes('**')&&!mdText.includes('##'),mdText);
 // v0.5.2: header shows the tab name and version (no app name, no second bar), AI colours, copy buttons.
 assert.equal(await page2.locator('#app-title').textContent(),await page2.locator('#chat-title').textContent());assert(await page2.locator('#chat-head').isHidden());assert(await page2.locator('header #close-chat').isHidden());
 assert.equal(await md.getAttribute('data-ai'),'both');assert.equal(await md.locator('.ai-answer[data-ai="claude"]').count(),1);assert.equal(await md.locator('.md-code .md-copy').count(),1);assert.equal(await md.locator('.ai-copy').count(),1);
 assert.equal(await page2.locator('#game-ai').count(),0);for(const sel of ['#image-mode','#attach-plus']){const r=await page2.locator(sel).boundingBox();if(r)assert(r.height<44,sel+' '+JSON.stringify(r))}
 assert.deepEqual(errors,[]);
 // Editor-only selection stays visible above transparent artwork and paused frames.
 const editor=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:740},reducedMotion:'no-preference'});
 editor.on('pageerror',e=>errors.push(e.message));
 await editor.setContent('<meta name="viewport" content="width=device-width"><style>html{--studio-preview:200px}body{margin:0}#stage{height:200px}#stage>*{position:absolute;top:30px;width:80px;height:60px}</style><div id="stage"><button id="card" style="left:20px;transform:rotate(-5deg)">A</button><canvas id="cv" style="left:160px"></canvas></div>');
 await editor.addStyleTag({path:path.join(__dirname,'studio-editor.css')});
 await editor.evaluate(()=>{window.PartView={post(){}}});
 for(const file of ['studio-selection.js','studio-timeline.js','studio-editor.js'])await editor.addScriptTag({path:path.join(__dirname,file)});
 await editor.evaluate(()=>mount());
 const tap=id=>editor.locator('#sr-'+id).tap(),marks=editor.locator('.sr-selection'),boxes=marks.locator('span');
 await tap('select');await editor.touchscreen.tap(60,60);await editor.touchscreen.tap(200,60);
 assert.equal(await boxes.count(),2);
 assert.deepEqual(await boxes.first().evaluate(n=>{const s=getComputedStyle(n);return [s.borderStyle,s.borderColor,s.pointerEvents]}),['dashed','rgb(255, 230, 50)','none']);
 await tap('select');await tap('stop');
 await editor.locator('#sr-opacity').evaluate(n=>{n.value=0;n.dispatchEvent(new Event('input'))});
 assert.equal(await editor.locator('#card').evaluate(n=>getComputedStyle(n).opacity),'0');
 const pulse=await marks.evaluate(n=>{
  const a=n.getAnimations()[0],read=t=>{a.currentTime=t;return +getComputedStyle(n).opacity};
  return [a.playState,read(0),read(1000),read(2000)];
 });
 assert(pulse[0]==='running'&&pulse[1]===1&&pulse[2]>.45&&pulse[2]<.8&&pulse[3]===1);
 await tap('back');assert.equal(await boxes.count(),2);await tap('next');
 await editor.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await marks.evaluate(n=>getComputedStyle(n).animationName),'none');
 assert.equal(await boxes.count(),2);
 await tap('select');assert.equal(await boxes.count(),0);
 await editor.close();assert.deepEqual(errors,[]);
 console.log('PASS: yellow dashed multi-selection, independent pulse, paused review, reduced motion and deselect');
 console.log('PASS: preview full width (16:9 or integrated) without embedded fullscreen, diagnostics panel lines and close, AI picker / both answers / debate button / implementer select, safe Markdown formatting');
}finally{if(browser)await browser.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
