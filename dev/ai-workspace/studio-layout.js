'use strict';
window.StudioLayout=(()=>{
 const $=id=>document.getElementById(id),defaults={"horror-main":{"mode":"landscape","path":"index.html"},"battle":{"mode":"landscape","path":"tools/battle3d-sample.html"},"dice":{"mode":"landscape","path":"tools/dice-sample.html"},"evidence":{"mode":"landscape","path":"tools/evidence-board-lab.html"},"baku-main":{"mode":"portrait","path":"index.html"}},roots={horror:'https://rintokukdx.github.io/horror-game/',bakusoku:'https://rintokukdx.github.io/bakusoku/'};
 let key=null,url=null,kind='none',currentMode='overview',playing=false,save=()=>false,notify=()=>{},auto=false,ownsFullscreen=false,closing=false,seenLandscape=false,closeTimer=0,integrated=false;
 // Public iframe is cross-origin: load events cannot distinguish a browser error page.
 let inlineUrl=null,inlineKind='landscape';
 let navigationAt=0,retryPending=false,retried=false,connected=true;
 // Replacing a live iframe's src adds an entry to the phone's Back history.
 function swap(id,src){
  const old=$(id),frame=old.cloneNode(false);
  if(id==='preview'){
   frame.addEventListener('load',sendLayout);
   frame.addEventListener('error',()=>{if(!retried&&!playing){retryPending=true;retry()}});
  }
  if(src)frame.src=src;else frame.removeAttribute('src');
  old.replaceWith(frame);return frame;
 }
 function navigate(){if(!url)return;navigationAt=Date.now();swap('preview',url+'?'+(integrated?'studio_embed=1&':'')+'t='+navigationAt);if(!connected||navigator.onLine===false)retryPending=true}
 function retry(){if(!retryPending||retried||!connected||navigator.onLine===false||playing||currentMode!=='overview'||document.hidden||!url)return;retryPending=false;retried=true;navigate()}
 function connection(ok){connected=ok;if(!ok){if(url&&!playing&&!retried&&Date.now()-navigationAt<15000)retryPending=true;return}retry()}
 function manualRetry(){if(!url||playing||currentMode!=='overview')return;$('tools-menu').open=false;retryPending=false;retried=false;navigate()}
 const integratedPaths=new Set(['tools/evidence-board-lab.html','tools/dice-sample.html','tools/battle3d-sample.html']);
 function sendLayout(){if(integrated&&url)$('preview').contentWindow?.postMessage({type:'studio-layout-v1',playing},new URL(url).origin)}
 const landscape=matchMedia('(orientation: landscape)');
 function isLandscape(){const type=screen.orientation?.type;if(type?.startsWith('landscape'))return true;if(type?.startsWith('portrait'))return false;return landscape.matches}
 function orient(){const wide=isLandscape();if(playing&&['landscape','both'].includes(inlineUrl?inlineKind:kind)){if(wide)seenLandscape=true;else if(seenLandscape||auto){lastWide=false;stop();return}}if(currentMode!=='overview'||document.activeElement?.matches('input,textarea,select')||!$('report-box').hidden||$('tools-menu').open)return;if(wide&&['landscape','both'].includes(inlineUrl?inlineKind:kind)&&!playing&&!closing&&lastWide===false)start(true);lastWide=wide}
 let lastWide=isLandscape();
 function finish(){clearTimeout(closeTimer);closing=false;if(!playing)return;playing=false;document.body.classList.remove('playing');sendLayout();$('return-play').hidden=true;if(ownsFullscreen&&document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});ownsFullscreen=false}
 function stop(){if(!playing||closing)return;const back=history.state?.studioPlay===true;finish();if(back){closing=true;history.back();closeTimer=setTimeout(()=>{closing=false;if(history.state?.studioPlay===true)history.replaceState({...history.state,studioPlay:false},'')},500)}}
 function start(byRotation=false){if((!url&&!inlineUrl)||currentMode!=='overview'||playing||closing)return;if(!save()){notify('状態を保存できません');return}try{history.pushState({...history.state,studioPlay:true},'')}catch(_){notify('試遊を開始できません');return}playing=true;auto=byRotation;seenLandscape=isLandscape();document.body.classList.add('playing');sendLayout();if(!window.StudioPWA.installed()&&!document.fullscreenElement&&!byRotation){document.documentElement.requestFullscreen?.().then(()=>{if(playing)ownsFullscreen=true;else document.exitFullscreen?.().catch(()=>{})}).catch(()=>{})}}
 function inline(next,orientation='landscape'){if(next===inlineUrl&&orientation===inlineKind)return;inlineUrl=next;inlineKind=orientation;$('preview-caption').textContent=next?'非公開版・端末の倉庫と保存設定は使用不可':'公開版・端末設定が異なる場合は「その他」から直接開けます';const frame=swap('inline-preview',next);if(next){frame.hidden=false;$('preview').hidden=true;$('preview-frame').hidden=false;$('adjustment-frame').hidden=true;document.body.dataset.previewKind=orientation;$('play').hidden=currentMode!=='overview'||!['portrait','both'].includes(orientation);document.body.classList.remove('integrated-adjustment')}else{frame.hidden=true;frame.removeAttribute('src');$('preview').hidden=false;$('preview-frame').hidden=!url;$('adjustment-frame').hidden=!url||integrated;document.body.dataset.previewKind=kind;document.body.classList.toggle('integrated-adjustment',integrated)}}
 function show(k,p){const t=p?.tabs.find(t=>t.id===k),v=t?.preview??defaults[k]??{mode:'none',path:''};const root=roots[p?.id],next=root&&v.mode!=='none'&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.html$/.test(v.path)?root+v.path:null;if(key!==k||url!==next||kind!==v.mode){inline(null);stop();key=k;url=next;kind=v.mode;integrated=!!next&&p?.id==='horror'&&integratedPaths.has(v.path);document.body.classList.toggle('integrated-adjustment',integrated);document.body.dataset.previewKind=kind;const frame=$('preview');retryPending=false;retried=false;if(url){if(frame.getAttribute('src')?.split('?')[0]!==url)navigate()}else if(frame.hasAttribute('src'))swap('preview',null)} $('preview-retry').hidden=!url||playing||currentMode!=='overview';$('preview-frame').hidden=!url&&!inlineUrl;$('adjustment-frame').hidden=!!inlineUrl||!url||integrated;$('play').hidden=(!url&&!inlineUrl)||currentMode!=='overview'||!['portrait','both'].includes(inlineUrl?inlineKind:kind);$('play').textContent='全画面表示';$('live').hidden=!(url&&currentMode==='overview')}
 function mode(m){currentMode=m;if(m!=='overview')stop()}
 window.addEventListener('message',e=>{
  const d=e.data;
  if(!inlineUrl||e.source!==$('inline-preview').contentWindow||e.origin!=='null'||d?.type!=='studio-draft-health')return;
  const v=typeof d.ver==='string'&&/^\d+\.\d+\.\d+$/.test(d.ver)?' v'+d.ver:'';
  const h=Number.isInteger(d.last)&&d.last>0?' ／ 登攀 '+d.last+'段以上'+(Number.isInteger(d.height)&&d.height>0?'（直近 '+d.height+'段）':''):'';
  const pic=['表示準備済み','失敗'].includes(d.portrait)?' ／ 立ち絵 '+d.portrait:'';
  $('preview-caption').textContent='非公開版'+v+'・端末の倉庫と保存設定は使用不可'+h+pic+(Number.isInteger(d.errors)?' ／ エラー '+d.errors+'件':'');
 });
 function connect(fn,n){save=fn;notify=n;$('preview').addEventListener('load',sendLayout);$('preview').addEventListener('error',()=>{if(!retried&&!playing){retryPending=true;retry()}});$('preview-retry').onclick=manualRetry;window.addEventListener('offline',()=>connection(false));window.addEventListener('online',()=>connection(true));if(history.state?.studioPlay===true)history.replaceState({...history.state,studioPlay:false},'');$('play').onclick=()=>start();$('return-play').onclick=stop;$('live').onclick=()=>{$('tools-menu').open=false;if(!url||!save()){notify('状態を保存できません');return}window.open(url+'?t='+Date.now(),'_blank','noopener,noreferrer')};window.addEventListener('popstate',()=>{closing=false;finish()});document.addEventListener('fullscreenchange',()=>{if(playing&&ownsFullscreen&&!document.fullscreenElement)stop()});landscape.addEventListener('change',orient);screen.orientation?.addEventListener('change',orient);window.addEventListener('resize',orient);window.addEventListener('orientationchange',()=>{orient();setTimeout(orient,250)});document.addEventListener('visibilitychange',()=>{if(!document.hidden)orient()})}
 return {show,mode,connect,connection,inline};
})();