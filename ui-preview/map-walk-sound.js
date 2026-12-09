(function(){
'use strict';
// Start media playback directly in the trusted tap, with the preview interval baked into the WAV.
const RATE=24000;
function create(getContext,url){
 let sample=null,loading=null,active=null,detail='未再生';
 function prepare(){
  if(sample||loading)return;
  let ctx;try{ctx=getContext();if(!ctx)return;}catch{return}
  loading=(window.AssetStore?AssetStore.fetch('sfx/walk_creaky_floor1.mp3').then(r=>r.ok?r:fetch(url)).catch(()=>fetch(url)):fetch(url)).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer()}).then(b=>ctx.decodeAudioData(b)).then(b=>{
   const src=b.getChannelData(0),step=Math.max(1,Math.floor(b.sampleRate*.01)),rms=[];let peak=0,max=0;
   for(let i=0;i<src.length;i+=step){let sum=0;const n=Math.min(step,src.length-i);for(let j=0;j<n;j++){const x=src[i+j];sum+=x*x;peak=Math.max(peak,Math.abs(x));}const v=Math.sqrt(sum/n);rms.push(v);max=Math.max(max,v);}
   if(max<.0002)throw Error('silent sample');
   const first=rms.findIndex(v=>v>=Math.max(.001,max*.16)),offset=Math.max(0,(Math.max(0,first)-1)*step);
   const count=Math.max(1,Math.floor((src.length-offset)*RATE/b.sampleRate)),data=new Float32Array(count),gain=Math.min(8,.90/Math.max(.01,peak));
   for(let i=0;i<count;i++){const j=offset+i*b.sampleRate/RATE,k=Math.floor(j),u=j-k;data[i]=((src[k]||0)*(1-u)+(src[k+1]||0)*u)*gain;}
   sample=data;
  }).catch(()=>{}).finally(()=>{loading=null});
 }
 function makeWav(ms,delay){
  const lead=Math.round(RATE*delay/1000),n=Math.max(1,Math.round(RATE*ms/1000)),ab=new ArrayBuffer(44+2*(lead+n)),v=new DataView(ab);
  const ascii=(at,s)=>{for(let j=0;j<s.length;j++)v.setUint8(at+j,s.charCodeAt(j))};
  ascii(0,'RIFF');v.setUint32(4,ab.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,RATE,true);v.setUint32(28,RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,2*(lead+n),true);
  let low=0;const real=sample&&sample.length>0;
  for(let j=0;j<n;j++){
   const t=j/RATE,q=t%.30,noise=Math.random()*2-1;low=.68*low+.32*noise;
   const heel=Math.exp(-q*32)*Math.min(1,q/.0025),sole=q>.045?Math.exp(-(q-.045)*45)*Math.min(1,(q-.045)/.004):0;
   const tap=(.48*Math.sin(2*Math.PI*165*q)+.32*Math.sin(2*Math.PI*340*q)+.36*low+.18*noise)*heel+(.30*low+.16*noise)*sole;
   const foot=real ? .82*sample[j%sample.length]+.18*tap : tap;
   const fade=Math.min(1,j/(RATE*.004),(n-j)/Math.max(1,Math.min(RATE*.10,n*.35)));
   v.setInt16(44+2*(lead+j),Math.round(Math.max(-1,Math.min(1,foot*fade))*32767),true);
  }
  return ab;
 }
 function stop(){
  if(!active)return;const a=active;active=null;
  if(a.media){try{a.media.pause();a.media.removeAttribute('src');a.media.load();}catch{}try{URL.revokeObjectURL(a.url)}catch{}}
  if(a.source){try{a.source.stop()}catch{}}
 }
 function start(ms,delay=0){
  stop();if(ms<30)return;
  const wav=makeWav(ms,delay),recorded=!!sample,a={};active=a;detail='再生開始を要求';
  try{
   const media=new Audio();a.media=media;a.url=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));media.preload='auto';media.src=a.url;media.volume=1;media.muted=false;
   media.addEventListener('playing',()=>{if(active===a)detail='再生中（'+(recorded?'録音':'合成')+'）'});
   media.addEventListener('ended',()=>{if(active===a){detail='再生完了';stop()}});
   media.addEventListener('error',()=>{if(active===a){detail='音声エラー '+(media.error?.code||'');fallback(a,wav)}});
   const promise=media.play();
   if(promise&&typeof promise.then==='function')promise.then(()=>{if(active===a&&!a.falling)detail='再生許可済み（'+(recorded?'録音':'合成')+'）'}).catch(err=>{if(active===a){detail='再生拒否：'+(err?.name||'unknown');fallback(a,wav)}});
  }catch(err){detail='音声作成エラー：'+(err?.name||'unknown');fallback(a,wav);}
  try{const ctx=getContext();if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});}catch{}
 }
 function fallback(a,wav){
  if(active!==a||a.falling)return;a.falling=true;
  try{const ctx=getContext();if(!ctx)return;const play=()=>{if(active!==a||ctx.state!=='running')return;const view=new DataView(wav),n=(wav.byteLength-44)/2,b=ctx.createBuffer(1,n,RATE),data=b.getChannelData(0);for(let j=0;j<n;j++)data[j]=view.getInt16(44+j*2,true)/32768;const source=ctx.createBufferSource();source.buffer=b;source.connect(ctx.destination);source.start();a.source=source;detail='WebAudioで再生';source.onended=()=>{if(active===a){detail='再生完了';stop()}}};if(ctx.state==='running')play();else ctx.resume().then(play).catch(()=>{});}catch{}
 }
 function test(){start(1500,0);}
 return {prepare,start,stop,test,status:()=>detail};
}
window.PreviewWalkSound={create};
})();
