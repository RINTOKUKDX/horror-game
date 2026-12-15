'use strict';
// Assemble one isolated document from the selected revision + this tab's overlay.
// All editor resources come from Studio. Nothing here writes into the game tree.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Multi=require('./multi-draft.cjs');
const asset=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
function bootstrap(id,token){
 const root=document.documentElement;
 window.StudioEmbed={active:true,playing:()=>root.classList.contains('studio-playing')};
 root.classList.add('studio-embedded');root.dataset.part=id;
 const store=new Map();
 // Gameplay may depend on storage even though the private frame has an opaque
 // origin. Provide only per-document scratch values. No parent credentials.
 const scratch={getItem:k=>store.get(String(k))??null,setItem:(k,v)=>store.set(String(k),String(v)),removeItem:k=>store.delete(String(k)),clear:()=>store.clear(),key:i=>[...store.keys()][i]??null,get length(){return store.size}};
 try{Object.defineProperty(window,'localStorage',{value:scratch})}catch{}
 let dice=null,panel=null;
 const bridge=window.PartView={id,token,
  snapshot(rows){
   let values;
   if(id==='evidence')values=window.EvidenceLabSnapshot?.().settings;
   if(id==='dice')values=dice?.cfg;
   if(id==='battle'&&panel){
    values={...LookSettings.get()};
    for(const k of ['moveSpeed','introWide','ringSpin','shootSens','lookFrame'])values[k]=panel.get(k);
   }
   return values?{values:{...values},objects:rows}:null;
  },
  post(message){parent.postMessage({...message,token},'*')}
 };
 // Observe the normal game factories. Keep these adapters out of the shipped game.
 function watch(name,init){
  Object.defineProperty(window,name,{configurable:true,set(value){
   Object.defineProperty(window,name,{value,writable:true,configurable:true});
   init(value);
  }});
 }
 watch('GameParts',api=>{
  const decorate=api.decorate;
  api.decorate=(part,...args)=>{if(part!==id)return decorate(part,...args)};
 });
 if(id==='evidence'){
  // The normal ZIP reader is game code. Keep imported artwork in this view's
  // memory, since browser storage in an opaque frame is not the game's store.
  watch('AssetStore',store=>{
   const files=new Map();
   store.get=async key=>files.get(key)||null;
   store.importZip=async file=>{
    if(!window.ZipIO||file.size>80*1024*1024)throw Error('ZIPを開けません');
    const found=new Map();
    for(const item of await ZipIO.list(file)){
     const name=item.name.split('/').at(-1);
     if(!['room.webp','paper.webp'].includes(name)||item.dir)continue;
     if(item.locked||item.size>16*1024*1024||found.has(name))throw Error('素材のサイズまたは重複を確認してください');
     const blob=await ZipIO.extract(file,item,'image/webp');
     const url=URL.createObjectURL(blob),probe=new Image();probe.src=url;
     try{await probe.decode()}finally{URL.revokeObjectURL(url)}
     found.set(name,blob);
    }
    if(!found.size)throw Error('背景または紙の素材が見つかりません');
    for(const [name,blob] of found)files.set('evidence-board/'+name,blob);
    return {failed:0,added:found.size};
   };
  });
 }
 if(id==='dice'||id==='battle'){
  watch(id==='dice'?'HorrorDice':'SettingsPanel',api=>{
   const create=api.create;
   api.create=function(opts){
    const instance=create.call(this,opts);
    if(id==='dice'&&opts.root?.id==='stage')dice=instance;
    if(id==='battle'&&opts.key?.startsWith('battle3dSettings'))panel=instance;
    return instance;
   };
  });
 }
 addEventListener('message',e=>{
  if(e.source!==parent||e.data?.token!==bridge.token||e.data.type!=='studio-layout-v1')return;
  root.classList.toggle('studio-playing',!!e.data.playing);
  window.dispatchEvent(new Event('resize'));
 });
}
function assemble({id,page,repo,rev,paths,changes,target,tickets}){
 const token=crypto.randomBytes(16).toString('hex');
 const html=Multi.previewPage(repo,rev,paths,changes,page,target.root,{editor:true});
 const start='<script>('+bootstrap.toString()+')('+JSON.stringify(id)+','+JSON.stringify(token)+')</script>';
 const zipPath='assets/store/zip-io.js';
 const zip=id==='evidence'&&paths.includes(zipPath)?'<script>'+Multi.working(repo,rev,paths,changes,zipPath).replace(/<\/script/gi,'<\\/script')+'</script>':'';
 const css='<style>'+asset('part-layout.css')+'\n'+asset('studio-editor.css')+'</style>';
 const js=['studio-selection.js','studio-timeline.js','studio-editor.js'].map(asset).join('\n');
 const boot='<script>(()=>{"use strict";\n'+js.replace(/<\/script/gi,'<\\/script')+'\ndocument.addEventListener("DOMContentLoaded",mount,{once:true});})();</script>';
 // Keep the draft CSP and the public asset base ahead of every script.
 const split=html.indexOf('<script>');
 if(split<0)throw Error('画面の形式を確認できません');
 const view=html.slice(0,split)+start+html.slice(split);
 const end=view.search(/<\/head\s*>/i);
 if(end<0)throw Error('画面のヘッダーがありません');
 const url=tickets.issue(view.slice(0,end)+zip+css+boot+view.slice(end));
 return {url,token,revision:rev,hasDraft:changes.length>0};
}
module.exports={assemble};
