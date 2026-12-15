// First-party, read-only access to the same device storage as the game.
// No request may supply a path, setting name, URL or script.
(()=>{
 'use strict';
 const versions=Object.create(null);
 window.GameParts={define(id,{version}){versions[id]=version}};
 const parts={
  evidence:['調査資料・UI','背景・紙の画像と掲示状態、配置や演出の設定'],
  battle:['戦闘','立ち絵、戦闘で使うモデル、見た目・カメラ・移動ルール・カットイン・ダイスの設定と画像'],
  dice:['ダイス','ダイスの表示・動き・音の設定と画像']
 };
 const dice=['tray-bronze','cutin-diceroll','cutin-hit','cutin-damage','face2-t2a','face2-t2b','face2-t2d4','face2-sq2','face2-kite2','face2-pent2'].map(n=>'dice/'+n+'.webp');
 const models=['investigator_purple','fanatic','ghoul','deep_one','student_m','student_f','student_m_sd','chinpira_sd','man1','cthulhu'].map(n=>'model3d/'+n+'.glb');
 const paths={evidence:['evidence-board/room.webp','evidence-board/paper.webp'],dice,battle:['tachie/trial_b.png',...models,...dice]};
 function assets(factory,keys){
  return new Promise((resolve,reject)=>{
   const request=factory.open('assetStore');
   let absent=false,blocked=false;
   request.onupgradeneeded=()=>{absent=true;request.transaction.abort()};
   request.onerror=()=>absent?resolve([]):reject(Error('storage'));
   request.onblocked=()=>{blocked=true;reject(Error('busy'))};
   request.onsuccess=()=>{
    const db=request.result,files=[];
    if(blocked){db.close();return}
    try{
     const tx=db.transaction('files','readonly'),store=tx.objectStore('files');
     let total=0;
     tx.oncomplete=()=>resolve(files);
     tx.onabort=()=>reject(Error('storage'));
     for(const key of keys){
      const read=store.get(key);
      read.onsuccess=()=>{
       const blob=read.result?.blob;
       if(!blob)return;
       if(!(blob instanceof Blob)||!blob.size||blob.size>48*1024**2||(total+=blob.size)>96*1024**2){tx.abort();return}
       files.push([key,blob]);
      };
     }
    }catch(e){reject(e)}finally{db.close()}
   };
  });
 }
 async function snapshot(id,storage,factory){
  const settings=[],used={};
  function take(name,part){
   if(part){
    const v=versions[part];
    if(v!==''&&!/^[0-9a-f]{16}$/.test(v))throw Error('version');
    used[part]=v;
    if(v)name+=':'+v;
   }
   const value=storage.getItem(name);
   if(value==null)return;
   if(value.length>65536)throw Error('size');
   if(!/^battle3d(?:Cutin|AimStyle|Marks|Curtain|GhostCam|RingStyle)$/.test(name))JSON.parse(value,(k,v)=>{
    if(['__proto__','constructor','prototype'].includes(k))throw Error('value');
    return v;
   });
   settings.push([name,value]);
  }
  if(id==='evidence'){
   take('evidence-board-lab-v1',id);
   take('evidence-board-lab-state-v1',id);
   if(versions[id])take('evidence-board-lab-state-v1');
  }else{
   take('diceCfg1','dice');
   if(id==='battle'){
    take('battle3dCamAdj');take('lookSettingsV1',id);take('battle3dSettings',id);
    for(const key of ['moveRulesV2','moveRulesV1','battle3dCutin','battle3dAimStyle','battle3dMarks','battle3dCurtain','battle3dGhostCam','battle3dRingStyle'])take(key);
   }
  }
  const files=await assets(factory,paths[id]);
  for(const [key,blob] of files){
   if(key.endsWith('.glb')){
    const header=new DataView(await blob.slice(0,12).arrayBuffer());
    if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||header.getUint32(8,true)!==blob.size)throw Error('model');
   }else if(typeof createImageBitmap==='function'){
    const bitmap=await createImageBitmap(blob);bitmap.close();
   }
  }
  return {id,settings,versions:used,files};
 }
 const popup=self===top,peer=popup?window.opener:parent,$=id=>document.getElementById(id);
 if(!peer)return;
 let bound=false;
 addEventListener('message',async e=>{
  const id=e.data?.id,port=e.ports[0];
  if(bound||e.source!==peer||!port||e.data?.type!=='device-read-v1'||!Object.hasOwn(parts,id))return;
  if(!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net$/.test(e.origin))return;
  bound=true;
  const link='device-read-v1:'+id;
  function done(result){
   port.postMessage(result);port.close();
   if(popup){$('status').textContent='制作AIに戻ってください。';window.close()}
  }
  if(!popup&&e.data.grant===true){
   document.documentElement.classList.add('inline');
   $('status').hidden=true;
   if(!document.requestStorageAccess)return done({error:'unsupported'});
   const button=$('grant');button.hidden=false;
   button.onclick=async event=>{
    if(!event.isTrusted)return;
    button.disabled=true;
    try{
     // Browser permission must originate from a tap inside the game origin.
     const handle=await document.requestStorageAccess({localStorage:true,indexedDB:true});
     if(handle?.localStorage?.getItem(link)===e.origin&&handle.indexedDB)return done({granted:true});
    }catch{}
    done({error:'permission'});
   };
   return;
  }
  if(!popup){
   try{
    const handle=await document.requestStorageAccess({localStorage:true,indexedDB:true});
    if(handle?.localStorage?.getItem(link)!==e.origin||!handle.indexedDB)return done({error:'permission'});
    return done({data:await snapshot(id,handle.localStorage,handle.indexedDB),remember:true});
   }catch{return done({error:'permission'})}
  }
  const main=document.querySelector('main');
  $('part').textContent=parts[id][0];$('scope').textContent=parts[id][1]+'を読み込みます。';
  $('site').textContent=e.origin;$('status').textContent='';main.hidden=false;
  try{$('remember').checked=localStorage.getItem(link)===e.origin}catch{}
  $('cancel').onclick=()=>done({error:'cancel'});
  $('allow').onclick=async event=>{
   if(!event.isTrusted||!navigator.userActivation.isActive)return;
   main.hidden=true;$('status').textContent='読み込み中…';
   try{
    const data=await snapshot(id,localStorage,indexedDB);
    const remember=$('remember').checked;
    if(remember)localStorage.setItem(link,e.origin);
    else if(localStorage.getItem(link)===e.origin)localStorage.removeItem(link);
    done({data,remember});
   }catch{done({error:'storage'})}
  };
 });
 // The signal contains no game or owner data. Actual replies use the accepted port only.
 window.addEventListener('load',()=>peer.postMessage({type:'device-reader-ready-v1'},'*'),{once:true});
})();
