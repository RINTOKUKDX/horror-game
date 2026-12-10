'use strict';
const $=id=>document.getElementById(id),labels={evidence:'調査資料',novel:'ノベル・探索',battle:'戦闘'};
let stream='evidence',data=null,busy=false,pending=null,signature='',polling=false;
const draftKey=k=>'horror-ai-draft-v1:'+k;
function get(k){try{return localStorage.getItem(k)||''}catch(_){return ''}}
function put(k,v){try{localStorage.setItem(k,v);return true}catch(_){return false}}
function note(t){$('notice').textContent=t}
async function api(path,body){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Horror-Request':'1'},body:JSON.stringify(body)})});const x=await r.json();if(!r.ok){const e=Error(x.error||'通信に失敗しました');e.status=r.status;throw e}return x}
function render(){if(!data)return;const active=data.streams[stream],running=Object.values(data.streams).some(v=>v.turns.some(t=>t.status==='running'));
 $('streams').replaceChildren(...Object.keys(labels).map(k=>{const b=document.createElement('button');b.textContent=labels[k]+(data.streams[k].turns.some(t=>t.status==='running')?' · 回答中':data.streams[k].unread?' · 返信あり':'');b.className=k===stream?'active':'';b.onclick=()=>{if(busy||pending)return;put(draftKey(stream),$('message').value);stream=k;put('horror-ai-stream',k);$('message').value=get(draftKey(k));signature='';render();mark()};return b}));
 $('status').textContent=(running?'回答中（検証版は1件ずつ）':'待機中')+'　残り送信 '+data.remaining+'回（今回の起動中）';
 $('submit').disabled=busy||running||!data.remaining||data.broken;
 const sig=JSON.stringify([stream,active.turns]);if(sig!==signature){const box=$('chat'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<80;box.replaceChildren();for(const t of active.turns){for(const [cls,msg] of [['user',t.user],['reply '+(t.status==='running'?'pending':t.status==='done'?'':'error'),t.status==='running'?'回答中…':t.status==='interrupted'?'サーバー停止により中断。自動再送はしていません。':t.reply]]){const el=document.createElement('div');el.className='message '+cls;el.textContent=msg;box.append(el)}}if(!active.turns.length){const el=document.createElement('div');el.className='message pending';el.textContent='この制作の相談を始めてください。既存ChatGPTの会話や資料はまだ引き継いでいません。';box.append(el)}if(bottom||!signature)box.scrollTop=box.scrollHeight;signature=sig}
 if(pending&&data.streams[pending.stream].turns.some(t=>t.id===pending.id)){put(draftKey(pending.stream),'');if(stream===pending.stream&&$('message').value===pending.message)$('message').value='';put('horror-ai-pending','');pending=null;note('送信を確認しました。')}
}
async function mark(){if(data?.streams[stream].unread&&!document.hidden){try{await api('/api/read',{stream})}catch(_){}}}
async function refresh(){if(polling)return;polling=true;try{data=await api('/api/state');$('pair').hidden=true;$('workspace').hidden=false;render();await mark()}catch(e){if(e.status===401){$('pair').hidden=false;$('workspace').hidden=true}else note('再接続待ち：'+e.message)}finally{polling=false}}
$('connect').onclick=async()=>{const b=$('connect');if(b.disabled)return;b.disabled=true;try{await api('/api/pair',{code:$('code').value});$('code').value='';note('');await refresh()}catch(e){note(e.message)}finally{b.disabled=false}};
$('full').onclick=()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>note('このブラウザでは全画面にできません'))};
document.addEventListener('click',e=>{if(!e.isTrusted||document.fullscreenElement||e.target.closest('input,textarea,button,nav'))return;document.documentElement.requestFullscreen?.().catch(()=>{})});
stream=Object.hasOwn(labels,get('horror-ai-stream'))?get('horror-ai-stream'):'evidence';$('message').value=get(draftKey(stream));try{pending=JSON.parse(get('horror-ai-pending')||'null')}catch(_){}
$('message').oninput=()=>put(draftKey(stream),$('message').value);
$('compose').onsubmit=async e=>{e.preventDefault();if(busy||!data||$('submit').disabled)return;const message=$('message').value.trim();if(!message)return;if(pending&&(pending.stream!==stream||pending.message!==message)){note('前回の送信確認ができていません。同じ文で再送信してください。');return}const p=pending||{id:crypto.randomUUID(),stream,message};if(!put('horror-ai-pending',JSON.stringify(p))){note('端末に送信情報を保存できません。送信を中止しました。');return}pending=p;busy=true;render();try{await api('/api/send',p);await refresh()}catch(e){if(e.status===400||e.status===403||e.status===429){pending=null;put('horror-ai-pending','')}note(e.message+'。通信が不明な場合は同じ文で再試行してください。')}finally{busy=false;render()}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(()=>{if(!$('workspace').hidden&&!document.hidden)refresh()},2500);refresh();
