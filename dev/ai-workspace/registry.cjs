'use strict';
// Registry is metadata only. No repository, execution or deletion permissions.
const App=require('./private-app.cjs');
const viewMode=value=>{if(!['standard','simple'].includes(value))throw Error('表示モードを確認してください');return value};
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const name=v=>{if(typeof v!=='string'||!v.trim()||v.trim().length>40||/[\u0000-\u001f]/.test(v))throw Error('名前は1〜40文字で入力してください');return v.trim()};
const validId=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['constructor','prototype'].includes(v);
const seeds=[['bakusoku','爆速YouTuber',[['baku-main','爆速本体',true],['cut','カット'],['timeline','タイムライン'],['subtitle','字幕']]],['horror','クトゥルフ',[['horror-main','クトゥルフ本体',true],['battle','戦闘'],['dice','ダイスシステム'],['novel','ノベル・探索'],['evidence','調査資料・UI'],['map','マップ']]]];
const previewDefaults={"horror-main":{"mode":"landscape","path":"index.html"},"battle":{"mode":"landscape","path":"tools/battle3d-sample.html"},"dice":{"mode":"landscape","path":"tools/dice-sample.html"},"evidence":{"mode":"landscape","path":"tools/evidence-board-lab.html"},"baku-main":{"mode":"portrait","path":"index.html"}};
function preview(p,t){return t.preview??(p.localApp&&!t.summary?{mode:'both',path:'index.html'}:Object.hasOwn(previewDefaults,t.id)?previewDefaults[t.id]:{mode:'none',path:''})}
function validPreview(p,v){if(!v||!['none','portrait','landscape','both'].includes(v.mode)||typeof v.path!=='string')return false;if(v.mode==='none')return v.path==='';return (p.localApp||['horror','bakusoku'].includes(p.id))&&v.path.length<=200&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.html$/.test(v.path)}
function init(s){
 if(!s.registry){s.registry={version:1,projects:seeds.map(([id,n,ts])=>({id,name:n,tabs:ts.map(([id,name,main])=>({id,name,main:!!main,pinned:true}))}))};}
 validate(s.registry);
 for(const p of s.registry.projects){
  if(p.tabs.some(t=>t.summary)||p.tabs.length>=100)continue;
  const id='overview-'+require('node:crypto').createHash('sha256').update(p.id).digest('hex').slice(0,20);
  if(!locate(s.registry,id))p.tabs.push({id,name:'総括',summary:true,main:false,pinned:true});
 }
 validate(s.registry);
 for(const p of s.registry.projects)for(const t of p.tabs)if(!own(s.streams,t.id))s.streams[t.id]={turns:[],unread:false};
 for(const k of Object.keys(s.streams))if(!locate(s.registry,k))throw Error('登録外の会話があります。データを保護するため停止しました');
 return s;
}
function activeTabs(r){return r.projects.flatMap(p=>p.tabs.filter(t=>!t.archivedAt))}
function validate(r){
 if(r?.version!==1||!Array.isArray(r.projects)||r.projects.length<1||r.projects.length>30)throw Error('invalid registry');
 const ps=new Set(),ts=new Set();
 for(const p of r.projects){if(!validId(p.id)||ps.has(p.id)||name(p.name)!==p.name||!Array.isArray(p.tabs)||p.tabs.length>100)throw Error('invalid project');ps.add(p.id);
 if(p.localApp!==undefined&&(p.localApp!==true||!App.validId(p.id)))throw Error('invalid private app');
 if(p.sourceDigest!==undefined&&(!p.localApp||typeof p.sourceDigest!=='string'||!/^[a-f0-9]{64}$/.test(p.sourceDigest)))throw Error('invalid source');
 for(const [i,t] of p.tabs.entries()){if(!validId(t.id)||ts.has(t.id)||name(t.name)!==t.name||typeof t.main!=='boolean'||typeof t.pinned!=='boolean'||(t.main&&(i!==0||!t.pinned)))throw Error('invalid tab');if(t.viewMode!==undefined)viewMode(t.viewMode);if(t.preview!==undefined&&!validPreview(p,t.preview))throw Error('invalid preview');if(t.archivedAt!==undefined&&(!Number.isFinite(Date.parse(t.archivedAt))||typeof t.archivedAt!=='string'))throw Error('invalid archive date');if(t.preferredOrientation!==undefined&&!['none','portrait','landscape','both'].includes(t.preferredOrientation))throw Error('invalid preferred orientation');if(t.savedPreviewPath!==undefined&&!validPreview(p,{mode:'portrait',path:t.savedPreviewPath}))throw Error('invalid saved preview path');ts.add(t.id)}}
 if(!['evidence','novel','battle'].every(k=>ts.has(k)))throw Error('missing legacy chats');
}
function locate(r,id){for(const p of r.projects){const t=p.tabs.find(t=>t.id===id);if(t)return {p,t}}return null}
function labels(r){return Object.fromEntries(r.projects.flatMap(p=>p.tabs.map(t=>[t.id,t.name])))}
function change(r,b,newId){
 const next=JSON.parse(JSON.stringify(r)),p=next.projects.find(p=>p.id===b.project),t=p?.tabs.find(t=>t.id===b.tab);
 if(b.op==='app-add'){
  if(Object.hasOwn(b,'html'))throw Error('アプリの引き継ぎは本体タブのチャットから行ってください');
  const label=name(b.name);
  if(next.projects.some(x=>x.name===label))throw Error('このアプリ名は使用中です');
  next.projects.push({id:newId,name:label,localApp:true,
   tabs:[{id:'main-'+newId,name:label,main:true,pinned:true,viewMode:viewMode(b.viewMode??'simple')}]});
 }
 else if(b.op==='project-add'){next.projects.push({id:newId,name:name(b.name),tabs:[]})}
 else{
 if(!p)throw Error('プロジェクトが見つかりません');
 if(b.op==='app-import'){
  if(!p.localApp||p.sourceDigest)throw Error('元のアプリを上書きできません');
  if(!t?.main||t.archivedAt)throw Error('このアプリの本体タブを開いてください');
  p.sourceDigest=App.validate(b.html);
 }
 else if(b.op==='project-rename')p.name=name(b.name);
 else if(b.op==='tab-add'){const main=b.main===true;if(main&&p.tabs.some(t=>t.main))throw Error('本体は1つです');const n={id:newId,name:name(b.name),main,pinned:true,viewMode:viewMode(b.viewMode??(p.localApp?'simple':'standard'))};main?p.tabs.unshift(n):p.tabs.push(n)}
 else{
 if(!t)throw Error('制作タブが見つかりません');
 if(t.summary&&['archive','tab-rename'].includes(b.op))throw Error('総括はアプリごとに残ります');
 if(b.op==='tab-view'){
  if(t.summary||t.archivedAt)throw Error('このタブでは変更できません');
  t.viewMode=viewMode(b.viewMode);
 }
 else if(b.op==='tab-rename')t.name=name(b.name);
 else if(b.op==='preview'){const v={mode:b.mode,path:b.mode==='none'?'':b.path};if(!validPreview(p,v))throw Error('試遊画面の設定を確認してください');t.preview=v}
 else if(b.op==='bind-preview'){const mode=t.preferredOrientation||'landscape';const n={mode:mode==='none'?'landscape':mode,path:b.path};if(!validPreview(p,n))throw Error('試遊画面の設定を確認してください');if(mode==='none'){t.savedPreviewPath=b.path;t.preview={mode:'none',path:''}}else{t.preview=n;delete t.savedPreviewPath}}
 else if(b.op==='archive'){if(t.archivedAt)throw Error('既にアーカイブ済み');if(activeTabs(next).length<=1)throw Error('最後のタブはアーカイブできません');t.archivedAt=new Date().toISOString()}
 else if(b.op==='restore'){if(!t.archivedAt)throw Error('アーカイブされていません');delete t.archivedAt;t.pinned=true}
 else if(b.op==='reorder'){const target=p.tabs.find(x=>x.id===b.target);if(!target||target===t||target.archivedAt||t.archivedAt||target.main||t.main)throw Error('移動できません');const visible=p.tabs.filter(x=>!x.archivedAt);const i=visible.indexOf(t),j=visible.indexOf(target);visible.splice(i,1);visible.splice(j,0,t);let k=0;p.tabs=p.tabs.map(x=>x.archivedAt?x:visible[k++])}
 else if(b.op==='orientation'){const v=preview(p,t);if(!['none','portrait','landscape','both'].includes(b.mode))throw Error('向きを確認してください');t.preferredOrientation=b.mode;const path=v.path||t.savedPreviewPath||'';if(b.mode==='none'){if(path)t.savedPreviewPath=path;t.preview={mode:'none',path:''}}else{if(!path){t.preferredOrientation=b.mode;validate(next);return next}const n={mode:b.mode,path};if(!validPreview(p,n))throw Error('試遊画面の設定を確認してください');t.preview=n;delete t.savedPreviewPath}}
 else if(b.op==='pin'){if(t.main)throw Error('本体は先頭に固定');if(typeof b.pinned!=='boolean')throw Error('入力を確認してください');t.pinned=b.pinned}
 else if(b.op==='move'){const i=p.tabs.indexOf(t),j=i+(b.direction===-1?-1:b.direction===1?1:0);if(t.main||j===i||j<0||j>=p.tabs.length||p.tabs[j].main)throw Error('移動できません');[p.tabs[i],p.tabs[j]]=[p.tabs[j],p.tabs[i]]}
 else throw Error('対象外の操作');
 }}
 validate(next);return next;
}
module.exports={init,validate,locate,labels,change,preview,activeTabs};
