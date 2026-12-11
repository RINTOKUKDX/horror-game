/* Embedded production layout. No privileged commands or cross-origin data transfer. */
(function(){'use strict';
 if(window===window.parent||new URLSearchParams(location.search).get('studio_embed')!=='1')return;
 const root=document.documentElement;root.classList.add('studio-embedded');
 function setPlay(on){root.classList.toggle('studio-playing',on);window.dispatchEvent(new Event('resize'))}
 window.StudioEmbed={active:true,playing:()=>root.classList.contains('studio-playing')};
 window.addEventListener('message',e=>{if(e.source!==window.parent||e.data?.type!=='studio-layout-v1'||typeof e.data.playing!=='boolean')return;setPlay(e.data.playing)});
})();
