(function(){
'use strict';
const VERSION='0.1.0';
const CSS=`
.eb-root{position:absolute;inset:0;z-index:60;background:#080605;display:grid;place-items:center;overflow:hidden;isolation:isolate;touch-action:manipulation;opacity:0;transition:opacity .28s ease}
.eb-root[hidden],.eb-root [hidden]{display:none!important}.eb-root.eb-visible{opacity:1}
.eb-scene{position:relative;width:min(100%,calc(100cqh * 2));aspect-ratio:2/1;max-height:100%;container-type:inline-size;background:#24160e url('evidence-board-fallback.svg') center/100% 100% no-repeat;overflow:hidden}
.eb-scene>button,.eb-card,.eb-modal button{font:inherit;cursor:pointer;touch-action:manipulation}
.eb-scene>button{position:absolute;z-index:4;border:1px solid #b5a07a;color:#e9d9b7;background:#15110de0;border-radius:2px;min-height:30px;font-size:clamp(10px,1.45cqw,18px);padding:3px 8px}
.eb-scene .eb-close{right:.6%;top:1.3%;width:4.8%;height:9%;font-size:clamp(20px,3.4cqw,48px);padding:0;background:#16110c;line-height:1}
.eb-scene.eb-art .eb-close{background:transparent;border:0;color:transparent}.eb-scene.eb-art .eb-close:focus-visible{outline:2px solid #ffe3a0}
.eb-import{right:6%;top:1.6%}.eb-thread-toggle{left:12%;top:1.6%}.eb-thread-toggle[aria-pressed=true]{background:#632521;color:#fff0da}
.eb-cards{position:absolute;inset:11% 11% 26% 14%;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:6% 5%;align-items:center;justify-items:center}
.eb-card{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:stretch;min-width:0;width:100%;height:90%;padding:6% 5%;border:0;border-radius:1px;box-shadow:3px 5px 8px #120900a0;background:#c1a174 url('journal-paper.webp') center/100% 100% no-repeat;color:#362619;transform:rotate(var(--tilt,0deg));text-align:left;overflow:visible;z-index:2}
.eb-card:after{content:'';position:absolute;left:48%;top:-3%;width:5%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff0b0,#bc883d 42%,#69401a 82%);box-shadow:2px 3px 3px #211000b8}
.eb-card:focus-visible,.eb-card.eb-selected{outline:2px solid #d1af62;outline-offset:3px;filter:brightness(1.13)}
.eb-card-title{font-size:clamp(10px,1.35cqw,18px);font-weight:bold;line-height:1.2;margin:0 0 5%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eb-card-copy{font-size:clamp(9px,1.15cqw,15px);line-height:1.45;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;white-space:pre-line;word-break:break-all}
.eb-card.eb-photo{background:#dbcaab;padding:4%;height:96%;box-shadow:4px 6px 9px #100800cf}
.eb-card.eb-photo img{width:100%;min-height:0;flex:1;object-fit:contain;filter:sepia(.12)}.eb-photo .eb-card-title{margin:4% 1% 0}
.eb-threads{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
.eb-desk{position:absolute;inset:81% 40% 4% 35%;display:flex;justify-content:center;align-items:end;gap:4%;z-index:3}
.eb-object{width:30%;height:100%;border:0;background:transparent;padding:0;color:#f2dbb5;filter:drop-shadow(2px 4px 3px #000);font:inherit;font-size:1.2cqw}
.eb-object img{width:100%;height:80%;object-fit:contain}
.eb-scene .eb-book{background:transparent;border:0;box-shadow:none;padding:0;bottom:1%;height:17%;text-align:center;display:flex;align-items:end;justify-content:center;min-height:0}
.eb-book span{background:#120d09d9;border:1px solid #8e6d42;padding:2px 6px;white-space:nowrap}
.eb-book:focus-visible{outline:2px solid #d8b875}.eb-sheet{left:1%;width:18%}.eb-save{left:60.5%;width:17%}
.eb-pages{position:absolute;right:11%;bottom:22%;display:flex;gap:4px;align-items:center;color:#e4caa0;font-size:1.3cqw;z-index:4}
.eb-pages button{font:inherit;border:1px solid #9b7b50;background:#20150fe0;color:inherit;min-width:30px;min-height:25px}
.eb-empty{position:absolute;inset:43% 15% auto 15%;text-align:center;color:#dbc5a4;text-shadow:0 2px 4px #190900;font-size:clamp(12px,2cqw,22px);pointer-events:none}
.eb-modal{position:absolute;inset:0;z-index:6;display:grid;place-items:center;background:#050403c9;backdrop-filter:blur(3px)}
.eb-detail{position:relative;width:min(77%,780px);max-height:92%;overflow:auto;padding:3% 4%;color:#2d2014;background:#ccb080 url('journal-paper.webp') center/100% 100% no-repeat;box-shadow:0 7px 35px #000;border:1px solid #a88b57;font-size:clamp(12px,2cqw,22px);line-height:1.65}
.eb-detail h2{font-size:1.25em;margin:0 12% 12px 0;border-bottom:1px solid #7b5838}.eb-detail p{white-space:pre-wrap;margin:12px 0 0}.eb-detail img{display:block;max-width:100%;max-height:43cqh;object-fit:contain;margin:auto;box-shadow:0 2px 8px #35240e66}
.eb-detail .eb-detail-close{position:absolute;right:3%;top:3%;background:transparent;border:0;color:#49301c;font-size:1.8em;line-height:1;padding:3px 9px}
.eb-status{position:absolute;left:50%;top:3%;transform:translateX(-50%);z-index:5;padding:4px 10px;max-width:64%;background:#110d09db;color:#f2dec0;font-size:clamp(10px,1.3cqw,16px);text-align:center;pointer-events:none}
@media(prefers-reduced-motion:reduce){.eb-root{transition:none}}
`;
function mount(parent){
 const style=document.createElement('style');style.textContent=CSS;document.head.append(style);
 const root=document.createElement('section');root.className='eb-root';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','調査資料');
 root.innerHTML='<div class="eb-scene"><button class="eb-close" aria-label="閉じる">×</button><button class="eb-import">絵の素材を取り込む</button><input type="file" accept=".zip,application/zip" hidden><button class="eb-thread-toggle" aria-pressed="false">糸を結ぶ</button><div class="eb-cards"></div><svg class="eb-threads" viewBox="0 0 1000 500" preserveAspectRatio="none"></svg><div class="eb-desk"></div><div class="eb-empty">まだ調査資料はありません。</div><div class="eb-pages"><button class="eb-prev" aria-label="前の資料">‹</button><span></span><button class="eb-next" aria-label="次の資料">›</button></div><button class="eb-book eb-sheet" aria-label="探索者資料"><span>探索者資料</span></button><button class="eb-book eb-save" aria-label="セーブ"><span>セーブ</span></button><div class="eb-status" hidden></div><div class="eb-modal" hidden><div class="eb-detail" tabindex="-1"><button class="eb-detail-close" aria-label="資料を閉じる">×</button><h2></h2><img hidden><p></p></div></div></div>';
 parent.append(root);const $=q=>root.querySelector(q),scene=$('.eb-scene'),cards=$('.eb-cards'),desk=$('.eb-desk'),svg=$('.eb-threads'),modal=$('.eb-modal'),status=$('.eb-status'),file=$('input'),toggle=$('.eb-thread-toggle');
 let entries=[],links=[],page=0,linking=false,selected=null,closing=0,notice=0,paperUrl='',roomUrl='',previousFocus=null;
 function say(message){clearTimeout(notice);status.textContent=message;status.hidden=false;notice=setTimeout(()=>status.hidden=true,2600)}
 async function loadArt(){
  if(!window.AssetStore)return;
  try{const [room,paper]=await Promise.all([AssetStore.get('evidence-board/room.webp'),AssetStore.get('evidence-board/paper.webp')]);
   if(room){if(roomUrl)URL.revokeObjectURL(roomUrl);roomUrl=URL.createObjectURL(room);scene.style.backgroundImage='url("'+roomUrl+'")';scene.classList.add('eb-art');$('.eb-import').hidden=true;}
   if(paper){if(paperUrl)URL.revokeObjectURL(paperUrl);paperUrl=URL.createObjectURL(paper);}if(!root.hidden)render();
  }catch(e){console.warn('evidence artwork',e)}
 }
 function details(e){modal.hidden=false;$('.eb-detail h2').textContent=e.title;$('.eb-detail p').textContent=e.text||'';const image=$('.eb-detail img');image.hidden=!e.image;if(e.image){image.src=e.image;image.alt=e.title}else image.removeAttribute('src');$('.eb-detail').focus()}
 function closeDetail(){modal.hidden=true;$('.eb-detail img').removeAttribute('src')}
 function changeLink(e){if(!selected){selected=e.id;say('結びたいもう一つの証拠を選んでください。')}else if(selected===e.id){selected=null}else{const a=selected,b=e.id,i=links.findIndex(l=>(l[0]===a&&l[1]===b)||(l[0]===b&&l[1]===a));if(i>=0){links.splice(i,1);say('糸を外しました。')}else{links.push([a,b]);say('糸を結びました。')}selected=null}render()}
 function make(e,i){const b=document.createElement('button');b.type='button';b.dataset.evidence=e.id;b.setAttribute('aria-label',e.title);b.className=e.kind==='object'?'eb-object':'eb-card'+(e.kind==='photo'?' eb-photo':'');if(selected===e.id)b.classList.add('eb-selected');b.style.setProperty('--tilt',[-5,3,-2,5,2,-4,4,-3][i%8]+'deg');if(paperUrl&&e.kind==='paper')b.style.backgroundImage='url("'+paperUrl+'")';const title=document.createElement('span');title.className='eb-card-title';title.textContent=e.title;if(e.image&&(e.kind==='photo'||e.kind==='object')){const img=document.createElement('img');img.src=e.image;img.alt='';b.append(img,title)}else{const copy=document.createElement('span');copy.className='eb-card-copy';copy.textContent=e.face||e.text;b.append(title,copy)}b.onclick=()=>linking&&e.kind!=='object'?changeLink(e):details(e);return b}
 function drawLinks(){svg.replaceChildren();if(root.hidden)return;const rr=scene.getBoundingClientRect();if(!rr.width||!rr.height)return;const map=new Map([...cards.querySelectorAll('[data-evidence]')].map(b=>{const r=b.getBoundingClientRect();return[b.dataset.evidence,[(r.left+r.width/2-rr.left)*1000/rr.width,(r.top-rr.top+4)*500/rr.height]]}));for(const [a,b] of links){if(!map.has(a)||!map.has(b))continue;const p=map.get(a),q=map.get(b),l=document.createElementNS('http://www.w3.org/2000/svg','line');l.setAttribute('x1',p[0]);l.setAttribute('y1',p[1]);l.setAttribute('x2',q[0]);l.setAttribute('y2',q[1]);l.setAttribute('stroke','#9c2521');l.setAttribute('stroke-width','1.5');svg.append(l)}}
 function render(){cards.replaceChildren();desk.replaceChildren();const list=entries.filter(e=>e.kind!=='object'),objects=entries.filter(e=>e.kind==='object'),count=Math.max(1,Math.ceil(Math.max(list.length/8,objects.length/3)));page=Math.min(page,count-1);list.slice(page*8,page*8+8).forEach((e,i)=>cards.append(make(e,i)));objects.slice(page*3,page*3+3).forEach((e,i)=>desk.append(make(e,i)));$('.eb-empty').hidden=entries.length>0;$('.eb-pages').hidden=count<=1;$('.eb-pages span').textContent=(page+1)+' / '+count;$('.eb-prev').disabled=page===0;$('.eb-next').disabled=page>=count-1;requestAnimationFrame(drawLinks)}
 function open(data){clearTimeout(closing);entries=data.filter(e=>e&&e.id&&e.title&&e.text);previousFocus=document.activeElement;root.hidden=false;closeDetail();linking=false;selected=null;toggle.setAttribute('aria-pressed','false');render();requestAnimationFrame(()=>{if(!root.hidden){root.classList.add('eb-visible');$('.eb-close').focus()}});loadArt()}
 function close(immediate=false){clearTimeout(closing);closeDetail();root.classList.remove('eb-visible');selected=null;linking=false;if(immediate){root.hidden=true;return}closing=setTimeout(()=>{root.hidden=true;previousFocus?.focus?.()},290)}
 $('.eb-close').onclick=()=>close();$('.eb-detail-close').onclick=closeDetail;modal.addEventListener('click',e=>{if(e.target===modal)closeDetail()});$('.eb-prev').onclick=()=>{page--;selected=null;render()};$('.eb-next').onclick=()=>{page++;selected=null;render()};toggle.onclick=()=>{linking=!linking;selected=null;toggle.setAttribute('aria-pressed',String(linking));say(linking?'二つの証拠を選んでください。':'糸の操作を終了しました。');render()};
 $('.eb-save').onclick=()=>details({title:'セーブ',text:'保存機能は未実装です。データの保存内容は今後決定します。'});$('.eb-sheet').onclick=()=>details({title:'探索者資料',text:'探索者シートは制作予定です。表示項目・能力値はまだ確定していません。'});
 $('.eb-import').onclick=()=>file.click();file.onchange=async()=>{const f=file.files?.[0];if(!f)return;$('.eb-import').disabled=true;try{if(!window.AssetStore)throw Error('素材倉庫が利用できません');const result=await AssetStore.importZip(f,{folder:'evidence-board',overwrite:true});await loadArt();if(!scene.classList.contains('eb-art'))throw Error('背景素材が見つかりません');say(result.failed?'一部の素材を取り込めませんでした。':'絵の素材を取り込みました。')}catch(e){say('取り込み失敗：'+e.message)}finally{$('.eb-import').disabled=false;file.value=''}};
 for(const ev of ['click','pointerdown','pointerup','pointermove','touchstart','touchend','touchmove','mousedown','mouseup','wheel'])root.addEventListener(ev,e=>e.stopPropagation());
 root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();modal.hidden?close():closeDetail()}});
 if(window.ResizeObserver)new ResizeObserver(drawLinks).observe(scene);
 loadArt();return {open,close,isOpen:()=>!root.hidden,reset:()=>{close(true);entries=[];links=[];page=0}};
}
window.PreviewEvidenceBoard={VERSION,mount};
})();