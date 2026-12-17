'use strict';
window.StudioLayout=(()=>{
 const $=id=>document.getElementById(id),defaults={"horror-main":{"mode":"landscape","path":"index.html"},"battle":{"mode":"landscape","path":"tools/battle3d-sample.html"},"dice":{"mode":"landscape","path":"tools/dice-sample.html"},"evidence":{"mode":"landscape","path":"tools/evidence-board-lab.html"},"baku-main":{"mode":"portrait","path":"index.html"}},roots={horror:'https://rintokukdx.github.io/horror-game/',bakusoku:'https://rintokukdx.github.io/bakusoku/'};
 let key=null,url=null,kind='none',currentMode='overview',playing=false,save=()=>false,notify=()=>{},auto=false,ownsFullscreen=false,closing=false,seenLandscape=false,closeTimer=0,integrated=false;
 // Public iframe is cross-origin: load events cannot distinguish a browser error page.
 let clean=false,simple=false,inlineUrl=null,inlineKind='landscape';
 let navigationAt=0,retryPending=false,retried=false,connected=true;
 // Replacing a live iframe's src adds an entry to the phone's Back history.
 function swap(id,src){
  const old=$(id),frame=old.cloneNode(false);
  if(id==='preview'){
   frame.setAttribute('sandbox',integrated?'allow-scripts':'allow-scripts allow-same-origin allow-storage-access-by-user-activation allow-forms allow-pointer-lock');
   frame.title=integrated?'ゲームの部品と調整':'公開版プレビュー';
   frame.addEventListener('load',sendLayout);
   frame.addEventListener('error',()=>{if(!retried&&!playing){retryPending=true;retry()}});
  }
  if(src)frame.src=src;else frame.removeAttribute('src');
  old.replaceWith(frame);return frame;
 }
 let partSession=null,navigation=0,room=null,lastAccepted='',lastRestore='';
 function current(s){return s&&s===partSession&&integrated&&!inlineUrl&&s.stream===key&&s.win===$('preview').contentWindow}
 function post(s,msg){if(current(s))s.win.postMessage({...msg,token:s.token},'*')}
 function reply(s,data){post(s,{type:'studio-part-result',...data})}
 function localKey(s){return 'studio-local:'+s.stream+':'+(s.digest||s.revision)}
 function localRows(s){
  try{return cleanRows(JSON.parse(localStorage.getItem(localKey(s))))}catch{return null}
 }
 function cleanRows(rows){
  if(!Array.isArray(rows)||rows.length>60)return null;
  const result=[];
  for(const row of rows){
   if(!Array.isArray(row)||row.length!==2)return null;
   const [key,values]=row;
   if(typeof key!=='string'||!/^(?:#[A-Za-z][\w-]{0,63}|canvas\.hd-cv|\.paper\.(onboard|thumb)\[data-id="e\d{1,3}"\])$/.test(key))return null;
   const item={};
   for(const [k,[lo,hi]] of Object.entries({x:[-100,100],y:[-100,100],angle:[-180,180],opacity:[0,100],scale:[10,500]})){
    const n=values?.[k];if(!Number.isFinite(n)||n<lo||n>hi)return null;
    item[k]=n;
   }
   result.push([key,item]);
  }
  return result;
 }
 // Only a file selected in the trusted Studio window can reach this store.
 function localRoom(blob){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open('studio-art-v1',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('images');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const db=request.result;
    const tx=db.transaction('images',blob?'readwrite':'readonly'),images=tx.objectStore('images');
    const op=blob?images.put(blob,'evidence-room'):images.get('evidence-room');
    tx.oncomplete=()=>{db.close();resolve(blob||op.result)};
    tx.onabort=()=>{db.close();reject(tx.error)};
   };
  });
 }
 async function showRoom(s){
  if(!current(s)||s.stream!=='evidence')return;
  try{room??=await localRoom()}catch{}
  if(room instanceof Blob)post(s,{type:'studio-room',room});
 }
 function chooseRoom(s){
  if(s.stream!=='evidence'||!navigator.userActivation?.isActive)return;
  const input=document.createElement('input');input.type='file';input.accept='image/webp,image/png,image/jpeg';
  input.onchange=async()=>{
   const f=input.files?.[0];
   if(!f||!current(s))return;
   if(f.size>12*1024*1024||!['image/webp','image/png','image/jpeg'].includes(f.type))return reply(s,{error:'12MB以内のPNG、JPEG、WebPを選んでください'});
   const image=f.slice(0,f.size,f.type);
   const probe=new Image(),url=URL.createObjectURL(image);probe.src=url;
   try{await probe.decode()}catch{return reply(s,{error:'背景画像を開けません。保存済みの背景は変えていません'})}
   finally{URL.revokeObjectURL(url)}
   if(!current(s))return;
   if(!s.device&&room&&!confirm('制作AIで使う背景をこの画像に変えますか？ ゲーム本体の素材はそのまま残ります。'))return;
   if(s.device){
    post(s,{type:'studio-room',room:image});deviceNote.textContent='端末 · 背景は今回だけ差し替え';return;
   }
   room=image;post(s,{type:'studio-room',room});
   try{await localRoom(image)}catch{reply(s,{error:'背景を開きましたが、端末には保存できませんでした'})}
  };
  input.click();
 }
 const deviceNote=$('device-note'),deviceRead=$('device-read');
 deviceRead.onclick=async()=>{
  const s=partSession;
  if(!current(s)||!s.available||s.busy||s.reading)return;
  s.reading=true;deviceRead.disabled=true;
  const old=deviceNote.textContent;deviceNote.textContent='ゲーム側で確認中…';
  try{
   const pack=await DeviceReader.read(s.stream,true);
   if(!current(s))return;
   deviceNote.textContent=old;
   if(!pack||s.busy)return;
   if(pack.versions[s.stream]!==s.version)throw Error('ゲーム側が別の版です。画面を維持しています');
   await navigate(pack);
  }catch(err){if(current(s))deviceNote.textContent=err.message}
  finally{s.reading=false;if(current(s))deviceRead.disabled=false}
 };
 async function navigate(pack=null){
  if(!url)return;
  const request=++navigation,owner=key,base=url;
  const manual=!!pack;
  DeviceReader.reset();
  const previous=pack&&current(partSession)?partSession:null;
  if(!previous){partSession=null;$('device-line').hidden=true}
  navigationAt=Date.now();
  if(!connected||navigator.onLine===false)retryPending=true;
  if(!integrated){swap('preview',url+'?t='+navigationAt);return}
  if(!previous)swap('preview',null);
  const page=new URL(base).pathname.slice('/horror-game/'.length);
  const caption=$('preview-caption');
  caption.textContent='ゲームの部品を読み込んでいます…';
  try{
   let automaticFailed=false;
   if(!pack&&DeviceReader.linked(owner)){
    try{pack=await DeviceReader.read(owner,false)}catch{automaticFailed=true}
    if(request!==navigation||key!==owner||base!==url||!integrated)return;
   }
   let r=await api('/api/tune',{op:'part-open',stream:owner,page,...(pack?{device:true}:{})});
   if(request!==navigation||key!==owner||base!==url||!integrated)return;
   if(!/^\/draft-view\/[a-f0-9]{48}$/.test(r.url)||!/^[a-f0-9]{32}$/.test(r.token))throw Error('部品の表示先を確認できません');
   if(!r.deviceAvailable)pack=null;
   let versionMismatch=false;
   if(pack&&(pack.id!==owner||pack.versions[owner]!==r.version||(owner==='battle'&&pack.versions.dice!==r.diceVersion))){
    if(previous)throw Error('ゲーム側の設定が別の版です。更新後に再読み込みしてください');
    pack=null;versionMismatch=true;
    r=await api('/api/tune',{op:'part-open',stream:owner,page});
    if(request!==navigation||key!==owner||base!==url||!integrated)return;
    if(!/^\/draft-view\/[a-f0-9]{48}$/.test(r.url)||!/^[a-f0-9]{32}$/.test(r.token))throw Error('部品の表示先を確認できません');
   }
   $('device-line').hidden=!r.deviceAvailable&&!r.deviceBlocked;
   deviceRead.hidden=!r.deviceAvailable;deviceRead.disabled=false;
   deviceRead.textContent=pack?'端末を再読込':'端末から読込';
   deviceNote.textContent=versionMismatch?'ゲームと版が異なるため端末設定は未反映':r.deviceBlocked?'コードの下書きには端末素材を渡しません':pack?DeviceReader.summary(pack):automaticFailed?'自動読込できません。再接続してください':'端末の素材・設定は未読込';
   const frame=swap('preview',r.url);
   partSession={win:frame.contentWindow,device:!!pack,pack,noLocalRoom:!!pack||r.deviceBlocked||automaticFailed||versionMismatch,available:r.deviceAvailable,page,stream:owner,version:r.version,token:r.token,digest:r.digest,revision:r.revision,legacy:r.legacy,hasDraft:r.hasDraft};
   if(r.deviceAvailable&&DeviceReader.linked(owner)&&(manual||automaticFailed)){
    const s=partSession;
    DeviceReader.offer(owner,$('device-line'),ok=>{
     if(!current(s))return;
     if(!ok){deviceNote.textContent=pack?'今回のみ読込済み · 自動は利用不可':'自動は利用不可 · 手動で読込';return}
     if(!pack&&confirm('自動読込を許可しました。未保存の調整を終了し、端末から読み直しますか？'))navigate();
     else deviceNote.textContent=pack?'端末 · 次回から自動読込':'次回から自動読込';
    });
   }
   caption.textContent=(r.hasDraft?'非公開の変更を表示':'ゲーム本体の設定')+' · '+r.revision.slice(0,7);
  }catch(e){
   if(request!==navigation||key!==owner||base!==url)return;
   caption.textContent='読み込み失敗 · 「その他」から再読み込み';
   if(previous&&current(previous))deviceNote.textContent='切替を中止 · '+e.message;
   notify('プレビューを準備できません。'+e.message);
  }
 }
 function retry(){if(!retryPending||retried||!connected||navigator.onLine===false||playing||currentMode!=='overview'||document.hidden||!url)return;retryPending=false;retried=true;navigate()}
 function connection(ok){connected=ok;if(!ok){if(url&&!playing&&!retried&&Date.now()-navigationAt<15000)retryPending=true;return}retry()}
 function manualRetry(){if(!url||playing||!['overview','chat'].includes(currentMode))return;$('tools-menu').open=false;retryPending=false;retried=false;navigate()}
 const integratedPaths=new Set(['tools/evidence-board-lab.html','tools/dice-sample.html','tools/battle3d-sample.html']);
 function sendLayout(){if(integrated)post(partSession,{type:'studio-layout-v1',playing,simple:simple||clean})}
 const landscape=matchMedia('(orientation: landscape)');
 function isLandscape(){const type=screen.orientation?.type;if(type?.startsWith('landscape'))return true;if(type?.startsWith('portrait'))return false;return landscape.matches}
 function orient(){if(clean)return;const wide=isLandscape();if(playing&&['landscape','both'].includes(inlineUrl?inlineKind:kind)){if(wide)seenLandscape=true;else if(seenLandscape||auto){lastWide=false;stop();return}}if(currentMode!=='overview'||document.activeElement?.matches('input,textarea,select')||!$('report-box').hidden||$('tools-menu').open)return;if(wide&&['landscape','both'].includes(inlineUrl?inlineKind:kind)&&!playing&&!closing&&lastWide===false)start(true);lastWide=wide}
 let lastWide=isLandscape();
 function finish(){clearTimeout(closeTimer);closing=false;if(!playing)return;playing=false;document.body.classList.remove('playing');sendLayout();$('return-play').hidden=true;if(ownsFullscreen&&document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});ownsFullscreen=false}
 function stop(){if(!playing||closing)return;const back=history.state?.studioPlay===true;finish();if(back){closing=true;history.back();closeTimer=setTimeout(()=>{closing=false;if(history.state?.studioPlay===true)history.replaceState({...history.state,studioPlay:false},'')},500)}}
 function start(byRotation=false){if((!url&&!inlineUrl)||currentMode!=='overview'||playing||closing)return;if(!save()){notify('状態を保存できません');return}try{history.pushState({...history.state,studioPlay:true},'')}catch(_){notify('試遊を開始できません');return}playing=true;auto=byRotation;seenLandscape=isLandscape();document.body.classList.add('playing');sendLayout();if(!window.StudioPWA.installed()&&!document.fullscreenElement&&!byRotation){document.documentElement.requestFullscreen?.().then(()=>{if(playing)ownsFullscreen=true;else document.exitFullscreen?.().catch(()=>{})}).catch(()=>{})}}
 function inline(next,orientation='landscape'){if(next===inlineUrl&&orientation===inlineKind)return;inlineUrl=next;inlineKind=orientation;$('preview-caption').textContent=next?'非公開版・端末の倉庫と保存設定は使用不可':'公開版・端末設定が異なる場合は「その他」から直接開けます';const frame=swap('inline-preview',next);if(next){frame.hidden=false;$('preview').hidden=true;$('preview-frame').hidden=false;$('adjustment-frame').hidden=true;document.body.dataset.previewKind=orientation;$('play').hidden=currentMode!=='overview'||!['portrait','both'].includes(orientation);document.body.classList.remove('integrated-adjustment')}else{frame.hidden=true;frame.removeAttribute('src');$('preview').hidden=false;$('preview-frame').hidden=!url;$('adjustment-frame').hidden=simple||!url||integrated;document.body.dataset.previewKind=kind;document.body.classList.toggle('integrated-adjustment',integrated)}}
 function show(k,p,job,restored){
 const t=p?.tabs.find(t=>t.id===k),changed=simple!==(t?.viewMode==='simple');
 simple=t?.viewMode==='simple';
 if(changed&&k===key)sendLayout();
 if(changed){
  if(simple)$('tools-menu').append($('device-line'));
  else $('preview-frame').insertBefore($('device-line'),$('preview-caption'));
 }
 const v=t?.preview??defaults[k]??{mode:'none',path:''};const root=roots[p?.id],next=root&&v.mode!=='none'&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.html$/.test(v.path)?root+v.path:null;if(key!==k||url!==next||kind!==v.mode){inline(null);stop();lastAccepted=job?.status==='accepted'?job.id:'';lastRestore=restored||'';key=k;url=next;kind=v.mode;integrated=!!next&&p?.id==='horror'&&integratedPaths.has(v.path);document.body.classList.toggle('integrated-adjustment',integrated);document.body.dataset.previewKind=kind;const frame=$('preview');retryPending=false;retried=false;if(url){navigate()}else if(frame.hasAttribute('src'))swap('preview',null)}
 if(integrated&&((job?.status==='accepted'&&job.id!==lastAccepted)||(restored&&restored!==lastRestore))){
  if(job?.status==='accepted')lastAccepted=job.id;
  lastRestore=restored||'';
  // Never discard in-progress gestures, a paused frame or unsaved slider edits on polling.
  const btn=document.createElement('button');
  btn.textContent='新しい下書きを表示';
  btn.onclick=manualRetry;
  $('preview-caption').replaceChildren(btn);
 }
 if(!integrated)$('device-line').hidden=true;
 $('preview-retry').hidden=!url||playing||!['overview','chat'].includes(currentMode);$('preview-frame').hidden=!url&&!inlineUrl;$('adjustment-frame').hidden=simple||!!inlineUrl||!url||integrated;$('play').hidden=(!url&&!inlineUrl)||currentMode!=='overview'||!['portrait','both'].includes(inlineUrl?inlineKind:kind);$('play').textContent='全画面表示';$('live').hidden=!(url&&['overview','chat'].includes(currentMode))}
 function mode(m,preview=false){
  currentMode=m;if(m!=='overview')stop();
  if(clean!==preview){clean=preview;lastWide=isLandscape();sendLayout()}
 }
 window.addEventListener('message',e=>{
  const d=e.data;
  if(!inlineUrl||e.source!==$('inline-preview').contentWindow||e.origin!=='null'||d?.type!=='studio-draft-health')return;
  const v=typeof d.ver==='string'&&/^\d+\.\d+\.\d+$/.test(d.ver)?' v'+d.ver:'';
  const h=Number.isInteger(d.last)&&d.last>0?' ／ 登攀 '+d.last+'段以上'+(Number.isInteger(d.height)&&d.height>0?'（直近 '+d.height+'段）':''):'';
  const pic=['表示準備済み','失敗'].includes(d.portrait)?' ／ 立ち絵 '+d.portrait:'';
  $('preview-caption').textContent='非公開版'+v+'・端末の倉庫と保存設定は使用不可'+h+pic+(Number.isInteger(d.errors)?' ／ エラー '+d.errors+'件':'');
 });
 function connect(fn,n){save=fn;notify=n;$('preview').addEventListener('load',sendLayout);$('preview').addEventListener('error',()=>{if(!retried&&!playing){retryPending=true;retry()}});$('preview-retry').onclick=manualRetry;window.addEventListener('offline',()=>connection(false));window.addEventListener('online',()=>connection(true));if(history.state?.studioPlay===true)history.replaceState({...history.state,studioPlay:false},'');$('play').onclick=()=>{$('tools-menu').open=false;start()};$('return-play').onclick=stop;$('live').onclick=()=>{$('tools-menu').open=false;if(!url||!save()){notify('状態を保存できません');return}window.open(url+'?t='+Date.now(),'_blank','noopener,noreferrer')};window.addEventListener('popstate',()=>{closing=false;finish()});document.addEventListener('fullscreenchange',()=>{if(playing&&ownsFullscreen&&!document.fullscreenElement)stop()});landscape.addEventListener('change',orient);screen.orientation?.addEventListener('change',orient);window.addEventListener('resize',orient);window.addEventListener('orientationchange',()=>{orient();setTimeout(orient,250)});document.addEventListener('visibilitychange',()=>{if(!document.hidden)orient()})}
 async function partMessage(s,d){
  if(d.type==='studio-review-ready'){
   if(d.id!==s.stream)return;
   post(s,{type:'studio-review-connect'});sendLayout();
   reply(s,{ready:true,legacy:s.legacy,hasDraft:s.hasDraft,device:s.device,rows:s.device?null:localRows(s)});
   if(!s.noLocalRoom)showRoom(s);
   return;
  }
  if(clean||simple||currentMode!=='overview')return;
  if(d.type==='studio-choose-room')return chooseRoom(s);
  if(d.type==='studio-local-save'&&!s.device){
   const rows=cleanRows(d.rows);if(!rows)return;
   try{localStorage.setItem(localKey(s),JSON.stringify(rows));reply(s,{local:true})}
   catch{reply(s,{error:'この端末に保存できません'})}
   return;
  }
  if(d.type==='studio-review-selection'){
   if(playing){finish();if(history.state?.studioPlay)history.replaceState({...history.state,studioPlay:false},'')}
   return window.TuneUI.receive(key,s.page,d);
  }
  if(d.type!=='studio-part-save'||!s.digest||s.busy)return;
  if(s.reading)return reply(s,{error:'端末の読込が終わるまでお待ちください'});
  if(!confirm('この部品の調整値を制作AIの下書きに保存しますか？ 画像や会話は含みません。ゲーム本体はまだ更新されません。'))return reply(s,{cancel:true});
  s.busy=true;
  try{
   const r=await api('/api/tune',{op:'part-save',page:s.page,stream:s.stream,version:s.version,digest:s.digest,part:d.part});
   if(!current(s))return;
   s.digest=r.digest;s.hasDraft=true;
   $('preview-caption').textContent='非公開の変更を表示 · '+s.revision.slice(0,7);
   reply(s,{saved:true,same:!!r.same});refresh().catch(()=>{});
  }catch(err){reply(s,{error:err.message})}
  finally{s.busy=false}
 }
 window.addEventListener('message',e=>{
  const s=partSession;
  if(!current(s)||e.source!==s.win||e.origin!=='null'||e.data?.token!==s.token)return;
  if(e.data.type==='studio-device-init'&&s.pack&&e.ports.length===1){
   e.ports[0].postMessage(s.pack);e.ports[0].close();s.pack=null;return;
  }
  partMessage(s,e.data);
 });
 return {show,mode,connect,connection,inline,integrated:()=>integrated};
})();