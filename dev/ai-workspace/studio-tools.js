'use strict';
window.StudioTools=(()=>{
 const $=id=>document.getElementById(id);
 const choices=new Map(),panel=$('studio-tools'),notice=t=>$('studio-message').textContent=t;
 function button(label,fn){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
 }
 function sync(){
  $('login-open').hidden=!data?.workbench;
  $('studio-open').hidden=!data?.workbench;
  $('codex-check').hidden=!data?.workbench||mode!=='chat';
  $('image-options').hidden=!imageMode||!data?.workbench;
  const a=choices.get(stream);
  if(a&&!a.concept&&!a.sprite&&!window.Attachments.ids(stream).includes(a.art?.id))choices.delete(stream);
  const v=choices.get(stream);
  $('image-options').value=v?.concept?'concept':v?.sprite?'sprite':'normal';
  $('art-target').hidden=!v?.art;
  $('art-target').textContent=v?.art?'ゲーム素材に使う'+(v.art.transparent?'（緑を透過）':'')+' ×':'';
 }
 function attach(k,m,art=false,transparent=false){
  if(stream!==k)return;
  window.Attachments.pick(k,m);
  if(!window.Attachments.ids(k).includes(m.id))return;
  choices.delete(k);setImageMode(false);
  if(art)choices.set(k,{art:{id:m.id,transparent}});
  if(mode!=='chat')view('chat');
  sync();$('message').focus();
 }
 function image(el,t,k){
  if(!data?.workbench)return;
  if(t.concept)for(const [i,n] of ['A','B','C'].entries()){
   const b=button(n+'案を使う',async()=>{
    b.disabled=true;
    try{const x=await api('/api/concept',{stream:k,turn:t.id,index:i});attach(k,x)}catch(e){note(e.message)}finally{b.disabled=false}
   });el.append(b);
  }
  if(!t.concept)el.append(button(t.sprite?'歩行素材に使う':'素材として組み込む',()=>attach(k,t.image,true,!!t.sprite)));
 }
 async function load(){
  const k=stream,j=data.gameDraft?.jobs?.[k];
  $('tools-menu').open=false;
  if(!panel.open)panel.showModal();
  $('studio-title').textContent=data.labels[k];$('studio-memory').replaceChildren();
  $('studio-stats').textContent='';notice('');
  $('studio-job').textContent=j?.phase&&['queued','running','waiting'].includes(j.status)?j.phase:'';
  try{
   const r=await api('/api/memory',{stream:k});
   if(k!==stream||!panel.open)return;
   showVision(r.vision);
   const shots=data.streams[k].baseline;
   $('screen-history').hidden=!shots?.image;
   $('screen-images').replaceChildren();
   for(const key of ['previous','image'])if(shots?.[key]){
    const img=document.createElement('img');img.loading='lazy';img.alt=key==='image'?'今回':'前回';
    img.src='/api/check-image?'+new URLSearchParams({stream:k,id:shots[key]});
    $('screen-images').append(img.alt,img);
   }
   const stat=r.stats;
   $('studio-stats').textContent='実装 '+stat.done+'件　失敗 '+stat.failed+'件　修正 '+stat.retries+'回　直接調整 '+stat.adjustments+'回'+(r.waiting?'　順番待ち '+r.waiting+'件':'');
   const box=$('studio-memory');
   for(const f of r.facts){
    const row=document.createElement('p');row.textContent=f.kind+'　'+f.text;
    row.append(button('外す',async()=>{try{await api('/api/memory',{stream:k,op:'forget',id:f.id});await load()}catch(e){notice(e.message)}}));box.append(row);
   }
   for(const n of r.notes.slice().reverse()){
    const row=document.createElement('p');row.textContent=n.at.slice(5,10)+'　'+n.text;box.append(row)
   }
   if(!box.childElementCount)box.textContent='記憶はまだありません';
  }catch(e){notice(e.message)}
 }
 $('studio-open').onclick=load;$('studio-close').onclick=()=>panel.close();
 $('studio-remember').onclick=()=>{
  panel.close();view('chat');
  const el=$('message');
  if(!el.value.trim()){el.value=$('memory-kind').value+'：';el.dispatchEvent(new Event('input'))}
  el.focus();
 };
 const dialog=$('codex-panel'),retry=$('codex-retry'),standard=$('codex-standard'),result=$('plan-result');
 function offerSwitch(offer){
  standard.hidden=$('codex-switch-info').hidden=!offer;
 }
 async function diagnose(){
  if(retry.disabled)return;
  $('login-from-check').hidden=true;
  $('tools-menu').open=false;retry.disabled=true;offerSwitch(false);
  if(!dialog.open)dialog.showModal();
  result.textContent='ログインと契約内の利用枠を確認中…';
  try{
   const x=await api('/api/plan-check',{stream});
   $('login-from-check').hidden=x.ok||!(x.stage==='account'||/ログイン/.test(x.reason));
   const lines=['Codex '+x.version+'　'+(x.enabled?'Astra':'通常'),x.ok?'ログインと契約内の利用枠を確認しました。':x.reason];
   if(x.ok&&x.enabled)lines.push('Astraの標準推論を利用できます。');
   if(!x.ok&&x.stage==='models')lines.push('ログインと契約内の利用枠は確認済みです。');
   offerSwitch((x.ok||x.stage==='models')&&(x.enabled||window.AIChoice.value()!=='chatgpt'));
   for(const q of x.quota||[]){
    const n=q.minutes,label=!n?'枠'+q.slot:n%1440===0?n/1440+'日枠':n%60===0?n/60+'時間枠':n+'分枠';
    const date=q.reset>Date.now()?new Date(q.reset).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    lines.push(label+'　使用済み '+q.used+'%'+(date?'　更新予定 '+date:''));
   }
   result.textContent=lines.join('\n');
  }catch(e){result.textContent=e.message}finally{retry.disabled=false}
 }
 $('plan-probe').onclick=$('codex-check').onclick=retry.onclick=diagnose;
 $('codex-close').onclick=()=>dialog.close();
 standard.onclick=async()=>{
  standard.disabled=retry.disabled=true;
  try{
   await window.AIChoice.standard();offerSwitch(false);
   result.textContent='通常のCodexを選びました。送信する内容を確認してください。';
  }catch(e){result.textContent=e.message}finally{standard.disabled=retry.disabled=false}
 };
 $('art-target').onclick=()=>{choices.delete(stream);sync()};
 $('image-options').onchange=e=>{
  if(e.target.value==='concept')choices.set(stream,{concept:true});
  else if(e.target.value==='sprite')choices.set(stream,{sprite:true});
  else choices.delete(stream);
 };
 let visionResults={},visionBusy=false;
 function showVision(results={}){
  for(const [key,x] of Object.entries(results))if(!visionResults[key]||visionResults[key].at<=x.at)visionResults[key]=x;
  if(visionBusy)return;
  $('vision-result').textContent=Object.entries(visionResults).map(([p,x])=>(x.astra?'Astra':p==='claude'?'Claude':'GPT')+' '+new Date(x.at).toLocaleString('ja-JP')+' '+x.message).join('\n');
 }
 for(const ai of ['chatgpt','claude'])$('vision-'+ai).onclick=async e=>{
  if(visionBusy)return;
  const buttons=[$('vision-chatgpt'),$('vision-claude')];
  visionBusy=true;buttons.forEach(b=>b.disabled=true);
  $('vision-result').textContent='画像を照合中…';
  let error='';
  try{const r=await api('/api/vision-proof',{stream,ai});showVision({[ai]:r})}
  catch(e){error=e.message}
  finally{
   visionBusy=false;buttons.forEach(b=>b.disabled=false);showVision();
   if(error)$('vision-result').textContent=error+'\n'+$('vision-result').textContent;
  }
 };
 function clear(k){choices.delete(k);if(k===stream)$('image-options').value='normal';window.TuneUI.clear(k)}
 function options(k,isImage){
  return isImage?{concept:$('image-options').value==='concept',sprite:$('image-options').value==='sprite'}:{target:window.TuneUI.get(k),art:choices.get(k)?.art};
 }
 return {sync,image,attach,clear,options};
})();

