'use strict';
const $=id=>document.getElementById(id);let mode='overview',registryBusy=false;
let stream='evidence',data=null,busy=false,pending=null,signature='',polling=false,lastIssue='';

// v0.1.2 mobile keyboard geometry. Keep ordinary browser zoom usable.
function visibleGeometry(inner,v,k){
 const zoom=v&&Math.abs(v.scale-1)>0.02;
 const top=!zoom&&v?Math.max(0,v.offsetTop||0):0;
 let h=Math.max(1,Math.min(inner,!zoom&&v?v.height:inner));
 // Do not subtract the keyboard twice when the visual viewport already shrank.
 if(k&&k.height>0&&k.top>top&&k.top<top+h)h=k.top-top;
 h=Math.max(1,Math.floor(h));
 return {top:Math.round(top),h,max:Math.max(42,Math.min(132,Math.floor(h*.28)))};
}
const composerViewport=(()=>{
 const vk=navigator.virtualKeyboard,vv=window.visualViewport;
 let frame=0,settle=[];
 function grow(){const el=$('message');if(!el||el.offsetHeight===0)return;el.style.height='auto';el.style.height=Math.min(el.scrollHeight,parseFloat(getComputedStyle(el).maxHeight)||132)+'px'}
 // Chrome may resize both viewports and keep focus after Android Back.
 let restingHeight=0,restingWidth=0;
 function updateKeyboard(g,editing){
  const width=window.innerWidth;
  if(!editing||!restingHeight||Math.abs(width-restingWidth)>60){
   restingHeight=g.h;restingWidth=width;
  }
  const open=vk?.boundingRect?.height>0||editing&&(
   restingHeight-g.h>95||window.innerHeight-g.h>95||g.h<320);
  document.body.classList.toggle('keyboard-open',!!open);
 }
 function update(){frame=0;const box=$('chat'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<80;const g=visibleGeometry(window.innerHeight,vv,vk?.boundingRect);document.body.style.setProperty('--visible-height',g.h+'px');document.body.style.setProperty('--visible-top',g.top+'px');document.body.style.setProperty('--composer-max',g.max+'px');const editing=document.activeElement?.matches('input,textarea')||vk?.boundingRect?.height>0;updateKeyboard(g,editing);document.body.classList.toggle('keyboard-tight',!!editing&&g.h<320);grow();if(bottom&&(!reading?.ids.size||box.scrollHeight-box.scrollTop-box.clientHeight<2))box.scrollTop=box.scrollHeight}
 function schedule(){if(!frame)frame=requestAnimationFrame(update)}
 function stabilize(){schedule();for(const t of settle)clearTimeout(t);settle=[80,180,350,650].map(ms=>setTimeout(schedule,ms))}
 // Chromium can supply explicit keyboard geometry even when fullscreen
 // does not resize the layout viewport. Other browsers use visualViewport.
 if(vk){try{vk.overlaysContent=false;vk.addEventListener('geometrychange',stabilize)}catch(_){}}
 for(const event of ['resize','orientationchange','pageshow'])window.addEventListener(event,stabilize);
 for(const event of ['resize','scroll'])vv?.addEventListener(event,stabilize);
 for(const event of ['focusin','focusout','fullscreenchange','visibilitychange'])document.addEventListener(event,stabilize);
 $('message').addEventListener('input',schedule);
 stabilize();return {schedule:stabilize};
})();

let acking=false;
const draftKey=k=>'horror-ai-draft-v1:'+k;
function get(k){try{return localStorage.getItem(k)||''}catch(_){return ''}}
function put(k,v){try{localStorage.setItem(k,v);return true}catch(_){return false}}
function note(t){const quiet=/^(送信を確認しました。|保存しました)$/.test(t);if(quiet)t='';if($('notice').textContent!==t)$('notice').textContent=t;if(t&&/失敗|できません|エラー|再接続待ち|中断/.test(t))lastIssue=t}
// A send is owned by a single tab. Switching apps must not carry its warning over.
const sendErrors=new Map();
let noticeScope;
function showTabNotice(k){
 if(k===noticeScope)return;
 noticeScope=k;
 if(/^(再接続待ち：|更新中・再接続しています…)/.test($('notice').textContent))return;
 lastIssue='';
 note(sendErrors.get(k)||'');
}
function clearSendError(k){
 const warning=sendErrors.get(k);
 if(!warning)return;
 sendErrors.delete(k);
 if(noticeScope!==k)return;
 if($('notice').textContent===warning)note('');
 if(lastIssue===warning)lastIssue='';
}
let cachedState=null,stateTag='';
async function api(path,body){
 const cached=path==='/api/state'&&!body&&stateTag?{state:cachedState,tag:stateTag}:null;
 const r=await fetch(path,{...(cached?{headers:{'If-None-Match':cached.tag}}:{}),...((path==='/api/state'||path==='/api/draft-history'||path==='/api/registry'||path==='/api/draft-preview'||path==='/api/send'||path==='/api/codex-login'||path==='/api/plan-check'||path==='/api/attachment'||path==='/api/private-github'||path.startsWith('/api/update/'))?{signal:AbortSignal.timeout(path==='/api/private-github'?90000:['/api/send','/api/plan-check','/api/attachment'].includes(path)?45000:20000)}:{}),credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Horror-Request':'1'},body:JSON.stringify(body)})});if(r.status===304&&cached)return cached.state;
 if(path==='/api/state'&&r.status>=500)throw Object.assign(Error('サーバーの応答を待っています。'),{status:r.status});
 const x=await r.json();
 if(path==='/api/state'){cachedState=r.ok?x:null;stateTag=r.ok?r.headers.get('etag')||'':''}
 if(!r.ok){const e=Error(x.error||'通信に失敗しました');e.status=r.status;throw e}return x}
// Keep the opening snapshot through read acknowledgements and polling.
let reading=null;
const seenReplies=new Map();
function openReading(){
 const tab=data?.streams[stream],seen=seenReplies.get(stream)||new Set();
 const ids=tab?.unread?(tab.unreadIds?.length?tab.unreadIds:[tab.turns.at(-1)?.id]):[];
 reading={stream,ids:new Set(ids.filter(id=>id&&!seen.has(id)))};
 signature='';
}
function alignReading(session){
 if(!session||session!==reading||mode!=='chat')return;
 const box=$('chat'),first=box.querySelector('.unread-gold');
 box.scrollTop=first?box.scrollTop+first.getBoundingClientRect().top-box.getBoundingClientRect().top-12:box.scrollHeight;
}
// Chat owns navigation. Present the mounted frame without inserting controls
// in the application's pointer surface or navigating the iframe again.
function rememberScreen(key,push=false){
 const state={...history.state,studioHome:key==='home',studioManage:false,studioChat:key==='chat',studioScreen:key,studioPlay:false};
 try{history[push?'pushState':'replaceState'](state,'');return true}catch{return false}
}
function view(m){
 const clean=m==='preview',home=m==='home',entering=m==='chat'&&(mode!=='chat'||reading?.stream!==stream);
 if(clean)m='overview';
 if(home)rememberScreen('home');
 else if(m==='chat'&&history.state?.studioScreen!=='chat')rememberScreen('chat',mode==='home'||history.state?.studioHome===true);
 document.body.classList.toggle('preview-only',clean);
 $('home-screen').hidden=!home;
 $('home-open').hidden=home;
 document.querySelector('.home-mark').hidden=!home;
 document.body.classList.toggle('home-context',home||m==='manage'&&manageReturn==='home');
 $('tools-menu').open=false;
 if(entering)openReading();
 if(m!=='chat'&&reading){reading=null;signature=''}
 mode=m;
 $('overview').hidden=m!=='overview'&&m!=='chat';
 $('overview').inert=m==='chat';
 $('edit-screen').hidden=m!=='edit';
 document.body.dataset.mode=m;window.StudioLayout.mode(m,clean);
 $('management').hidden=m!=='manage';
 for(const id of ['chat-head','chat','compose','tabbar'])$(id).hidden=m!=='chat';
 if(m!=='manage')window.RegistryUI.close();
 render();composerViewport.schedule();
 if(entering){const session=reading;requestAnimationFrame(()=>alignReading(session))}
}
function present(clean=true){
 if(mode!=='chat')return;
 if(!put(draftKey(stream),$('message').value))return note('下書きを保存できません');
 if(clean&&!$('inline-retry').hidden)$('inline-retry').click();
 if(clean&&$('preview-frame').hidden&&!inlineKey)return note('プレビューはまだありません。');
 const target=clean?'preview':'adjust';
 if(!rememberScreen(target,true))return note('画面を切り替えられません。下書きを保存しました。');
 document.activeElement?.blur();
 if(clean)put('studio-preview-hint','seen');
 view(clean?'preview':'overview');
}
function returnToChat(){
 if(['preview','adjust'].includes(history.state?.studioScreen))history.back();
 else view('chat');
}
$('open-workbench').onclick=()=>present(false);
window.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&document.body.classList.contains('preview-only'))returnToChat();
});
function openHome(){
 if(!data||busy||registryBusy||window.WorkspaceUpdate.isUpdating())return note('処理中です');
 if(!put(draftKey(stream),$('message').value)||!put('studio-edit-draft:'+stream,$('game-request').value))return note('下書きを保存できません');
 window.Attachments.closeLibrary();view('home');
}
$('home-open').onclick=openHome;
$('home-add').onclick=()=>manage('+app');
$('home-progress').onclick=$('summary-board').onclick=()=>window.Progress.dashboard();
$('summary-chat').onclick=()=>view('chat');
function navigate(k,to){
 if(busy||registryBusy||!data?.streams[k])return note('処理中です');
 if(stream!==k||mode!=='chat')switchStream(k);
 if(stream!==k||mode!=='chat')return;
 if(to==='edit')$('open-edit').click();
 if(to==='overview'&&!$('preview-frame').hidden)present();
}
function switchStream(k){
 if(busy||registryBusy||!data||!Object.hasOwn(data.streams,k))return;
 if(mode==='chat'&&stream===k)return;
 if(!put(draftKey(stream),$('message').value)||!put('studio-edit-draft:'+stream,$('game-request').value)||!put('horror-ai-stream',k))return note('下書きを保存できません');
 if(mode==='manage')rememberScreen('chat');
 stream=k;
 $('game-request').value=get('studio-edit-draft:'+k);window.Attachments.closeLibrary();
 $('message').value=get(draftKey(k));signature='';view('chat');
}
let manageReturn='overview';function manage(p){if(busy||registryBusy||!data)return;$('tools-menu').open=false;if(mode!=='manage'){manageReturn=mode;if(history.state?.studioManage!==true)try{history.pushState({...history.state,studioManage:true},'')}catch(_){}}view('manage');window.RegistryUI.open(p)}function closeManage(){if(mode!=='manage')return;if(history.state?.studioManage===true){history.back();return}view(manageReturn)}
async function changeRegistry(b){if(registryBusy||busy||window.WorkspaceUpdate.isUpdating()){note('処理中です');return false}registryBusy=true;try{const result=await api('/api/registry',b);data=await api('/api/state');render();note('保存しました');return result}catch(e){note(e.message);return false}finally{registryBusy=false}}
$('add-app').onclick=()=>manage('+app');$('manage').onclick=()=>manage();$('open-edit').onclick=()=>{$('tools-menu').open=false;if(!data?.gameDraft?.files?.[stream]?.length)return;const t=$('message').value.trim();if(!data.gameDraft.jobs?.[stream]&&t&&!$('game-request').value)$('game-request').value=t;view('edit')};$('close-edit').onclick=()=>{if(!put('studio-edit-draft:'+stream,$('game-request').value)){note('編集指示を保存できません');return}view('chat')};$('open-chat').onclick=()=>mode==='chat'?present():returnToChat();$('draft-tab-open').onclick=()=>{$('tools-menu').open=false;window.DraftPreview.open(api,stream,note)};
$('close-chat').onclick=()=>present();
(()=>{let start=null;document.addEventListener('touchstart',e=>{start=null;if(mode!=='manage'||e.touches.length!==1||e.target.closest('input,textarea,select,#tabbar'))return;const t=e.touches[0];if(t.clientX<32||t.clientX>innerWidth-32)start={x:t.clientX,y:t.clientY}},{passive:true});document.addEventListener('touchcancel',()=>start=null,{passive:true});document.addEventListener('touchend',e=>{const s=start;start=null;if(!s||mode!=='manage')return;const t=e.changedTouches[0],dx=t.clientX-s.x,dy=t.clientY-s.y;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5&&((s.x<32&&dx>0)||(s.x>innerWidth-32&&dx<0)))closeManage()},{passive:true})})();
window.addEventListener('popstate',()=>{
 const state=history.state||{};
 if(mode==='manage'&&!state.studioManage){view(manageReturn);return}
 if(state.studioHome&&!state.studioManage){if(mode!=='home')openHome();return}
 if(state.studioManage||state.studioPlay)return;
 if(mode==='overview'&&state.studioScreen==='adjust')return;
 if(mode==='chat'&&state.studioScreen==='preview'&&!$('preview-frame').hidden){view('preview');return}
 if(mode==='chat'&&state.studioScreen==='adjust'){view('overview');return}
 if(state.studioChat||mode==='overview')view('chat');
});

