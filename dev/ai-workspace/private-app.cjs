'use strict';
// An imported app has an immutable, private baseline. Its code is never part
// of the registry or /api/state. Optional private GitHub sync changes only the draft.
const LIMIT=1000000,MAX_BYTES=4000000;
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root='https://studio-app.invalid/';
const blank='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>新しいアプリ</title><style>body{margin:0;background:#121415;color:#ddd;font:15px/1.8 system-ui;height:100dvh;display:grid;place-items:center;text-align:center}p{padding:20px}</style></head><body><p>ここにアプリが表示されます。<br>チャットで作りたい画面を伝えてください。</p></body></html>';
const digest=text=>crypto.createHash('sha256').update(text).digest('hex');
const validId=id=>typeof id==='string'&&/^item-[a-f0-9-]{36}$/.test(id);
function validate(text){
 if(typeof text!=='string'||text.length>LIMIT||Buffer.byteLength(text)>MAX_BYTES||text.includes('\0')||text.includes('\ufffd')||!/<(?:!doctype\s+html|html|body|head)\b/i.test(text))
  throw Error('UTF-8で保存した100万文字以内のHTMLを選んでください');
 // Catch common missing dependencies early. The preview CSP enforces the actual restrictions.
 if(/<(?:script\b[^>]*\s+src\s*=|iframe\b|base\b)|<(?:img|audio|video|source)\b[^>]*\s+src\s*=\s*["']?(?!["']?(?:data:|blob:))[^\s>"']|<link\b[^>]*\brel\s*=\s*["']?stylesheet/i.test(text))
  throw Error('別ファイルや外部の読み込みがあります。1ファイルで動くHTMLを選んでください');
 return digest(text);
}
function filename(dir,id){
 if(!validId(id))throw Error('アプリの保存先を確認してください');
 return path.join(dir,'private-apps',id+'.html');
}
function store(dir,id,text){
 const file=filename(dir,id);
 fs.mkdirSync(path.dirname(file),{mode:0o700,recursive:true});
 fs.writeFileSync(file,text,{mode:0o600,flag:'wx'});
}
class Source{
 constructor(dir,t){
  const content=t.digest?fs.readFileSync(filename(dir,t.id),'utf8'):blank;
  if(t.digest&&digest(content)!==t.digest)throw Error('アプリの元ファイルが一致しません');
  this.content=content;
  this.revision=digest(t.id+'\n'+content).slice(0,40);
 }
 check(revision){if(revision!==this.revision)throw Error('アプリの版が変わりました')}
}
// Give chat a bounded selection of relevant code, including matches near the end.
function excerpt(text,query){
 const max=16000;
 if(text.length<=max)return text;
 const terms=new Set();
 for(const word of String(query).slice(0,1000).match(/[a-zA-Z_$][a-zA-Z0-9_$]{2,}|[一-鿿々ァ-ヶー]{2,}/gu)||[]){
  if(terms.size>=20)break;
  terms.add(word.slice(0,50).toLowerCase());
 }
 const lower=text.toLowerCase(),pieces=[text.slice(0,2600)],ranges=[[0,2600]];
 for(const term of terms){
  const pos=lower.lastIndexOf(term);
  if(pos<0||ranges.some(([a,b])=>pos>=a&&pos<b))continue;
  const a=Math.max(0,pos-720),b=pos+1120;
  ranges.push([a,b]);pieces.push(text.slice(a,b));
  if(pieces.length===7)break;
 }
 pieces.push(text.slice(-1700));
 return pieces.join('\n…\n').slice(0,max);
}
module.exports={Source,validId,root,validate,store,digest,blank,excerpt,LIMIT,MAX_BYTES};
