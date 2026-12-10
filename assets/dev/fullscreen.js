(function(g){
'use strict';
const d=g.document;let pending=false,installed=false,ignore='';
function active(){return !!(d.fullscreenElement||d.webkitFullscreenElement||g.matchMedia?.('(display-mode: fullscreen)').matches)}
function enter(){if(active()||pending||d.hidden)return Promise.resolve(active());const root=d.documentElement,request=root.requestFullscreen||root.webkitRequestFullscreen||root.webkitRequestFullScreen;if(!request)return Promise.resolve(false);pending=true;try{return Promise.resolve(request.call(root)).then(()=>active(),()=>false).finally(()=>{pending=false})}catch(_){pending=false;return Promise.resolve(false)}}
function onClick(e){if(!e.isTrusted||e.defaultPrevented||active()||pending||d.hidden)return;const target=e.target;if(target?.closest?.('a,input,textarea,select,label,[data-no-fullscreen]'+(ignore?','+ignore:'')))return;enter()}
function install(options={}){if(installed)return;installed=true;ignore=options.ignore||'';d.addEventListener('click',onClick,true)}
g.HorrorFullscreen={VERSION:'0.1.0',active,enter,install};
})(window);