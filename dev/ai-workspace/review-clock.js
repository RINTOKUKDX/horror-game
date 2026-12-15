// Only installed in the sandboxed adjustment page. Do not alter the game saved to disk.
(function reviewClock(){
 'use strict';
 const next=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
 const delayed=new Map(),timers=new Map(),playing=[],moving=[];
 let frozen=false,serial=0,surface,epoch=0;
 window.requestAnimationFrame=fn=>{
  if(!frozen){const id=next(time=>{if(frozen)delayed.set(id,fn);else fn(time)});return id}
  const id=--serial;delayed.set(id,fn);return id;
 };
 window.cancelAnimationFrame=id=>{if(!delayed.delete(id))cancel(id)};
 // Hold at most one missed call per timer. Never replay a backlog of intervals.
 for(const suffix of ['Timeout','Interval']){
  const set=window['set'+suffix].bind(window),clear=window['clear'+suffix].bind(window);
  window['set'+suffix]=(fn,ms,...args)=>{
   if(typeof fn!=='function')return set(fn,ms,...args);
   const run=()=>{if(frozen)timers.set(id,run);else fn.apply(window,args)};
   const id=set(run,ms);return id;
  };
  window['clear'+suffix]=id=>{timers.delete(id);clear(id)};
 }
 function capture(){
  const w=innerWidth,h=innerHeight,scale=Math.min(1,960/Math.max(w,h));
  if(!w||!h)return;
  const out=document.createElement('canvas');out.width=w*scale;out.height=h*scale;
  const c=out.getContext('2d');c.scale(scale,scale);let area=0;
  for(const el of document.querySelectorAll('canvas')){
   const r=el.getBoundingClientRect(),css=getComputedStyle(el);
   if(!el.width||!el.height||!r.width||!r.height||r.right<=0||r.bottom<=0||r.x>=w||r.y>=h||css.visibility==='hidden'||Number(css.opacity)===0)continue;
   try{c.drawImage(el,r.x,r.y,r.width,r.height);area=Math.max(area,r.width*r.height)}catch{}
  }
  if(area<w*h*.15)return;
  // A protected, empty or already cleared WebGL frame must not be offered as a screenshot.
  const pixels=c.getImageData(0,0,out.width,out.height).data;
  for(let i=0;i<pixels.length;i+=100)if(pixels[i+3]&&pixels[i]+pixels[i+1]+pixels[i+2]>32)return out;
 }
 function freeze(done){
  const key=++epoch;
  next(()=>{
   if(epoch!==key)return;
   frozen=true;
   for(const a of document.getAnimations())if(a.playState==='running'){moving.push(a);a.pause()}
   for(const m of document.querySelectorAll('audio,video'))if(!m.paused){playing.push(m);m.pause()}
   try{surface=capture()}catch{surface=null}
   done();
  });
 }
 function resume(){
  epoch++;surface=null;frozen=false;
  for(const a of moving.splice(0))try{a.play()}catch{}
  for(const m of playing.splice(0))m.play().catch(()=>{});
  for(const fn of delayed.values())next(fn);delayed.clear();
  for(const fn of timers.values())queueMicrotask(fn);timers.clear();
 }
 function photo(x,y,radius){
  if(!surface||!frozen||Math.abs(surface.width/surface.height-innerWidth/innerHeight)>.02)return '';
  const copy=document.createElement('canvas');copy.width=surface.width;copy.height=surface.height;
  const c=copy.getContext('2d'),ratio=copy.width/innerWidth;
  c.drawImage(surface,0,0);c.scale(ratio,ratio);c.beginPath();c.arc(x,y,radius,0,Math.PI*2);
  c.lineWidth=6;c.strokeStyle='#201916';c.stroke();c.lineWidth=3;c.strokeStyle='#ffdc69';c.stroke();
  return copy.toDataURL('image/jpeg',.78).split(',')[1]||'';
 }
 window.studioReview={freeze,resume,photo};
})();
