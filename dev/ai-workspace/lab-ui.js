'use strict';
(()=>{
 const $=id=>document.getElementById(id),box=$('lab-dialog'),screen=$('lab-screen');
 let item=null,timer=0,busy=false,serial=0;
 function reset(){
  $('lab-token').value='';$('lab-confirm').checked=false;$('lab-publish').open=false;
 }
 async function act(op,extra={}){
  if(busy)return;
  busy=true;
  const run=++serial;
  clearTimeout(timer);$('lab-error').textContent='';
  try{
   for(const key of ['lab-make','lab-submit','lab-reset'])$(key).disabled=true;
   if(op!=='show'){
    await api('/api/lab',{op,digest:item?.digest??null,...extra});
    if(op==='build')$('lab-request').value='';
   }
   const r=await api('/api/lab',{op:'show'});
   if(!box.open||run!==serial)return;
   item=r.item;reset();
   $('lab-error').textContent=r.error;
   $('lab-status').textContent=r.running?'試作中…':item?.registered?'登録済み。更新確認から適用できます':item?.commit?'試験ブランチに登録済み。総合CI合格後に更新できます':item?'試作用データで表示中。保存・通信は無効です':'見た目や操作の変更を、実際の会話や設定と分けて試します。';
   $('lab-entry').hidden=r.running||!!item?.commit;
   $('lab-make').textContent=item?'修正する':'試作する';
   $('lab-reset').hidden=$('lab-diff').hidden=r.running||!item;
   $('lab-code').textContent=item?.edits.map(x=>x.file+'\n− '+x.old+'\n＋ '+x.new).join('\n\n')||'';
   $('lab-publish').hidden=r.running||!item?.canPublish||!!item?.registered;
   $('lab-action').textContent=item?.commit?'総合CIを確認して更新版に登録':'試験ブランチに登録';
   screen.hidden=!r.url;
   if(r.url)screen.src=r.url;else screen.removeAttribute('src');
   if(r.running)timer=setTimeout(()=>act('show'),3500);
  }catch(e){$('lab-error').textContent=e.message}
  finally{
   busy=false;reset();
   for(const key of ['lab-make','lab-submit','lab-reset'])$(key).disabled=false;
  }
 }
 $('lab-open').onclick=()=>{$('studio-tools').close();box.showModal();act('show')};
 $('lab-close').onclick=()=>box.close();
 box.onclose=()=>{serial++;clearTimeout(timer);reset();screen.removeAttribute('src')};
 $('lab-make').onclick=()=>act('build',{request:$('lab-request').value,ai:window.AIChoice.value()});
 $('lab-reset').onclick=()=>{if(confirm('この試作を終了しますか？ 稼働中の制作AIは変わりません。'))act('reset')};
 $('lab-submit').onclick=()=>{
  if(!$('lab-confirm').checked||!$('lab-token').value)return $('lab-error').textContent='変更内容の承認とGitHub認証が必要です';
  const token=$('lab-token').value;reset();
  act(item?.commit?'promote':'candidate',{approved:true,token});
 };
})();
