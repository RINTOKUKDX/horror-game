'use strict';
// Chat implement (v0.6.0): implementation started from the list under an AI reply.
// Holds only: the list rule given to the consulting AI, the request text for the implementing AI,
// and the per-tab waiting line (saved to disk). One implementation runs at a time per tab; the rest wait here.
const fs=require('node:fs'),path=require('node:path');
const LIST_RULE='【実装一覧のルール】会話の流れから本人が実装（作る・直す・追加・削除・変更など）を望んでいて、何をどう変えるかが具体的に決まっている時、または一覧を求められた時は、回答の最後に次の形式の実装一覧を必ず付けてください。相談だけの時、質問への答え・状態の説明・確認のお願い・保守担当への依頼文を書く時、原因の調査中、何を変えるか決まっていない時、制作AIアプリ自身やVPSの変更の時は付けないでください。✔の行は、このタブの実装機能で変えられるゲームのファイルの具体的な変更だけにしてください（✔の行に「原因が分かったら直す」のようなあいまいな内容を書かない）。✔の行は、それだけ読めば何が変わるか分かる具体的な1文にしてください。✔を先に、？を後に並べてください。一覧の外に同じ内容を繰り返さないでください。\n[実装一覧]\n✔ 実装する内容（1行に1つ、具体的に短く）\n？ 不確定な点・問題点（1行に1つ）\n💡 直前の？の解決案（？の次の行に1つ）\n[/実装一覧]';
// Words that usually mean "please build it". Used only to decide whether to ask once more for a forgotten list.
const WANT=/作って|作る|実装|直して|直す|修正|追加|足して|付けて|つけて|変えて|変更|消して|削除|無くして|なくして|廃止|一覧/;
const BLOCK=/\[実装一覧\][\s\S]*?(?:\[\/実装一覧\]|$)/;
const hasList=t=>/\[実装一覧\]/.test(String(t||''));
const extract=t=>{const m=String(t||'').match(BLOCK);return m?m[0].trim():''};
const strip=t=>String(t||'').replace(BLOCK,'').trim();
function fallbackPrompt(user,reply){return LIST_RULE+'\n本人の依頼：'+String(user).slice(0,4000)+'\nあなたの回答：'+strip(reply).slice(0,12000)+'\nこの回答に付ける実装一覧だけを、上の形式（[実装一覧]から[/実装一覧]まで）で出力してください。前置きや説明は不要です。'}
function clean(a){return Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,400)).slice(0,30):[]}
function request(items,turn){
 const head=['相談で本人が「実装」を選んだ内容だけを実装してください。選ばれていない内容は変更しないでください。','実装する内容：',...items.map(x=>'- '+x)].join('\n')+'\n\n参考：直前の相談の回答（上の「実装する内容」が優先）：\n';
 return (head+strip(turn.reply).slice(0,Math.max(0,3990-head.length))).slice(0,4000);
}
function store(dir){
 const file=path.join(dir,'chat-implement.json');let q={};
 if(fs.existsSync(file)){try{q=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch(_){q={}}}
 function save(){fs.writeFileSync(file+'.tmp',JSON.stringify(q),{mode:0o600});fs.renameSync(file+'.tmp',file)}
 return {
  list:k=>q[k]||[],
  push(k,x){(q[k]??=[]).push(x);save()},
  shift(k){const x=(q[k]||[]).shift();if(q[k]&&!q[k].length)delete q[k];save();return x},
  streams:()=>Object.keys(q)
 };
}
module.exports={LIST_RULE,WANT,hasList,extract,strip,fallbackPrompt,clean,request,store};
