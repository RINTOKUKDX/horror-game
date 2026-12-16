function mount(){
 const $=id=>document.getElementById(id),stage=$('stage');
 if(!stage||!window.PartView||$('sr-panel'))return;
 const panel=document.createElement('section'),overlay=document.createElement('div'),float=document.createElement('button');
 panel.id='sr-panel';panel.setAttribute('aria-label','プレビューの調整');
 overlay.id='sr-overlay';overlay.hidden=true;
 const circle=document.createElement('i');circle.className='sr-circle';circle.hidden=true;overlay.append(circle);
 float.id='sr-float';float.textContent='停止';float.setAttribute('aria-label','停止。ドラッグで移動');
 panel.innerHTML=`<div class="sr-row">
  <button id="sr-select" aria-pressed="false">選択</button>
  <button id="sr-stop">停止</button>
  <button id="sr-back" hidden aria-label="1フレーム戻る">◀◁</button>
  <button id="sr-resume" class="sr-action" hidden>再開</button>
  <button id="sr-next" hidden aria-label="1フレーム進む">▷▶</button>
  <button id="sr-add" hidden>追加選択</button>
  <button id="sr-part" hidden>下書き保存</button>
 </div>
 <div id="sr-tools" class="sr-row" hidden>
  <button id="sr-reset" hidden>調整を戻す</button>
  <button id="sr-save" hidden>端末に保存</button>
  <button id="sr-chat" hidden>チャット ▶</button>
  <button id="sr-photo" hidden>画像付き ▶</button>
 </div>
 <div class="sr-extras"></div>
 <div id="sr-art" hidden><span>仮背景です。選んだ画像はこの端末に保存します。</span><button id="sr-art-read">背景を選ぶ</button></div>
 <span id="sr-note" class="sr-note" role="status" hidden></span>
 <div id="sr-values" hidden>
  <label>角度<input id="sr-angle" type="range" min="-180" max="180" step="1"><output></output></label>
  <label>不透明度<input id="sr-opacity" type="range" min="0" max="100" step="1"><output></output></label>
 </div>`;
 {
  document.documentElement.classList.add('sr-active');
  if($('scene')&&$('board'))$('panel')?.classList.add('sr-evidence');
  document.body.append(overlay,panel,float);init();
 };

 function init(){
  let choosing=false,point=null,jpeg='',position={paused:false,delta:0},origin=null;
  const note=msg=>{$('sr-note').hidden=!msg;$('sr-note').textContent=msg};
  const id=$('scene')?'evidence':$('cv')?'battle':'dice';
  const version=window.GameParts?.data(id).version||'';
  const objects=selection(stage,overlay,update,id);
  if(id==='evidence'&&$('art')){
   const checkArt=()=>{
    const loaded=$('art').textContent==='採用背景';
    $('sr-art').hidden=loaded;
    if(loaded&&!$('sr-change-room')){
     const edit=document.createElement('button');edit.id='sr-change-room';edit.textContent=PartView.fromDevice?'今回だけ背景変更':'背景を変更';
     edit.onclick=e=>{if(e.isTrusted)PartView.post({type:'studio-choose-room'})};
     $('import')?.after(edit);
    }
   };
   new MutationObserver(checkArt).observe($('art'),{childList:true});
   checkArt();
   $('sr-art-read').onclick=e=>{if(e.isTrusted)PartView.post({type:'studio-choose-room'})};
   let room='';
   window.addEventListener('message',async e=>{
    if(e.source!==parent||e.data?.token!==PartView.token||e.data.type!=='studio-room'||!(e.data.room instanceof Blob))return;
    const url=URL.createObjectURL(e.data.room),probe=new Image();probe.src=url;
    try{await probe.decode()}catch{URL.revokeObjectURL(url);return note('背景を開けません')};
    if(room)URL.revokeObjectURL(room);room=url;
    $('scene').style.backgroundImage='url("'+url+'")';
    $('art').textContent='採用背景';checkArt();
   });
  }
  const part=$('sr-part');
  let ready=false,linked=false;
  part.onclick=e=>{
   if(!ready||!origin||!e.isTrusted)return;
   const data=PartView.snapshot(objects.rows());
   if(!data)return note('部品を読み込んでいます');
   part.disabled=true;
   PartView.post({type:'studio-part-save',part:data});
  };
  const frames=timeline(stage,state=>{
   position=state;point=null;jpeg='';circle.hidden=true;update();
  },objects.refresh);
  function update(mark){
   const {paused,back,forward,delta}=position,count=objects.selected.size;
   if(mark){point=mark;jpeg=frames.photo(mark.x,mark.y,mark.r)}
   if(choosing||!paused||count){circle.hidden=true;point=null;jpeg=''}
   const action=choosing?'pick':count?'move':paused?'mark':'';
   overlay.dataset.action=action;overlay.hidden=!action;
   panel.classList.toggle('sr-paused',paused);float.hidden=paused;
   $('sr-select').textContent=choosing?(count?'選択中 '+count:'選択中'):count?'選択解消':'選択';
   $('sr-select').setAttribute('aria-pressed',String(choosing));
   $('sr-add').hidden=choosing||!count;
   $('sr-stop').hidden=paused;
   part.hidden=!ready;
   const row=paused||count?panel.querySelector('.sr-extras'):panel.querySelector('.sr-row');
   if(row&&part.parentElement!==row)row.append(part);
   for(const id of ['back','resume','next'])$('sr-'+id).hidden=!paused;
   $('sr-back').disabled=!back;$('sr-next').disabled=!forward;
   $('sr-save').hidden=linked||!count;
   $('sr-reset').hidden=$('sr-values').hidden=!count;
   $('sr-tools').hidden=!(count||point);
   $('sr-chat').hidden=!point&&!count;
   $('sr-photo').hidden=!point||!jpeg;
   for(const k of ['angle','opacity']){
    const input=$('sr-'+k);input.value=objects.values()[k];input.nextElementSibling.textContent=input.value+(k==='angle'?'°':'%');
   }
   const head=paused?(delta?delta+'フレーム前　':'停止位置　'):'';
   note(head+(choosing?'タップで追加・解除。ドラッグで範囲選択。選択中を押すと移動できます。':
    count?(count===1?[...objects.selected.values()][0]:count+'件選択中')+'。画面のどこでもドラッグで移動、ピンチで拡縮。':
    paused?(point?'○の位置をチャットに渡せます':'画面をタップして○を付けます'):''));
  }
  new ResizeObserver(()=>{if(panel.offsetHeight)document.documentElement.style.setProperty('--sr-height',panel.offsetHeight+'px')}).observe(panel);
  window.addEventListener('studio-simple',()=>{
   if(position.paused)frames.resume();
   choosing=false;objects.clear();update();
  });
  $('sr-select').onclick=()=>{
   if(!choosing&&objects.selected.size)return objects.clear();
   choosing=!choosing;update();
  };
  $('sr-add').onclick=()=>{choosing=true;update()};
  $('sr-reset').onclick=()=>objects.reset();
  $('sr-save').onclick=()=>objects.save();
  for(const k of ['angle','opacity']){
   const input=$('sr-'+k);
   input.oninput=()=>{objects.change(k,+input.value);input.nextElementSibling.textContent=input.value+(k==='angle'?'°':'%')};
  }
  $('sr-stop').onclick=()=>frames.stop();$('sr-resume').onclick=()=>frames.resume();
  $('sr-back').onclick=()=>frames.step(-1);$('sr-next').onclick=()=>frames.step(1);
  // On touch screens the first compatibility click after a drag can be suppressed.
  // Handle the actual tap once, keeping keyboard and mouse clicks native.
  for(const button of panel.querySelectorAll('button')){
   let touch=null;
   button.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true});
   button.addEventListener('touchcancel',()=>{touch=null});
   button.addEventListener('touchend',e=>{
    const a=touch,b=e.changedTouches[0];touch=null;
    if(!a||!b||a.identifier!==b.identifier||e.touches.length||!e.cancelable)return;
    e.preventDefault();
    if(!button.disabled&&Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)<10)button.onclick?.(e);
   },{passive:false});
  }
  let drag=null,moved=false;
  float.onpointerdown=e=>{
   const b=float.getBoundingClientRect();moved=false;drag={x:e.clientX,y:e.clientY,left:b.left,top:b.top};float.setPointerCapture(e.pointerId);
  };
  float.onpointermove=e=>{
   if(!drag)return;
   const x=e.clientX-drag.x,y=e.clientY-drag.y;if(Math.hypot(x,y)<6&&!moved)return;
   moved=true;float.style.left=Math.max(0,Math.min(innerWidth-float.offsetWidth,drag.left+x))+'px';
   float.style.top=Math.max(0,Math.min(innerHeight-float.offsetHeight,drag.top+y))+'px';
  };
  float.onpointerup=float.onpointercancel=()=>{drag=null};
  float.onclick=()=>{if(!moved)frames.stop()};
  window.addEventListener('resize',()=>{float.style.left='';float.style.top=''});
  window.addEventListener('message',e=>{
   if(e.source!==parent||e.origin==='null'||e.data?.token!==PartView.token)return;
   if(e.data?.type==='studio-review-connect')origin=e.origin;
   if(e.origin!==origin||e.data?.type!=='studio-part-result')return;
   const msg=e.data;part.disabled=false;
   if(msg.error)return note(msg.error);
   if(msg.local)note('この端末の制作AIに調整値を保存しました');
   if(msg.ready){
    if(msg.rows)objects.replace(msg.rows);
    linked=!!msg.device;
    if(linked&&id==='evidence'){
     $('sr-art').querySelector('span').textContent='仮背景です。画像を選ぶと今回だけ差し替えます。';
    }
    ready=!msg.legacy;update();
    if(msg.legacy)note('この版では端末保存のみ利用できます。ゲームの共通設定は未導入です');
    else if(msg.hasDraft)note('非公開の変更を表示中です');
   }
   if(msg.saved)note(msg.same?'同じ設定が保存済みです':'本体用に非公開で保存しました。更新後にゲームにも反映されます');
  });
  function chat(e,image){
   if(!e.isTrusted||!origin)return note('制作AIに接続できません。画面を開き直してください');
   const b=stage.getBoundingClientRect(),parts=objects.parts();
   if(point)parts.push({selector:'#stage',label:'○ 半径 '+Math.round(point.r)+'px',x:Math.round(100*point.x/b.width),y:Math.round(100*point.y/b.height)});
   if(!parts.length)return;
   const events=[Math.round(b.width)+'×'+Math.round(b.height),position.paused?position.delta+'フレーム前':'再生中'];
   // The parent separately asks before uploading. Confirm the recipient here first.
   if(image){
    const ask=document.createElement('dialog'),why=document.createElement('p');
    why.textContent='○付きの描画画像を '+origin+' に渡しますか？';
    const no=document.createElement('button'),yes=document.createElement('button');
    no.textContent='やめる';yes.textContent='画像を渡す';
    no.onclick=()=>ask.close();
    const target=origin,data=jpeg;
    yes.onclick=ev=>{
     if(ev.isTrusted&&data&&origin===target)PartView.post({type:'studio-review-selection',parts,events,image:data});
     ask.close();
    };
    ask.onclose=()=>ask.remove();ask.append(why,no,yes);panel.append(ask);ask.showModal();return;
   }
   PartView.post({type:'studio-review-selection',parts,events,image:''});
  }
  $('sr-chat').onclick=e=>chat(e,false);$('sr-photo').onclick=e=>chat(e,true);
  const connect=()=>PartView.post({type:'studio-review-ready',id,version});
  connect();update();
 }
}
