'use strict';
// The owner chooses the source inside the main chat. Nothing is sent just by opening it.
window.AppChat=(()=>{
 const $=id=>document.getElementById(id),menu=$('app-import-open');
 const node=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 };
 function action(id,title,run,primary=false){
  const b=node('button',title,primary?'app-primary':'');
  b.id=id;b.type='button';b.onclick=run;return b;
 }
 const card=node('section','','app-chat');
 card.id='app-start';card.setAttribute('aria-label','アプリの制作');
 let current=null,step='',signature='',session=0;
 function select(next){
  step=next;signature='';draw();
  if(card.isConnected)card.scrollIntoView({block:'nearest'});
 }
 function create(){
  current.writing();select('write');$('message').focus();
 }
 function importView(){
  const target=current,token=session;
  const caption=node('label','引き継ぐファイル'),picker=node('span','','app-choose');
  const filename=node('span','未選択'),file=node('input'),error=node('p','','app-form-status');
  file.id='app-source';file.type='file';file.accept='.html,.htm,text/html';
  picker.append(node('strong','ファイルを選ぶ'),filename,file);caption.append(picker);
  const cancel=action('app-return','戻る',()=>select(''));
  const confirm=action('app-import-confirm','引き継ぐ',load,true);
  const active=()=>session===token&&current?.canImport&&file.isConnected;
  confirm.disabled=true;error.setAttribute('role','alert');
  file.onchange=()=>{
   const f=file.files[0];error.textContent='';filename.textContent=f?.name||'未選択';
   if(f&&(!/\.html?$/i.test(f.name)||f.size>4000000))error.textContent='100万文字以内の単体HTMLを選んでください。';
   confirm.disabled=!f||!!error.textContent;
  };
  card.append(node('h2','「'+target.name+'」に引き継ぐ'),
   node('p','単体で動くHTMLを本人用の制作AIにコピーします。元ファイルは変更しません。'),
   caption,node('small','UTF-8・100万文字まで。相談や実装時に選んだAIがコードを参照します。秘密情報を含むものは選ばないでください。'),
   node('small','プレビューで作った図面などは保存されません。'),error,confirm,cancel);
  async function load(){
   const f=file.files[0];
   if(!active()||!f||confirm.disabled)return;
   file.disabled=confirm.disabled=cancel.disabled=true;
   confirm.textContent='読み込み中…';error.textContent='';
   try{
    let html;
    try{html=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())}
    catch{throw Error('UTF-8のHTMLを選んでください。')}
    if(!active())return;
    if(html.length>1000000)throw Error('100万文字以内のHTMLを選んでください。');
    const result=await target.change({op:'app-import',project:target.id,tab:target.key,html});
    if(!result&&active())error.textContent=$('notice').textContent||'引き継げませんでした。';
   }catch(e){if(active())error.textContent=e.message}finally{
    confirm.textContent='引き継ぐ';file.disabled=confirm.disabled=cancel.disabled=false;
   }
  }
 }
 function draw(){
  const c=current;
  const page=c&&(c.canImport?(step||(c.empty?'start':'')):c.imported&&(c.empty||step==='done')?'done':'');
  const sig=JSON.stringify([c?.key,c?.name,page]);
  if(signature!==sig){
   session++;signature=sig;card.replaceChildren();
   if(page==='start'){
    card.append(node('h2','「'+c.name+'」をどう始めますか？'),
     node('p','今あるアプリを引き継ぐか、作りたいものをこのままチャットで伝えてください。'),
     action('app-inherit','アプリを引き継ぐ',()=>select('import')),
     action('app-create','新しく作る',create,true));
    if(c.github)card.append(action('app-github','非公開GitHubから引き継ぐ',()=>window.PrivateGitHub.open()));
   }else if(page==='write'){
    card.append(node('h2','どんなアプリを作りますか？'),
     node('p','使う場面や、最初に作りたい機能を教えてください。'),
     action('app-return','選び直す',()=>select('')));
   }else if(page==='import')importView();
   else if(page==='done'){
    card.append(node('h2','「'+c.name+'」を引き継ぎました'),
     node('p','プレビューで確認して、変更したいことをここに書いてください。'),
     action('app-view','プレビューを見る',()=>c.preview(),true));
   }
  }
  if(!page)card.remove();
  else if(!card.isConnected)$('chat').append(card);
 }
 function sync({data,project,stream,mode,change,preview,writing}){
  const main=mode==='chat'&&project.localApp&&project.tabs.some(t=>t.id===stream&&t.main&&!t.archivedAt);
  const previous=current;
  current=null;
  if(main){
   const draft=data.gameDraft;
   const used=project.tabs.some(t=>draft?.jobs?.[t.id]||draft?.history?.[t.id]?.length||draft?.draftPages?.[t.id]);
   current={key:stream,id:project.id,name:project.name,empty:!data.streams[stream].turns.length,
    canImport:!!data.workbench&&!data.github?.links?.[project.id]&&!project.sourceDigest&&!used,imported:!!project.sourceDigest&&!used&&!data.github?.links?.[project.id]||!!(data.github?.links?.[project.id]&&draft?.draftPages?.[stream]),github:!!data.github,change,preview,writing};
  }
  if(!current||current.key!==previous?.key)step='';
  else if(!previous.imported&&current.imported&&step==='import')step='done';
  else if(step!=='import'&&previous.empty&&!current.empty)step='';
  menu.hidden=!current?.canImport;
  draw();
 }
 // Only explicit short requests open the same local chooser. Questions and change requests stay in chat.
 function command(message){
  if(current?.github&&/^(?:非公開)?github(?:から引き継[ぐい]で?|に保存(?:して)?|と接続(?:して)?|を開いて|から読み込んで)[。！ ]*$/i.test(message.replace(/\s+/g,''))){
   window.PrivateGitHub.open();return true
  }
  if(!current?.canImport)return false;
  const text=message.replace(/\s+/g,'').replace(/[。！!]+$/,'');
  const name=current.name.replace(/\s+/g,'');
  const verb=text.startsWith(name+'を')?text.slice(name.length+1):text;
  if(!/^(?:(?:既存の?|今ある|前の|作りかけの)?アプリを)?(?:引き継ぎ|引き継ぎたい|引き継ぐ|引き継いで|呼び出して|呼び出したい|読み込んで|読み込みたい)$/.test(verb))return false;
  select('import');return true;
 }
 menu.onclick=()=>{if(current?.canImport)select('import')};
 return {sync,command};
})();
