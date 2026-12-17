'use strict';
// AI choice UI (v0.5.0): ChatGPT / Claude / 両方 buttons by the chat input, the implementer select (v0.6.0: in その他), and the reply decorations (who answered, each answer of "両方", 話し合わせる).
// Talks to the page only through window.AIChoice and the existing api()/refresh() globals.
(()=>{
 const KEY='horror-ai-choice',LABEL={auto:'自動',chatgpt:'ChatGPT',claude:'Claude',both:'両方',debate:'話し合い'};
 const $=id=>document.getElementById(id);
 // v0.6.8: one toggle button (GPT ⇄ Claude). 両方 is no longer offered (old 両方 turns still display).
 // The AI that is implementing in this tab cannot be picked for the chat; it also implements what the chat AI was when 実装 was pressed.
 let astra=false;
 let choice=(()=>{try{const v=localStorage.getItem(KEY);return ['claude','auto'].includes(v)?v:'chatgpt'}catch(_){return 'chatgpt'}})(),claudeReady=false,debating=false,busyAI=null;
 const picks={};const other=k=>k==='claude'?'chatgpt':'claude';
 function save(){try{localStorage.setItem(KEY,choice)}catch(_){}}
 function paint(){const b=picks.toggle;if(!b)return;const v=value();b.textContent=v==='auto'?'自動':v==='claude'?'Claude':astra?'Astra':'Codex';b.dataset.ai=v;b.setAttribute('aria-label','回答するAI：'+(v==='chatgpt'?b.textContent:LABEL[v])+'（押すと切り替え）');const locked=!claudeReady||!!busyAI;b.disabled=locked;b.title=!claudeReady?'ClaudeはVPSで未ログインです':busyAI?LABEL[busyAI]+'は実装中です':''}
 function value(){if(!claudeReady)return 'chatgpt';if(busyAI)return other(busyAI);return choice}
 function mount(){
  const bar=document.querySelector('#compose .chat-actions');if(!bar||$('ai-pick'))return;
  const wrap=document.createElement('span');wrap.id='ai-pick';wrap.setAttribute('role','group');wrap.setAttribute('aria-label','回答するAI');
  const b=document.createElement('button');b.type='button';b.className='ai-pick on';b.onclick=()=>{if(b.disabled)return;choice=value()==='claude'&&document.getElementById('studio-open')?.hidden===false?'auto':value()==='auto'?'chatgpt':other(value());save();paint();b.classList.remove('flash');void b.offsetWidth;b.classList.add('flash')};picks.toggle=b;wrap.append(b);
  bar.append(wrap);
  paint();
 }
 function sync(data,stream){
  const a=$('astra');
  if(astra!==!!data?.astra){astra=!!data?.astra;paint()}
  if(a&&!a.disabled){
   $('astra-setting').hidden=typeof data?.astra!=='boolean';
   a.checked=!!data?.astra;
   a.onchange=async()=>{a.disabled=true;try{await api('/api/astra',{enabled:a.checked});astra=a.checked;paint();await refresh()}catch(e){a.checked=!a.checked;note(e.message)}finally{a.disabled=false}};
  }
  const next=!!data?.providers?.claude;const j=stream?data?.gameDraft?.jobs?.[stream]:null;const busy=j&&['queued','running'].includes(j.status)?(j.ai==='claude'?'claude':'chatgpt'):null;if(next!==claudeReady||busy!==busyAI){claudeReady=next;busyAI=busy;paint()}}
 // The AI chosen for the chat when 実装 is pressed does the implementation.
 function implementer(){return value()}
 function block(title,text){const d=document.createElement('details');d.className='ai-answer';d.dataset.ai=title.startsWith('Claude')?'claude':'chatgpt';const s=document.createElement('summary');s.textContent=title;const p=document.createElement('div');if(window.ChatFormat&&!/回答中…$/.test(text))window.ChatFormat.fill(p,text);else p.textContent=text;d.append(s,p);return d}
 // v0.5.8: "両方" answers side by side; swipe the answer left/right (left = Claude, right = ChatGPT).
 // The chosen side is kept per turn so the 2.5 s refresh does not jump back.
 const side={};
 function carousel(t){
  const order=['claude','chatgpt'],wrap=document.createElement('div');wrap.className='ai-swipe';
  const nav=document.createElement('div');nav.className='ai-swipe-nav';const track=document.createElement('div');track.className='ai-swipe-track';
  const tabs={},panes={};
  for(const k of order){const a=t.answers[k]||{status:'running',reply:''};
   const b=document.createElement('button');b.type='button';b.dataset.ai=k;b.textContent=LABEL[k]+(a.status==='running'?' …':a.status==='failed'?'（失敗）':'');b.onclick=()=>go(k,true);tabs[k]=b;nav.append(b);
   const p=document.createElement('div');p.className='ai-swipe-pane';p.dataset.ai=k;if(a.status==='done'&&window.ChatFormat)window.ChatFormat.fill(p,window.ChatWork.plain(a.reply));else p.textContent=a.status==='running'?'回答中…':a.reply||'回答できませんでした';panes[k]=p;track.append(p)}
  const first=order.filter(k=>t.answers[k]?.status==='done').sort((a,b)=>(t.answers[a].at||0)-(t.answers[b].at||0))[0]||'chatgpt';
  function mark(k){side[t.id]=k;for(const x of order){tabs[x].classList.toggle('on',x===k)}track.style.height=panes[k].scrollHeight+'px'}
  function go(k,smooth){const i=order.indexOf(k);track.scrollTo({left:i*track.clientWidth,behavior:smooth?'smooth':'auto'});mark(k)}
  let tm=0;track.addEventListener('scroll',()=>{clearTimeout(tm);tm=setTimeout(()=>{const i=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));mark(order[Math.min(1,Math.max(0,i))])},80)},{passive:true});
  wrap.append(nav,track);requestAnimationFrame(()=>go(side[t.id]||first,false));
  return wrap;
 }
 // el: the reply element already holding t.reply as text.
 function decorate(el,t,stream,last){
  const ai=t.ai||'chatgpt';if(t.status==='queued')return;
  const tag=document.createElement('small');tag.className='ai-tag';
  tag.textContent=ai==='both'||ai==='debate'?(LABEL[ai]+(t.summarizer?'（まとめ：'+LABEL[t.summarizer]+'）':'')):LABEL[ai];
  const plain=ai==='both'&&!t.summarizer&&t.answers;if(plain)el.replaceChildren();
  el.prepend(tag);el.dataset.ai=ai;
  if(plain){el.append(carousel(t));}
  else if((ai==='both'||ai==='debate')&&t.answers){
   const head=ai==='debate'?'の改めた案':'の回答';
   for(const k of ['chatgpt','claude']){const a=t.answers[k];if(!a)continue;el.append(block(LABEL[k]+head+(a.status==='running'?'（回答中…）':a.status==='failed'?'（失敗）':''),a.reply||'回答中…'))}
  }
  if(last&&ai==='chatgpt'&&t.status==='failed'&&data?.workbench&&/契約確認で停止|通常枠が上限|契約照会|再ログイン|refresh token|401 Unauthorized/i.test(t.reply)){
   const b=document.createElement('button');b.type='button';b.className='check-inline';const auth=/再ログイン|refresh token|401 Unauthorized/i.test(t.reply);b.textContent=auth?'Codexに再ログイン':'Codex接続確認';b.onclick=()=>$(auth?'login-open':'codex-check').click();el.append(b);
  }
  if(t.status==='done'&&t.reply&&window.ChatFormat){const c=window.ChatFormat.copyButton(()=>window.ChatWork.plain(t.reply));c.classList.add('ai-copy');c.textContent='回答をコピー';const reset=c.onclick;c.onclick=e=>{reset(e);setTimeout(()=>{c.textContent='回答をコピー'},1600)};el.append(c)}
  if(false){ // v0.6.8: 話し合わせる is retired with 両方
   const b=document.createElement('button');b.type='button';b.className='ai-debate';b.textContent='話し合わせる';
   const box=document.createElement('div');box.className='ai-debate-box';box.hidden=true;const ta=document.createElement('textarea');ta.maxLength=1000;ta.rows=3;ta.placeholder='話し合い方（空でもOK）例：意見が違いますが、2人で効率がよくバグが出にくい解決策を探してください';try{ta.value=localStorage.getItem(KEY+'-how')||''}catch(_){}ta.oninput=()=>{try{localStorage.setItem(KEY+'-how',ta.value)}catch(_){}};const go=document.createElement('button');go.type='button';go.className='ai-debate';go.textContent='この内容で話し合わせる';box.append(ta,go);
   b.onclick=()=>{box.hidden=!box.hidden;if(!box.hidden)ta.focus()};
   go.onclick=async()=>{if(debating)return;debating=true;go.disabled=true;try{await api('/api/debate',{stream,base:t.id,id:crypto.randomUUID(),how:ta.value.trim()});await refresh()}catch(e){go.disabled=false;const n=$('notice');if(n)n.textContent=e.message}finally{debating=false}};
   el.append(b,box);
  }
 }
 async function standard(){
  if(busyAI==='chatgpt')throw Error('Codexは実装中です。完了後に切り替えてください');
  await api('/api/astra',{enabled:false});
  astra=false;choice='chatgpt';save();paint();await refresh();
 }
 window.AIChoice={value,implementer,sync,decorate,standard};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
