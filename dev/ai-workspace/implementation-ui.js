'use strict';
window.ImplementationTrial=(()=>{
 const $=id=>document.getElementById(id);let api,refresh,current,stream,blocked=false,working=false,visible=false,error='';
 function show(data,k,stop){stream=k;blocked=stop;visible=!!data?.implementation&&k==='horror-main';$('implementation-panel').hidden=!visible;if(!visible)return;
 current=data.implementation.job;const j=current;const status=j?.status||'none';
 const label=error||({none:'試験用ファイルだけを変更します',planned:'対象と基準版を確認して実行してください',running:'AIが変更案を作成中',review:'差分を確認してください',accepted:'隔離された試験ファイルへの反映完了（書き込み・再読込確認済み）',failed:'変更案の作成に失敗',interrupted:'処理中断',cancelled:'取消済み'})[status]||status;if($('implementation-status').textContent!==label)$('implementation-status').textContent=label;
 const detail=j?['対象：'+j.file,'基準版：'+j.revision,'依頼：'+j.request,j.error||'',j.after?'変更前：\n'+j.before+'\n変更後：\n'+j.after:'',...(j.tests||[])].filter(Boolean).join('\n'):'';if($('implementation-detail').textContent!==detail)$('implementation-detail').textContent=detail;
 $('implementation-plan').disabled=blocked||working||['running','planned','review'].includes(status);
 $('implementation-run').hidden=status!=='planned';$('implementation-accept').hidden=status!=='review';$('implementation-cancel').hidden=!['planned','review'].includes(status);
 for(const id of ['implementation-run','implementation-accept','implementation-cancel'])$(id).disabled=blocked||working;
 }
 async function action(op,extra){if(!visible||blocked||working)return;working=true;error='';try{await api('/api/implementation',{op,stream,...extra});await refresh()}catch(e){error=e.message;$('implementation-status').textContent=error}finally{working=false}}
 function connect(a,r){api=a;refresh=r;$('implementation-plan').onclick=()=>{const message=$('implementation-request').value.trim();if(!message){error='上の実装専用欄に指示を入力してください';$('implementation-status').textContent=error;return}action('plan',{file:'trial-message.js',message})};$('implementation-example').onclick=()=>{$('implementation-request').value='表示文を「制作開始」に変更してください。';error='';$('implementation-status').textContent='試験指示を入力しました。変更対象を確認してください。'};$('implementation-run').onclick=()=>action('run',{id:current?.id});$('implementation-accept').onclick=()=>action('accept',{id:current?.id,hash:current?.resultHash});$('implementation-cancel').onclick=()=>action('cancel',{id:current?.id})}
 return {show,connect,reportError:()=>error};
})();
