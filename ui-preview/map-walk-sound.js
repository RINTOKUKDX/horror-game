(function(){
'use strict';
// Preview-only timed footsteps. Reuse the paper audio context, unlocked on the tap.
function create(getContext,url){
 let buffer=null,loading=null,active=null,generation=0,offset=0,peak=1;
 function prepare(){
  let ctx;try{ctx=getContext();if(!ctx)return;if(ctx.state!=='running')ctx.resume().catch(()=>{});}catch{return}
  if(buffer||loading)return;
  loading=fetch(url).then(r=>{if(!r.ok)throw Error('footsteps');return r.arrayBuffer()}).then(b=>ctx.decodeAudioData(b)).then(b=>{
   const data=b.getChannelData(0),step=Math.max(1,Math.floor(b.sampleRate*.01)),rms=[];let max=0,maxPeak=0;
   for(let i=0;i<data.length;i+=step){let sum=0;const n=Math.min(step,data.length-i);for(let j=0;j<n;j++){const x=data[i+j];sum+=x*x;maxPeak=Math.max(maxPeak,Math.abs(x));}const v=Math.sqrt(sum/n);rms.push(v);max=Math.max(max,v)}
   if(max<.0002)return;
   const first=rms.findIndex(v=>v>=Math.max(.001,max*.16));offset=Math.max(0,(Math.max(0,first)-2)*step/b.sampleRate);peak=Math.max(.015,maxPeak);buffer=b;
  }).catch(()=>{}).finally(()=>{loading=null});
 }
 function stop(){
  generation++;if(!active)return;
  const {ctx,source,gain,end}=active;active=null;const t=ctx.currentTime;
  if(t>=end-.085)return; // already in its scheduled fade-out
  try{gain.gain.cancelAndHoldAtTime?gain.gain.cancelAndHoldAtTime(t):gain.gain.cancelScheduledValues(t);gain.gain.linearRampToValueAtTime(0,t+.065);source.stop(t+.075)}catch{}
 }
 function fallback(ctx,seconds){
  const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*seconds),ctx.sampleRate),data=b.getChannelData(0);
  const interval=.30;let brown=0;
  for(let i=0;i<data.length;i++){const t=i/ctx.sampleRate,q=t%interval;const noise=Math.random()*2-1;brown=.82*brown+.18*noise;const heel=Math.exp(-q*42)*Math.min(1,q/.004);const sole=q>.044?Math.exp(-(q-.044)*35)*Math.min(1,(q-.044)/.006):0;data[i]=(.48*Math.sin(2*Math.PI*100*q)+.42*brown+.12*noise)*heel+(.29*brown+.09*noise)*sole;}
  return b;
 }
 function start(ms){
  stop();if(ms<30)return;
  const token=generation;let ctx;try{ctx=getContext();if(!ctx)return;}catch{return}
  const requestAt=performance.now();
  function play(){
   if(token!==generation||ctx.state!=='running')return;
   const seconds=Math.max(0,(ms-(performance.now()-requestAt))/1000);if(seconds<.03)return;
   try{
    const recorded=!!buffer,source=ctx.createBufferSource(),gain=ctx.createGain(),t=ctx.currentTime+.005,end=t+seconds;
    source.buffer=recorded?buffer:fallback(ctx,seconds+.03);
    if(recorded&&seconds>buffer.duration-offset){source.loop=true;source.loopStart=offset;source.loopEnd=buffer.duration;}
    source.connect(gain);gain.connect(ctx.destination);
    const vol=recorded?Math.min(5,.68/peak):.82,tail=Math.min(.13,seconds*.45);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(vol,t+Math.min(.012,seconds*.15));gain.gain.setValueAtTime(vol,end-tail);gain.gain.linearRampToValueAtTime(0,end);
    source.start(t,recorded?offset:0);source.stop(end+.015);active={ctx,source,gain,end};
    source.onended=()=>{try{source.disconnect();gain.disconnect()}catch{}if(active?.source===source)active=null};
   }catch{}
  }
  if(ctx.state==='running')play();else ctx.resume().then(play).catch(()=>{});
 }
 return {prepare,start,stop};
}
window.PreviewWalkSound={create};
})();
