'use strict';
window.TuneUI=(()=>{
 const $=id=>document.getElementById(id),box=$('tune-dialog'),controls=$('tune-controls');
 let frame=$('tune-screen');
 function newFrame(src){
  const fresh=frame.cloneNode(false);
  if(src)fresh.src=src;else fresh.removeAttribute('src');
  frame.replaceWith(fresh);frame=fresh;
 }
 let current,port,k,rows,parts=[],ranges=[],events=[],mode='pick',last='',watch=0;
 const pending=new Map();
 let photo='',handing=false;
 function markState(m){
  if(!m.ready)return;
  photo=typeof m.image==='string'&&m.image.length<1800000&&/^\x2f9j\x2f[A-Za-z0-9+/=]+$/.test(m.image)?m.image:'';
  const marked=parts.length>0;
  $('review-chat').disabled=!marked;$('review-photo').disabled=!marked||!photo;
  info(!marked?'止めた画面をタップ。中心からドラッグで丸を広げます':photo?'画像付きはゲームの描画部分と○を添付します':'○の位置と操作記録を渡せます。画像は取得できません');
 }
 const info=t=>$('tune-state').textContent=t;
 const floating=$('review-float');
 let drag=null,dragged=false;
 function wide(on){
  box.classList.toggle('review-wide',on);
  $('review-wide').textContent=on?'縮小':'拡大';
  floating.style.left='';floating.style.top='';drag=null;
 }
 $('review-wide').onclick=()=>{
  if(mode==='mark')choose('play');
  wide(!box.classList.contains('review-wide'));
 };
 floating.onpointerdown=e=>{
  if(!e.isPrimary)return;
  const r=floating.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,l:r.left,t:r.top};
  dragged=false;floating.setPointerCapture(e.pointerId);
 };
 floating.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!dragged&&Math.hypot(dx,dy)<5)return;
  dragged=true;
  floating.style.left=Math.max(4,Math.min(innerWidth-floating.offsetWidth-4,drag.l+dx))+'px';
  floating.style.top=Math.max(4,Math.min(innerHeight-floating.offsetHeight-4,drag.t+dy))+'px';
 };
 floating.onpointerup=floating.onpointercancel=()=>{drag=null};
 floating.onclick=e=>{if(!dragged||e.detail===0)choose('mark')};
 window.addEventListener('resize',()=>{floating.style.left='';floating.style.top=''});
 function post(data){port?.postMessage(data)}
 function choose(v){
  if(handing)return;
  mode=v;last='';photo='';
  box.dataset.review=v==='mark'?'mark':v==='play'?'play':'';
  $('review-tools').hidden=v!=='mark';
  $('review-chat').disabled=$('review-photo').disabled=true;
  if(v==='mark')info('停止中…');
  controls.replaceChildren();parts=[];
  for(const b of box.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===mode));
  post({mode});
 }
 for(const b of box.querySelectorAll('[data-tool]'))b.onclick=()=>choose(b.dataset.tool);
 function update(sel,prop,value){
  let row=rows.find(x=>x.sel===sel);
  if(!row){row={sel};rows.push(row)}
  row[prop]=value;
 }
 function slider(label,prop,min,max,step,fallback,targets){
  const line=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
  input.type=prop==='color'?'color':'range';input.min=min;input.max=max;input.step=step;
  input.value=rows.find(x=>x.sel===targets[0])?.[prop]??fallback;out.textContent=input.value;
  input.oninput=()=>{
   out.textContent=input.value;
   for(const s of targets)update(s,prop,prop==='color'?input.value:Number(input.value));
   post({rows});
  };
  line.append(label,input,out);controls.append(line);
 }
 function refreshControls(force=false){
  const selected=parts.map(x=>x.selector),key=JSON.stringify([selected,ranges,mode]);
  if(!force&&last===key){
   if(!controls.contains(document.activeElement)){
    for(const el of controls.querySelectorAll('[data-prop]')){
     const value=rows.find(x=>x.sel===selected[0])?.[el.dataset.prop];
     if(value!==undefined){el.value=value;el.nextElementSibling.textContent=value}
    }
   }
   return;
  }
  last=key;controls.replaceChildren();
  info(mode==='play'?'試遊中':parts.map(x=>x.label).join('・').slice(0,56)||(mode==='area'?'指で囲んで選択':'画面で選択・ドラッグ・ピンチ'));
  if(selected.length&&mode!=='play'){
   const props=[['横位置','x',-1000,1000,1,0],['縦位置','y',-1000,1000,1,0],['大きさ','scale',10,500,1,100],['角度','angle',-180,180,1,0],['不透明度','opacity',0,100,1,100],['明るさ','light',0,250,1,100],['文字色','color',0,0,1,'#ffffff']];
   for(const p of props){slider(...p,selected);controls.lastChild.querySelector('input').dataset.prop=p[1]}
  }
  for(const v of ranges)slider(v.label,'value',v.min,v.max,v.step,v.value,[v.selector]);
 }
 async function open(){
  wide(false);box.dataset.review='';
  k=stream;current=null;rows=[];parts=[];events=[];ranges=[];last='';
  $('tools-menu').open=false;
  controls.replaceChildren();info('画面を準備中…');box.showModal();$('tune-save').disabled=true;
  const request=++watch;
  try{
   const r=await api('/api/tune',{stream:k,op:'open'});
   if(request!==watch||!box.open)return;
   current=r;rows=structuredClone(r.rows);box.dataset.wide=r.orientation==='landscape'?'yes':'no';
   newFrame(r.url);
   frame.onload=()=>{
    if(!box.open||request!==watch)return;
    const channel=new MessageChannel();port?.close();port=channel.port1;
    port.onmessage=({data:m})=>{
     if(!box.open||!m)return;
     if(m.ranges)ranges=m.ranges;
     if(m.mode!==mode)return;
     if(m.parts){rows=m.rows;parts=m.parts;events=m.events}
     if(mode==='mark'){markState(m);return}
     $('tune-save').disabled=false;refreshControls();
    };
    frame.contentWindow.postMessage('studio-tune','*',[channel.port2]);choose('pick');
    setTimeout(()=>{if(request===watch&&$('tune-save').disabled)info('画面に接続できません。開き直してください')},5000);
   };

  }catch(e){info(e.message)}
 }
 $('tune-open').onclick=open;$('tune-menu').onclick=open;
 $('tune-close').onclick=()=>box.close();
 box.onclose=()=>{photo='';watch++;frame.onload=null;newFrame(null);port?.close();port=null};
 $('tune-reset').onclick=()=>{if(!current)return;rows=structuredClone(current.rows);post({rows});refreshControls(true)};
 $('tune-clear').onclick=()=>{rows=[];post({rows});refreshControls(true)};
 $('review-resume').onclick=()=>choose('play');
 async function chatWithMark(includeImage){
  if(handing||mode!=='mark'||!current||!parts.length||k!==stream||!box.open)return;
  const selected={page:current.page,parts,events},owner=k,id=watch;
  if(includeImage){
   if(!photo||window.Attachments.busy()||window.Attachments.ids(k).length>=3)return info('画像を添付できません。位置だけでも相談できます');
   handing=true;info('画像を添付中…');
   try{
    const meta=await api('/api/attachment',{stream:owner,name:'review-circle.jpg',data:photo});
    if(id!==watch||!box.open||owner!==stream)return;
    window.Attachments.pick(owner,meta);
   }catch{info('画像を添付できません。位置だけでも相談できます');return}
   finally{handing=false}
  }
  pending.set(owner,selected);box.close();view('chat');sync();
  $('message').placeholder='○の位置をどう変えたいですか？';
  $('message').focus();
 }
 $('review-chat').onclick=()=>chatWithMark(false);
 $('review-photo').onclick=()=>chatWithMark(true);
 $('tune-ask').onclick=()=>{
  if(mode==='mark')return chatWithMark(false);
  if(!current||!parts.length&&!events.length)return info('画面をタップするか、試遊してください');
  pending.set(k,{page:current.page,parts,events});
  box.close();view('chat');sync();$('message').focus();
 };
 $('tune-save').onclick=async()=>{
  if(!current)return;
  $('tune-save').disabled=true;
  const request=watch;
  try{
   await api('/api/tune',{stream:k,op:'save',digest:current.digest,rows});
   if(request===watch){box.close();inlineKey='';await refresh()}
  }catch(e){info(e.message)}finally{$('tune-save').disabled=false}
 };
 function sync(){
  const simple=document.body.classList.contains('simple-tab');
  const linked=!simple&&!window.StudioLayout.integrated()&&data?.gameDraft?.files?.[stream]?.length&&data?.tunable?.includes(stream);
  $('tune-open').hidden=!linked||(document.body.dataset.mode||'overview')!=='overview';
  $('tune-menu').hidden=!linked||!$('tune-open').hidden;
  const selected=!simple&&pending.get(stream);
  $('tune-target').hidden=!selected;
  const marked=selected?.parts?.[0]?.label?.startsWith('○ ');
  document.body.classList.toggle('review-chat',!!selected);
  $('message').placeholder=marked?'○の位置をどう変えたいですか？':'メッセージを入力';
  $('tune-target').textContent=selected?'対象：'+(selected.parts.map(x=>x.label).join('、').slice(0,34)||'操作記録')+' ×':'';
 }
 $('tune-target').onclick=()=>{pending.delete(stream);sync()};
 async function receive(owner,page,message){
  if(handing||stream!==owner||!Array.isArray(message.parts)||!Array.isArray(message.events))return;
  const parts=message.parts.slice(0,12).filter(x=>typeof x?.label==='string'&&typeof x.selector==='string'&&Number.isFinite(x.x)&&Number.isFinite(x.y))
   .map(p=>({label:p.label.slice(0,72),selector:p.selector.slice(0,160),x:Math.min(100,Math.max(0,p.x)),y:Math.min(100,Math.max(0,p.y))}));
  if(!parts.length)return;
  const events=message.events.filter(x=>typeof x==='string').slice(0,10).map(x=>x.slice(0,120));
  if(message.image){
   if(typeof message.image!=='string'||message.image.length>1800000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(message.image))return;
   if(window.Attachments.busy()||window.Attachments.ids(owner).length>=3)return note('添付は3件までです。位置だけでも相談できます');
   if(!confirm('指定画面の画像をこのタブの下書きに添付しますか？'))return;
   handing=true;
   try{
    const meta=await api('/api/attachment',{stream:owner,name:'review-circle.jpg',data:message.image});
    if(stream!==owner||modeForPage()!=='overview')return;
    window.Attachments.pick(owner,meta);
   }catch{return note('画像を添付できませんでした。位置だけでも相談できます')}
   finally{handing=false}
  }
  pending.set(owner,{page,parts,events});view('chat');sync();$('message').focus();
 }
 function modeForPage(){return document.body.dataset.mode||'overview'}
 return {sync,receive,get:k=>document.body.classList.contains('simple-tab')?undefined:pending.get(k),clear:k=>pending.delete(k)};
})();
