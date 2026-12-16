'use strict';
// The browser keeps this worker, not a copy of the workspace. No Cache Storage,
// account data, intercepted API calls or replay queue. All app assets stay live.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||req.mode!=='navigate'||req.destination!=='document')return;
 const url=new URL(req.url);
 if(url.origin!==self.location.origin||url.pathname!=='/')return;
 event.respondWith(openStudio(req));
});

async function openStudio(req){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),9000);
 try{
  const response=await fetch(req,{cache:'no-store',signal:controller.signal});
  // Do not substitute the waiting page for access controls or redirects.
  if(response.status===408||response.status>=500)return waitingPage('server');
  if(response.status===200&&response.headers.get('Content-Type')?.includes('text/html')){
   // The connection can drop after headers and before the script tags arrive.
   const html=await response.clone().text();
   if(!html.trimEnd().endsWith('</html>'))return waitingPage('network');
  }
  return response;
 }catch{return waitingPage('network')}
 finally{clearTimeout(timer)}
}

// Runs only in the local, data-free waiting page. The VPN may come back
// without an "online" event, so also retry while this page is visible.
function reconnect(){
 const hint=document.getElementById('hint'),button=document.getElementById('retry');
 let timer,delay=2500,busy=false,leaving=false;
 function schedule(){
  clearTimeout(timer);
  if(!document.hidden&&!leaving)timer=setTimeout(check,delay);
 }
 async function check(){
  if(document.hidden||busy||leaving)return;
  clearTimeout(timer);busy=true;
  button.textContent='接続を確認中…';button.disabled=true;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),6000);
  try{
   const res=await fetch('/?studio=check',{credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
   const html=res.ok&&res.headers.get('Content-Type')?.includes('text/html')?await res.text():'';
   if(html.includes('name="page-ver"')&&html.trimEnd().endsWith('</html>')){
    if(!document.hidden){
     leaving=true;
     location.replace('/?studio=resume&t='+Date.now());
    }
    return;
   }
   hint.textContent=res.status===401||res.status===403?'接続の許可を確認してください。':'サーバーの応答を待っています。';
  }catch{
   hint.textContent=navigator.onLine?'Tailscale が「接続済み」か確認してください。':'Wi-Fi またはモバイル通信を確認してください。';
  }finally{
   clearTimeout(timeout);busy=false;
   if(!leaving){
    button.textContent='今すぐ再接続';button.disabled=false;
    delay=Math.min(delay*2,30000);schedule();
   }
  }
 }
 function wake(){delay=2500;check()}
 button.onclick=wake;
 window.addEventListener('online',wake);
 window.addEventListener('pageshow',e=>{if(e.persisted){leaving=false;wake()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else wake()});
 schedule();
}

function waitingPage(reason){
 const nonce=crypto.randomUUID().replaceAll('-','');
 const hint=reason==='server'?'サーバーの応答を待っています。':
  self.navigator.onLine===false?'Wi-Fi またはモバイル通信を確認してください。':'Tailscale が「接続済み」か確認してください。';
 const policy="default-src 'none'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'";
 const html=`<!doctype html><html lang="ja"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 <meta name="theme-color" content="#171717"><title>制作AI 接続待ち</title>
 <style nonce="${nonce}">
 *{box-sizing:border-box}body{margin:0;background:#171717;color:#f4f4f4;display:grid;place-items:center;min-height:100dvh;font:16px/1.65 system-ui,sans-serif}
 main{width:min(100%,26rem);padding:2rem 1.5rem}header{color:#96d5be;font-weight:600;display:flex;gap:.6em;align-items:center}
 header:before{content:'';width:.65em;height:.65em;border-radius:50%;background:#edc575}
 h1{font-size:1.45rem;margin:1rem 0 .6rem}p{color:#ccc;margin:.5rem 0}
 #hint{text-wrap:balance;font-size:.93rem;color:#edcf99}button,a{display:block;text-align:center;width:100%;padding:.75rem;font:inherit}
 button{border:1px solid #639e8e;border-radius:12px;background:#264e43;color:white;margin-top:1.6rem}
 button:disabled{opacity:.75}a{color:#b7c9c4;font-size:.9rem}
 </style></head><body><main id="waiting"><header>制作AI</header>
 <h1>接続を待っています</h1>
 <p>通信が戻ると自動で開きます。<br>依頼は再送しません。</p>
 <p id="hint" role="status">${hint}</p>
 <button type="button" id="retry">今すぐ再接続</button>
 <a href="/?studio=reopen">画面を読み直す</a></main>
 <script nonce="${nonce}">(${reconnect.toString()})();</script></body></html>`;
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}
