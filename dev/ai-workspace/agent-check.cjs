'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const Mobile=require('./mobile-check.cjs');
const [folder,page,mode,result,source,history]=process.argv.slice(2);
const PUBLIC=source==='bakusoku'?'https://rintokukdx.github.io/bakusoku/':'https://rintokukdx.github.io/horror-game/',HOST='http://studio-check.local/';
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
function write(x){fs.writeFileSync(result,JSON.stringify(x),{mode:0o600,flag:'wx'})}
function loadPlaywright(){
 const paths=[...module.paths,'/usr/lib/node_modules','/usr/local/lib/node_modules'];
 try{paths.push(execFileSync('npm',['root','-g'],{encoding:'utf8',timeout:8000}).trim())}catch(_){}
 return require(require.resolve('playwright',{paths}));
}
(async()=>{
 let pw;try{pw=loadPlaywright()}catch(_){return write({status:'unavailable',reason:'画面の撮影部品（Playwright）がVPSに入っていません'})}
 const root=fs.realpathSync(folder),file=path.resolve(root,page);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return write({status:'skipped',reason:'画面のファイルが見つかりません：'+page});
 let browser;const errors=[],views=[];let shot=null;
 const add=x=>{x=String(x).replace(/\s+/g,' ').slice(0,220);if(errors.length<12&&!errors.includes(x))errors.push(x)};
 try{
  const prior=JSON.parse(history||'{}');
  browser=await pw.chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  const land=mode==='landscape';
  const sizes=mode==='both'?[[390,844],[844,390]]:land?[[844,390],[640,320]]:[[390,844],[320,640]];
  for(const [width,height] of sizes){
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block',acceptDownloads:false});
   const tab=await ctx.newPage(),problem=x=>add(width+'px：'+x);
   if(ctx.routeWebSocket)await ctx.routeWebSocket('**/*',ws=>ws.close());
   await ctx.route('**/*',async r=>{
    try{
     const req=r.request(),u=new URL(req.url());
     if(req.method()!=='GET')return r.abort();
     let address;
     if(u.origin+'/'===HOST){
      const rel=decodeURIComponent(u.pathname.slice(1)),local=path.resolve(root,rel);
      if(!local.startsWith(root+path.sep)||rel.split('/').some(x=>x.startsWith('.'))||rel.includes('\\'))return r.abort();
      if(fs.existsSync(local)&&fs.realpathSync(local)===local&&fs.lstatSync(local).isFile()&&TYPES[path.extname(local)]){
       return r.fulfill({status:200,headers:{'Content-Type':TYPES[path.extname(local)]},body:fs.readFileSync(local)});
      }
      if(!/^[a-zA-Z0-9_./-]+$/.test(rel)||req.isNavigationRequest())return r.abort();
      if(!['horror','bakusoku'].includes(source))return r.abort();
      address=PUBLIC+rel;
     }else if(['horror','bakusoku'].includes(source)&&!req.isNavigationRequest()&&(u.href.startsWith(PUBLIC)||['https://cdn.jsdelivr.net','https://unpkg.com'].includes(u.origin)))address=u.href;
     else return r.abort();
     const res=await ctx.request.get(address,{timeout:9000,maxRedirects:0});
     if(!res.ok()){problem('資料を取得できません：'+u.pathname);return r.abort()}
     return r.fulfill({response:res});
    }catch{problem('資料の読み込みに失敗');await r.abort().catch(()=>{})}
   });
   tab.on('console',m=>{if(m.type()==='error')problem('コンソールのエラー：'+m.text())});
   tab.on('pageerror',e=>problem('画面のエラー：'+(e.message||e)));
   await tab.goto(HOST+page.split('/').map(encodeURIComponent).join('/'),{waitUntil:'load',timeout:18000});
   await tab.waitForTimeout(views.length?600:1200);
   const info=await Mobile.inspect(tab,prior,problem);
   if(!views.length){
    shot=path.join(path.dirname(result),'shot.png');
    await tab.screenshot({path:shot,timeout:4000});
   }
   let passed=0;
   if(info.old.length&&JSON.stringify(info.old)!==JSON.stringify(info.steps)){
    passed+=await Mobile.operate(tab,info.old,problem);
    await tab.reload({timeout:15000});await tab.waitForTimeout(800);
   }
   passed+=await Mobile.operate(tab,info.steps,problem);
   // A page with no declared scenario gets one local, reversible smoke tap.
   if(!info.steps.length&&!info.old.length){
    const target=await tab.evaluate(()=>[...document.querySelectorAll('button:not(:disabled)')].findIndex(b=>b.offsetWidth>0&&b.offsetHeight>0&&!/削除|購入|送信|登録|保存|公開|リセット/.test(b.textContent)));
    if(target>=0){
     try{await tab.locator('button:not(:disabled)').nth(target).tap({timeout:1600});await tab.waitForTimeout(150);passed++}
     catch{info.hints.push('先頭の操作を確認できません')}
    }
   }
   views.push({width,height,passed,ms:info.ms,hints:info.hints,ids:info.ids,steps:info.steps.length?info.steps:info.old});
   await ctx.close();
  }
  write({status:'ok',mode:land?'landscape':'portrait',errors,shot,views});
 }catch(e){write({status:'error',reason:'画面の検査に失敗しました（'+String(e.message).split('\n')[0].slice(0,120)+'）'})}
 finally{if(browser)await browser.close().catch(()=>{})}
})();
