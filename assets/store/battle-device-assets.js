// Read only the battle assets named by the public game. No message or upload.
(function(){
 'use strict';
 if(!window.StudioEmbed?.active || location.origin==='null' || self.origin==='null')return;
 function readFiles(factory,paths){
  return new Promise((resolve,reject)=>{
   const request=factory.open('assetStore');
   let empty=false;
   request.onupgradeneeded=()=>{empty=true;request.transaction.abort()};
   request.onerror=()=>empty?resolve([]):reject(request.error);
   request.onblocked=()=>reject(Error('busy'));
   request.onsuccess=()=>{
    const db=request.result,found=[];
    try{
     const tx=db.transaction('files','readonly'),store=tx.objectStore('files');
     tx.oncomplete=()=>resolve(found);
     tx.onabort=()=>reject(tx.error);
     for(const path of paths){
      const r=store.get(path);
      r.onsuccess=()=>{
       const blob=r.result?.blob;
       if(blob instanceof Blob&&blob.size>0)found.push([path,blob]);
      };
     }
    }catch(e){reject(e)}finally{db.close()}
   };
  });
 }
 function settings(storage,key){
  try{return JSON.parse(storage.getItem(key)||'null')}catch{return null}
 }
 async function read(paths){
  if(!document.requestStorageAccess)throw Error('unsupported');
  const access=await document.requestStorageAccess({indexedDB:true,localStorage:true});
  if(!access?.indexedDB||!access.localStorage)throw Error('unsupported');
  const files=await readFiles(access.indexedDB,paths);
  const storage=access.localStorage;
  const look=settings(storage,'lookSettingsV1');
  const movement=settings(storage,'moveRulesV2')||settings(storage,'moveRulesV1');
  const height=movement?.climbRoll;
  const style=storage.getItem('battle3dCutin');
  return {files,look,height:Number.isSafeInteger(height)&&height>=2?height:3,
   style:['name','sepia','face','off'].includes(style)?style:'name'};
 }
 window.BattleDeviceAssets={read};
})();