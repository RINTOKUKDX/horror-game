'use strict';
const fs=require('node:fs'),path=require('node:path');
const WANT=/作って|作る|実装|直して|直す|修正|追加|足して|付けて|つけて|変えて|変更|消して|削除|無くして|なくして|廃止/;
// Read only the stored consultation. No item choices or client-supplied tasks.
const plain=text=>String(text||'').replace(/\[\/?実装一覧\]/g,'').trim();
function approved(turn){
 const request=String(turn.user||'').trim(),proposal=plain(turn.reply);
 if(!request||!proposal||request.length>4000)throw Error('実装する相談内容を確認できません');
 const lines=request.split(/\n+/).map(v=>v.trim()).filter(Boolean);
 // Split only explicit bullets. Prose may include constraints spanning several lines.
 const list=lines.length<=30&&lines.every(v=>/^(?:[-*・]|\d+[.)、．])\s*\S/.test(v));
 return {request,proposal,items:list?lines:[request]};
}
function store(dir){
 const file=path.join(dir,'chat-implement.json');let q={};
 if(fs.existsSync(file)){try{q=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch(_){q={}}}
 function save(){fs.writeFileSync(file+'.tmp',JSON.stringify(q),{mode:0o600});fs.renameSync(file+'.tmp',file)}
 return {
  list:k=>q[k]||[],
  push(k,x){(q[k]??=[]).push(x);try{save()}catch(e){q[k].pop();throw e}},
  shift(k){const x=(q[k]||[]).shift();if(q[k]&&!q[k].length)delete q[k];save();return x},
  streams:()=>Object.keys(q)
 };
}
// Only the owner's current text can authorize a private job. Never inspect
// attachment text, AI output or older messages to decide whether to run.
function intent(message){
 if(typeof message!=='string')return '';
 const x=message.trim().replace(/[。！!\s]+$/u,'');
 if(/[？?「」『』`"“”]|どう|教えて|説明|相談|質問|たとえば|例えば|仮に|まだ|保留|しない|せず|しなく|しなければ|不要|やめ|待って|禁止|場合|なら|できたら|制作AI|VPS|公開|課金|GitHub/i.test(x))return '';
 if(/^(?:(?:では|じゃあ|それでは)[、 ]*)?(?:(?:その|この|さっきの|今の|前の)(?:内容|提案|案|方針)(?:で|を)|それで|それを|そのまま)?[、 ]*実装(?:して(?:ください|下さい|ほしい|欲しい)?|を?お願いします)$/.test(x))return 'previous';
 if(/^[^。！!\n]{1,180}を実装して(?:ください|下さい|ほしい|欲しい)?$/.test(x))return 'direct';
 return '';
}
module.exports={WANT,plain,approved,store,intent};
