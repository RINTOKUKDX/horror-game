// One released definition per part. Draft overrides live in the Studio frame only.
(function(g){
 'use strict';
 const parts=new Map();
 function define(id,data){
  const script=document.currentScript,src=script?.src;
  parts.set(id,data);
  // A settings-only release leaves the host HTML unchanged. Revalidate its small
  // data file on launch/return, without discarding a running turn or unsaved edits.
  if(!src||!/^https?:$/.test(location.protocol)||self.origin==='null')return;
  let checking=false;
  const check=async()=>{
   if(checking||document.hidden||document.getElementById('game-part-update'))return;
   checking=true;
   try{
    const result=await fetch(src,{cache:'reload',credentials:'same-origin'});
    if(!result.ok)return;
    const text=(await result.text()).trim(),prefix='GameParts.define("'+id+'",';
    if(!text.startsWith(prefix)||!text.endsWith(');'))return;
    const newer=JSON.parse(text.slice(prefix.length,-2));
    if(newer.version===data.version||document.getElementById('game-part-update'))return;
    const btn=document.createElement('button');btn.id='game-part-update';
    btn.textContent='新しい部品設定があります。再読み込み';
    btn.style.cssText='position:fixed;top:6px;left:8%;width:84%;padding:10px;background:#205545;color:white;border:1px solid #92ddc4;border-radius:10px;z-index:2147483640';
    btn.onclick=()=>location.reload();document.body.append(btn);
   }catch{}finally{checking=false}
  };
  window.addEventListener('load',check,{once:true});
  document.addEventListener('visibilitychange',check);
 }
 function data(id){return parts.get(id)||{values:{},objects:[],version:''}}
 function key(id,legacy){const v=data(id).version;return v?legacy+':'+v:legacy}
 function read(id,legacy){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key(id,legacy))||'{}')||{}}catch{}
  return {...data(id).values,...saved};
 }
 function decorate(id,root,scope){
  if(!root||!data(id).objects.length)return;
  const style=document.createElement('style');document.head.append(style);
  const draw=()=>{
   const b=root.getBoundingClientRect();
   style.textContent=css(data(id).objects,scope,b);
  };
  new ResizeObserver(draw).observe(root);draw();
 }
 function css(rows,scope,b){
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
 g.GameParts={define,data,read,key,decorate,css};
})(window);
