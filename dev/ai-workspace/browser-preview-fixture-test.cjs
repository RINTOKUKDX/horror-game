'use strict';
// Browser fixture only: preview layout, embedded-fullscreen guard and diagnostics panel. No external page, account or production data.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),R=require('./registry.cjs'),M=require('./state.cjs');
const state=M.fresh();
const payload={version:'fixture',streams:state.streams,registry:state.registry,labels:R.labels(state.registry),remaining:null,projectSources:true,workers:{active:[],queued:[],limit:2,queueLimit:12},gameDraft:{jobs:{},publishing:false,draftPages:{},history:{},files:Object.fromEntries(Object.keys(state.streams).map(k=>[k,['auto']]))},implementation:null,broken:false,update:null};
const diag={version:'fixture',checked:'fixture-time',uptimeSeconds:5,authentication:'verified',storage:'readable',supervised:true,updatePhase:'idle',workers:{active:0,limit:2,queued:0},publishing:false,memory:{availableEstimateMiB:3000,totalMiB:3900,serverRssMiB:60},disk:{freeMiB:42000,backups:{successful:1,other:0,sizeMiB:0},quarantines:0},pdf:'present',recovery:'fixture recovery'};
const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/api/state')return send(res,200,payload);if(p==='/api/diagnostics')return send(res,200,diag);if(p==='/api/attachment-manage')return send(res,200,{items:[]});if(p.startsWith('/api/'))return send(res,400,{error:'fixture only'});const n=p==='/'?'index.html':p.slice(1);if(!/^[a-zA-Z0-9_.-]+$/.test(n)||!fs.existsSync(path.join(__dirname,n))){res.writeHead(404);return res.end()}res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':n.endsWith('.html')?'text/html':'application/json');res.end(fs.readFileSync(path.join(__dirname,n)))});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 // External preview pages are blocked: only layout and attributes are checked.
 await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('#workspace').waitFor({state:'visible'});
 // v0.4.7/0.4.8/0.4.10: main tab shows a landscape preview, full viewport width, 16:9, no embedded fullscreen permission.
 await page.locator('#preview-frame').waitFor({state:'visible'});await page.waitForTimeout(400);
 const box=await page.locator('#preview-slot').boundingBox();
 assert(box&&Math.abs(box.width-360)<=1,'preview width '+JSON.stringify(box));
 // horror pages use the integrated layout (preview plus in-page adjustment below), so the area is at least 16:9 tall.
 const integrated=await page.evaluate(()=>document.body.classList.contains('integrated-adjustment'));
 if(integrated)assert(box.height>=box.width*9/16-1,'preview height '+JSON.stringify(box));else assert(Math.abs(box.width/box.height-16/9)<0.02,'preview ratio '+JSON.stringify(box));
 const allow=await page.locator('#preview').getAttribute('allow');assert.match(allow,/fullscreen 'none'/);
 const src=await page.locator('#preview').getAttribute('src');assert(src&&/^https:\/\/rintokukdx\.github\.io\/horror-game\/[a-zA-Z0-9_/-]+\.html\?/.test(src),'preview src '+src);
 // v0.4.26/0.4.30: diagnostics panel shows disk, backup and PDF lines, then closes.
 await page.locator('#tools-menu summary').click();await page.locator('#diagnostic-open').click();
 await page.locator('#diagnostic-box').waitFor({state:'visible'});
 await page.waitForFunction(()=>document.getElementById('diagnostic-text').value.includes('PDF抽出'));
 const text=await page.locator('#diagnostic-text').inputValue();
 for(const s of ['認証：verified','ディスク空き：42000 MiB','更新バックアップ：成功 1','PDF抽出：あり'])assert(text.includes(s),s+' missing in '+text);
 await page.locator('#diagnostic-close').click();assert(await page.locator('#diagnostic-box').isHidden());
 assert.deepEqual(errors,[]);
 console.log('PASS: preview full width (16:9 or integrated) without embedded fullscreen, diagnostics panel lines and close');
}finally{if(browser)await browser.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
