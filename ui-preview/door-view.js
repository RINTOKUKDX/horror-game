(function(){
'use strict';
const VERSION='0.3.0',ART='door-wide.webp?v=0.2.0',OPEN=82;
const CSS=`
.door-preview{display:grid;place-items:center;overflow:hidden;container-type:size;background:#090d10!important;padding:0;min-height:40px}
.door-stage{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);isolation:isolate;width:max(100cqw,200cqh);height:max(50cqw,100cqh);overflow:hidden;background:#080b0e;perspective:140cqh}
.door-frame-art{position:absolute;inset:0;background:url("door-wide.webp?v=0.2.0") center/100% 100% no-repeat}
.door-stage.reverse .door-frame-art{transform:scaleX(-1)}
.door-opening{position:absolute;left:40.409%;top:10.47%;width:19.119%;height:79.17%;overflow:hidden;background:#070b0e;box-shadow:inset 0 0 12px #0009}
.door-stage.reverse .door-opening{left:40.409%}
.door-room{position:absolute;inset:0;background-position:57% 50%;background-size:cover;background-repeat:no-repeat;filter:brightness(.86) saturate(.90)}
.door-room:after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 12px 4px #05090ba6;background:linear-gradient(90deg,#070b0c66,transparent 25%,transparent 80%,#080b0c55)}
.door-leaf{position:absolute;left:40.409%;top:10.47%;width:19.119%;height:79.17%;background-image:url("door-wide.webp?v=0.2.0");background-size:523.04% 126.31047%;background-position:49.96% 50.26357%;background-repeat:no-repeat;transform-origin:0 50%;transform:rotateY(0deg);backface-visibility:hidden;will-change:transform}
.door-stage.reverse .door-leaf{transform-origin:100% 50%}
.door-stage.reverse .door-leaf:before{content:"";position:absolute;inset:0;background:inherit;transform:scaleX(-1)}
.door-stage[data-open="true"] .door-leaf{transform:rotateY(82deg)}
.door-stage[data-open="true"] .door-leaf{filter:brightness(.78)}
.door-stage[data-open="false"] .door-opening{opacity:0}
.door-stage[data-moving="true"] .door-opening{opacity:1}
.door-transit{position:absolute;inset:0;z-index:19;overflow:hidden;background:#080b0d;pointer-events:auto}
.door-transit .door-stage{position:absolute;transform:none;transform-origin:0 0;perspective:400px;overflow:hidden}
.door-transit .door-room{filter:none}
@media(prefers-reduced-motion:reduce){.door-preview{animation:none!important}}
`;
let sound=null,soundTimer=0;
function init(){
 if(document.getElementById('previewDoorStyle'))return;
 const el=document.createElement('style');el.id='previewDoorStyle';el.textContent=CSS;document.head.append(el);
 const im=new Image();im.src=ART;
}
function html({open=false,room='',reverse=false}={}){
 return `<div class="plan-doorart door-preview"><div class="door-stage${reverse?' reverse':''}" data-open="${open}" role="img" aria-label="${open?'開いた扉とその奥の景色':'閉じた木製扉'}"><div class="door-frame-art"></div><div class="door-opening"><div class="door-room"${room?' style="background-image:url(&quot;'+room+'&quot;)"':''}></div></div><div class="door-leaf"></div></div></div>`;
}
function se(name,ms){
 if(window.PreviewSE?.play(name,ms,.78))return;
 try{if(sound){sound.pause();clearInterval(soundTimer)}const a=new Audio('../assets/sfx/'+encodeURIComponent(name)+'.mp3');sound=a;a.volume=.8;const play=a.play();play?.catch?.(()=>{});const t=performance.now();soundTimer=setInterval(()=>{const remain=ms-(performance.now()-t);if(remain<=0){clearInterval(soundTimer);a.pause();if(sound===a)sound=null;}else if(remain<150){try{a.volume=.8*remain/150}catch{}}},35);}catch{}
}
const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
async function animation(el,keys,options){if(!el?.animate||reduced())return;try{await el.animate(keys,options).finished}catch{}}
async function swing(stage,kind){
 if(!stage)return;
 const leaf=stage.querySelector('.door-leaf');
 if(kind==='locked'){se('開かないドア1',700);await animation(leaf,[{transform:'translateX(0)'},{transform:'translateX(1.8%)'},{transform:'translateX(-.8%)'},{transform:'translateX(1%)'},{transform:'translateX(0)'}],{duration:440,easing:'ease-in-out'});return}
 const opening=kind==='open',duration=opening?1150:750;
 se(opening?'old_wood_BR_door':'close_door_slowly',duration);
 stage.dataset.moving='true';
 await animation(leaf,[{transform:'rotateY('+(opening?0:OPEN)+'deg)',filter:'brightness('+(opening?1:.78)+')'},{transform:'rotateY('+(opening?OPEN:0)+'deg)',filter:'brightness('+(opening?.78:1)+')'}],{duration,easing:'cubic-bezier(.37,.03,.25,1)',fill:'forwards'});
 stage.dataset.open=String(opening);delete stage.dataset.moving;
}
async function enter(stage,host,reveal){
 if(!stage||!host||reduced()){reveal();return}
 const a=stage.getBoundingClientRect(),b=host.getBoundingClientRect();
 if(!a.width||!a.height||!b.width||!b.height){reveal();return}
 const overlay=document.createElement('div');overlay.className='door-transit';
 const clone=stage.cloneNode(true),x=a.left-b.left,y=a.top-b.top;
 Object.assign(clone.style,{width:a.width+'px',height:a.height+'px',left:x+'px',top:y+'px'});overlay.append(clone);host.append(overlay);
 const scale=Math.max(b.width/(a.width*.19119*.92),b.height/(a.height*.7917))*1.10;
 const center=stage.classList.contains('reverse')?.465:.535;
 const tx=b.width/2-x-a.width*center*scale,ty=b.height/2-y-a.height*.50*scale;
 try{
  // Hold at the threshold, then advance slowly with two subtle steps.
  await Promise.all([animation(overlay,[{opacity:0},{opacity:1}],{duration:220,fill:'forwards'}),animation(clone,[
   {transform:'translate(0px,0px) scale(1)',offset:0},
   {transform:'translate('+tx*.035+'px,'+ty*.035+'px) scale('+(1+(scale-1)*.035)+')',offset:.19},
   {transform:'translate('+tx*.25+'px,'+(ty*.25+3)+'px) scale('+(1+(scale-1)*.25)+')',offset:.47},
   {transform:'translate('+tx*.60+'px,'+(ty*.60-2)+'px) scale('+(1+(scale-1)*.60)+')',offset:.74},
   {transform:'translate('+tx+'px,'+ty+'px) scale('+scale+')',offset:1}
  ],{duration:2400,easing:'ease-in-out',fill:'forwards'})]);
  reveal();
  await animation(overlay,[{opacity:1},{opacity:0}],{duration:650,easing:'ease-in-out',fill:'forwards'});
 }finally{overlay.remove()}
}
window.PreviewDoor={VERSION,init,html,swing,enter};
})();
