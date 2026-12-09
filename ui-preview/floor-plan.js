(function(){
'use strict';
const VERSION='0.16.0';
const rooms={hall:{name:'廊下',bg:'../assets/bg/corridor.webp',clip:'M420 440 L1089 440 L1095 522 L1002 528 L1002 516 L888 516 L895 750 L913 786 L891 790 L891 887 L716 887 L716 789 L683 787 L685 752 L714 752 L714 517 L422 526 Z',label:[765,493],pos:[801,653]},guest:{name:'客間',bg:'../assets/bg/house.webp',clip:'M165 315 L230 269 L264 263 L264 198 L343 198 L378 155 L464 154 L510 201 L575 202 L585 453 L428 453 L422 452 L266 456 L266 439 L228 420 L174 410 Z',label:[413,374],pos:[346,322]}};
const doors=[{id:'a',from:'hall',to:'guest',x:470,y:445,side:-1,material:'木製',initial:'closed'},{id:'b',from:'hall',to:null,x:732,y:445,side:-1,material:'木製',initial:'locked'},{id:'c',from:'hall',to:null,x:465,y:521,side:1,material:'木製',initial:'locked'},{id:'d',from:'hall',to:null,x:668,y:521,side:1,material:'木製',initial:'locked'},{id:'e',from:'hall',to:null,x:1027,y:521,side:1,material:'木製',initial:'locked'},{id:'f',from:'hall',to:null,x:1090,y:480,side:1,rot:90,material:'木製',initial:'locked'},{id:'g',from:'hall',to:null,x:714,y:666,side:1,rot:90,material:'木製',initial:'locked'},{id:'h',from:'hall',to:null,x:890,y:666,side:1,rot:90,material:'木製',initial:'locked'}];
function createState(){
 let current,known,state,checked,pose;
 function reset(){current='hall';pose={x:801,y:653,angle:0};known=new Set(['hall']);checked=new Set();state=Object.fromEntries(doors.map(d=>[d.id,d.initial]));}
 reset();
 const adjacent=d=>!!d&&(d.from===current||d.to===current);
 const facing=(a,b)=>Math.atan2(b[0]-a[0],a[1]-b[1])*180/Math.PI;
 function approach(d,room=current){
  if(room==='guest')return [d.x,400];
  if(d.id==='g')return [750,666];
  if(d.id==='h')return [854,666];
  if(d.id==='f')return [1050,480];
  return [d.x,482];
 }
 function route(id){
  const d=doors.find(x=>x.id===id);if(!adjacent(d))return null;
  const start=[pose.x,pose.y],end=approach(d),points=[start];
  const add=a=>{if(Math.hypot(a[0]-points[points.length-1][0],a[1]-points[points.length-1][1])>.1)points.push(a)};
  if(current==='hall'){
   const stemStart=start[1]>525,stemEnd=end[1]>525;
   if(stemStart&&stemEnd){add([801,start[1]]);add([801,end[1]]);}
   else {
    if(stemStart){add([801,start[1]]);add([801,482]);}else add([start[0],482]);
    if(stemEnd){add([801,482]);add([801,end[1]]);}else add([end[0],482]);
   }
  }
  add(end);
  return {points,angle:facing(end,[d.x,d.y])};
 }
 function setPose(x,y,angle){pose={x,y,angle};}

 function act(id,action){
  const d=doors.find(x=>x.id===id);if(!adjacent(d))return {ok:false,message:'ここからは操作できない。'};
  const s=state[id];
  if(action==='open'){
   if(s==='unconnected')return {ok:false,message:'この扉の先は今回の試作では未接続です。'};
   if(s==='locked'){checked.add(id);return {ok:false,message:'扉は開かない。鍵が掛かっている。',cost:1};}
   if(s==='closed'){state[id]='open';checked.add(id);if(d.to)known.add(d.to);return {ok:true,message:'扉が開いた。',cost:1};}
  }
  if(action==='close'&&s==='open'){state[id]='closed';return {ok:true,message:'扉を閉めた。',cost:1};}
  if(action==='move'&&(s==='open'||s==='broken')&&d.to){current=d.from===current?d.to:d.from;known.add(current);const at=approach(d,current);setPose(at[0],at[1],facing([d.x,d.y],at));return {ok:true,moved:true,cost:2};}
  return {ok:false,message:'今はその行動ができない。'};
 }
 return {reset,act,route,setPose,pose:()=>({...pose}),current:()=>current,room:()=>rooms[current],known:()=>[...known],visible:()=>doors.filter(d=>known.has(d.from)||known.has(d.to)),adjacent,status:id=>state[id]==='unconnected'||(state[id]==='locked'&&!checked.has(id))?'closed':state[id]};
}
const css=`
#planLayer{position:absolute;inset:0;z-index:12;display:grid;place-items:center;background:#090b0b42;animation:planFade .24s ease both}
#planLayer[hidden]{display:none!important}
@keyframes planFade{from{opacity:0}to{opacity:1}}
.plan-sheet{position:relative;width:min(90cqw,135cqh);height:min(90cqh,60cqw);max-width:none;filter:drop-shadow(0 10px 18px #000b)}
.plan-head{position:absolute;top:0;right:0;display:flex;gap:6px;z-index:2;transform:translateY(-10%);pointer-events:none}
.plan-head button,.door-top button{pointer-events:auto;background:#171913e8;color:#e2d0ad;border:1px solid #a28b66;border-radius:0;min-height:clamp(28px,8cqh,42px);font-size:clamp(12px,3.3cqh,17px);padding:3px 10px}
.plan-head .plan-close,.door-top .plan-close{min-width:34px;padding:0 8px;font-size:22px}
.plan-head button:disabled,.door-scene button:disabled{opacity:.45;pointer-events:none}
.plan-preview-toggle[aria-pressed=true]{background:#5d4935}
.plan-map{display:block;width:100%;height:100%;overflow:visible}.plan-confirm-hint{position:absolute;bottom:2.5%;right:4%;font:clamp(10px,2.8cqh,15px) serif;color:#50372b;background:#cbbda8d9;padding:4px 8px;pointer-events:none}
.plan-target{cursor:pointer;outline:none}.plan-target .hit{fill:transparent;stroke:none}
.plan-target .halo,.plan-target .select-ring{opacity:0;pointer-events:none;transition:opacity .15s}
.plan-target.active .halo,.plan-target.active .select-ring,.plan-target:focus-visible .select-ring{opacity:1}
.plan-target.active .mark,.plan-target:focus-visible .mark{stroke:#802e25;stroke-width:4.5;fill:#b79575}
.plan-target[aria-disabled=true]{opacity:.53}
.plan-sheet.map-curling{visibility:hidden}.map-curl-canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4}
#planLayer[data-view="door"]{display:block;background:#080b0d}
.door-scene{position:absolute;inset:0;isolation:isolate;overflow:hidden}
.door-scene .door-preview{position:absolute;inset:0;width:100%;height:100%;border:0;box-shadow:none}
.door-top{position:absolute;inset:0 0 auto;z-index:3;display:flex;align-items:center;justify-content:space-between;padding:2.8cqh 2.8cqw;background:linear-gradient(#080b0dcc,transparent);pointer-events:none}
.door-top .door-caption{font-size:clamp(14px,4.2cqh,22px);letter-spacing:.12em;color:#e3d6b9;text-shadow:0 2px 5px #000}
.door-top .door-nav{display:flex;gap:6px;pointer-events:auto}
.door-bottom{position:absolute;inset:auto 0 0;z-index:3;display:grid;gap:6px;padding:1.4cqh 2.8cqw 2.8cqh;pointer-events:none}
.door-bottom .door-narration{pointer-events:auto;min-height:clamp(70px,23cqh,126px);padding:2.5cqh 4cqw 3cqh;}
.door-scene .door-companion{position:absolute;right:12cqw;bottom:0;height:88cqh;max-width:33cqw;object-fit:contain;z-index:2;pointer-events:none;filter:brightness(.82) saturate(.83) drop-shadow(0 2px 8px #0008);animation:planFade .25s ease both}
.door-bottom .door-reading{animation:doorReadFade .35s .35s both;cursor:pointer}
@keyframes doorReadFade{from{opacity:0}to{opacity:1}}
.door-bottom .door-next{background:transparent;border:0;box-shadow:none;right:1.2cqw;bottom:0}
.door-bottom .plan-actions[hidden]{display:none!important}
.door-bottom .plan-actions{justify-self:end}
@media(prefers-reduced-motion:reduce){.door-bottom .door-reading{animation:none}}
.door-bottom .plan-message{margin:0;min-width:0;max-width:none;font-size:clamp(12px,3.65cqh,20px);line-height:1.55;color:#eee9df;text-shadow:0 1px 2px #000;white-space:pre-wrap;overflow-wrap:anywhere}
.plan-actions{display:flex;gap:7px;flex-wrap:nowrap;justify-content:flex-end;pointer-events:auto}
.plan-actions button{min-width:clamp(58px,12cqw,125px);min-height:clamp(34px,11cqh,49px);font-size:clamp(12px,3.7cqh,19px);padding:4px 10px;color:#ead8b1;border:1px solid #ad9369;border-radius:0;background:#1c1b18ed;box-shadow:inset 0 0 0 2px #22231b,inset 0 0 0 3px #a68c6255;white-space:nowrap}
.plan-actions button:active{background:#51432d}
@media(orientation:portrait){.plan-head button,.door-top button{min-height:24px;font-size:10px}.plan-actions{gap:4px}.plan-actions button{min-width:42px;padding:3px 5px;font-size:10px}.door-bottom .plan-message{font-size:11px}}
@media(prefers-reduced-motion:reduce){#planLayer{animation:none}}
`;
function mount(parent,model,opts){
 PreviewDoor.init();
 if(!document.getElementById('planStyle')){const style=document.createElement('style');style.id='planStyle';style.textContent=css;document.head.append(style);}
 const layer=document.createElement('div');layer.id='planLayer';layer.hidden=true;layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-label','見取り図');parent.append(layer);
 let selected=null,message='',completeView=false,walking=false,frame=0,target=null,soundPlaying=false,transitioning=false,epoch=0,planned=null,previewFrame=0,reading=false,reaction=null,reactionActive=false;
 function cancelPreview(){if(previewFrame)cancelAnimationFrame(previewFrame);previewFrame=0;planned=null;}
 function close(){epoch++;reaction=null;reactionActive=false;reading=false;transitioning=false;cancelPreview();cancelWalk();layer.hidden=true;opts.onClose?.();}
 function open(){epoch++;reaction=null;reactionActive=false;reading=false;transitioning=false;cancelPreview();cancelWalk();selected=null;message='';completeView=false;layer.hidden=false;render();paper(true);}
 function paper(opening,after){const token=epoch;transitioning=true;opts.onPaper?.(opening);Promise.resolve(opts.onMapCurl?.(layer,opening)).catch(()=>{}).then(()=>{if(token!==epoch||layer.hidden)return;transitioning=false;after?.()});}
 function dismiss(){if(walking||transitioning)return;if(layer.dataset.view==='map'){cancelPreview();paper(false,close)}else if(opts.isMapOnly?.(model.current()))open();else close();}
 function cancelWalk(){if(frame)cancelAnimationFrame(frame);frame=0;if(soundPlaying)opts.onWalkStop?.();soundPlaying=false;walking=false;target=null;}
 function withPrompt(text,context){
  const prompt=opts.onDecisionPrompt?.(context);
  return prompt?text+'\n'+prompt:text;
 }
 function arrive(id){
  paper(false,()=>{selected=id;target=null;reaction=null;reactionActive=false;reading=true;const q=doors.find(x=>x.id===id),status=model.status(id),room=model.current();message=withPrompt(PreviewDoorNarration.observe({status,reverse:room===q.to,doorId:id}),{phase:'arrival',room,doorId:id,status});opts.onNarration?.(message);render();const scene=layer.querySelector('.door-scene');if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)scene?.animate?.([{opacity:0},{opacity:1}],{duration:380,easing:'ease-out'})});
 }
 function preview(id,route){
  cancelPreview();planned=id;target=id;render();
  const trail=layer.querySelector('.plan-trail'),full=route.points.map(a=>a.join(',')).join(' ');
  trail?.setAttribute('points',full);
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){trail?.setAttribute('opacity','1');return}
  const started=performance.now(),smooth=t=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,t)));
  const tick=now=>{
   if(planned!==id||walking||layer.hidden)return;
   const e=Math.max(0,now-started);
   const alpha=e<400?smooth(e/400):e<800?1-smooth((e-400)/400):smooth((e-800)/400);
   trail?.setAttribute('opacity',String(alpha));
   if(e<1200)previewFrame=requestAnimationFrame(tick);else previewFrame=0;
  };tick(started);
 }
 function select(id){
  if(completeView||walking||transitioning)return;const route=model.route(id);if(!route)return;
  if(planned!==id){preview(id,route);return;}
  cancelPreview();
  const pts=route.points,segments=[];let length=0;
  for(let j=1;j<pts.length;j++){const a=pts[j-1],b=pts[j],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len>0){segments.push({a,b,len,start:length});length+=len}}
  const end=pts[pts.length-1];
  selected=null;target=id;message='';
  if(length<1||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   model.setPose(end[0],end[1],route.angle);target=null;arrive(id);return;
  }
  walking=true;
  // Two broad, gentle fades; the second stays visible.
  const previewMs=0,duration=Math.min(1600,Math.max(250,length*2.0)),started=performance.now();
  soundPlaying=true;opts.onWalkStart?.(duration,previewMs);
  render();
  const trail=layer.querySelector('.plan-trail'),marker=layer.querySelector('.plan-player');
  const full=pts.map(a=>a.join(',')).join(' ');
  trail?.setAttribute('points',full);
  trail?.setAttribute('opacity','1');
  const tick=now=>{
   if(!walking||layer.hidden){cancelWalk();return;}
   const elapsed=Math.max(0,now-started);
   const t=Math.min(1,(elapsed-previewMs)/duration),dist=t*length;
   const seg=segments.find(a=>dist<a.start+a.len)||segments[segments.length-1],u=Math.max(0,Math.min(1,(dist-seg.start)/seg.len));
   const x=seg.a[0]+(seg.b[0]-seg.a[0])*u,y=seg.a[1]+(seg.b[1]-seg.a[1])*u,angle=Math.atan2(seg.b[0]-seg.a[0],seg.a[1]-seg.b[1])*180/Math.PI;
   model.setPose(x,y,angle);
   marker?.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
   // Trim the travelled part. Keep the arrow at the end, and the dash phase continuous.
   const remaining=[[x,y],...segments.filter(a=>a.start+a.len>dist+.01).map(a=>a.b)];
   trail?.setAttribute('points',remaining.map(a=>a.join(',')).join(' '));
   trail?.setAttribute('stroke-dashoffset',String(dist%32));
   trail?.setAttribute('opacity',String(Math.min(1,(1-t)*duration/90)));
   if(t<1){frame=requestAnimationFrame(tick);return;}
   frame=0;walking=false;target=null;if(soundPlaying)opts.onWalkStop?.();soundPlaying=false;
   model.setPose(end[0],end[1],route.angle);arrive(id);
  };
  frame=requestAnimationFrame(tick);
 }
 function render(){
 const visible=model.visible(),known=model.known(),current=model.current(),d=doors.find(x=>x.id===selected),status=d?model.status(d.id):null;
 const paper='map-painted-paper.webp?v=0.4.0',painting='map-painted-full.webp?v=0.4.0';
 const revealed=known.map(id=>`<path data-room="${id}" d="${rooms[id].clip}"/>`).join('');
 const names=known.map(id=>{const r=rooms[id];return `<text x="${r.label[0]}" y="${r.label[1]}" class="painted-room-label" text-anchor="middle" font-size="39" fill="#392e25" stroke="#d1c2ad" stroke-width="10" stroke-linejoin="round" paint-order="stroke" font-family="'Yu Mincho',serif" font-weight="600">${r.name}</text>`}).join('');
 const marks=visible.map(q=>{
  const st=model.status(q.id),adj=model.adjacent(q),active=(selected===q.id||target===q.id);
  const geom=st==='open'?'<circle class="mark" r="11" fill="#d5c6af" stroke="#744234" stroke-width="4"/><path d="M-5 0L-1 5 7 -5" stroke="#744234" stroke-width="3" fill="none"/>':'<rect class="mark" x="-24" y="-8" width="48" height="16" rx="1" fill="#9a8b77" stroke="#43392d" stroke-width="3.5"/><path d="M-17 -4V4M-6 -4V4M6 -4V4M17 -4V4" stroke="#584a39" stroke-width="1.8"/>';
  const lock=st==='locked'?'<g transform="translate(0,-37)" stroke="#5c4031" stroke-width="3.5"><path d="M-12 -2V-14A12 12 0 0 1 12 -14V-2" fill="none"/><rect x="-18" y="-2" width="36" height="26" rx="4" fill="#b29a78"/><path d="M0 5V17"/></g>':'';
  return `<g class="plan-target${active?' active':''}" data-door="${q.id}" transform="translate(${q.x} ${q.y}) rotate(${q.rot||0})" role="button" tabindex="${adj?0:-1}" aria-disabled="${!adj}" aria-label="${st==='locked'?'施錠された扉':st==='open'?'開いた扉':'閉じた扉'} ${q.id.toUpperCase()}"><ellipse class="halo" rx="55" ry="34" fill="url(#plHalo)"/><rect class="select-ring" x="-36" y="-21" width="72" height="42" rx="8" fill="none" stroke="#7d2e23" stroke-width="4" stroke-dasharray="10 5"/>${geom}${lock}<rect class="hit" x="-53" y="-35" width="106" height="70"/></g>`;
 }).join('');
 const pos=model.pose();
 const other=d?rooms[current===d.from?d.to:d.from]:null;
 const doorArt=d?PreviewDoor.html({open:status==='open',room:other?.bg||'',reverse:current===d.to}):'';
 const label=walking?'移動中…':completeView?'完成図（試作）':d?(status==='locked'?'施錠された扉':status==='open'?'開いた扉':'閉じた扉'):'扉を選択';
 const desc=walking?'':completeView?'美術確認用の全体図です。探索の発見状態には反映されません。':message||(d?PreviewDoorNarration.observe({status,reverse:current===d.to,doorId:d.id}):'地図上の扉をタップしてください。');
 const actions=!walking&&!completeView&&d?(status==='open'?[['move','移動する'],['close','閉める'],['skill','技能']]:[['open','開ける'],['skill','技能']]):[];
 const atDoor=!!d&&!walking&&!completeView;
 layer.dataset.view=atDoor?'door':'map';
 if(atDoor){
  layer.innerHTML=`<div class="door-scene">${doorArt}${reactionActive&&reaction?.portrait?'<img class="door-companion" alt="" src="'+reaction.portrait+'">':''}<header class="door-top"><span class="door-caption">扉の前</span><div class="door-nav"><button type="button" class="door-return">戻る</button>${opts.isMapOnly?.(current)?'':'<button type="button" class="plan-close" aria-label="閉じる">×</button>'}</div></header><footer class="door-bottom"><div class="plan-actions" ${reading?'hidden':''}>${actions.map(a=>'<button type="button" data-action="'+a[0]+'">'+a[1]+'</button>').join('')}</div><div class="message door-narration${reading?' door-reading':''}" aria-live="polite"><svg class="window-frame" viewBox="0 0 1446 145" preserveAspectRatio="none" aria-hidden="true"><path d="M1 14Q15 14 15 1H1431Q1431 14 1445 14V131Q1431 131 1431 144H15Q15 131 1 131Z" fill="#141311" fill-opacity=".84" stroke="#b3a17d" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg><div class="speaker door-speaker" ${reactionActive?'':'hidden'}><svg viewBox="0 0 244 52" preserveAspectRatio="none" aria-hidden="true"><path d="M1 26 19 1H224L243 26 224 51H19Z" fill="#292724" stroke="#b3a17d" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg><span class="door-speaker-name"></span></div><div class="copy plan-message"></div><button type="button" class="next door-next" aria-label="文章を進める" ${reading?'':'hidden'}>▼</button></div></footer></div>`;
 }else{
  layer.innerHTML=`<div class="plan-sheet"><header class="plan-head"><button type="button" class="plan-preview-toggle" ${walking?'disabled':''} aria-pressed="${completeView}">${completeView?'探索図':'完成図'}</button><button type="button" class="plan-close" ${walking?'disabled':''} aria-label="閉じる">×</button></header><svg class="plan-map" viewBox="0 0 1536 1024" aria-label="見取り図"><defs><clipPath id="paintedReveal" clipPathUnits="userSpaceOnUse">${revealed}</clipPath><marker id="plRouteArrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="4.5" markerHeight="4.5" orient="auto" markerUnits="strokeWidth"><path d="M1 1L11 6 1 11 3.5 6Z" fill="#a12c24"/></marker><radialGradient id="plHalo"><stop stop-color="#9b291b" stop-opacity=".28"/><stop offset="1" stop-color="#9b291b" stop-opacity="0"/></radialGradient></defs><rect width="1536" height="1024" fill="#cbbda8"/><image href="${completeView?painting:paper}" width="1536" height="1024" preserveAspectRatio="none"/>${completeView?'':`<image href="${painting}" width="1536" height="1024" preserveAspectRatio="none" clip-path="url(#paintedReveal)" />${names}<polyline class="plan-trail" points="" opacity="0" fill="none" stroke="#a12c24" stroke-width="8" stroke-dasharray="13 19" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#plRouteArrow)" pointer-events="none"/>${marks}<g class="plan-player" transform="translate(${pos.x} ${pos.y}) rotate(${pos.angle})" pointer-events="none"><circle r="22" fill="#7e302126" stroke="#7e3021" stroke-width="4"/><circle r="10" fill="#7e3021" stroke="#dfd1bb" stroke-width="2"/><path d="M0 -39 L-10 -24 L10 -24 Z" fill="#7e3021" stroke="#dfd1bb" stroke-width="2" stroke-linejoin="round"/></g>`}<text x="78" y="960" font-size="39" font-family="'Yu Mincho',serif" font-weight="600" fill="#49382e" stroke="#d3c5af" stroke-width="5" paint-order="stroke">1F　｜　${rooms[current].name}</text></svg>${!completeView&&!walking&&planned?'<span class="plan-confirm-hint">もう一度タップして移動</span>':''}</div>`;
 }
 const messageEl=layer.querySelector('.plan-message');if(messageEl)messageEl.textContent=reactionActive?reaction.text:desc;
 const nameEl=layer.querySelector('.door-speaker-name');if(nameEl&&reactionActive)nameEl.textContent=reaction.speaker;
 const next=layer.querySelector('.door-next');
 const finishReading=()=>{if(!reading||transitioning)return;if(reaction&&!reactionActive){reactionActive=true;opts.onNarration?.(reaction.speaker+'：'+reaction.text);render();return}reading=false;const choices=layer.querySelector('.plan-actions'),narration=layer.querySelector('.door-narration');if(choices)choices.hidden=false;if(next)next.hidden=true;narration?.classList.remove('door-reading');choices?.animate?.([{opacity:0},{opacity:1}],{duration:240,easing:'ease-out'});};
 if(next)next.onclick=finishReading;
 const scene=layer.querySelector('.door-scene');if(scene)scene.onclick=e=>{if(!e.target.closest('button'))finishReading()};
 const closeButton=layer.querySelector('.plan-close');if(closeButton)closeButton.onclick=dismiss;
 const toggle=layer.querySelector('.plan-preview-toggle');if(toggle)toggle.onclick=()=>{if(walking||transitioning)return;cancelPreview();target=null;completeView=!completeView;selected=null;message='';render()};
 const back=layer.querySelector('.door-return');if(back)back.onclick=()=>{if(transitioning)return;open()};
 layer.querySelectorAll('[data-door]').forEach(el=>{el.onclick=()=>select(el.dataset.door);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(el.dataset.door)}}});
 layer.querySelectorAll('[data-action]').forEach(el=>el.onclick=async()=>{
  if(!d||walking||transitioning||reading)return;
  const action=el.dataset.action;
  if(action==='skill'){opts.onSkill?.(d.id);return}
  const token=epoch,stage=layer.querySelector('.door-stage');
  transitioning=true;layer.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   if(action==='move'&&status==='open'){
    let moved=false;opts.onEnterStart?.();await PreviewDoor.enter(stage,parent,()=>{if(token!==epoch)return;const res=model.act(d.id,action);if(res.cost)opts.onTime?.(res.cost);if(res.moved){close();moved=true;opts.onMove?.(model.room());}});if(moved)opts.onMoveComplete?.(model.room());
   }else{
    const res=model.act(d.id,action);
    if(res.cost)opts.onTime?.(res.cost);
    if(res.ok&&(action==='open'||action==='close'))await PreviewDoor.swing(stage,action);
    else if(action==='open'&&model.status(d.id)==='locked')await PreviewDoor.swing(stage,'locked');
    if(token===epoch){const status=model.status(d.id);reaction=opts.onDoorReaction?.({room:current,doorId:d.id,action,status,ok:res.ok})||null;reactionActive=false;message=PreviewDoorNarration.result(action,res,status,current===d.to,d.id);if(message){if(!reaction&&res.ok)message=withPrompt(message,{phase:action,room:current,doorId:d.id,status});reading=true;opts.onNarration?.(message);}}
   }
  }finally{if(action==='move')opts.onEnterStop?.();if(token===epoch){transitioning=false;render()}}
 });
 }
 layer.addEventListener('click',e=>{e.stopPropagation();if(e.target===layer&&layer.dataset.view==='map')dismiss()});
 return {open,close,isOpen:()=>!layer.hidden,canReadLog:()=>!layer.hidden&&layer.dataset.view==='door'&&!walking&&!transitioning,showMessage:t=>{reaction=null;reactionActive=false;message=t;reading=true;if(!walking&&!transitioning)render()},refresh:render};
}
window.PreviewFloorPlan={VERSION,createState,mount};
})();
