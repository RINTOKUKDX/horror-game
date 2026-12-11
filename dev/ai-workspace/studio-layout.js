'use strict';
// Independent preview shell: public releases only; no draft code execution.
window.StudioLayout=(()=>{
 const $=id=>document.getElementById(id),base='https://rintokukdx.github.io/horror-game/';
 const paths=Object.freeze({'horror-main':'','battle':'tools/battle3d-sample.html','dice':'tools/dice-sample.html','evidence':'tools/evidence-board-lab.html'});
 let key=null,url=null,currentMode='overview',playing=false,save=()=>false,notify=()=>{},rotate=false;
 const landscape=matchMedia('(orientation: landscape)');
 function stop(){playing=false;document.body.classList.remove('playing');$('return-play').hidden=true}
 function start(auto=false){if(!url||currentMode!=='overview'||playing||!save())return;playing=true;rotate=auto;document.body.classList.add('playing');$('return-play').hidden=false;if(!document.fullscreenElement&&!auto)document.documentElement.requestFullscreen?.().catch(()=>{})}
 function show(k,p){const next=p?.id==='horror'&&Object.hasOwn(paths,k)?base+paths[k]:null;if(key!==k||url!==next){stop();key=k;url=next;const frame=$('preview');if(url)frame.src=url+'?t='+Date.now();else frame.removeAttribute('src');} $('preview-frame').hidden=!url;$('adjustment-frame').hidden=!url;$('play').hidden=!url;$('live').hidden=!(url&&k==='horror-main')}
 function mode(m){currentMode=m;if(m!=='overview')stop()}
 function connect(fn,n){save=fn;notify=n;$('play').onclick=()=>start();$('return-play').onclick=stop;$('live').onclick=()=>{if(!url||!save()){notify('状態を保存できません');return}window.open(url+'?t='+Date.now(),'_blank','noopener,noreferrer')};landscape.addEventListener('change',e=>{if(currentMode!=='overview'||document.activeElement?.matches('input,textarea,select')||!$('report-box').hidden||$('tools-menu').open)return;if(e.matches)start(true);else if(playing)stop()})}
 return {show,mode,connect};
})();