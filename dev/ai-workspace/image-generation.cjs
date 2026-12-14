'use strict';
const fs=require('node:fs'),path=require('node:path');
const MAX=4*1024*1024;
function command(images){return {cmd:'codex',args:['-c','forced_login_method="chatgpt"','-c','approval_policy="never"','exec','--sandbox','workspace-write','--skip-git-repo-check','--ephemeral',...images.flatMap(p=>['--image',p]),'-']}}
function prompt(message,context){return '$imagegen\n内蔵 image_gen ツールだけでラスター画像を1枚生成してください。APIキー、外部API、追加クレジット購入、代替のSVG/CSS/canvas、ネットワーク用コマンドは禁止。内蔵ツールが使えない場合は停止してください。生成したPNGを作業フォルダの result.png に保存してください。参照画像を添付した場合はそれを使ってください。ゲームやリポジトリは変更しないでください。\n依頼：'+message+context}
function result(folder){const p=path.join(folder,'result.png'),st=fs.lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size<33||st.size>MAX)throw Error('生成画像の形式・容量を確認できません（4MBまで）');const b=fs.readFileSync(p);if(!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.toString('ascii',12,16)!=='IHDR'||!b.readUInt32BE(16)||!b.readUInt32BE(20)||b.readUInt32BE(16)>4096||b.readUInt32BE(20)>4096)throw Error('PNG画像を確認できません');return b}
module.exports={command,prompt,result};
