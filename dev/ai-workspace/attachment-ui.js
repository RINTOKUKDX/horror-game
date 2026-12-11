'use strict';
window.Attachments=(()=>{const $=id=>document.getElementById(id);let api,key,notice;const per=new Map();let busy=false;
const list=k=>{if(!per.has(k))per.set(k,[]);return per.get(k)};
function render(){for(const id of ['attach-list','edit-attach-list']){const el=$(id);el.replaceChildren();for(const m of list(key())){const b=document.createElement('button');b.type='button';b.textContent=m.name+' ×';b.onclick=()=>{const a=list(key()),i=a.findIndex(x=>x.id===m.id);if(i>=0)a.splice(i,1);render()};el.append(b)}}}
function encode(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)})}
function connect(a,k,n){api=a;key=k;notice=n;for(const id of ['attach-file','edit-attach-file'])$(id).onchange=async()=>{if(busy)return;const target=key(),files=Array.from($(id).files||[]);$(id).value='';busy=true;try{for(const file of files){if(list(target).length>=3||file.size>4*1024*1024)throw Error('添付は3件・各4MBまで');const data=await encode(file);list(target).push(await api('/api/attachment',{stream:target,name:file.name,data}))}}catch(e){notice(e.message||'添付失敗')}finally{busy=false;render()}}}
return {connect,render,ids:k=>list(k).map(x=>x.id),clear:k=>{per.delete(k);render()},busy:()=>busy};
})();