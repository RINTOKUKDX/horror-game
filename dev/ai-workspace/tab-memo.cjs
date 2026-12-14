'use strict';
// Tab memo (v0.9.0): a short notebook per tab so the AIs do not start from zero every time.
// Written automatically after each implementation (what was asked, what happened, which files), and by the consulting AI
// when it writes [メモ：…] in a reply (decisions worth keeping). The newest KEEP lines are given to the AIs of that tab.
const fs=require('node:fs'),path=require('node:path');
const KEEP=20,LEN=300,MARK=/\[メモ[：:]\s*([^\]\n]{1,400})\]/g;
const RULE='【作業メモ】本人と決めたこと・好み・次にやることなど、後の相談でも覚えておくべきことがあれば、回答の中に [メモ：短い1文] と書いてください（1回の回答で3つまで。画面には表示されず、このタブの作業メモに保存されます）。';
function picks(reply){return [...String(reply||'').matchAll(MARK)].map(m=>m[1].trim()).filter(Boolean).slice(0,3)}
const strip=reply=>String(reply||'').replace(MARK,'').replace(/\n{3,}/g,'\n\n').trim();
function store(dir){const file=path.join(dir,'tab-memo.json');let m={};try{m=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch(_){m={}}
 function save(){fs.writeFileSync(file+'.tmp',JSON.stringify(m),{mode:0o600});fs.renameSync(file+'.tmp',file)}
 function add(k,text,kind='note'){text=String(text||'').replace(/\s+/g,' ').trim().slice(0,LEN);if(!text)return;const a=m[k]??=[];if(a.some(x=>x.text===text))return;a.push({at:new Date().toISOString(),kind,text});if(a.length>KEEP)a.splice(0,a.length-KEEP);save()}
 const list=k=>m[k]||[];
 function text(k){const a=list(k);if(!a.length)return '';return '【このタブの作業メモ（古い順。前回までの経緯。今の依頼と食い違う時は今の依頼を優先）】\n'+a.map(x=>'- '+x.at.slice(0,10)+(x.kind==='impl'?'［実装］':x.kind==='fail'?'［失敗］':'［決定］')+x.text).join('\n')}
 function clear(k){delete m[k];save()}
 return {add,list,text,clear};
}
module.exports={KEEP,RULE,picks,strip,store};
