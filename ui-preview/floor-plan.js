(function(){
'use strict';
const VERSION='0.1.0';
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
 const furniture='<g fill="none" stroke="#958568"><rect x="60" y="37" width="80" height="24" rx="3"/><path d="M68 37V56H132V37M90 37V56M110 37V56"/><rect x="62" y="75" width="26" height="45" rx="4"/><rect x="100" y="80" width="43" height="29" rx="8"/><path d="M115 21H180M115 26H180"/></g>';
 const roomRects=known.map(id=>{const r=rooms[id],a=r.rect;return `<rect x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" fill="${id===current?'#b29a6029':'#9b875614'}" stroke="#beab82" stroke-width="3"/><rect x="${a[0]+5}" y="${a[1]+5}" width="${a[2]-10}" height="${a[3]-10}" fill="none" stroke="#847654" stroke-width=".9"/>${id==='guest'?furniture:''}<text x="${id==='guest'?195:260}" y="${id==='guest'?80:192}" text-anchor="middle" font-size="18" fill="#e1cfab">${r.name}</text>`}).join('');
 const marks=visible.map(q=>{
 const s=model.status(q.id),adj=model.adjacent(q),active=selected===q.id;
 const geom=s==='open'?`<path d="M-17 0H17" stroke="#33352a" stroke-width="6"/><path d="M-17 0V${q.side*34}M17 0A34 34 0 0 ${q.side===-1?0:1} -17 ${q.side*34}" stroke="#dac08d" stroke-width="1.5" fill="none"/><circle class="mark" r="5" fill="#9d865b" stroke="#c9b17f"/>`:`<rect class="mark" x="-17" y="-5" width="34" height="10" rx="1" fill="#785b3a" stroke="#c9b17f" stroke-width="1.5"/><path d="M-11 -3V3M-4 -3V3M4 -3V3M11 -3V3" stroke="#c6ab79" stroke-width=".8"/>`;
 const lock=s==='locked'?'<g transform="translate(0,-22)" stroke="#d2b782" stroke-width="1.6"><path d="M-6 -1V-7A6 6 0 0 1 6 -7V-1" fill="none"/><rect x="-9" y="-1" width="18" height="13" rx="2" fill="#826746"/><path d="M0 3V8"/></g>':'';
 return `<g class="plan-target${active?' active':''}" data-door="${q.id}" transform="translate(${q.x} ${q.y})" role="button" tabindex="${adj?0:-1}" aria-disabled="${!adj}" aria-label="${s==='locked'?'施錠された扉':s==='open'?'開いた扉':'閉じた扉'} ${q.id.toUpperCase()}"><circle class="halo" r="30" fill="url(#plHalo)"/>${geom}${lock}<rect class="hit" x="-33" y="-31" width="66" height="62"/></g>`;
 }).join('');
 const pos=current==='hall'?[77,187]:[173,115];
 const label=d?(status==='locked'?'施錠された扉':status==='open'?'開いた扉':'閉じた扉'):'扉を選択';
 const desc=message||(d?(status==='locked'?'鍵が掛かっている。':status==='open'?'通行できる。':d.material+'の扉。'):'地図上の扉をタップしてください。');
 const actions=d?(status==='open'?[['move','移動する'],['close','閉める'],['skill','技能']]:[['open','開ける'],['skill','技能']]):[];
 layer.innerHTML=`<div class="plan-sheet"><header class="plan-head"><div class="plan-title"><small>ARCHITECTURAL PLAN</small><strong>旧邸宅</strong></div><span class="plan-floor">1F</span><button type="button" class="plan-close" aria-label="閉じる">×</button></header><div class="plan-main"><div class="plan-left"><svg class="plan-map" viewBox="0 0 520 285" aria-label="見取り図"><defs><pattern id="plGrid" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" stroke="#c3ad79" stroke-opacity=".10" fill="none"/></pattern><radialGradient id="plHalo"><stop stop-color="#f6d58b" stop-opacity=".35"/><stop offset="1" stop-color="#f6d58b" stop-opacity="0"/></radialGradient></defs><rect width="520" height="285" fill="url(#plGrid)"/><g stroke="#8e7d5e" fill="none"><path d="M9 24V9H24M496 9H511V24M9 261V276H24M496 276H511V261"/><circle cx="482" cy="42" r="16"/><path d="M482 23L487 42 482 61 477 42Z" fill="#9b8760"/></g><text x="482" y="18" font-size="10" fill="#b7a581" text-anchor="middle">N</text>${roomRects}<path d="M48 187H22" stroke="#c0a97b" stroke-width="2"/><text x="22" y="213" font-size="12" fill="#b7a581">入口</text><circle cx="${pos[0]}" cy="${pos[1]}" r="13" fill="url(#plHalo)"/><circle cx="${pos[0]}" cy="${pos[1]}" r="8" fill="#25271e" stroke="#f1d39a" stroke-width="1.5"/><circle cx="${pos[0]}" cy="${pos[1]}" r="3.5" fill="#f1d39a"/>${marks}</svg><div class="plan-foot"><span>現在地：${rooms[current].name}</span><span>● 現在地　▱ 扉</span></div></div><section class="plan-right"><h2 class="plan-label">${label}</h2>${d?art(status,d.material):'<div class="plan-doorart" aria-hidden="true"></div>'}<p class="plan-message" aria-live="polite"></p><div class="plan-actions">${actions.map(a=>'<button type="button" data-action="'+a[0]+'">'+a[1]+'</button>').join('')}</div></section></div></div>`;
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
