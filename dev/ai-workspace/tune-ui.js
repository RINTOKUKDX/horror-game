'use strict';
window.TuneUI=(()=>{
 const $=id=>document.getElementById(id),box=$('tune-dialog'),frame=$('tune-screen'),controls=$('tune-controls');
 let current,port,k,rows,parts=[],ranges=[],events=[],mode='pick',last='',watch=0;
 const pending=new Map();
 const info=t=>$('tune-state').textContent=t;
 function post(data){port?.postMessage(data)}
 function choose(v){
  mode=v;last='';controls.replaceChildren();parts=[];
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
  k=stream;current=null;rows=[];parts=[];events=[];ranges=[];last='';
  $('tools-menu').open=false;
  controls.replaceChildren();info('画面を準備中…');box.showModal();$('tune-save').disabled=true;
  const request=++watch;
  try{
   const r=await api('/api/tune',{stream:k,op:'open'});
   if(request!==watch||!box.open)return;
   current=r;rows=structuredClone(r.rows);box.dataset.wide=r.orientation==='landscape'?'yes':'no';
   frame.onload=()=>{
    if(!box.open||request!==watch)return;
    const channel=new MessageChannel();port?.close();port=channel.port1;
    port.onmessage=({data:m})=>{
     if(!box.open||!m)return;
     if(m.ranges)ranges=m.ranges;
     if(m.mode!==mode)return;
     if(m.parts){rows=m.rows;parts=m.parts;events=m.events}
     $('tune-save').disabled=false;refreshControls();
    };
    frame.contentWindow.postMessage('studio-tune','*',[channel.port2]);choose('pick');
    setTimeout(()=>{if(request===watch&&$('tune-save').disabled)info('画面に接続できません。開き直してください')},5000);
   };
   frame.src=r.url;
  }catch(e){info(e.message)}
 }
 $('tune-open').onclick=open;$('tune-menu').onclick=open;
 $('tune-close').onclick=()=>box.close();
 box.onclose=()=>{watch++;frame.onload=null;frame.removeAttribute('src');port?.close();port=null};
 $('tune-reset').onclick=()=>{if(!current)return;rows=structuredClone(current.rows);post({rows});refreshControls(true)};
 $('tune-clear').onclick=()=>{rows=[];post({rows});refreshControls(true)};
 $('tune-ask').onclick=()=>{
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
  const linked=data?.gameDraft?.files?.[stream]?.length&&data?.tunable?.includes(stream);
  $('tune-open').hidden=!linked||(document.body.dataset.mode||'overview')!=='overview';
  $('tune-menu').hidden=!linked||!$('tune-open').hidden;
  const selected=pending.get(stream);
  $('tune-target').hidden=!selected;
  $('tune-target').textContent=selected?'対象：'+(selected.parts.map(x=>x.label).join('、').slice(0,34)||'操作記録')+' ×':'';
 }
 $('tune-target').onclick=()=>{pending.delete(stream);sync()};
 return {sync,get:k=>pending.get(k),clear:k=>pending.delete(k)};
})();
