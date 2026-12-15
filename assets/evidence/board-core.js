// Shared by the story and adjustment view. Never import sample evidence into a story.
(function(g){
 'use strict';
 const L=g.EvidenceLayout;
 const style=document.createElement('style');
 style.textContent=`:is(#scene,.eb-scene) .paper{position:relative;display:flex;flex-direction:column;justify-content:center;gap:2%;padding:5%;border:0;color:#3e2a17;background:#d2b48a url('../ui-preview/journal-paper.webp') center/100% 100% no-repeat;border-radius:1px;box-shadow:3px 4px 6px #170c08a0;min-height:0;min-width:0;overflow:hidden;text-align:left;touch-action:none;pointer-events:auto;user-select:none}:is(#scene,.eb-scene) .paper.onboard{position:absolute;padding:.7cqw}:is(#scene,.eb-scene) .paper.photo{background:#e2cdae}:is(#scene,.eb-scene) .paper.letter{background-color:#ad8b5f}:is(#scene,.eb-scene) .letter1{clip-path:polygon(1% 1%,98% 0,100% 98%,2% 100%,0 51%)}:is(#scene,.eb-scene) .letter2{filter:sepia(.5)}:is(#scene,.eb-scene) .letter3{clip-path:polygon(0 0,95% 2%,100% 18%,98% 97%,3% 100%)}:is(#scene,.eb-scene) .paper.photo img{width:100%;flex:1;min-height:0;object-fit:contain;filter:sepia(.12)}:is(#scene,.eb-scene) .paper b{font-size:clamp(9px,1.35cqw,18px);white-space:nowrap;text-overflow:ellipsis;overflow:hidden}:is(#scene,.eb-scene) .paper span{font-size:clamp(8px,1.05cqw,14px);line-height:1.25;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}:is(#scene,.eb-scene) .onboard:after{content:'';position:absolute;left:47%;top:1%;width:5%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 25% 20%,#fbe1a1,#946027 70%);box-shadow:1px 2px 3px #402611}`;
 document.head.append(style);
 function settings(){
  let s=GameParts.read('evidence','evidence-board-lab-v1');
  try{
   const saved=JSON.parse(localStorage.getItem(GameParts.key('evidence','evidence-board-lab-state-v1')));
   if(saved?.schema===1&&saved.settings)s=saved.settings;
  }catch{}
  return L.settings(s);
 }
 async function artwork(scene,oldRoom,oldPaper,store=window.AssetStore){
  const get=async path=>{try{return await store?.get('evidence-board/'+path+'.webp')}catch{return null}};
  const [room,paper]=await Promise.all([get('room'),get('paper')]);
  async function use(blob,old){
   if(!blob)return old;
   const next=URL.createObjectURL(blob),probe=new Image();probe.src=next;
   try{await probe.decode()}catch{URL.revokeObjectURL(next);return old}
   if(old)URL.revokeObjectURL(old);return next;
  }
  const [url,sheet]=await Promise.all([use(room,oldRoom),use(paper,oldPaper)]);
  if(url)scene.style.backgroundImage='url("'+url+'")';
  return [url,sheet];
 }
 function box(el,r){Object.assign(el.style,{left:r.x+'%',top:r.y+'%',width:r.w+'%',height:r.h+'%'})}
 function angle(order,s){return ((order*37%101)/50-1)*s.tilt}
 function place(e,active,s){
  return L.choose(e,active,s,{x:s.bx+2+(e.order%3)*s.cw*.9,y:s.by+2+Math.floor(e.order/3)*s.ch*.85});
 }
 function card(e,context,paperUrl){
  const n=document.createElement('button');n.type='button';n.className='paper '+e.kind+' '+context;
  n.dataset.id='e'+e.order;n.setAttribute('aria-label',e.title);
  if(e.kind==='memo'&&paperUrl)n.style.backgroundImage='url("'+paperUrl+'")';
  if(e.kind==='letter')n.classList.add('letter'+e.order%4);
  if(e.image){const img=document.createElement('img');img.src=e.image;img.alt='';n.append(img)}
  const t=document.createElement('b');t.textContent=e.title;n.append(t);
  if(!e.image){const p=document.createElement('span');p.textContent=e.face||e.text;n.append(p)}
  return n;
 }
 function draw(board,entries,s,paper,bind){
  box(board,L.bounds(s));board.replaceChildren();
  for(const e of entries){
   const n=card(e,'onboard',paper),z=L.size(e,s);
   box(n,{x:(e.x-s.bx)/s.bw*100,y:(e.y-s.by)/s.bh*100,w:z.w/s.bw*100,h:z.h/s.bh*100});
   n.style.transform='rotate('+e.angle+'deg)';board.append(n);bind(n,e);
  }
 }
 g.EvidenceBoardCore={settings,artwork,angle,place,card,draw};
})(window);
