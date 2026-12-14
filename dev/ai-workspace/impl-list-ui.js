'use strict';
// Implement list (v0.6.0): turns the [実装一覧] block at the end of an AI reply into buttons.
// Tap a row: 実装 → 再相談 → 実装しない → 未選択. While any row is 実装/再相談, the send button becomes 「実装」「再相談」.
// Also draws the implementation reports in the chat. Uses only the page globals api(), refresh(), note() and window.AIChoice.
(()=>{
 const $=id=>document.getElementById(id);
 const ORDER=['','impl','re','no'],NAME={impl:'実装',re:'再相談',no:'実装しない'};
 const WANT=/作って|作る|実装|直して|直す|修正|追加|足して|付けて|つけて|変えて|変更|消して|削除|無くして|なくして|廃止|一覧/; // v0.6.2: 「一覧」 only after a build-like request (same words as chat-implement.cjs)
 const lists={},sel={};let data=null,stream='',current=null,busy=false;
 function parse(text){
  text=String(text||'');const m=text.match(/\[実装一覧\]([\s\S]*?)(?:\[\/実装一覧\]|$)/);if(!m)return {body:text,items:[]};
  const items=[];
  for(const raw of m[1].split('\n')){const l=raw.trim().replace(/^[-・*]\s*/,'');if(!l)continue;
   if(/^[✔✓☑]/.test(l))items.push({kind:'do',text:l.replace(/^[✔✓☑][︎️]?\s*/,'')});
   else if(/^[？?]/.test(l))items.push({kind:'ask',text:l.replace(/^[？?]\s*/,'')});
   else if(/^💡/.test(l)&&items.at(-1)?.kind==='ask'&&!items.at(-1).sol)items.at(-1).sol=l.replace(/^💡\s*/,'')}
  // v0.6.1: ✔︎ rows first, then ？ rows (each keeps its 💡).
  return {body:(text.slice(0,m.index)+text.slice(m.index+m[0].length)).trim(),items:[...items.filter(x=>x.kind==='do'),...items.filter(x=>x.kind==='ask')]};
 }
 const label=x=>x.kind==='ask'?x.text+(x.sol?'（解決案：'+x.sol+'）':''):x.text;
 function recorded(t,x){const v=label(x);for(const k of ['impl','re','no'])if(t.picks[k]?.includes(v))return k;return ''}
 // The newest consulting turn (implementation reports do not count).
 function latest(){const turns=data?.streams?.[stream]?.turns||[];for(let i=turns.length-1;i>=0;i--)if(turns[i].kind!=='impl')return turns[i];return null}
 function fill(el,text,t,provider){
  const {body,items}=parse(text);window.ChatFormat.fill(el,body);
  if(!items.length||(provider==='both'&&t.answers&&!t.summarizer))return;
  const key=t.id+'|'+provider,live=t===latest()&&t.status==='done'&&!t.picks;lists[key]=items;
  if(!sel[key]||sel[key].length!==items.length)sel[key]=items.map(()=>'');
  const box=document.createElement('div');box.className='impl-list';
  items.forEach((x,i)=>{
   const b=document.createElement('button');b.type='button';b.className='impl-item';b.disabled=!live;
   const paint=()=>{const v=t.picks?recorded(t,x):sel[key][i];b.dataset.state=v;st.textContent=NAME[v]||''};
   const st=document.createElement('span');st.className='impl-state';
   const main=document.createElement('span');main.textContent=(x.kind==='ask'?'？ ':'✔︎ ')+x.text;b.append(st,main);
   if(x.sol){const s=document.createElement('span');s.className='impl-sol';s.textContent='💡 '+x.sol;b.append(s)}
   b.onclick=()=>{if(!live)return;sel[key][i]=ORDER[(ORDER.indexOf(sel[key][i])+1)%4];paint();buttons()};
   paint();box.append(b)});
  el.append(box);
 }
 function picked(t){const out={impl:[],re:[],no:[]};if(!t)return out;for(const key of Object.keys(lists))if(key.startsWith(t.id+'|'))lists[key].forEach((x,i)=>{const v=sel[key]?.[i];if(v)out[v].push(label(x))});return out}
 function canImpl(){return !!data?.gameDraft?.files?.[stream]?.length}
 function buttons(){
  const t=latest(),p=picked(t),on=!!(t&&t.status==='done'&&!t.picks&&(p.impl.length||p.re.length));current=on?t:null;
  $('impl-actions').hidden=!on;$('submit').hidden=on;$('impl-go').hidden=!canImpl();
  for(const id of ['impl-go','impl-re'])$(id).disabled=busy;
 }
 async function go(kind){
  const t=current;if(!t||busy)return;const p=picked(t),typed=$('message').value.trim();
  if(kind==='impl'&&!p.impl.length){note('実装を選んだ行がありません');return}
  if(window.Attachments?.busy()){note('添付処理中です');return}
  busy=true;buttons();
  try{
   await api('/api/chat-implement',{op:kind==='impl'?'start':'picks',stream,turn:t.id,...p,ai:window.AIChoice?.implementer()||'chatgpt'});
   const talk=kind==='impl'?p.re:[...p.impl,...p.re];
   if(talk.length||typed){
    const msg=[typed,talk.length?(kind==='impl'?'【実装と並行して相談したい点】':'【実装せずに再相談したい点】')+'\n'+talk.map(x=>'- '+x).join('\n'):''].filter(Boolean).join('\n\n').slice(0,4000);
    await api('/api/send',{id:crypto.randomUUID(),stream,message:msg,page:document.querySelector('meta[name="page-ver"]')?.content||'',attachments:window.Attachments?.ids(stream)||[],...window.StudioTools?.options(stream,false),ai:window.AIChoice?.value()||'chatgpt'});
    $('message').value='';try{localStorage.setItem('horror-ai-draft-v1:'+stream,'')}catch(_){}window.Attachments?.clear(stream);window.StudioTools?.clear(stream);
   }
   for(const key of Object.keys(sel))if(key.startsWith(t.id+'|'))delete sel[key];
   await refresh();
  }catch(e){note(e.message)}finally{busy=false;buttons()}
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
 // 「一覧」: ask for the list when the AI forgot it.
 function askList(el,t){
  if(t!==latest()||t.status!=='done'||t.kind==='impl'||/\[実装一覧\]/.test(t.reply||'')||!canImpl()||!WANT.test(t.user||''))return;
  const b=document.createElement('button');b.type='button';b.className='impl-ask';b.textContent='一覧';b.title='実装一覧を出してもらう';
  b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;try{await api('/api/send',{id:crypto.randomUUID(),stream,message:'今までの話の実装一覧を出してください',attachments:[],ai:window.AIChoice?.value()||'chatgpt'});await refresh()}catch(e){note(e.message);b.disabled=false}finally{busy=false}};
  el.append(b);
 }
 function sync(d,k){data=d;stream=k;buttons()}
 function mount(){
  const submit=$('submit');if(!submit||$('impl-actions'))return;
  const wrap=document.createElement('span');wrap.id='impl-actions';wrap.hidden=true;
  for(const [id,text,kind] of [['impl-go','実装','impl'],['impl-re','再相談','re']]){const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.onclick=()=>go(kind);wrap.append(b)}
  submit.before(wrap);
 }
 window.ImplList={parse,fill,report,askList,sync};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