$('ack').onclick=async()=>{if(!data?.streams[stream]?.unread)return;try{await api('/api/read',{stream,turnId:data.streams[stream].turns.at(-1)?.id});await refresh()}catch(e){note(e.message)}};
let inlineKey='',inlineRequest=0;
function syncInlinePreview(project){
 const t=project?.tabs.find(t=>t.id===stream),privatePage=!!project?.localApp&&!t?.summary;
 const p=data?.gameDraft?.draftPages?.[stream]||(privatePage?'index.html':null),j=data?.gameDraft?.jobs?.[stream];
 const keep=t?.viewMode==='simple'||privatePage||mode==='chat';
 const show=!window.StudioLayout.integrated()&&(mode==='overview'||keep)&&p&&t&&t.preferredOrientation!=='none';
 const key=show?JSON.stringify([stream,p,project.sourceDigest,data.streams[stream]?.restored,j?.id,j?.status,data.streams[stream]?.adjustment?.at,data.gameDraft.history?.[stream]?.length,t.preferredOrientation]):'';
 const empty=$('empty-simple');
 empty.hidden=t?.viewMode!=='simple'||!$('preview-frame').hidden||!!key;
 if(key===inlineKey)return;
 inlineKey=key;const req=++inlineRequest;$('inline-retry').hidden=true;
 document.body.classList.toggle('loading-draft',!!key);
 if(!key){window.StudioLayout.inline(null);return}
 api('/api/draft-preview',{stream,op:'inline'}).then(r=>{
  if(req!==inlineRequest)return;
  window.StudioLayout.inline(r.url,t.preferredOrientation||t.preview?.mode||(privatePage?'both':'landscape'));
  document.body.classList.remove('loading-draft');
  if($('notice').textContent.startsWith('プレビューを表示できません。'))note('');
 },e=>{
  if(req!==inlineRequest)return;
  document.body.classList.remove('loading-draft');
  window.StudioLayout.inline(null);note('プレビューを表示できません。'+e.message);
  if(document.body.classList.contains('preview-only'))returnToChat();
  $('inline-retry').hidden=false;
 });
}
$('inline-retry').onclick=()=>{inlineKey='';$('inline-retry').hidden=true;render()};
function render(){if(!data)return;window.AIChoice?.sync(data,stream);window.Attachments.render();$('show-legacy').hidden=!activeTrial();if(!activeTrial())$('legacy-trial').hidden=true;if(!data.registry){note('旧版への復帰を検出しました。再読み込みしてください');return}if(!Object.hasOwn(data.streams,stream)||data.registry.projects.some(p=>p.tabs.some(t=>t.id===stream&&t.archivedAt))){const origin=data.registry.projects.find(p=>p.tabs.some(t=>t.id===stream));
 const next=origin?.tabs.find(t=>t.main&&!t.archivedAt)||origin?.tabs.find(t=>!t.archivedAt)||data.registry.projects.flatMap(p=>p.tabs).find(t=>!t.archivedAt);if(!next)return;put(draftKey(stream),$('message').value);put('studio-edit-draft:'+stream,$('game-request').value);stream=next.id;put('horror-ai-stream',stream);$('message').value=get(draftKey(stream));$('game-request').value=get('studio-edit-draft:'+stream);signature=''}if(!busy)pending=readPending();const active=data.streams[stream],running=active.turns.some(t=>['running','queued'].includes(t.status)),workerFull=(data.workers?.active?.length||0)>=(data.workers?.limit||1),anyWorkers=!!(data.workers?.active?.length||data.workers?.queued?.length);
 const project=data.registry.projects.find(p=>p.tabs.some(t=>t.id===stream));
 const tab=project.tabs.find(t=>t.id===stream),simple=tab?.viewMode==='simple',appChat=project.localApp&&!tab?.summary;
 document.body.classList.toggle('simple-tab',simple);
 const playHolder=simple||appChat?$('tools-menu'):$('studio-actions');
 if($('play').parentNode!==playHolder)playHolder.append($('play'));
 $('add-app').hidden=!data.workbench;
 $('open-edit').textContent=project.localApp?'下書き・履歴':'公開・履歴';
 document.querySelector('#edit-screen h2').textContent=$('open-edit').textContent;
 $('summary-home').hidden=!project.tabs.find(t=>t.id===stream)?.summary;
 const transferable=k=>!window.Attachments.busy()&&!window.Attachments.ids(k).length&&!window.StudioTools.options(k,false).target&&!window.StudioTools.options(k,false).art;
 window.Progress.sync({data,stream,api,navigate,changeRegistry,transferable,
  empty:k=>!get(draftKey(k))&&!get(pendingKey(k))&&transferable(k),
  transfer:(k,message)=>{
   navigate(k,'chat');
   if(stream!==k||pending||$('message').value||!transferable(k))return note('元のタブに依頼文を残しました');
   if(!put(draftKey(k),message))return note('下書きを保存できません');
   $('message').value=message;$('message').dispatchEvent(new Event('input'));note('依頼文をコピーしました。まだ送信していません');
  },restored:async k=>{
  inlineKey='';signature='';cachedState=null;stateTag='';
  data=await api('/api/state');render();navigate(k,'chat');
 }});
 window.RegistryUI.render(data,stream,{select:switchStream,manage,closeManage,change:changeRegistry,
  openApp:k=>{setImageMode(false);navigate(k,'chat')}
 });
 const atHome=mode==='home'||mode==='manage'&&manageReturn==='home';
 showTabNotice(atHome?null:stream);
 window.PrivateGitHub.sync({data,project,stream,mode,atHome,api,refresh,notify:note});
 const versionNotice=()=>{
  if(data.version&&data.version!==document.querySelector('meta[name="page-ver"]').content&&data.update&&!window.WorkspaceUpdate.isUpdating()){
   const menu=atHome?'設定':'その他';
   $('status').textContent='画面とサーバーの版が異なります。'+menu+'から制作AIを再読み込みしてください';
  }
 };
 if(atHome){
  $('login-open').hidden=!data.workbench;
  window.StudioHome.remember(null);
  $('preview-tip').hidden=$('codex-check').hidden=$('open-workbench').hidden=true;
  document.body.classList.remove('simple-tab');
  $('app-title').textContent='制作AI';
  $('other-notice').hidden=true;
  $('status').textContent=data.broken?'保存エラー':'';
  window.AppChat.sync({data,project,stream,mode});
  window.WorkspaceUpdate.show(data.update,busy||anyWorkers||data.gameDraft?.publishing||registryBusy);
  versionNotice();
  if(mode==='home')window.StudioHome.render(data,{navigate,manage});
  return;
 }
 window.StudioHome.remember(project,stream);
 window.StudioTools.sync();window.StudioLayout.show(stream,project,data.gameDraft?.jobs?.[stream],data.streams[stream]?.restored);window.TuneUI.sync();syncInlinePreview(project);
 const embedded=window.StudioLayout.integrated(),draftButton=$('draft-tab-open');
 const holder=embedded||mode==='chat'?$('tools-menu'):$('studio-actions');
 if(draftButton.parentElement!==holder)holder.append(draftButton);
 draftButton.textContent=embedded?'別の変更ページを確認':'未公開試遊';
 $('draft-tab-open').hidden=simple||project.localApp||!['overview','chat'].includes(mode)||!data.gameDraft?.draftPages?.[stream]||(embedded&&['tools/dice-sample.html','tools/evidence-board-lab.html','tools/battle3d-sample.html'].includes(data.gameDraft.draftPages[stream]));$('open-edit').hidden=!data.gameDraft?.files?.[stream]?.length;
 $('chat-title').textContent=data.labels[stream];$('app-title').textContent=data.labels[stream];$('source-status').textContent=data.projectSources&&project.id==='horror'?'送信時にGitHubの最新正式資料を参照（取得失敗時は送信停止）':'正式資料未接続';
 const hasPreview=!tab.summary&&(!$('preview-frame').hidden||!!inlineKey);
 $('open-chat').hidden=mode==='chat'?!hasPreview:mode!=='overview';
 $('open-workbench').hidden=mode!=='chat'||simple||!!tab.summary;
 $('preview-tip').hidden=mode!=='chat'||!hasPreview||!!get('studio-preview-hint');

 $('open-chat').textContent=mode==='chat'?'プレビュー':'チャット';$('ack').hidden=true;if(!active.unread)seenReplies.delete(stream);
 if(mode==='chat'&&active.unread&&!running&&!document.hidden&&!acking){
  const ids=active.unreadIds||[],k=stream;
  acking=true;
  seenReplies.set(k,new Set(ids));
  api('/api/read',{stream:k,turnId:active.turns.at(-1)?.id,unreadCount:ids.length}).then(refresh,()=>seenReplies.delete(k)).finally(()=>{acking=false})
 } // v0.5.7: opening the chat marks it read (no 確認完了 button)
 $('open-chat').classList.toggle('attention',!!active.unread);
 const other=Object.entries(data.streams).filter(([k,v])=>k!==stream&&v.unread&&!data.registry.projects.some(p=>p.tabs.some(t=>t.id===k&&t.archivedAt))).length;$('other-notice').hidden=mode!=='chat'||!other;$('other-notice').textContent='他の制作で確認待ち '+other+'件';
 $('status').textContent=data.broken?'保存エラー':data.remaining===0?'利用上限':[data.implementation?.job?.status==='running'||['running','queued'].includes(data.gameDraft?.jobs?.[stream]?.status)?(data.gameDraft?.jobs?.[stream]?.status==='queued'?'実装待機中':'実装中'):'',active.turns.some(t=>t.status==='queued')?'回答待機中':running?'回答中':''].filter(Boolean).join('・');
 const flow=data.gameDraft?.jobs?.[stream];if(flow?.flow&&['running','waiting'].includes(flow.status))$('status').textContent=(flow.phase||'実装中')+(flow.steps>1?' '+flow.step+'/'+flow.steps:'')+(running?'・回答中':'');
 const implementing=data.implementation?.job?.status==='running'||['running','queued'].includes(data.gameDraft?.jobs?.[stream]?.status)||!!data.gameDraft?.publishing;window.GameDraft.show(data,stream,busy||running||implementing||!!pending||registryBusy||data.broken||window.WorkspaceUpdate.isUpdating());window.ImplementationTrial.show(data,stream,busy||anyWorkers||running||implementing||!!pending||registryBusy||data.broken||window.WorkspaceUpdate.isUpdating());window.WorkspaceUpdate.show(data.update,busy||anyWorkers||implementing||registryBusy);$('chat-stop').hidden=!running;$('submit').disabled=busy||window.Attachments.busy()||running||data.remaining===0||data.broken||window.WorkspaceUpdate.isUpdating();renderNext();
 window.ChatWork.sync(data,stream);const sig=JSON.stringify([stream,active.turns,data.gameDraft?.jobs?.[stream]?.status||'',!!data.gameDraft?.files?.[stream]?.length]);if(sig!==signature){const box=$('chat'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<80;const y=box.scrollTop;
 box.replaceChildren();for(const t of active.turns){
 const highlight=reading?.stream===stream&&reading.ids.has(t.id);
 if(t.kind==='impl'){const report=window.ChatWork.report(t);if(highlight)report.classList.add('unread-gold');box.append(report);continue}for(const [cls,msg] of [['user',t.user],['reply '+(t.status==='running'?'pending':t.status==='done'?'':'error'),t.status==='queued'?'AIの空き待ち…':t.status==='running'?'回答中…':t.status==='interrupted'?'サーバー停止により中断。自動再送はしていません。':t.reply]]){if(cls!=='user'&&t.workOrder&&t.status==='done')continue;const el=document.createElement('div');el.className='message '+cls;if(highlight&&cls!=='user')el.classList.add('unread-gold');if(cls!=='user'&&t.kind!=='image'&&t.status==='done'&&window.ChatFormat)window.ChatFormat.fill(el,window.ChatWork.plain(msg));else el.textContent=msg;if(cls==='user'&&t.attachments?.length&&window.Attachments.thumbs)el.prepend(window.Attachments.thumbs(stream,t.attachments));if(cls!=='user'&&t.kind==='image'){renderImage(el,t,stream)}else if(cls!=='user'){window.AIChoice?.decorate(el,t,stream,t===active.turns.at(-1))}box.append(el)}}if(bottom||!signature)box.scrollTop=box.scrollHeight;else box.scrollTop=y;signature=sig}
 window.AppChat.sync({data,project,stream,mode,change:changeRegistry,preview:()=>present(),writing:()=>setImageMode(false)});
 if(pending&&active.turns.some(t=>t.id===pending.id)){
  clearSendError(stream);
  if($('message').value.trim()===pending.message){
   window.StudioTools.clear(stream);window.Attachments.clear(stream);
   put(draftKey(stream),'');$('message').value='';composerViewport.schedule();
  }
  clearPending(pending);pending=null;
 }
 if(pending&&!busy&&!$('status').textContent)$('status').textContent='送信未確認。同じ文で再試行できます';
 versionNotice();
}
function selecting(){const sel=window.getSelection?.();return !!sel&&!sel.isCollapsed&&!!sel.toString()}
// Keep a plain link in the HTML until the first successful render. Never replay a send.
let started=false,nextAttempt=0,retryDelay=2500,screenReady=false;
async function refresh(){
 if(polling||registryBusy||(started&&selecting())||!$('report-box').hidden)return;
 polling=true;
 if(!started)$('boot').dataset.contacting='1';
 let received=false;
 try{
  const next=await api('/api/state');
  received=true;
  if((started&&selecting())||!$('report-box').hidden||registryBusy)return;
  if(!next?.registry||!next?.streams)throw Error('画面を再読み込みしてください');
  data=next;
  $('boot').hidden=$('pair').hidden=true;$('workspace').hidden=false;
  if(!screenReady){view(window.StudioHome.initial(data.registry));screenReady=true}
  else render();
  window.StudioLayout.connection(true);
  started=true;nextAttempt=0;retryDelay=2500;
  if(data.workbench)window.StudioPWA?.protect?.();
  if(/^(再接続待ち：|更新中・再接続しています…)/.test($('notice').textContent))note('');
  composerViewport.schedule();
 }catch(e){
  if(e.status===401){
   $('home-open').hidden=true;screenReady=false;
   $('boot').hidden=$('workspace').hidden=true;$('pair').hidden=false;
   started=false;nextAttempt=0;
  }else{
   const reason=!navigator.onLine?'Wi-Fi またはモバイル通信を確認してください。':
    e.status>=500?'サーバーの応答を待っています。':'Tailscale の接続を確認してください。';
   if(!started){
    $('workspace').hidden=$('pair').hidden=true;$('boot').hidden=false;
    if(received)delete $('boot').dataset.contacting;
    $('boot-info').textContent=received?'画面を開けませんでした。再読み込みしてください。':reason+'通信が戻ると自動で再接続します。';
   }else{
    window.StudioLayout.connection(false);
    const hint=received?'画面を更新できません。その他から再読み込みしてください。':reason;
    note(window.WorkspaceUpdate.isUpdating()?'更新中・再接続しています…':'再接続待ち：'+hint);
   }
   if(!window.WorkspaceUpdate?.isUpdating()){
    nextAttempt=Date.now()+retryDelay;retryDelay=Math.min(30000,retryDelay*2);
   }
  }
 }finally{polling=false}
}
$('connect').onclick=async()=>{const b=$('connect');if(b.disabled)return;b.disabled=true;try{await api('/api/pair',{code:$('code').value});$('code').value='';note('');await refresh()}catch(e){note(e.message)}finally{b.disabled=false}};
$('full').onclick=()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>note('このブラウザでは全画面にできません'))};
document.addEventListener('click',e=>{if(window.StudioPWA.installed()||!e.isTrusted||document.fullscreenElement||document.activeElement?.matches('input,textarea')||selecting()||e.target.closest('#home-screen,dialog,summary,input,textarea,button,nav,pre,p,.message,#report-box,#status,#notice,#update-status,#preview-frame'))return;document.documentElement.requestFullscreen?.().catch(()=>{})});
stream=get('horror-ai-stream')||'evidence';$('message').value=get(draftKey(stream));
// Unconfirmed sends are local to a tab. Preserve old records and the original
// idempotency key, but never replay a request just because the app reopened.
const pendingKey=k=>'horror-ai-pending:'+k;
function storedSend(key){
 try{const p=JSON.parse(get(key));return p&&typeof p.message==='string'&&typeof p.id==='string'&&p.stream===stream?p:null}catch{return null}
}
function readPending(){return storedSend(pendingKey(stream))||storedSend('horror-ai-pending')}
function clearPending(p){
 for(const key of [pendingKey(p.stream),'horror-ai-pending'])if(storedSend(key)?.id===p.id)put(key,'');
}
pending=readPending();
if($('reload-studio'))$('reload-studio').onclick=e=>{
 if(busy||registryBusy||window.Attachments.busy()||window.WorkspaceUpdate.isUpdating()){
  e.preventDefault();note('処理中です。終了後に再読み込みできます');return;
 }
 if(!put(draftKey(stream),$('message').value)||!put('studio-edit-draft:'+stream,$('game-request').value)){
  e.preventDefault();note('下書きを保存できないため再読み込みを中止しました');return;
 }
 e.currentTarget.href='/?reload='+Date.now();
};

