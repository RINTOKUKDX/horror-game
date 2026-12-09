(function(){
'use strict';
const VERSION='0.6.0';
const rooms={hall:{name:'廊下',bg:'../assets/bg/corridor.webp',clip:'M420 440 L1089 440 L1095 522 L1002 528 L1002 516 L888 516 L895 750 L913 786 L891 790 L891 887 L716 887 L716 789 L683 787 L685 752 L714 752 L714 517 L422 526 Z',label:[765,493],pos:[801,653]},guest:{name:'客間',bg:'../assets/bg/house.webp',clip:'M165 315 L230 269 L264 263 L264 198 L343 198 L378 155 L464 154 L510 201 L575 202 L585 453 L428 453 L422 452 L266 456 L266 439 L228 420 L174 410 Z',label:[413,374],pos:[346,322]}};
const doors=[{id:'a',from:'hall',to:'guest',x:470,y:445,side:-1,material:'木製',initial:'closed'},{id:'b',from:'hall',to:null,x:732,y:445,side:-1,material:'木製',initial:'locked'},{id:'c',from:'hall',to:null,x:465,y:521,side:1,material:'木製',initial:'locked'},{id:'d',from:'hall',to:null,x:668,y:521,side:1,material:'木製',initial:'unconnected'},{id:'e',from:'hall',to:null,x:1027,y:521,side:1,material:'木製',initial:'unconnected'},{id:'f',from:'hall',to:null,x:1090,y:480,side:1,rot:90,material:'木製',initial:'unconnected'},{id:'g',from:'hall',to:null,x:714,y:666,side:1,rot:90,material:'木製',initial:'unconnected'},{id:'h',from:'hall',to:null,x:890,y:666,side:1,rot:90,material:'木製',initial:'unconnected'}];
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
#planLayer{position:absolute;inset:0;z-index:12;background:#090b09bd;display:grid;place-items:center;padding:max(7px,2cqh) max(10px,2cqw);animation:planFade .24s ease both}
#planLayer[hidden]{display:none!important}@keyframes planFade{from{opacity:0}to{opacity:1}}
.plan-sheet{width:100%;height:100%;max-width:1100px;display:grid;grid-template-rows:auto minmax(0,1fr);position:relative;overflow:hidden;color:#ddcba7;background:radial-gradient(ellipse at 25% 30%,#48413360,transparent 64%),repeating-linear-gradient(0deg,#a8946810 0 1px,transparent 1px 5px),linear-gradient(120deg,#2e2d24,#1b211c 58%,#181b16);border:1px solid #9b845b;box-shadow:0 0 0 2px #171912,0 0 0 3px #695a40,0 12px 45px #000b,inset 0 0 50px #07090599;padding:clamp(8px,2cqh,16px);gap:7px}
.plan-sheet:before{content:"";position:absolute;inset:4px;border:1px solid #a48d5d55;pointer-events:none}
.plan-head{display:flex;align-items:center;gap:12px;border-bottom:1px solid #89734b88;padding:0 3px 7px}
.plan-title{flex:1;min-width:0}.plan-title small{display:block;font:10px Georgia,serif;letter-spacing:.25em;color:#b9a47b}.plan-title strong{font-size:clamp(16px,3.8cqh,25px);letter-spacing:.13em}.plan-floor{font:15px Georgia,serif;border:1px solid #9b8259;padding:5px 12px;color:#dfc99d}
.plan-close{background:transparent!important;border:0!important;min-height:32px!important;padding:0 9px!important;font-size:25px!important;color:#cfb98b!important}
.plan-main{min-height:0;display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);gap:clamp(8px,2cqw,20px)}
.plan-left{min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:4px}
.plan-map{flex:1;min-height:0;width:100%;height:100%;display:block}
.plan-foot{display:flex;justify-content:space-between;gap:4px;font-size:clamp(10px,2.7cqh,14px);color:#b5a485;white-space:nowrap}
.plan-right{border-left:1px solid #8c79564d;padding-left:clamp(8px,2cqw,16px);display:flex;flex-direction:column;gap:6px;min-height:0;min-width:0;overflow:auto}
.plan-label{font-size:clamp(13px,4cqh,22px);letter-spacing:.1em;font-weight:600;margin:0}
.plan-doorart{min-height:35px;flex:1;display:block;width:100%;height:100%;max-height:45cqh;border:1px solid #86704a;background:#0e100d}
.plan-message{min-height:2.8em;font-size:clamp(11px,3.2cqh,16px);line-height:1.4;color:#c9bda3;margin:0}
.plan-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.plan-actions button{min-height:clamp(30px,10cqh,46px);font-size:clamp(12px,3.6cqh,18px);border:1px solid #aa9163;border-radius:0;background:#29271fe8;box-shadow:inset 0 0 0 3px #22251c,inset 0 0 0 4px #8e785255;color:#e7d3a9;padding:2px 4px}
.plan-target{cursor:pointer;outline:none}.plan-target .hit{fill:transparent;stroke:none}.plan-target.active .mark,.plan-target:focus-visible .mark{stroke:#ffe4a4;stroke-width:2.8;fill:#b49a5d}.plan-target.active .halo{opacity:1}.plan-target .halo{opacity:0;transition:opacity .18s;pointer-events:none}.plan-target[aria-disabled=true]{cursor:default;opacity:.5}
@media(orientation:portrait){.plan-sheet{padding:6px;gap:3px}.plan-head{padding-bottom:3px}.plan-title small{font-size:7px}.plan-title strong{font-size:14px}.plan-main{gap:6px}.plan-right{gap:3px;padding-left:6px}.plan-message{font-size:10px}.plan-actions button{min-height:24px;font-size:10px}.plan-foot{font-size:9px}.plan-doorart{max-height:40cqh}}
@media(prefers-reduced-motion:reduce){#planLayer{animation:none}}

/* Illustrated paper is independent of the room discovery data. */
#planLayer{padding:max(9px,2.5cqh) max(12px,2.5cqw);background:radial-gradient(ellipse at 45% 50%,#171811c9,#090b0bed);backdrop-filter:blur(3px)}
.plan-sheet{max-width:1280px;grid-template-rows:minmax(0,1fr);padding:0;gap:0;overflow:visible;border:0;background:none;box-shadow:none;color:#dac7a4}
.plan-sheet:before{display:none}
.plan-head{position:absolute;right:0;top:0;width:31%;justify-content:flex-end;padding:0;border:0;gap:8px;z-index:1;pointer-events:none}
.plan-head .plan-title,.plan-head .plan-floor{display:none}
.plan-head .plan-close{pointer-events:auto;min-width:40px!important;background:#161712ed!important;border:1px solid #9c86625e!important;border-radius:0!important;min-height:34px!important}
.plan-main{grid-template-columns:minmax(0,2.07fr) minmax(0,1fr);gap:clamp(10px,2.1cqw,22px);height:100%;align-items:stretch}
.plan-left{position:relative;justify-content:center;gap:0;filter:drop-shadow(0 8px 12px #000b)}
.plan-map{flex:initial;height:100%;width:100%;overflow:visible}
.plan-foot{display:none}
.plan-right{position:relative;background:linear-gradient(150deg,#353026f2,#171913f9 64%);box-shadow:0 8px 20px #0009,inset 0 0 25px #0a0b09;align-self:stretch;border:1px solid #8f7955;padding:clamp(8px,2.4cqh,16px);padding-top:clamp(14px,4cqh,24px);gap:clamp(4px,1.5cqh,9px);overflow:auto;min-height:0}
.plan-right:before{content:"";position:absolute;inset:4px;border:1px solid #a58d5c35;pointer-events:none}
.plan-label{font-size:clamp(14px,4.6cqh,23px);line-height:1.25;color:#dfc89d;letter-spacing:.12em;padding-right:30px;border-bottom:1px solid #9d845944;padding-bottom:5px}
.plan-doorart{width:100%;min-height:40px;max-height:none;object-fit:contain;background:#11130e;box-shadow:0 0 0 2px #10110e,inset 0 0 15px #0008;flex:1 1 0}
.plan-message{color:#d2c3a8;font-size:clamp(11px,3.15cqh,16px);min-height:2.8em;line-height:1.4}
.plan-actions{gap:6px}
.plan-actions button{background:linear-gradient(180deg,#332d22,#171a15);color:#ead8b1;border-color:#ad9369;box-shadow:inset 0 0 0 2px #22231b,inset 0 0 0 3px #a68c6255;letter-spacing:.05em;min-height:clamp(31px,10.5cqh,45px)}
.plan-actions button:active{background:#51432d}
.plan-target.active .mark,.plan-target:focus-visible .mark{stroke:#74271f;stroke-width:2.6;fill:#bd8563}
.plan-target .select-ring{opacity:0;pointer-events:none;transition:opacity .15s}
.plan-target.active .select-ring,.plan-target:focus-visible .select-ring{opacity:1}
.plan-target[aria-disabled=true]{opacity:.53}
@media(orientation:portrait){#planLayer{padding:5px 6px}.plan-main{gap:6px}.plan-head .plan-close{min-height:24px!important;min-width:25px!important;font-size:19px!important}.plan-right{padding:6px;gap:3px}.plan-label{font-size:12px;padding-right:20px}.plan-message{font-size:10px}.plan-actions button{font-size:10px;min-height:24px}}

/* High resolution illustrated plan. Only selection and state markers are program drawn. */
.plan-head{width:auto;right:0;top:0;gap:5px}
.plan-preview-toggle{pointer-events:auto;background:#191a15ed!important;color:#e0cba6!important;border:1px solid #9c866280!important;border-radius:0!important;min-height:34px;padding:3px 10px!important;font-size:clamp(11px,3.1cqh,15px)!important}
.plan-preview-toggle[aria-pressed=true]{background:#5d4935!important}
.plan-label{padding-right:0;padding-top:26px}
.plan-map .plan-target.active .mark,.plan-map .plan-target:focus-visible .mark{stroke:#802e25;stroke-width:4.5;fill:#b79575}
.plan-map .plan-target .select-ring{stroke-width:4}
@media(orientation:portrait){.plan-preview-toggle{min-height:24px;font-size:10px!important}.plan-label{padding-top:20px}}

.plan-preview-toggle:disabled,.plan-close:disabled{opacity:.4;pointer-events:none}
.plan-right .plan-doorart{animation:planFade .24s ease both}
@media(prefers-reduced-motion:reduce){.plan-right .plan-doorart{animation:none}}
`;
function art(status,material){
 const metal=material==='鉄製';
 const closed=`<rect x="85" y="23" width="90" height="134" fill="url(#plWood)" stroke="#9d8255"/><rect x="85" y="23" width="90" height="134" fill="url(#plGrain)"/><path d="M95 33H165V86H95ZM95 98H165V147H95Z" fill="#322b20" fill-opacity=".5" stroke="#a0875b" stroke-width="1.5"/><path d="M100 38H160V81H100ZM100 103H160V142H100Z" fill="none" stroke="#1d1a14"/><circle cx="163" cy="92" r="4" fill="#b4a075" stroke="#322619"/><path d="M163 99V104" stroke="#1f1b12" stroke-width="2"/>`;
 const opened=`<path d="M85 23L116 35V145L85 157Z" fill="url(#plWood)" stroke="#aa8b5e"/><path d="M91 36L110 43V87L91 83ZM91 91L110 96V137L91 146Z" fill="#32271c" stroke="#947a52"/><circle cx="110" cy="91" r="3" fill="#c2a06b"/>`;
 return `<svg class="plan-doorart" viewBox="0 0 260 180" preserveAspectRatio="xMidYMid meet" role="img" aria-label="扉の試作用イラスト"><defs><linearGradient id="plWall" x2="1" y2="1"><stop stop-color="#4a4537"/><stop offset="1" stop-color="#131812"/></linearGradient><linearGradient id="plWood"><stop stop-color="${metal?'#3d4644':'#35271c'}"/><stop offset=".48" stop-color="${metal?'#68716a':'#695035'}"/><stop offset="1" stop-color="#251d16"/></linearGradient><radialGradient id="plShade"><stop offset=".15" stop-color="#080b08" stop-opacity="0"/><stop offset="1" stop-color="#070907" stop-opacity=".85"/></radialGradient><pattern id="plGrain" width="9" height="31" patternUnits="userSpaceOnUse"><path d="M2 0Q5 8 2 18T2 31M7 0V31" stroke="#c4aa76" stroke-opacity=".09" fill="none"/></pattern></defs><rect width="260" height="180" fill="url(#plWall)"/><path d="M0 149L76 140H186L260 149V180H0Z" fill="#352d20"/><path d="M0 153L260 153M14 180L93 145M246 180L165 145" stroke="#776445" stroke-opacity=".5" fill="none"/><path d="M77 157V15H183V157" stroke="#211b14" stroke-width="15" fill="none"/><path d="M77 157V15H183V157" stroke="#8c7651" stroke-width="2" fill="none"/><rect x="85" y="23" width="90" height="134" fill="#090d0a"/>${status==='open'?opened:closed}<rect width="260" height="180" fill="url(#plShade)" pointer-events="none"/></svg>`;
}
function mount(parent,model,opts){
 if(!document.getElementById('planStyle')){const style=document.createElement('style');style.id='planStyle';style.textContent=css;document.head.append(style);}
 const layer=document.createElement('div');layer.id='planLayer';layer.hidden=true;layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-label','見取り図');parent.append(layer);
 let selected=null,message='',completeView=false,walking=false,frame=0,target=null,soundPlaying=false;
 function close(){cancelWalk();layer.hidden=true;opts.onClose?.();}
 function open(){cancelWalk();selected=null;message='';completeView=false;layer.hidden=false;render();}
 function cancelWalk(){if(frame)cancelAnimationFrame(frame);frame=0;if(soundPlaying)opts.onWalkStop?.();soundPlaying=false;walking=false;target=null;}
 function select(id){
  if(completeView||walking)return;const route=model.route(id);if(!route)return;
  const pts=route.points,segments=[];let length=0;
  for(let j=1;j<pts.length;j++){const a=pts[j-1],b=pts[j],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len>0){segments.push({a,b,len,start:length});length+=len}}
  const end=pts[pts.length-1];
  selected=null;target=id;message='';
  if(length<1||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   model.setPose(end[0],end[1],route.angle);selected=id;target=null;render();return;
  }
  walking=true;opts.onWalkPrepare?.();render();
  // Two soft pulses: fade in, fade out, fade in and remain visible.
  const previewMs=600,duration=Math.min(1600,Math.max(250,length*2.0)),started=performance.now();
  const trail=layer.querySelector('.plan-trail'),marker=layer.querySelector('.plan-player');
  const full=pts.map(a=>a.join(',')).join(' ');
  trail?.setAttribute('points',full);
  trail?.setAttribute('opacity','0');
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  const tick=now=>{
   if(!walking||layer.hidden){cancelWalk();return;}
   const elapsed=Math.max(0,now-started);
   if(elapsed<previewMs){
    const alpha=elapsed<200?smooth(elapsed/200):elapsed<400?1-smooth((elapsed-200)/200):smooth((elapsed-400)/200);
    trail?.setAttribute('opacity',String(alpha));
    frame=requestAnimationFrame(tick);return;
   }
   if(!soundPlaying){soundPlaying=true;opts.onWalkStart?.(Math.max(0,duration-(elapsed-previewMs)));}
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
   model.setPose(end[0],end[1],route.angle);selected=id;render();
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
 const label=walking?'移動中…':completeView?'完成図（試作）':d?(status==='locked'?'施錠された扉':status==='open'?'開いた扉':'閉じた扉'):'扉を選択';
 const desc=walking?'':completeView?'美術確認用の全体図です。探索の発見状態には反映されません。':message||(d?(status==='locked'?'鍵が掛かっている。':status==='open'?'通行できる。':d.material+'の扉。'):'地図上の扉をタップしてください。');
 const actions=!walking&&!completeView&&d?(status==='open'?[['move','移動する'],['close','閉める'],['skill','技能']]:[['open','開ける'],['skill','技能']]):[];
 layer.innerHTML=`<div class="plan-sheet"><header class="plan-head"><button type="button" class="plan-preview-toggle" ${walking?'disabled':''} aria-pressed="${completeView}">${completeView?'探索図':'完成図'}</button><button type="button" class="plan-close" ${walking?'disabled':''} aria-label="閉じる">×</button></header><div class="plan-main"><div class="plan-left"><svg class="plan-map" viewBox="0 0 1536 1024" aria-label="見取り図"><defs><clipPath id="paintedReveal" clipPathUnits="userSpaceOnUse">${revealed}</clipPath><marker id="plRouteArrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="4.5" markerHeight="4.5" orient="auto" markerUnits="strokeWidth"><path d="M1 1L11 6 1 11 3.5 6Z" fill="#a12c24"/></marker><radialGradient id="plHalo"><stop stop-color="#9b291b" stop-opacity=".28"/><stop offset="1" stop-color="#9b291b" stop-opacity="0"/></radialGradient></defs><rect width="1536" height="1024" fill="#cbbda8"/><image href="${completeView?painting:paper}" width="1536" height="1024" preserveAspectRatio="none"/>${completeView?'':`<image href="${painting}" width="1536" height="1024" preserveAspectRatio="none" clip-path="url(#paintedReveal)" />${names}<polyline class="plan-trail" points="" opacity="0" fill="none" stroke="#a12c24" stroke-width="8" stroke-dasharray="13 19" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#plRouteArrow)" pointer-events="none"/>${marks}<g class="plan-player" transform="translate(${pos.x} ${pos.y}) rotate(${pos.angle})" pointer-events="none"><circle r="22" fill="#7e302126" stroke="#7e3021" stroke-width="4"/><circle r="10" fill="#7e3021" stroke="#dfd1bb" stroke-width="2"/><path d="M0 -39 L-10 -24 L10 -24 Z" fill="#7e3021" stroke="#dfd1bb" stroke-width="2" stroke-linejoin="round"/></g>`}<text x="78" y="960" font-size="39" font-family="'Yu Mincho',serif" font-weight="600" fill="#49382e" stroke="#d3c5af" stroke-width="5" paint-order="stroke">1F　｜　${rooms[current].name}</text></svg></div><section class="plan-right"><h2 class="plan-label">${label}</h2>${!walking&&!completeView&&d?art(status,d.material):'<div class="plan-doorart" style="display:grid;place-items:center;color:#a99775;font-family:serif;letter-spacing:.16em;min-height:40px" aria-hidden="true"><span style="font-size:clamp(12px,3cqh,16px);opacity:.7">見取り図</span></div>'}<p class="plan-message" aria-live="polite"></p><div class="plan-actions">${actions.map(a=>'<button type="button" data-action="'+a[0]+'">'+a[1]+'</button>').join('')}</div></section></div></div>`;
 layer.querySelector('.plan-message').textContent=desc;
 layer.querySelector('.plan-close').onclick=()=>{if(!walking)close()};
 layer.querySelector('.plan-preview-toggle').onclick=()=>{if(walking)return;completeView=!completeView;selected=null;message='';render()};
 layer.querySelectorAll('[data-door]').forEach(el=>{el.onclick=()=>select(el.dataset.door);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(el.dataset.door)}}});
 layer.querySelectorAll('[data-action]').forEach(el=>el.onclick=()=>{if(!d)return;const action=el.dataset.action;if(action==='skill'){opts.onSkill?.(d.id);return}const res=model.act(d.id,action);if(res.cost)opts.onTime?.(res.cost);if(res.moved){close();opts.onMove?.(model.room());return}message=res.message||'';render();});
 }
 layer.addEventListener('click',e=>{e.stopPropagation();if(e.target===layer&&!walking)close()});
 return {open,close,isOpen:()=>!layer.hidden,showMessage:t=>{message=t;render()},refresh:render};
}
window.PreviewFloorPlan={VERSION,createState,mount};
})();
