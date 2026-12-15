// Keep object adjustments separate from the game's settings and saved layout.
function selection(stage,overlay,update,id){
 const selected=new Map(),styles=new Map(),pointers=new Map();
 const sheet=document.createElement('style');document.head.append(sheet);
 const marks=document.createElement('div');
 marks.className='sr-selection';marks.setAttribute('aria-hidden','true');overlay.append(marks);
 const shown=()=>document.querySelector('#sr-history:not([hidden]) #stage')||stage;

 const surface=stage.querySelector('#scene')||stage;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const defaults=()=>({x:0,y:0,scale:100,angle:0,opacity:100});
 const identity=s=>s==='canvas.hd-cv'||/^#[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(s)||/^\.paper\.(onboard|thumb)\[data-id="e\d{1,3}"\]$/.test(s);
 const visible=n=>{
  const r=n.getBoundingClientRect(),b=overlay.getBoundingClientRect(),c=getComputedStyle(n);
  return r.width&&r.height&&c.visibility!=='hidden'&&r.bottom>b.top&&r.right>b.left&&r.top<b.bottom&&r.left<b.right;
 };
 function identify(n){
  const paper=n.closest('.paper[data-id]');
  if(paper&&!paper.classList.contains('ghost')){
   const k='.paper.'+(paper.classList.contains('onboard')?'onboard':'thumb')+'[data-id="'+paper.dataset.id+'"]';
   if(identity(k))return [k,paper];
  }
  if(n.matches('canvas.hd-cv'))return ['canvas.hd-cv',n];
  const t=n.closest('[id]');
  if(t&&t.id!=='stage'&&t.id!=='scene'&&identity('#'+t.id))return ['#'+t.id,t];
 }
 function props(k){
  if(!styles.has(k))styles.set(k,defaults());
  return styles.get(k);
 }
 // Draw above the game so opacity, clipping and overlapping cards can't hide a selection.
 function refresh(){
  if(!selected.size){if(marks.childElementCount)marks.replaceChildren();return}
  const scene=shown(),bounds=overlay.getBoundingClientRect(),boxes=[];
  for(const key of selected.keys())for(const node of scene.querySelectorAll(key)){
   const r=node.getBoundingClientRect(),s=getComputedStyle(node);
   if(!r.width||!r.height||s.visibility==='hidden'||r.right<=bounds.left||r.left>=bounds.right||r.bottom<=bounds.top||r.top>=bounds.bottom)continue;
   let angle=(parseFloat(s.rotate)||0)*Math.PI/180,w=r.width,h=r.height;
   if(s.transform!=='none'){
    const m=new DOMMatrixReadOnly(s.transform);
    if(m.is2D)angle+=Math.atan2(m.b,m.a);
   }
   if(angle&&node.offsetWidth&&node.offsetHeight){
    // Recover the rotated card's edges from its aspect ratio and screen bounds.
    const scale=(w+h)/((node.offsetWidth+node.offsetHeight)*(Math.abs(Math.cos(angle))+Math.abs(Math.sin(angle))));
    w=node.offsetWidth*scale;h=node.offsetHeight*scale;
   }
   const x=r.left-bounds.left+(r.width-w)/2,y=r.top-bounds.top+(r.height-h)/2;
   boxes.push('width:'+w+'px;height:'+h+'px;transform:translate('+x+'px,'+y+'px) rotate('+angle+'rad)');
  }
  while(marks.childElementCount>boxes.length)marks.lastChild.remove();
  for(const [i,css] of boxes.entries()){
   const box=marks.children[i]||marks.appendChild(document.createElement('span'));
   if(box.getAttribute('style')!==css)box.setAttribute('style',css);
  }
 }
 function apply(){
  const r=surface.getBoundingClientRect();
  sheet.textContent=(window.GameParts?.css||legacyStyle)([...styles],'#stage',r);
  refresh();
 }
 function save(){
  PartView.post({type:'studio-local-save',rows:[...styles]});
 }
 for(const [k,v] of window.GameParts?.data(id).objects||[])styles.set(k,{...v});
 new ResizeObserver(apply).observe(stage);apply();
 function register(pair,toggle){
  if(!pair)return;
  const [k,n]=pair;
  if(toggle&&selected.has(k))selected.delete(k);
  else selected.set(k,k==='canvas.hd-cv'?'ダイス描画全体':k==='#cv'?'戦闘の3D描画全体':(n.getAttribute('aria-label')||n.id||n.textContent||'部品').trim().slice(0,36));
 }
 function pick(a,b){
  const scene=shown();
  const l=Math.min(a.x,b.x),t=Math.min(a.y,b.y),r=Math.max(a.x,b.x),bottom=Math.max(a.y,b.y);
  if(Math.hypot(r-l,bottom-t)<7){
   let n;
   if(scene===stage)n=document.elementsFromPoint(a.x,a.y).find(n=>scene.contains(n)&&n!==scene);
   else n=[...scene.querySelectorAll('.paper[data-id],[id],canvas')].reverse().find(el=>{
    const box=el.getBoundingClientRect();
    return visible(el)&&box.left<=a.x&&box.right>=a.x&&box.top<=a.y&&box.bottom>=a.y;
   });
   if(!n)n=[...scene.querySelectorAll('canvas.hd-cv')].find(visible);
   if(n)register(identify(n),true);
  }else{
   const candidates=[...scene.querySelectorAll('.paper[data-id],button,[id],canvas,img,[data-studio-part]')].filter(n=>{
    const rect=n.getBoundingClientRect();
    return n.id!=='scene'&&n.id!=='board'&&visible(n)&&rect.right>l&&rect.left<r&&rect.bottom>t&&rect.top<bottom;
   });
   for(const n of candidates)if(!candidates.some(other=>other!==n&&n.contains(other)))register(identify(n),false);
  }
  apply();update();
 }
 let start=null,base=[],gesture,marquee;
 function metrics(){
  const [a,b]=pointers.values();
  if(!a)return null;
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,d:0};
 }
 function rebase(){
  start=metrics();base=start&&gesture==='move'?[...selected.keys()].map(k=>[k,{...(styles.get(k)||defaults())}]):[];
 }
 function clearPointers(){
  pointers.clear();start=null;marquee?.remove();marquee=null;
 }
 overlay.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointers.size>=2)return;
  e.preventDefault();e.stopPropagation();
  if(!pointers.size)gesture=overlay.dataset.action;
  if(gesture!=='move'&&pointers.size)return;
  overlay.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});rebase();
 });
 function move(e,end){
  if(!pointers.has(e.pointerId)||!start)return;
  e.preventDefault();e.stopPropagation();
  const rect=overlay.getBoundingClientRect();
  pointers.set(e.pointerId,{x:clamp(e.clientX,rect.left,rect.right),y:clamp(e.clientY,rect.top,rect.bottom)});
  const pos=metrics(),dx=pos.x-start.x,dy=pos.y-start.y;
  if(gesture==='move'){
   const area=surface.getBoundingClientRect();
   if(dx||dy||start.d!==pos.d)for(const [k,v] of base){
    const item=props(k);
    item.x=clamp(v.x+dx*100/area.width,-100,100);item.y=clamp(v.y+dy*100/area.height,-100,100);
    if(start.d)item.scale=clamp(v.scale*pos.d/start.d,10,500);
   }
   apply();
  }else if(gesture==='pick'){
   if(end)pick(start,pos);
   else{
    if(!marquee){marquee=document.createElement('i');overlay.append(marquee)}
    Object.assign(marquee.style,{left:Math.min(start.x,pos.x)-rect.left+'px',top:Math.min(start.y,pos.y)-rect.top+'px',width:Math.abs(dx)+'px',height:Math.abs(dy)+'px'});
   }
  }else if(gesture==='mark'){
   const r=Math.min(Math.min(rect.width,rect.height)*.45,Math.max(16,Math.hypot(dx,dy)||24));
   const mark=overlay.firstElementChild;
   mark.hidden=false;
   Object.assign(mark.style,{left:start.x-rect.left-r+'px',top:start.y-rect.top-r+'px',width:2*r+'px',height:2*r+'px'});
   if(end)update({x:start.x-rect.left,y:start.y-rect.top,r});
  }
  if(end){
   pointers.delete(e.pointerId);marquee?.remove();marquee=null;rebase();
  }
 }
 overlay.onpointermove=e=>move(e,false);overlay.onpointerup=e=>move(e,true);
 overlay.onpointercancel=clearPointers;
 overlay.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()});
 return {save,selected,refresh,
  rows:()=>[...styles],
  replace:rows=>{styles.clear();for(const [k,v] of rows)if(identity(k))styles.set(k,{...v});apply();update()}, 
  clear:()=>{clearPointers();selected.clear();apply();update()},
  reset:()=>{for(const k of selected.keys())styles.delete(k);apply();update()},
  change:(prop,value)=>{for(const k of selected.keys())props(k)[prop]=value;apply()},
  values:()=>styles.get(selected.keys().next().value)||defaults(),
  parts:()=>{
   const b=stage.getBoundingClientRect();
   return [...selected].slice(0,12).map(([selector,label])=>{
    const r=shown().querySelector(selector)?.getBoundingClientRect();
    return {selector,label,x:r?Math.round(100*(r.left+r.width/2-b.left)/b.width):50,y:r?Math.round(100*(r.top+r.height/2-b.top)/b.height):50};
   });
  }
 };
}
 function legacyStyle(rows,scope,b){
  return rows.map(([k,v])=>{
   if(!/^(?:#[A-Za-z][\w-]*|canvas\.hd-cv|\.paper\.(?:onboard|thumb)\[data-id="e\d{1,3}"\])$/.test(k))return '';
   const out=[];
   if(v.x||v.y)out.push('translate:'+v.x*b.width/100+'px '+v.y*b.height/100+'px!important');
   if(v.scale!==100)out.push('scale:'+v.scale/100+'!important');
   if(v.angle)out.push('rotate:'+Number(v.angle)+'deg!important');
   if(v.opacity!==100)out.push('opacity:'+v.opacity/100+'!important');
   if(scope==='.eb-scene'&&k==='#board')k='.eb-cards';
   return scope+' '+k+'{'+out.join(';')+'}';
  }).join('\n');
 }
