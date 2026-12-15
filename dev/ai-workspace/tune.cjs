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
// Only numeric and enumerated component settings can be saved by the embedded editor.
const entry={evidence:'tools/evidence-board-lab.html',battle:'tools/battle3d-sample.html',dice:'tools/dice-sample.html'};
const ranges={
 dice:{"friction":[0.05,0.9],"rollDamp":[0,1.5],"bounce":[0,0.8],"wallBounce":[0,0.9],"power":[0.4,2],"speed":[0.4,1.2],"trayR":[4.5,10],"trayRot":[0,59],"tidyTime":[0.1,1.5],"tidyScale":[1,2.4],"blur":[0,40],"blurDark":[0,0.6],"pitch":[35,88],"dist":[12,50],"offY":[-0.2,0.3],"rPitch":[35,88],"rDist":[8,50],"rOffY":[-0.3,0.3],"rOffX":[-0.4,0.4],"rYaw":[-180,180],"rFocus":[0,1],"rTime":[0,3],"vol":[0,1],"wet":[0,1],"decay":[0.2,6],"rollVol":[0,1],"lowVol":[0,1],"cutinAlpha":[0,1],"bellVol":[0,1.5],"bellPitch":[0.5,1.6],"bellLen":[1.5,8],"zaVol":[0,1.5],"cutinVol":[0,1],"resVol":[0,1],"tone":["metal","resin","bone"],"room":["none","small","hall","cathedral"],"trayView":["show","hide"],"tidy":[0,1],"layout":["top","center","tate","sides"],"cutSnd":["bell","hum"],"diceStyle":"style","trayStyle":"style","ngSe":"sound","fumSe":"sound"},
 evidence:{"bx":[0,65],"by":[0,60],"bw":[20,100],"bh":[20,85],"cw":[6,28],"ch":[8,45],"overlap":[0,45],"tilt":[0,16],"limit":[1,16],"fxX":[0,94],"fxY":[0,85],"fw":[6,30],"fh":[10,60],"ow":[20,48],"oh":[28,78],"thumb":[55,100],"cols":[2,4],"move":[80,900],"settle":[80,500],"open":[80,700],"flash":[60,450],"power":[10,100],"radius":[70,200],"glow":[0,100],"volume":[0,100],"skin":["paper","leather","clip","art"],"effect":["warm","white","ring","dust"],"sound":["paper","pin","soft","mute"]},
 battle:{"lookFrame":[0,1],"introWide":[0.5,2],"moveSpeed":[0.5,3],"ringSpin":[0,30],"shootSens":[0.3,2.5],"sky":["clear","dusk","cloudy","night"],"floor":["none","cobble","wood","moss","tile","dirt"],"wall":["none","brick","stone","mossy","concrete"],"bright":[0.5,1.8],"haze":[0,5],"mist":[0,5],"mistH":[0.2,4],"wind":[0,5],"film":[0,1],"vignette":[0,1]}
};
function settings(id,raw){
 const reject=()=>{throw Error('調整値が部品の範囲外です。設定を確認してください')};
 const spec=ranges[id],values={},objects=[],seen=new Set();
 if(!raw?.values||Object.keys(raw.values).length!==Object.keys(spec).length||!Array.isArray(raw.objects)||raw.objects.length>60)reject();
 for(const [name,rule] of Object.entries(spec)){
  const v=raw.values[name];
  if(rule==='sound'){
   if(typeof v!=='string'||!/^(?:se\/)?[^\\/<>\x00-\x1f:]{1,90}$/u.test(v)||v.includes('..'))reject();
  }else if(rule==='style'){
   if(typeof v!=='string'||!/^[a-zA-Z0-9_-]{1,25}$/.test(v))reject();
  }else if(typeof rule[0]==='number'){
   if(!Number.isFinite(v)||v<rule[0]||v>rule[1])reject();
  }else if(!rule.includes(v))reject();
  values[name]=v;
 }
 for(const row of raw.objects){
  if(!Array.isArray(row)||row.length!==2)reject();
  const [k,v]=row;
  const pattern=id==='evidence'?/^(?:#(?:board|folder|archive|count|detailBody|add|prev|next|page|archiveClose|detailClose|dt|di|dp)|\.paper\.(?:onboard|thumb)\[data-id="e\d{1,2}"\])$/:id==='dice'?/^canvas\.hd-cv$/:/^#(?:cv|bar|turnBar|hp|pts|diceBox|bRing|bCancel|ver|spotDim|hurt|vig)$/;
  if(typeof k!=='string'||!pattern.test(k)||seen.has(k))reject();
  seen.add(k);
  const item={};
  for(const [field,[lo,hi]] of Object.entries({x:[-100,100],y:[-100,100],angle:[-180,180],opacity:[0,100],scale:[10,500]})){
   const n=v?.[field];if(!Number.isFinite(n)||n<lo||n>hi)reject();
   item[field]=n;
  }
  objects.push([k,item]);
 }
 return {values,objects};
}
function partHandle({b,s,dir,repo,source,save,target,tickets},loc,pv){
 const id=b.stream;
 if(loc.p.id!=='horror'||!Object.hasOwn(entry,id)||entry[id]!==pv.path||b.page!==pv.path)throw Error('調整対象のタブが違います');
 const path='assets/settings/'+id+'-production.js',rev=source.revision,paths=Multi.catalog(repo,rev),changes=Multi.overlay(dir,id);
 const original=Multi.read(repo,rev,path,paths),get=p=>Multi.working(repo,rev,paths,changes,p);
 const before=get(path),prefix='GameParts.define("'+id+'",';
 function parse(text){
  if(!text?.startsWith(prefix)||!text.trim().endsWith(');'))throw Error('調整用の部品が未更新です。更新後に開き直してください');
  return JSON.parse(text.trim().slice(prefix.length,-2));
 }
 if(b.op==='part-open'){
  // Never pass local material into draft scripts. Only validated data-only edits qualify.
  const device=!!original&&paths.includes('assets/store/device-parts.js')&&changes.every(c=>c.path===path);
  if(device&&before!==original){
   const data=parse(before);
   if(!/^[0-9a-f]{16}$/.test(data.version)||Core.hash(settings(id,data)).slice(0,16)!==data.version)throw Error('部品設定の照合に失敗しました');
  }
  const view=require('./part-view.cjs').assemble({id,page:b.page,repo,rev,paths,changes,target,tickets,device:device&&b.device===true});
  view.deviceAvailable=device;view.deviceBlocked=!!original&&!device&&changes.length>0;
  if(device&&id==='battle'){
   const meta=Multi.read(repo,rev,'assets/settings/dice-production.js',paths);
   const match=meta?.trim().match(/^GameParts\.define\("dice",(.+)\);$/);
   view.diceVersion=match?JSON.parse(match[1]).version:null;
  }
  if(!original)return {...view,legacy:true};
  const base=parse(original),current=parse(before);
  if(before!==original)settings(id,current);
  return {...view,version:base.version,digest:Core.hash([id,rev,before,changes.map(c=>c.resultHash)])};
 }
 const base=parse(original),current=parse(before),digest=Core.hash([id,rev,before,changes.map(c=>c.resultHash)]);
 if(b.version!==base.version)throw Error('画面と本体の版が違います。最新版を開き直してください');
 if(b.op==='part-read')return {digest,draft:before===original?null:{...settings(id,current),version:current.version}};
 if(b.digest!==digest)throw Error('画面が更新されました。上書きせず停止しました');
 const next=settings(id,b.part);
 if(current.version&&Core.hash(next)===Core.hash(settings(id,current)))return {same:true,digest};
 const after=prefix+JSON.stringify({version:Core.hash(next).slice(0,16),...next})+');\n';
 const j={...Multi.plan(s,{stream:id,message:'部品本体の調整設定を保存'},source),status:'running'};
 const proposal=Multi.propose(j,{files:[{path,edits:[{old:before,new:after}]}]},get);
 const result=Multi.confirm(proposal,{id:j.id,hash:proposal.resultHash},get);
 Multi.save(dir,result);
 const tab=s.streams[id];
 tab.adjustment={count:(tab.adjustment?.count||0)+1,summary:'部品本体用の調整設定',at:result.accepted};
 save();
 const updated=Multi.overlay(dir,id);
 return {ok:true,digest:Core.hash([id,rev,after,updated.map(c=>c.resultHash)])};
}
function handle({b,s,dir,repo,source,target,tickets,save}){
 const k=b.stream,loc=R.locate(s.registry,k),pv=R.preview(loc.p,loc.t);
 if(['part-open','part-read','part-save'].includes(b.op))return partHandle({b,s,dir,repo,source,save,target,tickets},loc,pv);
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
