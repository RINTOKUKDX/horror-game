'use strict';
window.Attachments=(()=>{const $=id=>document.getElementById(id);let api,key,notice;const per=new Map();let changed=()=>{},libraryGeneration=0;const uploads=new Map();
const list=k=>{if(!per.has(k))per.set(k,[]);return per.get(k)};
// v0.6.9: attachments are shown by their content like the Claude app: photos as thumbnails, files as small cards. Tap a photo to see it large.
const isImage=m=>m&&(m.kind==='png'||m.kind==='jpeg'||m.kind==='video');
// v0.9.0: a video shows its first frame with a ▶ mark; tapping it shows the still pictures the AI will see.
const isVideo=f=>/^video\//.test(f.type||'')||/\.(?:mp4|mov|m4v|webm|3gp)$/i.test(f.name||'');
function src(k,m,i){return '/api/attachment-file?stream='+encodeURIComponent(k)+'&id='+encodeURIComponent(m.id)+(i?'&frame='+i:'')}
function tile(k,m){const d=document.createElement('div');d.className='att-tile'+(isImage(m)?' att-img':' att-doc')+(m.kind==='video'?' att-video':'');d.title=m.name;
 if(isImage(m)){const img=document.createElement('img');img.alt=m.name;img.loading='lazy';img.src=src(k,m);img.onerror=()=>{img.remove();d.classList.replace('att-img','att-doc');doc(d,m)};d.append(img);img.onclick=e=>{e.stopPropagation();view(k,m)}}else doc(d,m);
 return d}
function doc(d,m){const ext=document.createElement('b');ext.textContent=(String(m.name).split('.').pop()||'').toUpperCase().slice(0,4)||'FILE';const n=document.createElement('span');n.textContent=m.name;d.append(ext,n)}
function view(k,m){let o=$('att-view');if(!o){o=document.createElement('div');o.id='att-view';o.setAttribute('role','dialog');o.onclick=()=>{o.classList.remove('open');setTimeout(()=>{o.hidden=true;o.replaceChildren()},180)};document.body.append(o)}o.replaceChildren();if(m.kind==='video'){o.classList.add('att-frames');for(const [i,f] of (m.frames||[]).entries()){const fig=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.alt=m.name;img.src=src(k,m,i);cap.textContent=f.t+'秒';fig.append(img,cap);o.append(fig)}}else{o.classList.remove('att-frames');const img=document.createElement('img');img.alt=m.name;img.src=src(k,m);o.append(img);if(window.StudioTools){const actions=document.createElement('div');actions.className='art-actions';for(const kind of ['参考にする','素材として組み込む']){const b=document.createElement('button');b.type='button';b.textContent=kind;b.onclick=()=>window.StudioTools.attach(k,m,kind!=='参考にする');actions.append(b)}o.append(actions)}}o.hidden=false;requestAnimationFrame(()=>o.classList.add('open'))}
function thumbs(k,metas){const w=document.createElement('div');w.className='att-row';for(const m of metas||[])w.append(tile(k,m));return w}
function render(){
 $('attach-status').textContent=uploads.get(key())||'';
 $('attach-plus').disabled=uploads.has(key());
 for(const id of ['attach-list','edit-attach-list']){const el=$(id);if(!el)continue;el.replaceChildren();const k=key();for(const m of list(k)){const t=tile(k,m),x=document.createElement('button');x.type='button';x.className='att-x';x.textContent='×';x.setAttribute('aria-label',m.name+' を外す');x.onclick=e=>{e.stopPropagation();const a=list(key()),i=a.findIndex(y=>y.id===m.id);if(i>=0)a.splice(i,1);render()};t.append(x);
 if(id==='attach-list'&&!isImage(m)){
  t.classList.add('att-file-name');
  t.querySelector('span').textContent=m.name;
 }
 el.append(t)}}}
async function video(k,file){const name=/\.[a-z0-9]{2,4}$/i.test(file.name||'')?file.name:'video.mp4';const r=await fetch('/api/attachment-video?stream='+encodeURIComponent(k)+'&name='+encodeURIComponent(name.slice(-120)),{signal:AbortSignal.timeout(180000),method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/octet-stream','X-Horror-Request':'1'},body:file});const x=await r.json().catch(()=>({error:'動画を送れませんでした'}));if(!r.ok)throw Error(x.error||'動画を送れませんでした');return x}
function encode(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)})}
async function library(){const k=key(),el=$('attach-library'),generation=++libraryGeneration;try{const r=await api('/api/attachment-manage',{op:'list',stream:k});if(k!==key()||generation!==libraryGeneration)return;el.replaceChildren();$('attach-library-panel').hidden=false;el.hidden=false;if(!r.items.length)el.textContent='保存済み資料なし';el.className='att-grid';for(const m of r.items){const row=document.createElement('div');row.className='att-cell';const pick=tile(k,m);pick.onclick=()=>{if(k!==key())return;const a=list(k);if(a.some(x=>x.id===m.id))return;if(a.length>=3){notice('添付は3件まで');return}a.push(m);render();notice('添付しました')};const img=pick.querySelector('img');if(img)img.onclick=null;row.append(pick);if(!m.used){const del=document.createElement('button');del.type='button';del.textContent='削除';del.className='att-del';del.onclick=async()=>{if(!confirm(m.name+' を削除しますか？'))return;try{await api('/api/attachment-manage',{op:'delete',stream:k,id:m.id});const a=list(k),i=a.findIndex(x=>x.id===m.id);if(i>=0)a.splice(i,1);render();await library()}catch(e){notice(e.message)}};row.append(del)}el.append(row)}}catch(e){notice(e.message)}}
function connect(a,k,n,onchange){changed=onchange;api=a;key=k;notice=n;for(const id of ['attach-manage','edit-attach-manage'])if($(id))$(id).onclick=()=>{const m=$('tools-menu');if(m)m.open=false;library()};$('attach-library-close').onclick=closeLibrary;for(const id of ['attach-file','edit-attach-file','attach-photo','edit-attach-photo'])$(id).onchange=async()=>{const target=key(),files=Array.from($(id).files||[]);$(id).value='';
 if(!files.length||uploads.has(target))return;
 try{for(const file of files){
  uploads.set(target,'添付中… '+file.name);changed();if(list(target).length>=3)throw Error('添付は3件まで');if(isVideo(file)){if(file.size>100*1024*1024)throw Error('動画は100MBまでです');list(target).push(await video(target,file));continue}if(file.size>4*1024*1024)throw Error('写真・ファイルは各4MBまで');const data=await encode(file);list(target).push(await api('/api/attachment',{stream:target,name:file.name,data}))}}catch(e){if(target===key())notice(e.name==='TimeoutError'?'添付が時間切れになりました。保存済み資料を確認してください。':e.message||'添付失敗')}finally{uploads.delete(target);changed()}}}
function closeLibrary(){libraryGeneration++;$('attach-library-panel').hidden=true;$('attach-library').replaceChildren()}
return {connect,render,closeLibrary,thumbs,pick:(k,m)=>{if(k!==key())return;const a=list(k);if(a.some(x=>x.id===m.id))return;if(a.length>=3){notice('添付は3件まで');return}a.push(m);render()},ids:k=>list(k).map(x=>x.id),clear:k=>{per.delete(k);render()},busy:()=>uploads.has(key())};
})();
// v0.5.12: ＋ opens a small menu (写真 / ファイル) like the Claude app; no camera option.
(()=>{const $=id=>document.getElementById(id),b=$('attach-plus'),m=$('attach-menu');if(!b||!m)return;
 function place(){
  if(m.hidden)return;
  const top=document.body.getBoundingClientRect().top;
  m.style.maxHeight=Math.max(44,b.getBoundingClientRect().top-top-16)+'px';
 }
 window.addEventListener('resize',place);
 window.visualViewport?.addEventListener('resize',place);
 new ResizeObserver(place).observe(document.body);
 const close=()=>{if(m.hidden)return;m.classList.remove('open');b.setAttribute('aria-expanded','false');setTimeout(()=>{if(!m.classList.contains('open'))m.hidden=true},150)};
 b.onclick=e=>{e.stopPropagation();if(!m.hidden&&m.classList.contains('open'))return close();m.hidden=false;place();b.setAttribute('aria-expanded','true');requestAnimationFrame(()=>m.classList.add('open'))};
 for(const l of m.querySelectorAll('label,button'))l.addEventListener('click',()=>setTimeout(close,0));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!m.hidden){close();b.focus()}});
 document.addEventListener('click',e=>{if(!e.target.closest('#attach-menu-wrap'))close()});})();
