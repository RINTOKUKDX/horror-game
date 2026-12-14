'use strict';
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
// Synthetic, fresh non-textual challenge. The expected order is never sent to the model.
function chunk(kind,raw){
 const data=Buffer.concat([Buffer.from(kind,'ascii'),raw]);
 const len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(raw.length);
 let x=0xffffffff;
 for(const b of data){x^=b;for(let i=0;i<8;i++)x=(x>>>1)^((x&1)?0xedb88320:0)}
 crc.writeUInt32BE((x^0xffffffff)>>>0);
 return Buffer.concat([len,data,crc]);
}
function challenge(){
 const palette={R:[240,22,28],G:[12,190,46],B:[30,55,250],Y:[254,223,5]},keys=Object.keys(palette);
 const order=[];
 for(let i=0;i<8;i++){
  const valid=keys.filter(x=>x!==order.at(-1));
  order.push(valid[crypto.randomInt(valid.length)]);
 }
 const w=448,h=224,meta=Buffer.alloc(13),row=w*3+1,raw=Buffer.alloc(row*h,255);
 meta.writeUInt32BE(w);meta.writeUInt32BE(h,4);meta[8]=8;meta[9]=2;
 for(let y=0;y<h;y++){
  raw[y*row]=0;
  for(let x=0;x<w;x++){
   if(x%112<9||x%112>102||y%112<9||y%112>102)continue;
   raw.set(palette[order[Math.floor(y/112)*4+Math.floor(x/112)]],y*row+1+x*3);
  }
 }
 return {image:Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',meta),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]),
  prompt:'添付画像の2行4列の色を左上から右下へ行ごとに読みます。赤=R、緑=G、青=B、黄=Y。8文字の英字だけで回答。読めない場合は理由だけを回答。ツールやファイル操作は禁止。',
  match:reply=>String(reply).toUpperCase().replace(/[\s,、]/g,'')===order.join('')};
}
function store(dir){
 const root=path.join(dir,'screen-history');
 fs.mkdirSync(root,{recursive:true,mode:0o700});
 function file(id){
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('画像識別子が無効です');
  return path.join(root,id+'.png');
 }
 function save(j,folder,shot){
  if(!shot||!shot.startsWith(folder+path.sep)||fs.realpathSync(shot)!==shot)return null;
  const st=fs.lstatSync(shot);if(!st.isFile()||st.nlink!==1||st.size>4*1024*1024)return null;
  const buf=fs.readFileSync(shot);if(buf.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')return null;
  const id=crypto.randomUUID();fs.writeFileSync(file(id),buf,{mode:0o600,flag:'wx'});return id;
 }
 function previous(tab,folder,page){
  if(!tab.baseline?.image||tab.baseline.page!==page)return null;
  const old=file(tab.baseline.image);
  if(!fs.existsSync(old))return null;
  const ref=path.join(folder,'.studio-check','previous.png');
  fs.mkdirSync(path.dirname(ref),{mode:0o700,recursive:true});
  fs.copyFileSync(old,ref,fs.constants.COPYFILE_EXCL);
  return ref;
 }
 function read(tab,id){
  if(!id||![tab.baseline?.image,tab.baseline?.previous].includes(id))throw Error('対象外');
  return fs.readFileSync(file(id));
 }
 function retire(tab){
  if(tab.baseline?.previous)try{fs.unlinkSync(file(tab.baseline.previous))}catch{}
 }
 return {save,previous,read,retire};
}
module.exports={challenge,store};