function protectKey(){
 const m=$('message'),clean=m.value.replace(/(?:github_pat_|gh[pousr]_)[a-zA-Z0-9_]{16,}/g,'');
 if(clean===m.value)return false;
 m.value=clean;
 note('GitHubの認証情報を入力欄から除きました。「非公開GitHub」の専用欄に入力してください。');
 return true;
}
$('message').oninput=()=>{protectKey();put(draftKey(stream),$('message').value)};
function renderNext(){
 const j=data.gameDraft?.jobs?.[stream], mine=j?.stream===stream?j:null;
 let label='',target=null;
 if(data.update?.phase==='available'){label='最新版が利用できます。まず更新してください。';target='update'}
 else if(mine?.status==='planned'){label='対象を確認済み。AIに変更案を作らせます。';target='game-run'}
 else if(mine?.status==='review'){label='下の変更内容を確認し、非公開保存を承認してください。';target='game-accept'}
 else if(mine?.status==='running'){label='AIが処理中です。操作は不要です。'}
 else if(data.gameDraft?.publishing){label='GitHub試験登録・復元中です。操作は不要です。'}
 else if(mine?.status==='accepted'&&mine.verification?.status==='passed'&&!mine.handoff){label='検査合格。元のコードと変更後のコードを復元用に保存します。公開はしません。';target='game-handoff'}
 else if(mine?.status==='accepted'){label=mine.verification?.status==='failed'?'検査不合格。詳細を確認してください。':'非公開保存済み。履歴に保存して次の作業へ進めます。';target='game-archive'}
 const p=$('next-action'),b=$('next-button');p.hidden=!label;
 if($('next-label').textContent!==label)$('next-label').textContent=label;
 b.hidden=!target;b.disabled=!target||$(target).disabled;
 if(target){const t=target==='report-copy'?'結果をコピー':$(target).textContent;if(b.textContent!==t)b.textContent=t;b.onclick=()=>$(target).click()}
 $('game-archive').classList.toggle('via-next',target==='game-archive');$('game-handoff').classList.toggle('via-next',target==='game-handoff');$('game-run').classList.toggle('via-next',target==='game-run');$('game-accept').classList.toggle('via-next',target==='game-accept');
}
function activeTrial(){return ['planned','running','review'].includes(data?.implementation?.job?.status)}
$('show-legacy').onclick=()=>{const el=$('legacy-trial');el.hidden=!el.hidden;el.open=!el.hidden;$('tools-menu').open=false;if(!el.hidden)el.scrollIntoView({block:'start'})};
window.StudioLayout.connect(()=>put(draftKey(stream),$('message').value)&&put('horror-ai-stream',stream),note);
$('game-request').value=get('studio-edit-draft:'+stream);$('game-request').addEventListener('input',()=>{if(!put('studio-edit-draft:'+stream,$('game-request').value))note('編集指示を保存できません')});
window.Attachments.connect(api,()=>stream,note,render);
let imageMode=false;const imageToggle=$('image-mode');function setImageMode(on){imageMode=on;$('image-options').hidden=!on||!data?.workbench;imageToggle.setAttribute('aria-pressed',String(on));imageToggle.classList.toggle('on',on);$('message').placeholder=on?'生成する画像の指示（ChatGPT）':'メッセージを入力'}imageToggle.onclick=()=>{if(!busy&&!pending)setImageMode(!imageMode)};
function renderImage(el,t,k){const label=document.createElement('small');label.textContent='ChatGPT・画像生成';el.prepend(label);if(t.status!=='done'||!t.image)return;const img=document.createElement('img');img.className='generated-image';img.alt=t.user;img.loading='lazy';img.src='/api/generated-image?'+new URLSearchParams({stream:k,id:t.image.id});el.append(img);const pick=document.createElement('button');pick.type='button';pick.textContent='資料として添付';pick.onclick=()=>window.Attachments.pick(k,t.image);const again=document.createElement('button');again.type='button';again.textContent='再生成';again.onclick=()=>{if(busy||pending||$('submit').disabled)return;if($('message').value.trim())return note('入力中の文章を先に保存してください');$('message').value=t.user;setImageMode(true);$('message').focus();note('必要なら参考画像を添付し、送信してください')};el.append(pick,again);window.StudioTools.image(el,t,k)}

