(function tuneFrame(apply,initial){
 'use strict';
 let port,rows=initial.map(x=>({...x})),parts=[],mode='play',start=null;
 const events=[],points=new Map(),ranges=new Map();
 const record=x=>{events.push(x.slice(0,130));if(events.length>10)events.shift()};
 const send=x=>port?.postMessage(x);
 let image='',ready=false;
 const emit=()=>send({parts,rows,events,mode,image,ready});
 const circle=document.createElement('div');
 circle.style.cssText='position:absolute;border:3px solid #ffdc69;box-shadow:0 0 0 2px #201916,inset 0 0 0 1px #201916;border-radius:50%;display:none;pointer-events:none;transform:translate(-50%,-50%)';
 const curtain=document.createElement('div'),rect=document.createElement('div'),ring=document.createElement('style');
 curtain.style.cssText='position:fixed;inset:0;z-index:2147483647;touch-action:none;background:transparent;display:none';
 rect.style.cssText='position:absolute;outline:2px solid #ffe1a5;background:#ffda7c30;display:none';
 curtain.append(rect,circle);document.documentElement.append(curtain);document.head.append(ring);
 function sel(el){
  let s='',depth=0;
  for(;el&&el!==document.body;el=el.parentElement){
   if(/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(el.id))return '#'+el.id+s;
   if(!el.parentElement||++depth>16)return '';
   s=' > '+el.localName+':nth-child('+([...el.parentElement.children].indexOf(el)+1)+')'+s;
  }
  return el?'body'+s:'';
 }
 function detail(el,x,y){
  const r=el.getBoundingClientRect();
  return {selector:sel(el),label:(el.getAttribute('aria-label')||el.getAttribute('alt')||el.id||el.innerText||el.localName).trim().slice(0,50),
   x:Math.round((x??r.x+r.width/2)*100/innerWidth),y:Math.round((y??r.y+r.height/2)*100/innerHeight)};
 }
 function pick(){
  parts=parts.filter(x=>x.selector).slice(0,12);
  ring.textContent=parts.map(x=>x.selector+'{outline:2px dashed #ffcb66!important;outline-offset:-2px}').join('\n');emit();
 }
 function draw(){
  for(const [selector,v] of ranges)if(!rows.some(r=>r.sel===selector&&r.value!==undefined)){
   const el=document.querySelector(selector);if(el?.type==='range'&&el.value!==v){el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))}
  }
  apply(rows);emit();
 }
 function rangeList(){
  return [...document.querySelectorAll('input[type=range]')].slice(0,16).flatMap(el=>{
   const selector=sel(el);if(!selector)return [];
   if(!ranges.has(selector))ranges.set(selector,el.value);
   return [{selector,label:(el.dataset.studioLabel||el.labels?.[0]?.innerText||el.getAttribute('aria-label')||el.id||'調整').trim().slice(0,22),
    min:Number(el.min||0),max:Number(el.max||100),step:Number(el.step)||1,value:Number(el.value)}];
  });
 }
 function connect(e){
  if(e.source!==parent||e.data!=='studio-tune'||!e.ports[0])return;
  window.removeEventListener('message',connect);port=e.ports[0];
  port.onmessage=({data:m})=>{
   if(m.mode){
    if(mode==='mark')window.studioReview.resume();
    image='';circle.style.display='none';rect.style.display='none';ready=false;
    if(m.mode!==mode){parts=[];ring.textContent=''}
    mode=m.mode;curtain.style.display=mode==='play'?'none':'block';points.clear();start=null;
    if(mode==='mark'){
     window.studioReview.freeze(()=>{ready=true;emit()});return;
    }
    if(mode==='screen'){parts=[detail(document.body)];pick()}
    if(mode==='play')ring.textContent='';
    send({ranges:rangeList(),mode,parts,rows,events});
   }
   if(m.rows){rows=m.rows;draw()}
   if(m.ask)emit();
  };
  rangeList();draw();send({ranges:rangeList()});
 }
 window.addEventListener('message',connect);
 window.addEventListener('error',e=>{record('エラー '+String(e.message||'読込失敗'));emit()});
 document.addEventListener('click',e=>{
  if(mode==='play'&&e.target instanceof Element){const target=detail(e.target,e.clientX,e.clientY);record('タップ '+target.selector+' ('+target.x+'%, '+target.y+'%)');emit()}
 },true);
 function mark(x,y,radius){
  if(!ready)return;
  const r=Math.max(16,Math.min(Math.min(innerWidth,innerHeight)*.4,radius));
  Object.assign(circle.style,{display:'block',left:x+'px',top:y+'px',width:2*r+'px',height:2*r+'px'});
  const target=document.elementsFromPoint(x,y).find(el=>el!==curtain&&!curtain.contains(el))||document.body;
  const p=detail(target,x,y);p.label='○ '+p.label.slice(0,36)+'（半径 '+Math.round(r)+'px）';
  parts=[p];image='';
  try{image=window.studioReview.photo(x,y,r)}catch{}
  record('指定位置 左から'+p.x+'% 上から'+p.y+'% ／ '+innerWidth+'×'+innerHeight);
  emit();
 }
 window.addEventListener('resize',()=>{if(mode==='mark'){parts=[];image='';circle.style.display='none';emit()}});
 function distance(){const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 curtain.onpointerdown=e=>{
  curtain.setPointerCapture(e.pointerId);
  const x=e.clientX,y=e.clientY;points.set(e.pointerId,{x,y});
  if(mode==='mark'){if(points.size===1)start={x,y};return}
  if(points.size===2&&start){start.distance=Math.max(1,distance());return}
  if(points.size!==1)return;
  if(mode==='pick'||mode==='multi'){
   curtain.style.pointerEvents='none';
   let el=document.elementFromPoint(x,y);curtain.style.pointerEvents='';
   el=el?.closest('button,a,input,select,[role=button]')||el;
   if(!el||el===document.documentElement)return;
   const target=detail(el,x,y);
   if(mode==='pick')parts=[target];
   else parts=parts.some(x=>x.selector===target.selector)?parts.filter(x=>x.selector!==target.selector):[...parts,target];
   pick();
  }
  start={x,y,rows:rows.map(r=>({...r}))};
 };
 curtain.onpointermove=e=>{
  if(!start||!points.has(e.pointerId))return;
  const x=e.clientX,y=e.clientY;points.set(e.pointerId,{x,y});
  if(mode==='mark'){
   const r=Math.max(16,Math.min(Math.min(innerWidth,innerHeight)*.4,Math.hypot(x-start.x,y-start.y)));
   Object.assign(circle.style,{display:'block',left:start.x+'px',top:start.y+'px',width:r*2+'px',height:r*2+'px'});return;
  }
  if(mode==='area'){
   Object.assign(rect.style,{display:'block',left:Math.min(x,start.x)+'px',top:Math.min(y,start.y)+'px',width:Math.abs(x-start.x)+'px',height:Math.abs(y-start.y)+'px'});return;
  }
  if(!parts.length||mode==='screen'||Math.hypot(x-start.x,y-start.y)<4&&!start.distance)return;
  for(const p of parts){
   const original=start.rows.find(r=>r.sel===p.selector)||{};
   let row=rows.find(r=>r.sel===p.selector);
   if(!row){row={sel:p.selector};rows.push(row)}
   if(points.size===2&&start.distance)row.scale=Math.min(500,Math.max(10,Math.round((original.scale||100)*distance()/start.distance)));
   else if(!start.distance){row.x=Math.round((original.x||0)+x-start.x);row.y=Math.round((original.y||0)+y-start.y)}
  }
  draw();
 };
 curtain.onpointerup=curtain.onpointercancel=e=>{
  if(mode==='mark'&&start&&e.type==='pointerup'&&points.size===1){
   const d=Math.hypot(e.clientX-start.x,e.clientY-start.y);
   mark(start.x,start.y,d<8?26:d);
  }
  if(mode==='area'&&start){
   const r=rect.getBoundingClientRect();rect.style.display='none';
   parts=[...document.body.querySelectorAll('button,img,canvas,svg,input,[role=button],p,span,[data-studio-part]')].filter(el=>{
    const b=el.getBoundingClientRect();return b.width&&b.height&&b.right>r.left&&b.left<r.right&&b.bottom>r.top&&b.top<r.bottom;
   }).slice(0,12).map(el=>detail(el));pick();
  }
  points.delete(e.pointerId);if(!points.size)start=null;
 };
})
