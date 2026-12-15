'use strict';
const Multi=require('./multi-draft.cjs'),Core=require('./studio-core.cjs'),R=require('./registry.cjs');
const fs=require('node:fs'),path=require('node:path');
const block=/<!--studio-tune ([A-Za-z0-9+/=]+) -->[\s\S]*?<!--\/studio-tune-->/;
const prop={x:[-2000,2000],y:[-2000,2000],scale:[10,500],angle:[-360,360],opacity:[0,100],light:[0,250],value:[-100000,100000]};
function clean(rows){
 if(!Array.isArray(rows)||rows.length>50)throw Error('調整は1画面50箇所までです');
 const seen=new Set();
 return rows.map(row=>{
  const sel=row?.sel;
  if(typeof sel!=='string'||sel.length>550||seen.has(sel)||! /^(?:#[a-zA-Z][a-zA-Z0-9_-]{0,79}|body)(?: > [a-z][a-z0-9-]{0,40}:nth-child\([1-9]\d{0,3}\)){0,16}$/.test(sel))throw Error('調整対象を選び直してください');
  seen.add(sel);
  const out={sel};
  for(const [k,v] of Object.entries(row)){
   if(k==='sel')continue;
   if(k==='color'&&/^#[\da-f]{6}$/i.test(v)&&typeof v==='string'){out.color=v;continue}
   if(!Object.hasOwn(prop,k)||!Number.isFinite(v)||v<prop[k][0]||v>prop[k][1])throw Error('調整値が範囲外です');
   out[k]=Math.round(v*1000)/1000;
  }
  return out;
 });
}
function read(html){
 const m=html.match(block);
 return m?clean(JSON.parse(Buffer.from(m[1],'base64').toString('utf8'))):[];
}
// Shared by the isolated editor and the saved HTML. Only allowlisted selectors and numbers leave the editor.
function apply(rows){
 const style=document.getElementById('studio-tune-css')||document.createElement('style');
 style.id='studio-tune-css';
 if(!style.isConnected)document.head.append(style);
 style.textContent=rows.map(r=>{
  const props=[];
  if(r.x!==undefined||r.y!==undefined)props.push('translate:'+(r.x||0)+'px '+(r.y||0)+'px');
  if(r.scale!==undefined)props.push('scale:'+r.scale/100);
  if(r.angle!==undefined)props.push('rotate:'+r.angle+'deg');
  if(r.light!==undefined)props.push('filter:brightness('+r.light+'%)');
  if(r.opacity!==undefined)props.push('opacity:'+r.opacity/100);
  if(r.color)props.push('color:'+r.color);
  return r.sel+'{'+props.map(x=>x+'!important;').join('')+'}';
 }).join('\n');
 for(const r of rows)if(r.value!==undefined){
  const el=document.querySelector(r.sel);
  if(el?.type==='range'&&Number(el.value)!==r.value){
   el.value=r.value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  }
 }
}
function patch(html,input){
 const rows=clean(input),stripped=html.replace(block,'');
 if(!rows.length)return stripped;
 const tag='<!--studio-tune '+Buffer.from(JSON.stringify(rows)).toString('base64')+' --><script>addEventListener("load",()=>('+apply.toString()+')('+JSON.stringify(rows)+'),{once:true})</script><!--/studio-tune-->';
 return /<\/body>/i.test(stripped)?stripped.replace(/<\/body>/i,x=>tag+x):stripped+tag;
}
function handle({b,s,dir,repo,source,target,tickets,save}){
 const k=b.stream,loc=R.locate(s.registry,k),pv=R.preview(loc.p,loc.t);
 const page=s.draftPages?.[k]||pv.path||loc.t.savedPreviewPath;
 if(!page||!Multi.allowed(page)||!page.endsWith('.html'))throw Error('このタブにはまだ画面がありません');
 const paths=Multi.catalog(repo,source.revision),changes=Multi.overlay(dir,k);
 const get=f=>Multi.working(repo,source.revision,paths,changes,f);
 const html=get(page);
 if(!html)throw Error('画面が見つかりません');
 const digest=Core.hash([k,page,html,source.revision,changes.map(x=>x.resultHash)]);
 if(b.op==='open'){
  const rows=read(html);
  const clock=fs.readFileSync(path.join(__dirname,'review-clock.js'),'utf8');
  const preview=Multi.previewPage(repo,source.revision,paths,changes,page,target.root).replace(block,'')
   .replace(/<script>/i,()=>'<script>'+clock+'</script><script>');
  const runtime=fs.readFileSync(path.join(__dirname,'tune-frame.js'),'utf8');
  const script='<script>('+runtime+')('+apply.toString()+','+JSON.stringify(rows)+')</script>';
  return {page,rows,digest,orientation:loc.t.preferredOrientation||pv.mode,url:tickets.issue(preview+script)};
 }
 if(b.op!=='save'||b.digest!==digest)throw Error('画面が更新されました。開き直してから調整してください');
 const after=patch(html,b.rows);
 if(html===after)return {same:true};
 const j={...Multi.plan(s,{stream:k,message:'画面の直接調整'},source),status:'running'};
 const proposal=Multi.propose(j,{files:[{path:page,edits:[{old:html,new:after}]}]},get);
 const result=Multi.confirm(proposal,{id:j.id,hash:proposal.resultHash},get);
 Multi.save(dir,result);
 const tab=s.streams[k];
 tab.adjustment={count:(tab.adjustment?.count||0)+1,summary:'本人の確定値 '+JSON.stringify(clean(b.rows)).slice(0,1000),at:result.accepted};
 s.draftPages??={};s.draftPages[k]=page;save();
 return {ok:true};
}
module.exports={clean,read,patch,handle};
