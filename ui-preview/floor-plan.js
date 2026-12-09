(function(){
'use strict';
const VERSION='0.2.0';
const rooms={hall:{name:'廊下',rect:[48,145,420,84],bg:'../assets/bg/corridor.webp'},guest:{name:'客間',rect:[48,23,208,122],bg:'../assets/bg/house.webp'}};
const doors=[{id:'a',from:'hall',to:'guest',x:148,y:145,side:-1,material:'木製',initial:'closed'},{id:'b',from:'hall',to:null,x:360,y:145,side:-1,material:'木製',initial:'locked'},{id:'c',from:'hall',to:null,x:260,y:229,side:1,material:'鉄製',initial:'locked'}];
function createState(){
 let current,known,state,checked;
 function reset(){current='hall';known=new Set(['hall']);checked=new Set();state=Object.fromEntries(doors.map(d=>[d.id,d.initial]));}
 reset();
 const adjacent=d=>!!d&&(d.from===current||d.to===current);
 function act(id,action){
  const d=doors.find(x=>x.id===id);if(!adjacent(d))return {ok:false,message:'ここからは操作できない。'};
  const s=state[id];
  if(action==='open'){
   if(s==='locked'){checked.add(id);return {ok:false,message:'扉は開かない。鍵が掛かっている。',cost:1};}
   if(s==='closed'){state[id]='open';checked.add(id);if(d.to)known.add(d.to);return {ok:true,message:'扉が開いた。',cost:1};}
  }
  if(action==='close'&&s==='open'){state[id]='closed';return {ok:true,message:'扉を閉めた。',cost:1};}
  if(action==='move'&&(s==='open'||s==='broken')&&d.to){current=d.from===current?d.to:d.from;known.add(current);return {ok:true,moved:true,cost:2};}
  return {ok:false,message:'今はその行動ができない。'};
 }
 return {reset,act,current:()=>current,room:()=>rooms[current],known:()=>[...known],visible:()=>doors.filter(d=>known.has(d.from)||known.has(d.to)),adjacent,status:id=>state[id]==='locked'&&!checked.has(id)?'closed':state[id]};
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
 let selected=null,message='';
 function close(){layer.hidden=true;opts.onClose?.();}
 function open(){selected=null;message='';layer.hidden=false;render();}
 function select(id){if(!model.adjacent(doors.find(x=>x.id===id)))return;selected=id;message='';render();}
 function render(){
 const visible=model.visible(),known=model.known(),current=model.current(),d=doors.find(x=>x.id===selected),status=d?model.status(d.id):null;
 const furniture='<g fill="none" stroke="#644d35" stroke-width="1.1" opacity=".90"><rect x="60" y="36" width="80" height="23" rx="3"/><rect x="64" y="40" width="72" height="15" rx="2"/><path d="M70 40V55M92 40V55M114 40V55M130 40V55"/><rect x="62" y="75" width="25" height="44" rx="4"/><path d="M67 80H81V114H67ZM62 83H67M62 109H67"/><rect x="100" y="79" width="45" height="29" rx="7"/><rect x="104" y="83" width="37" height="21" rx="5"/><rect x="92" y="67" width="65" height="53" stroke-dasharray="2 2" opacity=".65"/><path d="M115 22H180M115 25H180M115 28H180"/><rect x="231" y="37" width="15" height="42"/><path d="M231 44H246M231 52H246M231 60H246M231 68H246"/><rect x="221" y="103" width="23" height="25"/><circle cx="232.5" cy="115" r="7"/></g>';
 const roomRects=known.map(id=>{const r=rooms[id],a=r.rect,[x,y,w,h]=a;return `<g class="known-room" data-room="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${id===current?'#9f77452b':'#d5b47522'}" stroke="#392e23" stroke-width="4.8"/><rect x="${x+4}" y="${y+4}" width="${w-8}" height="${h-8}" fill="none" stroke="#463526" stroke-width="1.1"/><path d="M${x+4} ${y+4}H${x+w-4}V${y+h-4}H${x+4}Z M${x+8} ${y+8}V${y+h-8}H${x+w-8}V${y+8}Z" fill="url(#plHatch)" fill-rule="evenodd" opacity=".8"/><rect x="${x+8}" y="${y+8}" width="${w-16}" height="${h-16}" fill="url(#plFloor)" opacity=".56"/>${id==='guest'?furniture:''}<text x="${id==='guest'?194:260}" y="${id==='guest'?82:190}" text-anchor="middle" font-size="18" font-weight="600" fill="#3c2b1d" stroke="#ead3a6" stroke-opacity=".7" stroke-width="2.5" paint-order="stroke">${r.name}</text></g>`}).join('');
 const marks=visible.map(q=>{
 const st=model.status(q.id),adj=model.adjacent(q),active=selected===q.id;
 const geom=st==='open'?`<path d="M-17 0H17" stroke="#d9bf8b" stroke-width="10"/><path d="M-17 0V${q.side*34}M17 0A34 34 0 0 ${q.side===-1?0:1} -17 ${q.side*34}" stroke="#533c26" stroke-width="1.6" fill="none"/><circle class="mark" r="5.5" fill="#a8875d" stroke="#58402c" stroke-width="1.5"/>`:`<rect class="mark" x="-17" y="-5.5" width="34" height="11" rx=".5" fill="#b99a6b" stroke="#493627" stroke-width="2"/><path d="M-11 -3V3M-4 -3V3M4 -3V3M11 -3V3" stroke="#5c422b" stroke-width="1"/>`;
 const lock=st==='locked'?'<g transform="translate(0,-22)" stroke="#653b26" stroke-width="1.8"><path d="M-6 -1V-7A6 6 0 0 1 6 -7V-1" fill="none"/><rect x="-9" y="-1" width="18" height="13" rx="2" fill="#b48b59"/><path d="M0 3V8"/></g>':'';
 return `<g class="plan-target${active?' active':''}" data-door="${q.id}" transform="translate(${q.x} ${q.y})" role="button" tabindex="${adj?0:-1}" aria-disabled="${!adj}" aria-label="${st==='locked'?'施錠された扉':st==='open'?'開いた扉':'閉じた扉'} ${q.id.toUpperCase()}"><ellipse class="halo" rx="35" ry="25" fill="url(#plHalo)"/><rect class="select-ring" x="-27" y="-15" width="54" height="30" rx="4" fill="none" stroke="#7d2e23" stroke-width="1.7" stroke-dasharray="5 3"/>${geom}${lock}<rect class="hit" x="-33" y="-31" width="66" height="62"/></g>`;
 }).join('');
 const pos=current==='hall'?[77,187]:[173,115];
 const label=d?(status==='locked'?'施錠された扉':status==='open'?'開いた扉':'閉じた扉'):'扉を選択';
 const desc=message||(d?(status==='locked'?'鍵が掛かっている。':status==='open'?'通行できる。':d.material+'の扉。'):'地図上の扉をタップしてください。');
 const actions=d?(status==='open'?[['move','移動する'],['close','閉める'],['skill','技能']]:[['open','開ける'],['skill','技能']]):[];
 layer.innerHTML=`<div class="plan-sheet"><header class="plan-head"><div class="plan-title"><small>ARCHITECTURAL PLAN</small><strong>旧邸宅</strong></div><span class="plan-floor">1F</span><button type="button" class="plan-close" aria-label="閉じる">×</button></header><div class="plan-main"><div class="plan-left"><svg class="plan-map" viewBox="0 0 560 375" aria-label="見取り図"><defs><pattern id="plHatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 4L4 0" stroke="#423125" stroke-width=".9"/></pattern><pattern id="plFloor" width="16" height="9" patternUnits="userSpaceOnUse"><path d="M0 0H16M0 9H16M6 0V9" stroke="#8b6a43" stroke-opacity=".23" stroke-width=".6" fill="none"/></pattern><radialGradient id="plHalo"><stop stop-color="#a7331e" stop-opacity=".20"/><stop offset="1" stop-color="#a7331e" stop-opacity="0"/></radialGradient></defs><rect width="560" height="375" fill="#d7bf90" rx="2"/><image href="map-paper.webp?v=0.2.0" width="560" height="375" preserveAspectRatio="none"/><g font-family="Georgia,serif" fill="#604529"><text x="35" y="38" font-size="10.5" letter-spacing="2.3">ARCHITECTURAL SURVEY</text><text x="34" y="66" font-size="24" font-family="serif" font-weight="600" letter-spacing="3" fill="#3a291d">旧邸宅</text><path d="M33 73H223M33 76H223" stroke="#6d5137" stroke-width=".9"/><text x="524" y="42" text-anchor="end" font-size="13" letter-spacing="1.3">FIRST FLOOR</text><text x="524" y="58" text-anchor="end" font-size="10" letter-spacing="2">1F · FIELD RECORD</text></g><g transform="translate(20 70)"><g stroke="#6d5136" fill="none" opacity=".82"><circle cx="482" cy="42" r="19"/><circle cx="482" cy="42" r="13" stroke-width=".7"/><path d="M482 17V67M457 42H507M469 29L495 55M469 55L495 29" stroke-width=".7"/><path d="M482 19L487 42 482 65 477 42Z" fill="#5d452d"/><path d="M482 19V42H477Z" fill="#b99a69"/></g><text x="482" y="14" font-size="10" fill="#60462d" text-anchor="middle" font-family="Georgia,serif">N</text><text x="482" y="76" font-size="8" fill="#74583d" text-anchor="middle">S</text>${roomRects}<path d="M48 187H22" stroke="#735238" stroke-width="1.4"/><path d="M25 183L20 187 25 191" fill="none" stroke="#735238" stroke-width="1.3"/><text x="22" y="213" font-size="12" fill="#674a30" text-anchor="middle">入口</text><circle cx="${pos[0]}" cy="${pos[1]}" r="11" fill="#7f2f231a" stroke="#7b2b21" stroke-width="1.5"/><circle cx="${pos[0]}" cy="${pos[1]}" r="4.5" fill="#7b2b21"/>${marks}<g stroke="#6f5034" stroke-width=".8" fill="none" opacity=".75"><path d="M48 246V255M468 246V255M48 251H468M43 256L53 246M463 256L473 246"/><path d="M48 242V249M468 242V249"/></g></g><g fill="#543a25" font-family="serif"><path d="M34 337H526" stroke="#6e5132" stroke-width=".8"/><circle cx="45" cy="349" r="4" fill="#7c2e23"/><text x="57" y="353" font-size="13" font-weight="600">現在地：${rooms[current].name}</text><text x="526" y="352" text-anchor="end" font-size="11.5" letter-spacing=".5">確認済みの範囲のみ記録</text></g></svg><div class="plan-foot"><span>現在地：${rooms[current].name}</span><span>● 現在地　▱ 扉</span></div></div><section class="plan-right"><h2 class="plan-label">${label}</h2>${d?art(status,d.material):'<div class="plan-doorart" style="display:grid;place-items:center;color:#a99775;font-family:serif;letter-spacing:.16em;min-height:40px" aria-hidden="true"><span style="font-size:clamp(12px,3cqh,16px);opacity:.7">扉を選択</span></div>'}<p class="plan-message" aria-live="polite"></p><div class="plan-actions">${actions.map(a=>'<button type="button" data-action="'+a[0]+'">'+a[1]+'</button>').join('')}</div></section></div></div>`;
 layer.querySelector('.plan-message').textContent=desc;
 layer.querySelector('.plan-close').onclick=close;
 layer.querySelectorAll('[data-door]').forEach(el=>{el.onclick=()=>select(el.dataset.door);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(el.dataset.door)}}});
 layer.querySelectorAll('[data-action]').forEach(el=>el.onclick=()=>{if(!d)return;const action=el.dataset.action;if(action==='skill'){opts.onSkill?.(d.id);return}const res=model.act(d.id,action);if(res.cost)opts.onTime?.(res.cost);if(res.moved){close();opts.onMove?.(model.room());return}message=res.message||'';render();});
 }
 layer.addEventListener('click',e=>{e.stopPropagation();if(e.target===layer)close()});
 return {open,close,isOpen:()=>!layer.hidden,showMessage:t=>{message=t;render()},refresh:render};
}
window.PreviewFloorPlan={VERSION,createState,mount};
})();
