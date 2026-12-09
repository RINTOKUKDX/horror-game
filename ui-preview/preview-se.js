(function(){
'use strict';
let context=null,cache=new Map(),loading=new Map();
const names={pageturn1:null,bookclose2:null,old_wood_BR_door:'古びたドアを開ける',close_door_slowly:'ドアを閉める1',walk_floor_slowly1:'フローリングの上を歩く2','開かないドア1':'開かないドア1'};
function getContext(){try{const AC=window.AudioContext||window.webkitAudioContext;return context||(AC?context=new AC():null)}catch{return null}}
function preload(){
 const ctx=getContext();if(!ctx)return;
 for(const [name,fallback] of Object.entries(names)){
  if(cache.has(name)||loading.has(name))continue;
  const path='sfx/'+name+'.mp3',url='../assets/'+path;
  const fetchAudio=window.AssetStore?AssetStore.fetch(path):fetch(url);
  const promise=Promise.resolve(fetchAudio).then(r=>{if(r.ok)return r;if(fallback)return fetch('../assets/sfx/'+encodeURIComponent(fallback)+'.mp3');throw Error('missing')}).then(r=>{if(!r.ok)throw Error('missing');return r.arrayBuffer()}).then(ab=>ctx.decodeAudioData(ab)).then(buf=>cache.set(name,buf)).catch(()=>{}).finally(()=>loading.delete(name));loading.set(name,promise);
 }
}
function unlock(){const ctx=getContext();if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});preload()}
function play(name,ms=700,vol=.7){
 const ctx=getContext(),buf=cache.get(name);if(!ctx||!buf)return false;
 try{if(ctx.state!=='running')ctx.resume().catch(()=>{});const t=ctx.currentTime+.005,end=t+Math.min(buf.duration,ms/1000),source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buf;source.connect(gain);gain.connect(ctx.destination);gain.gain.setValueAtTime(vol,t);gain.gain.setValueAtTime(vol,Math.max(t,end-.12));gain.gain.linearRampToValueAtTime(0,end);source.start(t);source.stop(end+.01);source.onended=()=>{source.disconnect();gain.disconnect()};return true}catch{return false}
}
window.PreviewSE={preload,unlock,play};
})();
