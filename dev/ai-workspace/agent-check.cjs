'use strict';
// Screen check (v0.8.0), run as its own process by agent-loop.cjs:
//   node agent-check.cjs <work folder> <page path> <portrait|landscape> <result.json>
// Opens the page from the work folder in a phone-sized headless Chromium, waits a little, records console errors,
// page errors and missing files, and saves a screenshot next to the result. Files that are not in the work folder
// (images, sounds, 3D models) are read from the public game site. Nothing is written outside <work folder>/.studio-check.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const [folder,page,mode,result]=process.argv.slice(2);
const PUBLIC='https://rintokukdx.github.io/horror-game/',HOST='http://studio-check.local/';
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
function write(x){fs.writeFileSync(result,JSON.stringify(x),{mode:0o600})}
function loadPlaywright(){
 const paths=[...module.paths,'/usr/lib/node_modules','/usr/local/lib/node_modules'];
 try{paths.push(execFileSync('npm',['root','-g'],{encoding:'utf8',timeout:8000}).trim())}catch(_){}
 return require(require.resolve('playwright',{paths}));
}
(async()=>{
 let pw;try{pw=loadPlaywright()}catch(_){return write({status:'unavailable',reason:'画面の撮影部品（Playwright）がVPSに入っていません'})}
 const root=path.resolve(folder),file=path.resolve(root,page);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return write({status:'skipped',reason:'画面のファイルが見つかりません：'+page});
 let browser;const errors=[];const add=x=>{x=String(x).replace(/\s+/g,' ').slice(0,220);if(errors.length<12&&!errors.includes(x))errors.push(x)};
 try{
  browser=await pw.chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  const land=mode==='landscape',ctx=await browser.newContext({viewport:land?{width:844,height:390}:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const tab=await ctx.newPage();
  await tab.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin+'/'!==HOST)return r.continue();
   const rel=decodeURIComponent(u.pathname.slice(1)),local=path.resolve(root,rel);
   if(local.startsWith(root+path.sep)&&!rel.split('/').some(x=>x.startsWith('.'))&&fs.existsSync(local)&&fs.statSync(local).isFile())return r.fulfill({status:200,headers:{'Content-Type':TYPES[path.extname(local)]||'application/octet-stream'},body:fs.readFileSync(local)});
   try{const res=await r.fetch({url:PUBLIC+rel,timeout:15000});if(res.status()>=400)add('ファイルが見つかりません：'+rel);return r.fulfill({response:res})}catch(_){add('ファイルを読めません：'+rel);return r.abort()}});
  tab.on('console',m=>{if(m.type()==='error')add('コンソールのエラー：'+m.text())});
  tab.on('pageerror',e=>add('画面のエラー：'+(e.message||e)));
  await tab.goto(HOST+page.split('/').map(encodeURIComponent).join('/'),{waitUntil:'load',timeout:30000}).catch(e=>add('画面を開けません：'+String(e.message).split('\n')[0]));
  await tab.waitForTimeout(2500);
  const blank=await tab.evaluate(()=>{const b=document.body;return !b||(!b.innerText.trim()&&!document.querySelector('canvas,svg,img,video'))}).catch(()=>false);
  if(blank)add('画面に何も表示されていません');
  const shot=path.join(path.dirname(result),'shot.png');await tab.screenshot({path:shot}).catch(()=>{});
  write({status:'ok',mode:land?'landscape':'portrait',errors,shot:fs.existsSync(shot)?shot:null});
 }catch(e){write({status:'error',reason:'画面の検査に失敗しました（'+String(e.message).split('\n')[0].slice(0,120)+'）'})}
 finally{if(browser)await browser.close().catch(()=>{})}
})();
