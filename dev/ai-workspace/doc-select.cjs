'use strict';
// Document selection (v0.7.1): send the consulting AI only the parts of the GitHub documents that matter for this tab.
// Every time: the common game rules (部品・演出・全画面) and the game overview / effect rules.
// By tab: sections and component lines that mention the tab's words (tab name, preview page path).
// By topic: progress records when asked about progress, studio design when asked about the 制作AI app.
// When the AI still lacks something it answers [資料が必要：…] and the server asks again once with everything (full).
const ALWAYS_HEAD=/部品は小さく分ける|演出・効果音|全画面表示|ゲーム概要|全体の演出ルール/;
const STUDIO_HEAD=/制作AI|開発用AIワークスペース|チャット引き継ぎ|認証の準備順序|失敗時の進め方/;
const PROGRESS=/進捗|進み|どこまで|次に|次の|決定|決め|未完了|残り|課題|引き継|経緯|前回|記録|履歴|予定|やること/;
const STUDIO=/制作AI|アプリ|統括|VPS|サーバー|設計|保守/;
const NEED=/\[資料が必要[：:]?[^\]]*\]/;
const STOP=new Set(['tools','sample','html','index','assets','docs','main','test']);
function words(tabName,previewPath){
 const w=new Set();
 for(const x of String(tabName||'').split(/[・\/\s　、,()（）]+/))if(x.length>=2&&!/^[A-Za-z]{1,3}$/.test(x))w.add(x);
 for(const x of String(previewPath||'').replace(/\.[a-z]+$/,'').split(/[\/._-]+/))if(x.length>=4&&!STOP.has(x.toLowerCase()))w.add(x.toLowerCase());
 return [...w];
}
function split(text){const out=[];let cur={head:'',lines:[]};for(const line of String(text).split('\n')){if(/^## /.test(line)){out.push(cur);cur={head:line,lines:[line]}}else cur.lines.push(line)}out.push(cur);return out.filter(x=>x.lines.join('').trim())}
const hit=(text,ws)=>ws.some(w=>String(text).toLowerCase().includes(w.toLowerCase()));
function trim(path,text,ws,studio){
 const parts=split(text),kept=[],dropped=[];
 for(const sec of parts){
  const head=sec.head;
  if(!head){kept.push(sec.lines.slice(0,8).join('\n'));continue} // title and short preamble
  if(STUDIO_HEAD.test(head)&&!studio){dropped.push(head.slice(3));continue}
  if(/今ある部品/.test(head)){const lines=sec.lines.filter((l,i)=>i===0||(l.startsWith('- ')&&hit(l,ws)));if(lines.length>1)kept.push(lines.join('\n'));else dropped.push(head.slice(3));continue}
  if(ALWAYS_HEAD.test(head)||studio&&STUDIO_HEAD.test(head)||hit(sec.lines.join('\n'),ws))kept.push(sec.lines.join('\n'));else dropped.push(head.slice(3));
 }
 return {text:kept.join('\n'),dropped};
}
// source: {revision, docs:[{path,text}]}. ctx: {user, tabName, previewPath, full}
function pick(source,ctx={}){
 if(!source||!Array.isArray(source.docs)||ctx.full)return source;
 const user=String(ctx.user||''),studio=STUDIO.test(user),ws=words(ctx.tabName,ctx.previewPath);
 const want=new Set(['CLAUDE.md','docs/game-spec.md']);
 if(PROGRESS.test(user))for(const p of ['docs/ai-handover.md','docs/decision-log.md','docs/pending-tasks.md'])want.add(p);
 if(studio)for(const p of ['docs/dev-ai-studio-spec.md','docs/ai-handover.md'])want.add(p);
 const docs=[],notSent=[];
 for(const d of source.docs){
  if(!want.has(d.path)){notSent.push(d.path);continue}
  if(d.path==='CLAUDE.md'||d.path==='docs/game-spec.md'){const t=trim(d.path,d.text,ws,studio);docs.push({path:d.path,text:t.text});if(t.dropped.length)notSent.push(d.path+' の章：'+t.dropped.join('／'))}
  else docs.push(d);
 }
 return {...source,docs,...(notSent.length?{notSent,notSentNote:'今回は送っていない資料・章。答えるのに必要なら、推測せずに返事の最初の行に [資料が必要：資料名や章名] とだけ書いてください。全部の資料を付けてもう一度聞き直します'}:{})};
}
module.exports={pick,words,split,NEED};
