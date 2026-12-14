'use strict';
// Declarative smoke tests only. No JavaScript supplied by a game runs in the server.
const valid=s=>typeof s==='string'&&/^#[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(s);
function normalize(a){
 if(!Array.isArray(a)||a.length>12)throw Error('操作検査は12手までです');
 return a.map(step=>{
  if(!valid(step?.tap)||step.visible!==undefined&&!valid(step.visible)||step.changes!==undefined&&!valid(step.changes))throw Error('操作検査にはボタンや結果の #id が必要です');
  return {tap:step.tap,visible:step.visible,changes:step.changes};
 });
}
const guidance='重要な画面操作は入口HTML内に <script type="application/json" id="studio-tests">[{"tap":"#start","visible":"#board"},{"tap":"#next","changes":"#count"}]</script> の形式で操作順を記述。実在する安定した英数字のIDを使い、押した後に見える要素やテキストの変化を検査する。最大12手。既存の成功条件を弱めない。調整できるゲーム変数は <input type="range" data-studio-label="霧" min="0" max="100" id="fog"> 等を使い input イベントで即時反映。';
async function inspect(tab,prior,add){
 const result=await tab.evaluate(()=>{
  const visible=el=>{const r=el.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight&&getComputedStyle(el).visibility!=='hidden'};
  const controls=[...document.querySelectorAll('button,[role="button"],input:not([type="hidden"]),select,a[href]')].filter(visible).slice(0,100);
  const problems=[],hints=[],ids=[];
  const label=el=>(el.getAttribute('aria-label')||el.innerText||el.id||el.tagName).trim().slice(0,34);
  for(const el of controls){
   const r=el.getBoundingClientRect(),name=label(el);
   if(el.id&&/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(el.id))ids.push('#'+el.id);
   if(r.left< -3||r.right>innerWidth+3)hints.push('横にはみ出し：'+name);
   if(r.width<28||r.height<28)hints.push('押しにくい大きさ：'+name);
   if(el.disabled||r.top<0||r.bottom>innerHeight)continue;
   const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   if(hit&&!el.contains(hit)&&!hit.contains(el)&&hit.closest('button,[role="button"]'))hints.push('他のボタンと重なり：'+name);
  }
  if(document.documentElement.scrollWidth>innerWidth+4)hints.push('横スクロールあり');
  return {ids,hints:hints.slice(0,8),problems,test:document.getElementById('studio-tests')?.textContent||'',blank:!document.body||(!document.body.innerText.trim()&&!document.querySelector('canvas,svg,img,video,button,input')),ms:Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd||0)};
 });
 if(result.blank)add('画面に何も表示されていません');
 let steps=[];
 try{steps=normalize(JSON.parse(result.test||'[]'))}catch{add('操作検査の指定が不正です')}
 const old=normalize(prior?.steps||[]);
 const hints=result.hints;
 for(const id of prior?.ids||[])if(!result.ids.includes(id))hints.push('前回の操作部品が見つかりません：'+id);
 return {ids:result.ids,hints:hints.slice(0,12),steps,old,ms:result.ms};
}
async function operate(tab,steps,add){
 let passed=0;
 for(const s of steps){
  try{
   const before=s.changes?await tab.locator(s.changes).innerText({timeout:1500}):null;
   await tab.locator(s.tap).tap({timeout:2500});
   if(s.visible)await tab.locator(s.visible).waitFor({state:'visible',timeout:2200});
   if(s.changes)await tab.waitForFunction(({sel,before})=>{const n=document.querySelector(sel);return n&&n.innerText!==before},{sel:s.changes,before},{timeout:2300});
   await tab.waitForTimeout(100);passed++;
  }catch{add('操作失敗：'+s.tap+(s.visible?' → '+s.visible+'の表示':'')+(s.changes?' → '+s.changes+'の変化':''));break}
 }
 return passed;
}
module.exports={normalize,guidance,inspect,operate};
