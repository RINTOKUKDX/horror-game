'use strict';
window.StudioPWA=(()=>{
 const installed=()=>['fullscreen','standalone','minimal-ui'].some(mode=>matchMedia('(display-mode: '+mode+')').matches);
 const b=document.getElementById('install'),full=document.getElementById('full');let promptEvent=null;
 function sync(){b.hidden=installed()||!promptEvent;full.hidden=matchMedia('(display-mode: fullscreen)').matches}
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;sync()});
 window.addEventListener('appinstalled',()=>{promptEvent=null;sync()});
 b.onclick=async()=>{if(!promptEvent)return;const e=promptEvent;promptEvent=null;sync();try{await e.prompt();await e.userChoice}catch(_){ }sync()};
 for(const mode of ['fullscreen','standalone','minimal-ui'])matchMedia('(display-mode: '+mode+')').addEventListener('change',sync);
 // The connection can also fail between the HTML and the deferred scripts.
 // Retry an incomplete, still-hidden app once. Never navigate away from a live editor.
 window.addEventListener('load',()=>{
  if(window!==window.top||new URLSearchParams(location.search).get('studio')==='assets')return;
  setTimeout(()=>{
   const boot=document.getElementById('boot');
   if(!boot||boot.hidden||boot.dataset.contacting||!navigator.serviceWorker?.controller)return;
   location.replace('/?studio=assets');
  },4000);
 },{once:true});
 // Arm only after a successful private workspace response, never inside a preview.
 let protection='未確認',registering=false,nextTry=0;
 async function protect(){
  if(registering||protection==='有効'||Date.now()<nextTry||window!==window.top)return;
  if(!window.isSecureContext||!('serviceWorker' in navigator)){protection='ブラウザ非対応';return}
  registering=true;protection='準備中';
  try{
   const reg=await navigator.serviceWorker.register('/studio-launch-worker.js',{scope:'/',updateViaCache:'none'});
   const worker=reg.installing||reg.waiting||reg.active;
   if(!worker)throw Error();
   if(worker.state!=='activated')await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(false),15000);
    function finish(ok){clearTimeout(timer);worker.removeEventListener('statechange',inspect);ok?resolve():reject()}
    function inspect(){
     if(worker.state==='activated')finish(true);
     if(worker.state==='redundant')finish(false);
    }
    worker.addEventListener('statechange',inspect);inspect();
   });
   protection='有効';
  }catch{protection='準備できませんでした';nextTry=Date.now()+60000}
  finally{registering=false}
 }
 sync();return {installed,protect,protection:()=>protection};
})();