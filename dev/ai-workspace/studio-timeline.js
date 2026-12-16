// Visual history only. Never re-run a game action or change a roll while reviewing.
function timeline(stage,onChange,refreshSelection){
 const frame=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
 const now=performance.now.bind(performance),queue=new Map(),held=new Map(),animations=[],media=[];
 const history=[],layers=[document.getElementById('bg'),stage,document.getElementById('start')].filter(Boolean);
 const view=document.createElement('div');
 view.inert=true;view.id='sr-history';view.hidden=true;document.body.append(view);
 let paused=false,offset=0,when=0,index=0,serial=0,pending=0;
 const clock=()=> (paused?when:now())-offset;
 try{Object.defineProperty(performance,'now',{value:clock,configurable:true})}catch{}
 function request(){
  if(!pending&&!paused)pending=frame(render);
 }
 function render(t){
  pending=0;if(paused)return;
  const ids=Array.from(queue.keys());
  for(const id of ids){
   const callback=queue.get(id);if(!callback)continue;
   queue.delete(id);
   try{callback(t-offset)}catch(e){window.reportError?.(e)}
  }
  if(!document.hidden&&!document.documentElement.classList.contains('studio-simple')&&stage.clientWidth){
   try{sample()}catch{base=null}
   refreshSelection();
  }
  request();
 }
 window.requestAnimationFrame=callback=>{const id=--serial;queue.set(id,callback);request();return id};
 window.cancelAnimationFrame=id=>{if(!queue.delete(id))cancel(id)};
 for(const kind of ['Timeout','Interval']){
  const set=window['set'+kind].bind(window),clear=window['clear'+kind].bind(window);
  window['set'+kind]=(fn,ms,...args)=>{
   if(typeof fn!=='function')return set(fn,ms,...args);
   const run=()=>{if(paused)held.set(id,run);else fn.apply(window,args)};
   const id=set(run,ms);return id;
  };
  window['clear'+kind]=id=>{held.delete(id);clear(id)};
 }
 let base=null;
 window.addEventListener('studio-simple',()=>{base=null;history.length=0});
 const observer=new MutationObserver(()=>{base=null});
 for(const layer of layers)observer.observe(layer,{attributes:true,subtree:true,characterData:true,childList:true});
 const list=root=>[root,...root.querySelectorAll('*')];
 const props=['transform','translate','rotate','scale','opacity','filter','left','top','width','height','clip-path','background-color'];
 function sample(){
  // Share unchanged DOM between frames. Retain at most 24 frames and ~8 MiB of canvas pixels.
  if(observer.takeRecords().length)base=null;
  if(!base)base=layers.filter(el=>el.isConnected).map(el=>{
   const tree=el.cloneNode(true);
   // Do not replay embedded documents or media while stepping through frames.
   tree.querySelectorAll('iframe,script,object,embed,video,audio').forEach(n=>n.replaceWith(document.createElement('span')));
   const nodes=list(el);
   return {tree,nodes,canvas:nodes.map((n,i)=>n instanceof HTMLCanvasElement?i:-1).filter(i=>i>=0)};
  });
  const active=new Set(document.getAnimations().map(a=>a.effect?.target).filter(Boolean));
  const start=document.getElementById('start');
  let allowance=start&&start.getClientRects().length?0:85000;
  const parts=base.map(({tree,nodes,canvas})=>{
   const styles=[];
   for(const n of active){
    const i=nodes.indexOf(n);if(i<0)continue;
    const s=getComputedStyle(n);
    styles.push([i,props.map(p=>s.getPropertyValue(p))]);
   }
   const images=[];
   for(const i of canvas){
    const el=nodes[i],r=el.getBoundingClientRect();
    if(!el.width||!el.height||!r.width||!r.height||allowance<=0)continue;
    const scale=Math.min(1,Math.sqrt(allowance/(el.width*el.height)));
    const c=document.createElement('canvas');c.width=Math.max(1,el.width*scale);c.height=Math.max(1,el.height*scale);
    try{c.getContext('2d').drawImage(el,0,0,c.width,c.height);images.push([i,c]);allowance-=c.width*c.height}catch{}
   }
   return {tree,styles,images};
  });
  history.push(parts);if(history.length>24)history.shift();
 }
 function display(){
  view.replaceChildren();view.hidden=!paused||index===history.length-1;
  if(!view.hidden)for(const {tree,styles,images} of history[index]){
   const copy=tree.cloneNode(true),nodes=list(copy);
   for(const [i,values] of styles)if(nodes[i])props.forEach((name,j)=>nodes[i].style.setProperty(name,values[j],'important'));
   for(const [i,c] of images){
    const n=nodes[i];if(n instanceof HTMLCanvasElement)n.getContext('2d')?.drawImage(c,0,0,n.width,n.height);
   }
   view.append(copy);
  }
  onChange({paused,back:index>0,forward:index<history.length-1,delta:history.length-1-index});
  refreshSelection();
 }
 function stop(){
  if(paused)return;
  when=now();paused=true;
  if(pending)cancel(pending);pending=0;
  if(!history.length)sample();index=history.length-1;
  for(const a of document.getAnimations())if(a.playState==='running'&&layers.some(n=>n.contains(a.effect?.target))){animations.push(a);a.pause()}
  for(const el of document.querySelectorAll('video,audio'))if(!el.paused){media.push(el);el.pause()}
  display();
 }
 function resume(){
  if(!paused)return;
  offset+=now()-when;paused=false;
  for(const a of animations.splice(0))try{a.play()}catch{}
  for(const m of media.splice(0))m.play().catch(()=>{});
  for(const run of held.values())queueMicrotask(run);held.clear();
  index=history.length-1;display();request();
 }
 function step(d){
  if(!paused)return;
  index=Math.max(0,Math.min(history.length-1,index+d));display();
 }
 function photo(x,y,r){
  if(!paused||!history[index])return '';
  const bounds=stage.getBoundingClientRect(),out=document.createElement('canvas');
  const ratio=Math.min(1,900/bounds.width);
  out.width=bounds.width*ratio;out.height=bounds.height*ratio;
  const c=out.getContext('2d');c.scale(ratio,ratio);let drawn=false;
  try{
   for(const part of history[index])for(const [,image] of part.images){
    c.drawImage(image,0,0,bounds.width,bounds.height);drawn=true;
   }
   if(!drawn)return '';
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.lineWidth=6;c.strokeStyle='black';c.stroke();c.lineWidth=3;c.strokeStyle='#ffdb75';c.stroke();
   return out.toDataURL('image/jpeg',.8).split(',')[1]||'';
  }catch{return ''}
 }
 function clear(){
  history.length=0;base=null;
  if(paused){sample();index=0;display()}
 }
 window.addEventListener('resize',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 request();
 return {stop,resume,step,photo};
}