// The only persisted value is a tab-local request identifier, never the device code.
;(()=>{
 const el=id=>document.getElementById('login-'+id);
 const box=el('panel'),info=el('info'),start=el('start'),close=el('close'),code=el('code');
 const key='studio-login-request',post=(op,id)=>api('/api/codex-login',{op,id});
 let job=null;
 function remember(id){try{if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key)}catch{}}
 function clear(){
  if(job)clearTimeout(job.timer);
  job=null;remember(null);code.textContent='';el('steps').hidden=true;
  el('copy').textContent='コピー';close.textContent='閉じる';start.hidden=false;
 }
 function render(j,x){
  if(job!==j)return;
  if(x.state==='starting'||x.state==='waiting'){
   if(x.state==='waiting'){
    code.textContent=x.code;el('steps').hidden=false;
    info.textContent='いつものChatGPTアカウントで承認し、この画面に戻ってください。残り約'+Math.ceil(x.remaining/60000)+'分';
   }
   j.timer=setTimeout(()=>poll(j),1800);return;
  }
  clear();
  if(x.state==='done'){
   info.textContent='ログインできました。チャットに戻って送信できます。以前の依頼は自動で再送しません。';
   start.hidden=true;refresh();return;
  }
  info.textContent=x.state==='unsupported'?'このVPSのCodexはアプリ内ログインに未対応です。Codexの更新が必要です。':
   ['expired','timeout'].includes(x.state)?'本人確認の時間が切れました。もう一度開始してください。':
   'ログインを確認できません。通信とChatGPTのデバイスコード認証設定を確認してください。';
 }
 async function poll(j){
  if(j!==job||j.pending||!j.id)return;
  clearTimeout(j.timer);j.pending=true;
  try{render(j,await post('status',j.id))}
  catch{
   if(j!==job)return;
   code.textContent='';el('steps').hidden=true;
   info.textContent='接続が戻ったら、本人確認の結果を確認します。';
   j.timer=setTimeout(()=>poll(j),4000);
  }finally{j.pending=false}
 }
 function begin(id){
  const j=job={id};start.hidden=true;close.textContent='キャンセル';
  info.textContent='本人確認を準備しています…';
  if(id){poll(j);return}
  post('start').then(x=>{
   if(j!==job){post('cancel',x.id).catch(()=>{});return}
   j.id=x.id;remember(x.id);poll(j);
  },e=>{if(j===job){clear();info.textContent=e.status?e.message:'接続を確認してください。'}});
 }
 function open(){
  el('open').closest('details').open=false;
  if(box.open)return;
  info.textContent='制作AIで使う全タブ共通のCodexを接続し直します。パスワードはOpenAI公式ページでのみ入力してください。';
  start.hidden=false;box.showModal();
 }
 el('open').onclick=el('from-check').onclick=open;
 start.onclick=()=>{if(!job)begin()};
 close.onclick=()=>box.close();
 box.onclose=()=>{
  const id=job?.id;
  clear();if(id)post('cancel',id).catch(()=>{});
 };
 el('copy').onclick=async()=>{
  const j=job;if(!j||!code.textContent)return;
  try{await navigator.clipboard.writeText(code.textContent);if(job===j)el('copy').textContent='コピー済み'}
  catch{if(job===j)el('copy').textContent='長押しで選択'}
 };
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&job)poll(job)});
 window.addEventListener('online',()=>{if(job)poll(job)});
 window.addEventListener('pagehide',()=>{code.textContent='';el('steps').hidden=true});
 window.addEventListener('pageshow',()=>{if(job)poll(job)});
 // Reopen only after the owner session has successfully loaded.
 const watch=new MutationObserver(()=>{
  if(document.getElementById('workspace').hidden)return;
  watch.disconnect();
  let id;try{id=sessionStorage.getItem(key)}catch{}
  if(id&&data?.workbench){open();begin(id)}
 });
 watch.observe(document.getElementById('workspace'),{attributes:true,attributeFilter:['hidden']});
})();
