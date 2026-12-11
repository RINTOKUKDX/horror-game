'use strict';
window.GameDraft=(()=>{
 const $=id=>document.getElementById(id);let api,refresh,stream,j,blocked,working=false,error='',scope='';
 function text(id,v){if($(id).textContent!==v)$(id).textContent=v}
 function show(data,k,stop){stream=k;blocked=stop;const list=data.gameDraft?.files?.[k]||[];j=data.gameDraft?.job;const visible=list.length>0;$('game-draft').hidden=!visible;if(!visible)return;
 const key=JSON.stringify(list);if(key!==scope){scope=key;$('game-file').replaceChildren(...list.map(f=>{const o=document.createElement('option');o.value=f;o.textContent=f;return o}))}
 const mine=j?.stream===k?j:null,status=mine?.status||'none',active=j&&['planned','running','review'].includes(j.status);$('game-input').hidden=!!active||status==='accepted';$('game-example').hidden=true;$('game-details').hidden=!mine;
 text('game-status',error||({none:'対象を選び、変更指示を入力',planned:'対象と基準版を確認',running:'変更案を作成中',review:'差分と検査結果を確認',accepted:mine?.verification?.status==='passed'?'保存・追加検査完了（未公開）':mine?.verification?.status==='failed'?'追加検査不合格（未公開）':'非公開保存完了（未公開）',failed:'変更案作成失敗',cancelled:'取消済み',interrupted:'中断'})[status]||status);
 text('game-detail',mine?[mine.file,'基準版：'+mine.revision,'依頼：'+mine.request,mine.error||'',...(mine.diff||[]).map(e=>'変更前：\n'+e.old+'\n変更後：\n'+e.new),...(mine.tests||[]),...(mine.publishTrial?['GitHub試験：'+mine.publishTrial.status,mine.publishTrial.error||'',...(mine.publishTrial.checks||[])]:[]),...(mine.handoff?['反映準備：完了（元コード・変更コード保存済み、未公開）']:[]),...(mine.verification?['追加検査：'+(mine.verification.status==='passed'?'合格':'不合格'),...mine.verification.checks]:[])].filter(Boolean).join('\n'):'');
 $('game-plan').disabled=blocked||working||!!active;
 for(const [id,on] of [['game-run',status==='planned'],['game-accept',status==='review'],['game-handoff',status==='accepted'&&mine.verification?.status==='passed'&&!mine.handoff],['game-check',status==='accepted'&&mine.file==='assets/haptic/haptic.js'&&!mine.verification],['game-cancel',['planned','review'].includes(status)]]){$(id).hidden=!on;$(id).disabled=blocked||working}
 }
 async function act(op,extra){if(blocked||working)return;working=true;error='';try{await api('/api/game-draft',{op,stream,...extra});await refresh()}catch(e){error=e.message;text('game-status',error)}finally{working=false}}
 function connect(a,r){api=a;refresh=r;$('game-example').onclick=()=>{$('game-request').value='振動部品の click の長さを14msから16msへ変更し、部品のバージョンも更新してください。';};$('game-plan').onclick=()=>{const message=$('game-request').value.trim();if(!message){error='変更指示を入力してください';text('game-status',error);return}act('plan',{file:$('game-file').value,message})};$('game-run').onclick=()=>act('run',{id:j?.id});$('game-accept').onclick=()=>act('accept',{id:j?.id,hash:j?.resultHash});$('game-handoff').onclick=()=>act('handoff',{id:j?.id,hash:j?.resultHash});$('game-check').onclick=()=>act('check',{id:j?.id});$('game-cancel').onclick=()=>act('cancel',{id:j?.id})}
 return {show,connect,reportError:()=>error};
})();
