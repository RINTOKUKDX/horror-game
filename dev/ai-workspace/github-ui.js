'use strict';
// GitHub credentials are submitted only from this modal. No chat, URL or browser storage.
window.PrivateGitHub=(()=>{
 const $=id=>document.getElementById(id);
 const make=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n};
 const box=make('dialog','','gh-dialog'),header=make('div','','gh-top'),title=make('h2','非公開GitHub');
 const panel=make('section'),message=make('p','','gh-message'),close=make('button','×');
 close.setAttribute('aria-label','閉じる');close.type='button';close.onclick=()=>box.close();
 header.append(title,close);box.append(header,panel,message);document.body.append(box);
 box.setAttribute('aria-label','非公開GitHub');message.setAttribute('role','status');
 let ctx=null,target=null,account=null,working=false,epoch=0,activeKey='',seenAt=0,autoCheck=null;
 const current=()=>target&&ctx&&target.key===ctx.key&&box.open;
 function button(label,fn,primary=false){
  const b=make('button',label,primary?'gh-primary':'');
  b.type='button';b.onclick=fn;return b;
 }
 function notice(t,error=false){message.textContent=t;message.classList.toggle('gh-error',error);if(t&&t!=='確認中…')message.scrollIntoView({block:'nearest'})}
 function passwordClear(){const n=panel.querySelector('input');if(n)n.value=''}
 box.addEventListener('close',()=>{epoch++;passwordClear();panel.replaceChildren();notice('');target=null;account=null;working=false});
 function body(...nodes){passwordClear();panel.replaceChildren(...nodes);box.scrollTop=0}
 const label=s=>make('p',s,'gh-info'),secondary=s=>make('p',s,'gh-help');
 const status={newer:'GitHubに新しい版があります。プレビュー内の作業を保存してから「非公開GitHub」で最新版を取り込んでください。',in:'GitHubから最新版を取り込みました。',saved:'GitHubに保存し、読み戻して確認しました。',same:'GitHubと同じ内容です。',out:'制作AIに未送信の変更があります。',blank:'まだアプリ本体がありません。',linked:'接続しました。プレビューを確認できます。',empty:'接続しました。GitHubへの書き込みはまだ行っていません。',unlinked:'連携を解除しました。両方のデータを残しています。',backed:'制作AIの変更を履歴に残し、GitHubの版を開きました。',conflict:'両方に変更があります。どちらも上書きしていません。'};
 async function request(op,fields={},after=()=>{}){
  if(!current()||working)return;
  const tag=epoch,c=target;
  working=true;notice('確認中…');panel.inert=true;
  try{
   if(autoCheck)await autoCheck;
   if(!current()||tag!==epoch)return;
   const result=await c.api('/api/private-github',{op,stream:c.stream,...fields});
   if(!['list','plan'].includes(op)||op==='plan'&&!result.ticket){
    if((op==='confirm'||op==='check')&&ctx?.key===c.key){activeKey=c.key;seenAt=Date.now()}
    await c.refresh();
   }
   if(tag!==epoch||!current())return;
   notice('');after(result);
  }catch(e){if(current()&&tag===epoch)notice(e.message||'通信状態を確認してください。',true)}
  finally{if(tag===epoch){working=false;panel.inert=false}}
 }
 function login(){
  const input=make('input');input.type='password';input.autocomplete='off';input.spellcheck=false;
  input.placeholder='GitHubのトークン';input.setAttribute('aria-label','GitHubのトークン');
  input.autocorrect='off';input.autocapitalize='off';input.maxLength=280;
  body(make('h3','本人用の保存先に接続'),
   label('GitHubで対象の非公開リポジトリだけを選び、細かく権限を指定したトークンを使います。'),
   secondary('Contents は読み込みに Read、保存にも使う場合は Read and write。チャットに貼り付けないでください。'),
   input,button('接続する',()=>{
    const key=input.value.trim();input.value='';
    if(!key)return notice('トークンを入力してください。',true);
    request('login',{key},show);
   },true),secondary('本人用サーバーのメモリで最長8時間使用します。再起動や接続終了で消えます。'),
   link('GitHubの権限設定を開く','https://github.com/settings/personal-access-tokens'),newRepo());
  const l=linked();
  if(!target.atHome&&l&&target.main)panel.append(label(l.name+' と連携中です。接続できない場合は、手元の版だけで作業を続けられます。'),unlink(l,true));
 }
 function unlink(l,offline=false){
  return button(offline?'連携を解除して手元で続ける':'このアプリの連携を解除',()=>{
   if(confirm('「'+target.project.name+'」と「'+l.name+'」の連携を解除しますか？ 全タブで自動確認を止めます。両方のデータと手元の履歴は残ります。'))
    request('unlink',{name:l.name,confirmed:true},finish);
  });
 }
 function link(text,url){const a=make('a',text);a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a}
 function newRepo(){
  const p=make('div','','gh-repo');
  p.append(link('GitHubで保存先を作る','https://github.com/new'),
   secondary('非公開（Private）を選択してください。最初はREADMEだけでも始められます。'));
  return p;
 }
 function linked(){return ctx?.data.github?.links?.[target?.project.id]}
 function show(info=account){
  account=info;
  if(!account?.connected)return login();
  const p=target.project,l=linked(),items=[];
  if(target.atHome){
   items.push(make('h3','接続済み'),label('アプリを開き「その他 → 非公開GitHub」から保存先を設定できます。'));
  }else if(p.id==='bakusoku'){
   items.push(make('h3','爆速YouTuber'),label(info.video?'非公開のソースを読み取る接続が有効です。元のタブからもう一度送信してください。':'対象のリポジトリとContentsの読み取り権限を確認してください。'));
  }else if(l){
   const rev=l.versions[target.stream];
   items.push(make('h3',p.name),label(l.name+' / main / '+l.file),secondary('このタブで確認した版　'+(rev?.slice(0,7)||'未確認')),
    button('最新版を確認・取り込み',()=>request('check',{},finish)),
    button('保存内容を確認',()=>request('plan',{},plan),true),
    secondary('共有するのはアプリ本体のHTMLだけです。会話や図面は含みません。取り込むとプレビューが開き直ります。'));
   if(target.main)items.push(unlink(l));
  }else if(!target.main)items.push(label('このアプリの本体タブから保存先を選んでください。'));
  else{
   items.push(make('h3',p.name+' の保存先'),secondary('所有者の非公開リポジトリから選択。main の単体HTMLを確認し、接続する前に内容を表示します。'));
   for(const name of info.names)items.push(button(name+'　›',()=>request('plan',{name},plan)));
   if(!info.names.length)items.push(label('利用できる保存先がありません。リポジトリの選択と権限を確認してください。'));
   items.push(newRepo());
  }
  items.push(button('GitHubの接続を終了',()=>request('logout',{},show)));
  body(...items);
 }
 function finish(r){
  show();notice((status[r.kind]||'確認しました。')+(r.rev?'　'+r.rev.slice(0,7):''),r.kind==='conflict');
  if(r.kind==='conflict')panel.prepend(button('両方の版を確認',()=>request('plan',{},plan)));
 }
 function plan(r){
  if(!r.ticket)return finish(r);
  const push=r.action==='push',backup=r.action==='backup';
  const prompt=push?'このHTMLだけを非公開GitHubに保存し、Codexからも読めるようにします。':
   backup?'両方が変更されています。手元の内容を履歴に残し、GitHubの版を開きます。GitHubは変更しません。':
   r.kind==='in'?'このアプリにGitHubのHTMLを取り込みます。':'このアプリと保存先を連携します。まだGitHubには書き込みません。';
  const n=v=>v.toLocaleString('ja-JP');
  body(make('h3',target.project.name),label(r.name+' / main / '+r.file),
   secondary('GitHub　'+(r.rev?r.rev.slice(0,7):'最初の保存前')+'　'+n(r.remoteChars)+'文字'),
   secondary('制作AI　'+n(r.localChars)+'文字'),
   ...(r.span?[secondary('変更範囲　'+n(r.span.line)+'行目（先頭から'+n(r.span.offset)+'文字目）から '+n(r.span.oldChars)+'文字 → '+n(r.span.newChars)+'文字')]:[]),
   label(prompt),
   ...(push?[secondary('パスワードや秘密情報をHTMLに含めないでください。作業中の別タブは自動で合流しません。')]:[]),
   button(push?'非公開GitHubに保存':backup?'履歴に残してGitHub版を開く':'この保存先に接続する',
    ()=>request('confirm',{confirmed:true,ticket:r.ticket,action:r.action},finish),true),
   button('キャンセル',()=>{notice('');show()}));
 }
 function open(){
  if(!ctx||!ctx.available||box.open)return;
  $('tools-menu').open=false;target=ctx;panel.inert=false;body();notice('');
  box.showModal();request('list',{},show);
 }
 $('gh-open').onclick=open;$('gh-chat').onclick=open;
 async function check(c,peek=false){
  try{
   const result=await c.api('/api/private-github',{op:peek?'peek':'check',stream:c.stream});
   if(result.kind==='in')await c.refresh();
   if(ctx?.key===c.key&&['in','conflict','newer'].includes(result.kind))c.notify(status[result.kind]);
  }catch(e){if(ctx?.key===c.key)c.notify(e.message)}
 }
 function sync(c){
  const {data,project:p,stream:k,atHome,mode}=c;
  const tab=p.tabs.find(t=>t.id===k),local=p.localApp&&!tab?.summary;
  const available=!!data.github&&!!data.workbench&&(atHome||local||p.id==='bakusoku');
  const key=atHome?'home':p.id+'/'+k;
  ctx={...c,main:tab?.main,available,key};
  if(target&&target.key!==key)box.close();
  $('gh-open').hidden=!available;$('gh-chat').hidden=!available||mode!=='chat';
  const linked=available&&!atHome&&local&&data.github.links?.[p.id];
  $('gh-open').textContent=linked&&!data.github.connected?'非公開GitHub・再接続':'非公開GitHub';
  if(!linked||!data.github.connected){activeKey='';return}
  if(key===activeKey||autoCheck||working||mode==='manage'||box.open)return;
  activeKey=key;seenAt=Date.now();
  const selected=ctx;
  autoCheck=Promise.resolve().then(()=>check(selected)).finally(()=>{
   autoCheck=null;
   if(ctx?.key!==selected.key&&ctx)sync(ctx);
  });
 }
 document.addEventListener('visibilitychange',()=>{
  // Do not replace a running preview when the owner comes back from another app.
  if(document.hidden||Date.now()-seenAt<=15000||!ctx||activeKey!==ctx.key||box.open||working||autoCheck)return;
  seenAt=Date.now();
  const selected=ctx;
  autoCheck=check(selected,true).finally(()=>{autoCheck=null;if(ctx?.key!==selected.key&&ctx)sync(ctx)});
 });
 return {open,sync};
})();
