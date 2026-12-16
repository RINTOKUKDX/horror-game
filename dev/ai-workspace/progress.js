'use strict';
window.Progress=(()=>{
 const $=id=>document.getElementById(id),box=$('progress'),body=$('progress-body');
 let ctx,seq=0,section='',signature='',applying=false;
 const el=(tag,text,style)=>{
  const n=document.createElement(tag);if(text)n.textContent=text;if(style)n.className=style;return n
 };
 const btn=(label,fn,style)=>{
  const b=el('button',label,style);b.type='button';
  b.onclick=async()=>{if(applying||b.disabled)return;b.disabled=true;
   try{await fn()}catch(e){notice(e.message)}finally{b.disabled=false}
  };return b;
 };
 const notice=msg=>$('progress-alert').textContent=msg;
 const active=p=>p.tabs.filter(t=>!t.archivedAt);
 const visible=(k)=>ctx.data?.registry.projects.some(p=>active(p).some(t=>t.id===k));
 function screen(title,name){
  section=name;seq++;notice('');$('progress-title').textContent=title;
  if(!box.open){$('tools-menu').open=false;box.showModal()}
  body.replaceChildren();body.scrollTop=0;return seq;
 }
 function close(){if(!applying){seq++;section='';box.close();body.replaceChildren()}}
 $('progress-close').onclick=close;
 box.oncancel=e=>{e.preventDefault();close()};
 function state(t){
  const k=t.id,d=ctx.data,tab=d.streams[k],j=d.gameDraft?.jobs?.[k],last=tab?.turns?.at(-1),status=j?.status;
  if(!tab?.turns)return ['準備中','overview',''];
  if(['running','queued','waiting'].includes(status)||d.gameDraft?.waiting?.[k]||tab.turns.some(x=>['queued','running'].includes(x.status)))
   return [status==='waiting'?'利用枠待ち':'作業中','chat','active'];
  if(['planned','review'].includes(status))return ['内容を確認','edit','check'];
  if(last?.phase==='failed'||['failed','interrupted'].includes(last?.status)||['interrupted','failed'].includes(status))return ['要対応','chat','error'];
  if(tab.unread)return ['返信を確認','chat','check'];
  if(status==='accepted'||last?.preview||d.gameDraft?.draftPages?.[k])return ['試遊・結果','overview','done'];
  return [tab.turns.length?'相談済み':'未着手','chat',''];
 }
 function go(k,to){
  if(!visible(k))return notice('タブの状態が変わりました');
  close();ctx.navigate(k,to);
 }
 function dashboard(){
  screen('制作状況','board');signature='';
  renderBoard();
 }
 function renderBoard(){
  const projects=ctx.data.registry.projects;
  const groups=projects.map(p=>[p.name,active(p).map(t=>[t.id,t.name,...state(t)])]);
  const key=JSON.stringify(groups);if(signature===key)return;signature=key;
  const pos=body.scrollTop;body.replaceChildren();
  for(const [name,rows] of groups){
   body.append(el('h3',name));
   for(const [id,label,status,to,color] of rows){
    const line=el('div','','progress-row'),b=btn('',()=>go(id,to),'progress-link');
    b.append(el('span',label),el('small',status+'  ›',color));line.append(b);
    if(ctx.data.gameDraft?.files[id]?.length)line.append(btn('履歴',()=>history(id)));
    body.append(line);
   }
  }
  body.scrollTop=pos;
 }
 const date=(t)=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
 const day=t=>new Date(+new Date(t)+32400000).toISOString().slice(0,10);
 const request=(k,op,params={})=>ctx.api('/api/draft-history',{stream:k,op,...params});
 async function history(k,query=''){
  const id=screen(ctx.data.labels[k]+' の復元','history');
  body.append(btn('‹ 制作状況',dashboard),el('p','このタブの未公開の実装・調整を検索します。公開済みの版や端末の素材は変更しません。'));
  const input=el('input');input.type='search';input.value=query;input.placeholder='昨日の変更、ダイス、直前など';input.setAttribute('aria-label','履歴を探す');
  const list=el('div');body.append(input,list);
  notice('履歴を読み込み中…');
  const {entries,head}=await request(k,'list');if(id!==seq)return;notice('');
  if(!entries.length){list.append(el('p','復元できる未公開の履歴はありません。'));return}
  const draw=()=>{
   list.replaceChildren();const q=input.value.trim(),d=q.includes('昨日')?day(Date.now()-86400000):q.includes('今日')?day(Date.now()):'';
   const words=q.replace(/さっきの|ひとつ前|一つ前|直前|最後の|前に|昨日|今日|お気に入り|取り消して|取り消し|復元したい|戻して|戻したい|元に|変更|復元|して|ください|状態|だけ|画面|[をのにはて。？、]/g,' ').split(/\s+/).filter(Boolean);
   const matches=entries.filter((e,i)=> (!d||day(e.at)===d)&&(!q.includes('お気に入り')||e.star)&&(!/さっき|ひとつ前|一つ前|直前|最後の/.test(q)||i===0)&&words.every(w=>[e.label,e.star,...e.paths].join(' ').toLowerCase().includes(w.toLowerCase())));
   if(!matches.length)list.append(el('p','該当なし。短い言葉で探すか、すべて表示してください。'));
   for(const entry of matches){
    const row=el('article'),title=entry.star||entry.label;
    row.append(el('small',date(entry.at)+' JST'+(entry===entries[0]?' ・最新':'')),el('strong',title));
    if(entry.star)row.append(el('p',entry.label));
    if(entry.image){const img=el('img');img.loading='lazy';img.alt='検査時の画面';img.src='/api/check-image?'+new URLSearchParams({stream:k,id:entry.image});img.onerror=()=>img.remove();row.append(img)}
    const show=side=>review(k,{id:entry.id,head,side},title,entry.at,q);
    row.append(btn(entry.restore&&entry===entries[0]?'この復元を取り消す':'変更前を見る',()=>show('before')));
    if(entry!==entries[0])row.append(btn('変更後を見る',()=>show('after')));
    row.append(btn(entry.star?'★ 名前を編集':'☆ 名前を付ける',async()=>{
     const label=prompt('変更後の状態に名前を付けます。空欄で名前だけ解除します。',entry.star);
     if(label===null)return;await request(k,'star',{id:entry.id,label});if(seq===id)await history(k,q);
    }));
    list.append(row);
   }
  };
  input.oninput=draw;
  for(const [name,value] of [['すべて',''],['直前','直前'],['昨日','昨日'],['★','お気に入り']])body.insertBefore(btn(name,()=>{input.value=value;draw()}),list);
  body.insertBefore(el('p','名前は未公開の期間のみ有効です。変更前に戻すと、それ以降の変更も対象になります。'),list);
  draw();
 }
 async function review(k,b,title,at,q){
  const id=screen('復元前の確認','review');
  body.append(btn('‹ 履歴',()=>history(k,q)),el('h3',ctx.data.labels[k]+' ／ '+date(at)+(b.side==='before'?' の変更前':' の変更後')),el('p',title));
  notice('現在の版と比較中…');
  const result=await request(k,'plan',b);if(seq!==id)return;notice('');
  body.append(el('p','このタブだけを戻します。ほかのタブ、公開版、スマホの素材は変わりません。'));
  const impact=el('section');
  impact.append(el('strong','戻す範囲に含まれる変更（'+result.affected.length+'件）'));
  for(const e of result.affected.slice(-5).reverse())impact.append(el('p',date(e.at)+'　'+e.label));
  if(result.affected.length>5)impact.append(el('small','ほか '+(result.affected.length-5)+' 件'));
  const scope=el('details');scope.append(el('summary','一部だけ戻す場合はこちら'));
  body.append(impact,scope);
  const inputs=result.files.map(file=>{
   const label=el('label'),c=el('input');c.type='checkbox';c.value=file.path;c.checked=!b.only||b.only.includes(file.path);
   label.append(c,document.createTextNode(file.path+(file.removed?'（未公開の追加を取り消す）':'')));scope.append(label);return c;
  });
  const choose=btn('選んだ範囲で再確認',()=>review(k,{...b,only:inputs.filter(c=>c.checked).map(c=>c.value)},title,at,q));
  choose.hidden=true;scope.append(choose);
  const sample=el('section');
  if(result.url){
   sample.append(btn('復元後を試遊する',()=>{
    const f=el('iframe');f.sandbox='allow-scripts';f.referrerPolicy='no-referrer';f.title='復元候補の試遊';f.src=result.url;sample.replaceChildren(f);
   }));
  }else sample.append(el('p','この状態に試遊可能な画面がありません。'));
  body.append(sample);
  const count=inputs.filter(c=>c.checked).length;
  if(b.only)scope.open=true;
  body.append(el('p',count+' ファイルが対象です。今の状態は履歴に残り、後で取り消せます。'));
  const apply=btn('このタブをこの状態に戻す',async()=>{
   if(!confirm(ctx.data.labels[k]+' の '+count+' ファイルを戻しますか？\n現在の状態も履歴に残ります。'))return;
   applying=true;notice('保存中…');apply.disabled=true;
   try{
    await request(k,'apply',{...b,token:result.token,confirmed:true});
    // Finish loading the restored tab before the owner can switch to another app.
    await ctx.restored(k);
    applying=false;close();
   }catch(e){notice(e.message+'。保存結果を履歴で確認してください。');apply.remove()}
   finally{applying=false}
  },'restore-action');
  for(const c of inputs)c.onchange=()=>{apply.hidden=true;sample.hidden=true;impact.hidden=true;choose.hidden=false;choose.disabled=!inputs.some(x=>x.checked);notice('一部だけ戻すと依存する部品と合わない場合があります。再確認してください')};
  body.append(apply);
 }
 let pass=null;
 function suggest(message){
  const k=ctx.stream,project=ctx.data.registry.projects.find(p=>p.tabs.some(t=>t.id===k));
  if(project?.id!=='horror'||project.tabs.find(t=>t.id===k)?.summary||!ctx.transferable(k))return false;
  if(!/(変えて|変更して|直して|修正して|作って|追加して|大きくして|小さくして|実装して)[。！!\s]*$/.test(message))return false;
  const rules=[['dice','ダイスシステム',/^(ダイス(?:システム)?|サイコロ)/],['battle','戦闘',/^戦闘(?:画面)?/],['map','マップ',/^マップ/],['','射撃',/^射撃(?:画面)?/]];
  const rule=rules.find(r=>r[2].test(message));if(!rule)return false;
  const [key,name]=rule,t=project.tabs.find(t=>t.id===key)||project.tabs.find(t=>t.name===name);
  if(t?.id===k)return false;
  const id=screen('変更する部品を確認','route');
  body.append(el('p',t?.archivedAt?'「'+t.name+'」は保管中です。管理から戻せます。':t?'「'+t.name+'」のタブに移動しますか？':'「'+name+'」のタブを作りますか？'),
   el('p','移動先に依頼文をコピーします。送信は移動後に確認できます。'));
  let viewMode='standard';
  if(!t)body.append(el('p','新しいタブの表示モード'),window.RegistryUI.modePicker(viewMode,v=>{viewMode=v}));
  const move=dest=>{
   if(seq!==id||ctx.stream!==k||!visible(dest))return;
   if(!ctx.empty(dest))return notice('移動先に下書きや選択中の内容があります。制作状況から開いて確認してください。');
   close();ctx.transfer(dest,message);
  };
  if(!t?.archivedAt)body.append(btn(t?'はい、移動する':'はい、作成する',async()=>{
   if(t)return move(t.id);
   if(!await ctx.changeRegistry({op:'tab-add',project:project.id,name,viewMode}))return notice('作成できませんでした');
   const created=ctx.data.registry.projects.find(p=>p.id===project.id)?.tabs.find(t=>t.name===name);
   if(created)move(created.id);
  }));
  const summary=project.tabs.find(t=>t.summary);
  if(summary)body.append(btn('総括で相談する',()=>move(summary.id)));
  body.append(btn('今のタブで送信する',()=>{
   if(k!==ctx.stream||$('message').value.trim()!==message)return close();
   close();pass={k,message};try{$('compose').requestSubmit()}finally{pass=null}
  }));
  return true;
 }
 function intercept(message){
  if(pass?.k===ctx.stream&&pass.message===message)return false;
  const k=ctx.stream;
  if(ctx.data.gameDraft?.files[k]?.length&&/戻して|取り消して|復元して|戻したい|復元したい/.test(message)&&!/戻さない|不要|[？?]|方法|復元しない/.test(message)){
   history(k,message.replace(ctx.data.labels[k],'')).catch(e=>notice(e.message));return true;
  }
  return suggest(message);
 }
 $('progress-open').onclick=dashboard;
 $('history-open').onclick=()=>history(ctx.stream).catch(e=>notice(e.message));
 function sync(next){
  ctx=next;$('progress-open').hidden=false;$('history-open').hidden=!ctx.data.gameDraft?.files[ctx.stream]?.length;
  if(section==='board'&&box.open)renderBoard();
 }
 return {sync,intercept,dashboard,tabState:state};
})();
