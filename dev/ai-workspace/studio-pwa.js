'use strict';
window.StudioPWA=(()=>{
 const installed=()=>['fullscreen','standalone','minimal-ui'].some(mode=>matchMedia('(display-mode: '+mode+')').matches);
 const b=document.getElementById('install'),full=document.getElementById('full');let promptEvent=null;
 function sync(){b.hidden=installed()||!promptEvent;full.hidden=matchMedia('(display-mode: fullscreen)').matches}
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;sync()});
 window.addEventListener('appinstalled',()=>{promptEvent=null;sync()});
 b.onclick=async()=>{if(!promptEvent)return;const e=promptEvent;promptEvent=null;sync();try{await e.prompt();await e.userChoice}catch(_){ }sync()};
 for(const mode of ['fullscreen','standalone','minimal-ui'])matchMedia('(display-mode: '+mode+')').addEventListener('change',sync);
 sync();return {installed};
})();