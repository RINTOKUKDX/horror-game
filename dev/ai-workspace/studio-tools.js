'use strict';
window.StudioTools=(()=>{
 const $=id=>document.getElementById(id);
 const choices=new Map(),panel=$('studio-tools'),notice=t=>$('studio-message').textContent=t;
 function button(label,fn){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
 }
 function sync(){
  $('studio-open').hidden=!data?.workbench;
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
  $('studio-stats').textContent='';notice('');$('plan-result').textContent='';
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
 $('plan-probe').onclick=async e=>{
  const b=e.currentTarget;b.disabled=true;
  const el=$('plan-result');el.textContent='契約枠を確認中…';
  try{
   const x=await api('/api/plan-check',{stream});
   const lines=['Codex '+x.version+'　Astra '+(x.enabled?'オン':'オフ'),x.ok?'Astraの標準推論が契約枠で利用できます':x.reason];
   for(const q of x.quota||[]){
    const n=q.minutes,label=!n?'枠'+q.slot:n%1440===0?n/1440+'日枠':n%60===0?n/60+'時間枠':n+'分枠';
    const date=q.reset>Date.now()?new Date(q.reset).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    lines.push(label+'　使用済み '+q.used+'%'+(date?'　更新予定 '+date:''));
   }
   el.textContent=lines.join('\n');
  }
  catch(e){el.textContent=e.message}finally{b.disabled=false}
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
