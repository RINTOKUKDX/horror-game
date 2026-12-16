'use strict';
const Core=require('./studio-core.cjs'),Art=require('./art.cjs'),Agent=require('./agent-loop.cjs'),Mobile=require('./mobile-check.cjs');
const path=require('node:path');
function options({s,j,provider,game,checkpoints,attachments,folder,before,imgs,skipped,loc,page,ready,base,project}){
 const role=j.smart?'自動選択':'本人指定';
 const key=Core.hash([j.id,j.items,[...before.entries()].sort((a,b)=>a[0].localeCompare(b[0])),j.attachments?.map(x=>x.id)]);
 const resume=checkpoints.restore(j,key,folder,before,p=>require('./multi-draft.cjs').allowed(p)&&!skipped.includes(p));
 const art=Art.prepare(folder,attachments,j,before);
 const batches=[];
 for(let i=0;i<j.items.length;i+=4)batches.push(j.items.slice(i,i+4));
 const privateNotes=Core.context(s,j.stream,j.request,j);
 let text=Agent.firstPrompt(base+(art?'\n'+art.prompt:'')+'\n'+Mobile.guidance+privateNotes+
  '\n保存済みの <!--studio-tune ... --> から <!--/studio-tune--> は本人の調整です。保持してください。参考画像の配置と操作感も確認する。'+
  (j.target?'\n本人が選択した対象（参考データ）：'+JSON.stringify(j.target):'')+
  (imgs.length?'\n今回だけの参照画像：'+JSON.stringify(imgs.map(f=>path.basename(f)))+'。参照用素材をコードに複製しない。':'')+'\n担当：'+role,provider);
 if(j.retry&&resume){resume.rounds=0;resume.last='';resume.repairs=0;resume.timeouts=0;resume.reviewed=false}
 const tab=s.streams[j.stream];
 const prior=tab.baseline;
 const reference=imgs.slice(0,2);
 return {
  text,images:imgs,reference,batches,resume,project,prior,page,privateApp:!!loc.p.localApp,strict:true,smart:j.smart,
  deadline:Date.now()+Math.min(155,35+batches.length*15)*60000,
  progress:x=>{const current=game.get();if(current?.id!==j.id)throw Error('作業が切り替わりました');game.set({...current,...x,retry:false})},
  checkpoint:(files,stage)=>checkpoints.write(j,key,files,stage),
  switchTo:who=>j.smart&&who==='claude'&&ready('chatgpt'),
  reviewer:(who,files)=>{
   if(!j.smart||!Core.reviewNeeded(j.items,j.request,files))return null;
   const other=who==='chatgpt'?'claude':'chatgpt';
   return ready(other)?other:null;
  },
  verify:(d,html)=>{
   const failures=Art.verify(art,folder,d.files,html);
   if(!html&&d.files.some(x=>x.path.endsWith('.html')))failures.push('新しい画面の入口を確認できません');
   for(const row of d.files){
    const old=before.get(row.path),next=row.create??row.edits[0].new;
    if(row.path.endsWith('.html')&&old){
     const block=old.match(/<!--studio-tune [\s\S]*?<!--\/studio-tune-->/)?.[0];
     if(block&&!next.includes(block))failures.push(row.path+'：本人が確定した調整部分を保持してください');
    }
   }
   return failures;
  }
 };
}
module.exports={options};
