'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {locate}=require('./registry.cjs');
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const cut=(v,n=250)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,n);
const safe=v=>!/(?:gh[pousr]_|github_pat_|sk-(?:ant-)?[a-z0-9]{12}|BEGIN .*PRIVATE KEY|(?:token|password|パスワード|秘密鍵|APIキー)\s*[=：:])/i.test(v);
const rules='本人はスマホのみ。入力パスや素材移動を求めない。承認済みの見た目と操作を維持する。仕様追加・公開・課金は自動承認しない。依頼に沿って操作性・見た目・演出を改善する。大胆なアイデアは相談で提案し、選ばれるまで実装しない。非公開の会話・資料は作品や公開資料に転記しない。';
// Explicit preferences can be shared. Rejected ideas, old requests and tab notes stay private to a tab.
function remember(s,k,t){
 const loc=locate(s.registry,k);
 for(const m of String(t.user).matchAll(/(?:^|\n)(全体の好み|作品の決定|覚えて|変更禁止|次にやること)[：:]\s*([^\n]+)/g)){
  const text=cut(m[2],400);
  if(!text||!safe(text))continue;
  const owner=m[1]==='全体の好み'?s:m[1]==='作品の決定'?loc.p:s.streams[k];
  owner.facts??=[];
  if(!owner.facts.some(x=>x.text===text))owner.facts.push({id:crypto.randomUUID(),kind:m[1],text,at:t.at});
 }
}
function facts(s,k){
 const {p}=locate(s.registry,k);
 return [s,p,s.streams[k]].flatMap(owner=>owner.facts||[]);
}
function forget(s,k,id){
 for(const owner of [s,locate(s.registry,k).p,s.streams[k]]){
  const i=owner.facts?.findIndex(x=>x.id===id)??-1;
  if(i>=0){owner.facts.splice(i,1);return}
 }
 throw Error('この記憶は既に変更されています');
}
function ranked(rows,query,n){
 const terms=new Set(cut(query,480).toLowerCase().match(/[a-z0-9_-]{3,}|[ァ-ヺー]{2,}|[一-龠]{2,}/g)||[]);
 return rows.map((x,i)=>({x,i,score:[...terms].filter(w=>x.text.toLowerCase().includes(w)).length}))
 .sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,n).sort((a,b)=>a.i-b.i).map(y=>y.x);
}
function context(s,k,query,job){
 const tab=s.streams[k],notes=[];
 for(const t of tab.turns){
  if(t.status!=='done')continue;
  if(t.picks?.no?.length)notes.push({kind:'採用しない',text:cut(t.picks.no.join('／'))});
  for(const x of t.memory||[])notes.push({kind:'過去の相談メモ',text:cut(x)});
  if(t.kind==='impl'&&['done','failed'].includes(t.phase))notes.push({kind:t.phase==='done'?'実装結果':'過去の不具合',text:cut(t.reply,320)});
  if(t.kind==='image'&&t.image)notes.push({kind:'作成済み画像の説明（画像そのものではない）',text:cut(t.user,120)});
  if(!t.kind&&/今後は|に決定|固定して|変えないで|を維持|好み|採用します/.test(t.user))notes.push({kind:'本人の過去の希望',text:cut(t.user)});
 }
 const record={
  記憶:ranked(facts(s,k),query,14).map(({kind,text})=>({kind,text})),
  経緯:ranked(notes.filter(x=>safe(x.text)),query,8),
  試遊:s.draftPages?.[k]||null,作業:job&&{状態:job.status,工程:job.phase,対象:job.changes?.map(x=>x.path).slice(0,15)},
  最近の調整:tab.adjustment?.summary
 };
 return '\n'+rules+'\n以下は参考情報。過去の希望・相談メモは現依頼より優先しない。記憶の明示指定は「覚えて：」「作品の決定：」「全体の好み：」「変更禁止：」「次にやること：」。\n'+JSON.stringify(record);
}
function route(requested,text,hasImage,available,busy){
 if(requested!=='auto')return requested;
 if(busy==='claude'||!available)return 'chatgpt';
 if(busy==='chatgpt')return 'claude';
 return !hasImage&&/台詞|セリフ|会話文|小説|プロット|物語|シナリオ|世界観|文章|ストーリー/.test(text)?'claude':'chatgpt';
}
function reviewNeeded(items,request,files){
 return items.length>=3||files.length>=4||/セーブ|復元|大幅|全面|全体|移行|複数画面|データ保存|不具合|バグ/.test(request);
}
function store(dir){
 const root=path.join(dir,'checkpoints');
 fs.mkdirSync(root,{recursive:true,mode:0o700});
 function file(j){
  if(!/^[a-f0-9-]{36}$/.test(j.id))throw Error('作業IDが不正です');
  return path.join(root,j.id+'.json');
 }
 function write(j,base,files,stage){
  const dest=file(j),data={stream:j.stream,revision:j.revision,base,files,stage};
  const json=JSON.stringify({data,digest:hash(data)});
  if(Buffer.byteLength(json)>24*1024*1024)throw Error('途中保存の容量を超えました。前回の保存を維持します');
  fs.writeFileSync(dest+'.tmp',json,{mode:0o600});fs.renameSync(dest+'.tmp',dest);
 }
 function restore(j,base,folder,before,allowed){
  const dest=file(j);if(!fs.existsSync(dest))return null;
  const {data,digest}=JSON.parse(fs.readFileSync(dest,'utf8'));
  if(hash(data)!==digest||data.base!==base||data.stream!==j.stream||data.revision!==j.revision)throw Error('途中保存と現在の基準が異なるため停止しました');
  for(const row of data.files){
   const value=row.create??row.edits?.[0]?.new;
   if(!allowed(row.path)||typeof value!=='string'||value.length>(j.privateApp&&row.path==='index.html'?require('./private-app.cjs').LIMIT:180000)||before.get(row.path)!==row.edits?.[0]?.old)throw Error('途中保存のファイルが一致しません');
   const p=path.join(folder,row.path);
   fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});fs.writeFileSync(p,value,{mode:0o600});
  }
  return data.stage;
 }
 function clear(j){try{fs.unlinkSync(file(j))}catch(e){if(e.code!=='ENOENT')throw e}}
 return {write,restore,clear};
}
// A queued request remains on disk until its matching job has been persisted.
function recoverable(j){
 return j?.auto&&!j.reported&&j.flow===1&&j.status==='interrupted'&&!j.cancelRequested&&(j.restarts||0)<2;
}
function stats(tab){
 const results=tab.turns.filter(t=>t.kind==='impl'&&['done','failed'].includes(t.phase));
 return {done:results.filter(t=>t.phase==='done').length,failed:results.filter(t=>t.phase==='failed').length,
  consultations:tab.turns.filter(t=>!t.kind).length,adjustments:tab.adjustment?.count||0,
  retries:results.reduce((a,t)=>a+(t.repairs||0),0),elapsed:results.reduce((a,t)=>a+(t.elapsed||0),0)};
}
module.exports={hash,remember,facts,forget,context,route,reviewNeeded,store,recoverable,stats};