$('chat-stop').onclick=async()=>{const k=stream,t=data?.streams[k]?.turns.at(-1);if(!t||!['running','queued'].includes(t.status))return;try{await api('/api/worker-cancel',{stream:k,id:t.id});await refresh()}catch(e){note(e.message)}};
window.GameDraft.connect(api,refresh);
window.ImplementationTrial.connect(api,refresh);
window.WorkspaceUpdate.connect(api,()=>!busy&&!registryBusy&&put(draftKey(stream),$('message').value)&&put('studio-edit-draft:'+stream,$('game-request').value)&&put('horror-ai-stream',stream));
$('compose').onsubmit=async e=>{e.preventDefault();if(busy||registryBusy||!data||$('submit').disabled||window.WorkspaceUpdate.isUpdating())return;if(protectKey())return;const message=$('message').value.trim();if(!message)return;if(!imageMode&&!pending&&!window.Attachments.busy()&&!window.Attachments.ids(stream).length&&window.AppChat.command(message)){
 $('message').value='';$('message').dispatchEvent(new Event('input'));return;
}
if(!imageMode&&!pending&&window.Progress.intercept(message))return;if(window.Attachments.busy())return;if(pending&&pending.message!==message){
 if(!confirm('前回の送信を確認できません。前の依頼は再送せず、今の文を送りますか？'))return;
 if(!put('horror-ai-unconfirmed:'+pending.id,JSON.stringify(pending)))return note('前回の依頼を保管できません');
 clearPending(pending);pending=null;
}const p=pending||{id:crypto.randomUUID(),stream,message,page:document.querySelector('meta[name="page-ver"]')?.content||'',attachments:window.Attachments.ids(stream),ai:imageMode?'chatgpt':window.AIChoice?.value()||'chatgpt',...window.StudioTools.options(stream,imageMode),...(imageMode?{kind:'image'}:{})};if(!put(pendingKey(stream),JSON.stringify(p))){note('端末に送信情報を保存できません。送信を中止しました。');return}pending=p;busy=true;
 let requested=false;
 try{
  render();
  requested=true;
  await api('/api/send',p);clearSendError(p.stream);window.Attachments.clear(p.stream);await refresh();
 }catch(e){
  if(!requested){note('送信を開始できませんでした。下書きを残しました。その他から再読み込みしてください');return}
  if([400,403,409,429].includes(e.status)){clearPending(p);pending=null}
  const warning=e.status?e.message:e.message+'。通信が不明な場合は同じ文で再試行してください。';
  sendErrors.set(p.stream,warning);
  if(noticeScope===p.stream)note(warning);
 }finally{
  busy=false;
  try{render()}catch{note('画面を更新できません。その他から再読み込みしてください')}
 }
};
$('report-copy').onclick=async()=>{
 const j=data?.implementation?.job,t=data?.streams?.[stream]?.turns?.at(-1),u=data?.update;
 const project=data?.registry?.projects.find(p=>p.tabs.some(t=>t.id===stream));
 const status={planned:'変更対象確認済み',running:'処理中',review:'変更案作成成功・反映前',accepted:'試験ファイル反映成功',failed:'失敗',interrupted:'中断',cancelled:'取消',done:'回答成功'};
 const lines=['【制作AI 動作報告】','版：v'+(data?.version||'不明'),'対象：'+(project?.name||'不明')+' / '+(data?.labels?.[stream]||stream),'更新：'+(u?.phase||'不明')+' '+(u?.message||''),'稼働版コミット：'+(u?.current||'不明')];
 if(j&&j.stream===stream&&!data?.gameDraft?.jobs?.[stream]){lines.push('実装：'+(status[j.status]||j.status),'対象ファイル：'+j.file,'基準版：'+j.revision,'作業ID：'+j.id);if(j.tests)lines.push('検査：'+j.tests.join('、'));if(j.error)lines.push('実装エラー：'+j.error);if(j.resultHash)lines.push('変更ハッシュ：'+j.resultHash)}
 const g=data?.gameDraft?.jobs?.[stream];if(g&&g.stream===stream){lines.push('ゲームコード編集：'+(g.status==='accepted'?'非公開ソース保存成功':status[g.status]||g.status),'対象：'+g.file,'基準版：'+g.revision);if(g.tests)lines.push('検査：'+g.tests.join('、'));if(g.publishTrial)lines.push('GitHub試験：'+g.publishTrial.status,'試験ブランチ：'+g.publishTrial.branch,'変更コミット：'+(g.publishTrial.changed||'なし'),'復元コミット：'+(g.publishTrial.restored||'なし'),...(g.publishTrial.checks||[]),g.publishTrial.error||'');if(g.handoff)lines.push('正式反映準備：完了（未公開）','反映準備基準版：'+g.handoff.baseRevision);if(g.verification)lines.push('追加検査：'+g.verification.status+' / '+g.verification.checks.join('、'));if(g.error)lines.push('編集エラー：'+g.error);if(g.resultHash)lines.push('変更ハッシュ：'+g.resultHash)}const ge=window.GameDraft.reportError();if(ge)lines.push('編集操作エラー：'+ge);
 if(t)lines.push('直近の相談：'+(status[t.status]||t.status),'参照版：'+(t.sourceRevision||'なし'));
 if(data?.workbench)lines.push('起動時の自動再接続　'+(window.StudioPWA?.protection?.()||'未確認'));
 const err=window.ImplementationTrial.reportError();if(err&&stream==='horror-main')lines.push('操作エラー：'+err);if(lastIssue)lines.push('直近の画面警告：'+lastIssue);
 lines.push('保存状態：'+(data?.broken?'停止':'正常'),'※会話本文・認証情報・接続先は含みません');
 const report=lines.join('\n');
 $('report-text').value=report;$('report-box').hidden=false;await copyReport();
};
async function copyReport(){const el=$('report-text');try{await navigator.clipboard.writeText(el.value);$('report-feedback').textContent='コピーしました。このチャットに貼り付けてください。'}catch(_){el.focus();el.select();try{if(document.execCommand('copy')){$('report-feedback').textContent='コピーしました';return}}catch(_){}$('report-feedback').textContent='自動コピー不可。下の文章を選択してコピーしてください。'}}
let diagnosticBusy=false;
async function diagnose(){if(diagnosticBusy)return;diagnosticBusy=true;$('diagnostic-run').disabled=true;$('diagnostic-status').textContent='確認中';try{const x=await api('/api/diagnostics',{});$('diagnostic-text').value=['制作AI v'+x.version,'確認日時：'+x.checked,'稼働秒数：'+x.uptimeSeconds,'認証：'+x.authentication+'（端末のログイン記録のみ。実際の接続は未確認）','保存状態：'+x.storage,'更新管理：'+(x.supervised?'接続':'なし')+' / '+x.updatePhase,'AI：実行 '+x.workers.active+' / '+x.workers.limit+'、待機 '+x.workers.queued,'公開処理：'+(x.publishing?'実行中':'なし'),'メモリ：空き概算 '+x.memory.availableEstimateMiB+' / '+x.memory.totalMiB+' MiB、サーバーRSS '+x.memory.serverRssMiB+' MiB',...(x.disk?['ディスク空き：'+(x.disk.freeMiB??'不明')+' MiB','更新バックアップ：成功 '+x.disk.backups.successful+'、その他 '+x.disk.backups.other+'、退避 '+x.disk.quarantines+'（計 '+x.disk.backups.sizeMiB+' MiB）','PDF抽出：'+({present:'あり',missing:'なし（文字PDFは読めません）'}[x.pdf]||'不明')]:[]),'Claude：'+(x.claude==='not-checked'?'作業中のため未確認':!x.claude?'不明':!x.claude.installed?'未導入':x.claude.ok?'月額プランでログイン済み（'+x.claude.method+'）':'ログインなし・APIキーは使いません（'+(x.claude.method||'なし')+'）'),x.recovery].join('\n');$('diagnostic-status').textContent=''}catch(e){$('diagnostic-status').textContent='診断失敗：'+e.message}finally{diagnosticBusy=false;$('diagnostic-run').disabled=false}}
$('diagnostic-open').onclick=()=>{$('diagnostic-box').hidden=false;diagnose()};$('diagnostic-run').onclick=diagnose;$('diagnostic-close').onclick=()=>{$('diagnostic-box').hidden=true};$('diagnostic-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('diagnostic-text').value);$('diagnostic-status').textContent='コピーしました'}catch(_){$('diagnostic-text').focus();$('diagnostic-text').select();$('diagnostic-status').textContent='選択した文章をコピーしてください'}};
$('report-again').onclick=copyReport;$('report-close').onclick=()=>{$('report-box').hidden=true;refresh()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
window.addEventListener('online',()=>{if(!document.hidden&&$('pair').hidden)refresh()});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
setInterval(()=>{if(!document.hidden&&$('pair').hidden&&Date.now()>=nextAttempt)refresh()},2500);
refresh();
