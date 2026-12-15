'use strict';
// Device data travels only through private ports. Never put it in a URL, request or log.
window.DeviceReader=(()=>{
 const origin='https://rintokukdx.github.io',url=origin+'/horror-game/tools/device-parts.html';
 const marker=id=>'device-linked-v1:'+id;
 const linked=id=>{try{return localStorage.getItem(marker(id))==='yes'}catch{return false}};
 function remember(id,v){try{if(v)localStorage.setItem(marker(id),'yes');else localStorage.removeItem(marker(id))}catch{}}
 // A browser may need one activation on the embedded game origin, in addition
 // to the owner's first-party approval. This step never transfers any assets.
 let dismiss=()=>{};
 function offer(id,host,report){
  dismiss();
  const frame=document.createElement('iframe');
  frame.title='自動読込を許可';frame.allow='storage-access';frame.referrerPolicy='no-referrer';
  const channel=new MessageChannel();
  let timeout;
  function ready(e){
   if(e.origin!==origin||e.source!==frame.contentWindow||e.data?.type!=='device-reader-ready-v1')return;
   clearTimeout(timeout);window.removeEventListener('message',ready);
   e.source.postMessage({type:'device-read-v1',id,grant:true},origin,[channel.port2]);
  }
  dismiss=()=>{
   clearTimeout(timeout);window.removeEventListener('message',ready);
   channel.port1.close();frame.remove();dismiss=()=>{};
  };
  channel.port1.onmessage=e=>{dismiss();report(!!e.data?.granted)};
  timeout=setTimeout(()=>dismiss(),8000);
  window.addEventListener('message',ready);frame.src=url;host.append(frame);
 }
 function read(id,interactive){
  return new Promise((resolve,reject)=>{
   let child,frame,port,busy=false,finished=false,timeout,closed;
   const end=(data,error)=>{
    if(finished)return;
    finished=true;clearTimeout(timeout);clearInterval(closed);
    window.removeEventListener('message',ready);port?.close();frame?.remove();
    if(interactive&&child&&!child.closed)child.close();
    if(error)reject(Error(error));else resolve(data);
   };
   function ready(e){
    if(busy||!child||e.origin!==origin||e.source!==child||e.data?.type!=='device-reader-ready-v1')return;
    busy=true;
    const channel=new MessageChannel();port=channel.port1;
    port.onmessage=event=>{
     const {data,error,remember:keep}=event.data||{};
     if(error==='cancel')return end(null);
     if(!data||data.id!==id||!Array.isArray(data.settings)||!Array.isArray(data.files)||!data.versions||
       data.settings.length>20||data.files.length>28||
       !data.files.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&row[1] instanceof Blob&&row[1].size>0)||
       !data.settings.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&typeof row[1]==='string'&&row[1].length<=65536)){
      return end(null,'端末の素材・設定を読み込めませんでした');
     }
     remember(id,keep===true);end(data);
    };
    child.postMessage({type:'device-read-v1',id},origin,[channel.port2]);
   }
   window.addEventListener('message',ready);
   timeout=setTimeout(()=>end(null,interactive?'ゲーム側の読み込みを確認できませんでした':'自動読込には再接続が必要です'),interactive?120000:4500);
   if(interactive){
    child=window.open(url,'_blank');
    if(!child)return end(null,'ポップアップを許可してから再度お試しください');
    closed=setInterval(()=>{if(child.closed&&!finished){clearInterval(closed);setTimeout(()=>end(null,busy?'':'ゲーム側と接続できませんでした'),500)}},500);
   }else{
    frame=document.createElement('iframe');frame.hidden=true;frame.allow='storage-access';frame.referrerPolicy='no-referrer';
    frame.src=url;document.body.append(frame);child=frame.contentWindow;
   }
  });
 }
 function summary(data){
  const labels={evidence:['evidence-board/room.webp','背景'],battle:['tachie/trial_b.png','立ち絵']};
  const [path,name]=labels[data.id]||[];
  const detail=path?(data.files.some(([k])=>k===path)?name+'あり':name+'は端末に未登録'):'素材'+data.files.length+'件';
  return '端末 · '+detail+' · 設定'+data.settings.length+'件';
 }
 return {linked,read,summary,offer,reset:()=>dismiss()};
})();
