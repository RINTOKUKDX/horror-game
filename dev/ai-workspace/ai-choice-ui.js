'use strict';
// AI choice UI (v0.5.0): ChatGPT / Claude / 両方 buttons by the chat input, the implementer select on the
// edit screen, and the reply decorations (who answered, each answer of "両方", 話し合わせる).
// Talks to the page only through window.AIChoice and the existing api()/refresh() globals.
(()=>{
 const KEY='horror-ai-choice',LABEL={chatgpt:'ChatGPT',claude:'Claude',both:'両方',debate:'話し合い'};
 const $=id=>document.getElementById(id);
 let choice=(()=>{try{return localStorage.getItem(KEY)||'chatgpt'}catch(_){return 'chatgpt'}})(),claudeReady=false,debating=false;
 const picks={};
 function save(){try{localStorage.setItem(KEY,choice)}catch(_){}}
 function paint(){for(const [k,b] of Object.entries(picks)){b.classList.toggle('on',value()===k);b.disabled=k!=='chatgpt'&&!claudeReady;b.title=b.disabled?'ClaudeはVPSで未ログインです':''}const sel=$('game-ai');if(sel){sel.querySelector('option[value="claude"]').disabled=!claudeReady;if(!claudeReady)sel.value='chatgpt'}}
 function value(){return claudeReady?choice:'chatgpt'}
 function mount(){
  const bar=document.querySelector('#compose .chat-actions');if(!bar||$('ai-pick'))return;
  const wrap=document.createElement('span');wrap.id='ai-pick';wrap.setAttribute('role','group');wrap.setAttribute('aria-label','回答するAI');
  for(const [k,text] of [['chatgpt','GPT'],['claude','Claude'],['both','両方']]){const b=document.createElement('button');b.type='button';b.className='ai-pick';b.textContent=text;b.setAttribute('aria-label',LABEL[k]);b.onclick=()=>{choice=k;save();paint()};picks[k]=b;wrap.append(b)}
  bar.append(wrap);
  const input=$('game-input');if(input&&!$('game-ai')){const sel=document.createElement('select');sel.id='game-ai';sel.setAttribute('aria-label','実装するAI');for(const [k,t] of [['chatgpt','実装するAI：ChatGPT'],['claude','実装するAI：Claude']]){const o=document.createElement('option');o.value=k;o.textContent=t;sel.append(o)}try{sel.value=localStorage.getItem(KEY+'-impl')||'chatgpt'}catch(_){}sel.onchange=()=>{try{localStorage.setItem(KEY+'-impl',sel.value)}catch(_){}};input.insertBefore(sel,$('game-plan'))}
  paint();
 }
 function sync(data){const next=!!data?.providers?.claude;if(next!==claudeReady){claudeReady=next;paint()}}
 function implementer(){const v=$('game-ai')?.value;return claudeReady&&v==='claude'?'claude':'chatgpt'}
 function block(title,text){const d=document.createElement('details');d.className='ai-answer';d.dataset.ai=title.startsWith('Claude')?'claude':'chatgpt';const s=document.createElement('summary');s.textContent=title;const p=document.createElement('div');if(window.ChatFormat&&!/回答中…$/.test(text))window.ChatFormat.fill(p,text);else p.textContent=text;d.append(s,p);return d}
 // el: the reply element already holding t.reply as text.
 function decorate(el,t,stream,last){
  const ai=t.ai||'chatgpt';if(t.status==='queued')return;
  const tag=document.createElement('small');tag.className='ai-tag';
  tag.textContent=ai==='both'||ai==='debate'?(LABEL[ai]+(t.summarizer?'（まとめ：'+LABEL[t.summarizer]+'）':'')):LABEL[ai];
  el.prepend(tag);el.dataset.ai=ai;
  if((ai==='both'||ai==='debate')&&t.answers){
   const head=ai==='debate'?'の改めた案':'の回答';
   for(const k of ['chatgpt','claude']){const a=t.answers[k];if(!a)continue;el.append(block(LABEL[k]+head+(a.status==='running'?'（回答中…）':a.status==='failed'?'（失敗）':''),a.reply||'回答中…'))}
  }
  if(t.status==='done'&&t.reply&&window.ChatFormat){const c=window.ChatFormat.copyButton(()=>t.reply);c.classList.add('ai-copy');c.textContent='回答をコピー';const reset=c.onclick;c.onclick=e=>{reset(e);setTimeout(()=>{c.textContent='回答をコピー'},1600)};el.append(c)}
  if(ai==='both'&&last&&t.status==='done'&&t.answers?.chatgpt?.status==='done'&&t.answers?.claude?.status==='done'){
   const b=document.createElement('button');b.type='button';b.className='ai-debate';b.textContent='話し合わせる';
   b.onclick=async()=>{if(debating)return;debating=true;b.disabled=true;try{await api('/api/debate',{stream,base:t.id,id:crypto.randomUUID()});await refresh()}catch(e){b.disabled=false;const n=$('notice');if(n)n.textContent=e.message}finally{debating=false}};
   el.append(b);
  }
 }
 window.AIChoice={value,implementer,sync,decorate};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
