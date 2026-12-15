'use strict';
// One explicit approval of a consultation. Reports for queued/old jobs stay usable.
window.ChatWork=(()=>{
 let data,stream;
 const sending=new Set();
 function sync(d,k){data=d;stream=k}
 // Keep old conversations readable without modifying the stored messages.
 function plain(text){
  return String(text||'').replace(/\[\/?実装一覧\]/g,'').trim();
 }
 function action(el,t){
  if(t.kind||t.status!=='done'||!t.reply||t.picks||t.implemented||!data.gameDraft?.files?.[stream]?.length)return;
  const k=stream,latest=data.streams[k].turns.findLast(x=>x.kind!=='impl');
  if(t!==latest)return;
  const b=document.createElement('button');
  b.type='button';b.className='chat-implement';b.textContent='この内容で実装';
  b.onclick=async()=>{
   if(k!==stream||sending.has(t.id))return;
   sending.add(t.id);b.disabled=true;
   try{
    await api('/api/chat-implement',{op:'start',stream:k,turn:t.id,ai:window.AIChoice?.implementer()||'chatgpt'});
    b.remove();await refresh();
   }catch(e){note(e.message);b.disabled=false}
   finally{sending.delete(t.id)}
  };
  el.append(b);
 }
 // Implementation report in the chat: start / waiting / done (with 試遊) / failed.
 function report(t){
  const el=document.createElement('div');el.className='message impl-note';el.dataset.phase=t.phase||'';
  const tag=document.createElement('small');tag.className='ai-tag';tag.textContent='実装';el.append(tag);
  const body=document.createElement('div');window.ChatFormat.fill(body,t.reply);el.append(body);
  const j=data?.gameDraft?.jobs?.[stream];
  if(j?.flow&&j.id===t.job&&((t.phase==='start'&&j.status==='waiting')||(t.phase==='failed'&&j.status==='failed'))){
   const b=document.createElement('button');b.type='button';b.textContent=j.status==='waiting'?'利用枠を再確認':'再開';b.onclick=async()=>{b.disabled=true;try{await api('/api/job-retry',{stream,id:t.job});await refresh()}catch(e){note(e.message)}finally{b.disabled=false}};el.append(b)
  }
  if(t.phase==='start'&&j?.id===t.job&&['queued','running','waiting'].includes(j.status)){const b=document.createElement('button');b.type='button';b.className='impl-stop';b.textContent='実装を止める';b.onclick=async()=>{b.disabled=true;try{await api('/api/worker-cancel',{stream,id:t.job,impl:true});await refresh()}catch(e){note(e.message);b.disabled=false}};el.append(b)}
  if(t.preview&&window.DraftPreview){const b=document.createElement('button');b.type='button';b.className='impl-play';b.textContent='未公開版を試遊';b.onclick=()=>window.DraftPreview.open(api,stream,note);el.append(b)}
  return el;
 }
 return {sync,plain,action,report};
})();
