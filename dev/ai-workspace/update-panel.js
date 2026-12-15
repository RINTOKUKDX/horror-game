'use strict';
window.WorkspaceUpdate=(()=>{
 const b=document.getElementById('update'),msg=document.getElementById('update-status');
 let current=null,inFlight=false,waiting=null,timer=0;
 const key='horror-ai-updating-v1';
 function stored(){try{return JSON.parse(localStorage.getItem(key)||'null')}catch(_){return null}}
 function save(v){try{localStorage.setItem(key,JSON.stringify(v));return true}catch(_){return false}}
 // A broken local marker must not lock the phone. The server's applying state still wins.
 const prior=stored();
 if(typeof prior?.target==='string'&&/^[a-f0-9]{40}$/i.test(prior.target)&&Number.isSafeInteger(prior.at)&&prior.at>0&&prior.at<=Date.now()+60000)waiting=prior;
 function show(info,blocked){
  current=info;
  if(!info){b.hidden=true;return}b.hidden=false;
  if(waiting&&info.phase!=='applying'&&(info.current===waiting.target||info.phase==='error'||(!inFlight&&Date.now()-waiting.at>15000))){
   const success=info.current===waiting.target;waiting=null;save(null);clearInterval(timer);timer=0;
   if(success){location.replace('/?t='+Date.now());return}
   if(info.phase!=='error')msg.textContent='更新が完了していません。更新確認から再試行できます。';
  }
  b.textContent=info.phase==='available'?'更新あり ↑':info.phase==='applying'||waiting?'更新中…':'更新確認';
  b.classList.toggle('available',info.phase==='available');
  b.disabled=inFlight||!!waiting||info.phase==='applying'||(blocked&&info.phase==='available');
  msg.textContent=info.phase==='error'?info.message:info.phase==='applying'||waiting?'更新中…':blocked&&info.phase==='available'?'送信・AI作業・保存の完了後に更新できます':'';
 }
 function connect(api,before){
  b.onclick=async()=>{
   if(!current||inFlight||waiting)return;inFlight=true;b.disabled=true;
   try{
    if(current.phase!=='available'){await api('/api/update/check',{});msg.textContent='更新を確認しています';return}
    if(!window.confirm('制作AIを更新しますか？ '+String(current.current||'不明').slice(0,7)+' → '+current.target.slice(0,7)))return;
    if(!before()||!save({target:current.target,at:Date.now()}))throw Error('下書きを保存できないため更新を中止しました');
    waiting={target:current.target,at:Date.now()};
    try{await api('/api/update/apply',{target:waiting.target})}catch(e){if(e.status>=400&&e.status<500){waiting=null;save(null);throw e}}
    if(waiting)msg.textContent='更新中…';
   }catch(e){msg.textContent=e.message}
   finally{inFlight=false;b.disabled=!!waiting}
  };
 }
 function recover(){
  if(waiting&&current?.phase!=='applying'&&Date.now()-waiting.at>180000){waiting=null;save(null);msg.textContent='更新結果を確認できません。再読み込みして状態をご確認ください';b.disabled=false}
 }
 setInterval(recover,5000);
 return {show,connect,isUpdating:()=>!!waiting||current?.phase==='applying'};
})();
