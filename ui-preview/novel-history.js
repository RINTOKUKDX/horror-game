(function(){
'use strict';
const VERSION='0.1.0';
const CSS=`
#game:not(.exploring) > .bottom > .message,#game:not(.exploring) > .top,#planLayer[data-view="door"] .door-scene{touch-action:none}
#game.history-open > :is(.top,.bottom,.mode,#panGuide,#panel,#journalBackdrop,#journalMotion,#inspectLayer,#restore,#buildInfo,#skillDiceLayer),
#game.history-open #art .hot,#game.history-open #planLayer .door-top,#game.history-open #planLayer .door-bottom{visibility:hidden!important;pointer-events:none!important}
#game > .novel-history[hidden]{display:none!important}
.novel-history{position:absolute;inset:0;z-index:90;display:grid;grid-template-rows:auto minmax(0,1fr);isolation:isolate;background:rgba(5,8,12,.56);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity 200ms ease;color:#eee9df;touch-action:pan-y;overscroll-behavior:contain}
.novel-history.is-visible{opacity:1}
.novel-history.is-closing{pointer-events:auto}
.novel-history-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:3.5cqh 5.6cqw 2.6cqh;background:linear-gradient(180deg,#080a0dc9,transparent)}
.novel-history-title{font:400 clamp(15px,4.4cqh,26px)/1.2 inherit;letter-spacing:.16em;color:#d8c6a7}
.novel-history-close{font:inherit;font-size:clamp(13px,3.6cqh,19px);min-height:clamp(30px,9cqh,46px);padding:2px 15px;border:1px solid #a8916f;background:#181815b8;border-radius:0;color:#e5d6b9}
.novel-history-scroll{min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#9c8968a6 transparent;outline:none}
.novel-history-content{padding:1.2cqh 8cqw 7cqh;max-width:1180px;margin:0 auto;user-select:text;-webkit-user-select:text}
.novel-history-entry{margin:0;padding:2.5cqh 0 3.2cqh;border-bottom:1px solid #b3a17d24}
.novel-history-entry:last-child{border-bottom:0}
.novel-history-speaker{display:block;font-size:clamp(12px,3.35cqh,18px);font-weight:400;letter-spacing:.1em;color:#d6bb91;margin:0 0 1cqh}
.novel-history-text{margin:0;font-size:clamp(14px,4.05cqh,23px);line-height:1.8;letter-spacing:.035em;white-space:pre-wrap;overflow-wrap:anywhere;text-shadow:0 1px 4px #000b}
.novel-history-empty{color:#d3c8b5;font-size:clamp(13px,3.7cqh,19px)}
@media(orientation:portrait){.novel-history-header{padding:7px 5cqw}.novel-history-title{font-size:13px}.novel-history-close{min-height:26px;font-size:11px}.novel-history-text{font-size:12px;line-height:1.7}.novel-history-speaker{font-size:11px}}
@media(prefers-reduced-motion:reduce){.novel-history{transition:none}}
`;
function parse(entry,speakers=[]){
 const raw=String(entry??'');const index=raw.indexOf('：');
 if(index>0&&speakers.includes(raw.slice(0,index)))return {speaker:raw.slice(0,index),text:raw.slice(index+1)};
 return {speaker:'',text:raw};
}
function isPull(dx,dy,height){return dy>=Math.max(46,Math.min(80,height*.14))&&dy>Math.abs(dx)*1.45;}
function mount(parent,opts={}){
 const doc=parent.ownerDocument||document;
 if(!doc.getElementById('novelHistoryStyle')){const style=doc.createElement('style');style.id='novelHistoryStyle';style.textContent=CSS;doc.head.append(style)}
 const layer=doc.createElement('section');layer.className='novel-history';layer.hidden=true;layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-label','会話履歴');
 const header=doc.createElement('header');header.className='novel-history-header';
 const title=doc.createElement('span');title.className='novel-history-title';title.textContent='会話履歴';
 const closeBtn=doc.createElement('button');closeBtn.className='novel-history-close';closeBtn.type='button';closeBtn.textContent='閉じる';header.append(title,closeBtn);
 const scroll=doc.createElement('div');scroll.className='novel-history-scroll';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','これまでの文章');
 const content=doc.createElement('div');content.className='novel-history-content';scroll.append(content);layer.append(header,scroll);parent.append(layer);
 let gesture=null,suppressUntil=0,closing=false,epoch=0,previousFocus=null;
 const isOpen=()=>!layer.hidden;
 function latest(){scroll.scrollTop=scroll.scrollHeight;}
 function open(){
  if(isOpen())return false;
  const entries=Array.from(opts.getEntries?.()||[]);
  const speakers=opts.getSpeakers?.()||[];
  const frag=doc.createDocumentFragment();
  for(const value of entries){
   const item=parse(value,speakers),row=doc.createElement('article');row.className='novel-history-entry';
   if(item.speaker){const name=doc.createElement('span');name.className='novel-history-speaker';name.textContent=item.speaker;row.append(name)}
   const text=doc.createElement('p');text.className='novel-history-text';text.textContent=item.text;row.append(text);frag.append(row);
  }
  if(!entries.length){const empty=doc.createElement('p');empty.className='novel-history-empty';empty.textContent='まだ記録はありません。';frag.append(empty)}
  content.replaceChildren(frag);
  previousFocus=doc.activeElement;const token=++epoch;gesture=null;closing=false;layer.classList.remove('is-closing','is-visible');layer.hidden=false;
  parent.classList.add('history-open');latest();void layer.offsetWidth;
  layer.classList.add('is-visible');closeBtn.focus({preventScroll:true});
  requestAnimationFrame(()=>{if(token===epoch&&isOpen()&&!closing)latest()});
  opts.onOpen?.();return true;
 }
 function close(immediate=false){
  if(!isOpen()||closing&&!immediate)return;
  const token=++epoch;closing=true;gesture=null;layer.classList.remove('is-visible');layer.classList.add('is-closing');
  const finish=()=>{if(token!==epoch)return;layer.hidden=true;closing=false;parent.classList.remove('history-open');layer.classList.remove('is-closing');const focus=previousFocus;previousFocus=null;if(focus?.isConnected&&focus!==doc.body&&!focus.closest?.('[hidden]')){try{focus.focus({preventScroll:true})}catch{}}opts.onClose?.()};
  if(immediate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)finish();else setTimeout(finish,210);
 }
 closeBtn.addEventListener('click',()=>close());
 layer.addEventListener('click',e=>e.stopPropagation());
 layer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}else if(e.key==='Tab'){e.preventDefault();(doc.activeElement===closeBtn?scroll:closeBtn).focus({preventScroll:true})}});
 // Only track a single downward gesture in a novel scene. The log itself has native vertical scrolling.
 parent.addEventListener('pointerdown',e=>{
  if(isOpen()||!opts.canGesture?.()||e.button!==0){gesture=null;return}
  if(!e.isPrimary||e.target.closest('button,a,input,textarea,select,[role="button"],#panel,#inspectLayer,#skillDiceLayer,.st-back')){gesture=null;return}
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
 },true);
 parent.addEventListener('pointercancel',()=>{gesture=null},true);
 parent.addEventListener('pointerup',e=>{
  const g=gesture;gesture=null;if(!g||g.id!==e.pointerId||isOpen()||!opts.canGesture?.())return;
  if(!isPull(e.clientX-g.x,e.clientY-g.y,parent.clientHeight))return;
  if(e.cancelable)e.preventDefault();e.stopPropagation();suppressUntil=performance.now()+450;open();
 },true);
 parent.addEventListener('click',e=>{
  if(performance.now()<suppressUntil&&!layer.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();return}
  if(isOpen()&&!layer.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 return {open,close,isOpen};
}
window.PreviewNovelHistory={VERSION,mount,parse,isPull};
})();
