'use strict';
// Video frames (v0.9.0): the AIs cannot watch a video, so the studio takes a few still pictures from it
// (evenly spaced, with their time) and shows those to the AI. Uses ffprobe/ffmpeg on the server; nothing is sent anywhere.
const {execFile}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const COUNT=6,MAX_SECONDS=600,EXT=['.mp4','.mov','.m4v','.webm','.3gp'];
const run=(cmd,args,timeout)=>new Promise((resolve,reject)=>execFile(cmd,args,{timeout,maxBuffer:1024*1024,env:{PATH:process.env.PATH,LANG:'C.UTF-8'}},(e,out)=>e?reject(e):resolve(out)));
function missing(e){return e&&e.code==='ENOENT'}
async function duration(file){let out;try{out=await run('ffprobe',['-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',file],20000)}catch(e){throw Error(missing(e)?'動画の読み取り部品（ffmpeg）がVPSに入っていません':'動画を読み取れません（形式・破損）')}
 const d=Number(String(out).trim());if(!Number.isFinite(d)||d<=0)throw Error('動画の長さを読み取れません');if(d>MAX_SECONDS)throw Error('動画は10分までです');return d}
// Writes <prefix>-f0.jpg ... and returns [{file,t}] (t = seconds).
async function extract(file,prefix,count=COUNT){
 const d=await duration(file),n=d<1?1:count,frames=[];
 for(let i=0;i<n;i++){const t=Math.min(d-0.05,d*(i+0.5)/n),out=prefix+'-f'+i+'.jpg';
  try{await run('ffmpeg',['-nostdin','-v','error','-y','-ss',t.toFixed(2),'-i',file,'-frames:v','1','-vf','scale=\'min(720,iw)\':-2','-q:v','5',out],30000)}catch(e){if(missing(e))throw Error('動画の読み取り部品（ffmpeg）がVPSに入っていません');continue}
  if(fs.existsSync(out)&&fs.statSync(out).size>0){fs.chmodSync(out,0o600);frames.push({file:out,t:Math.round(t*10)/10})}}
 if(!frames.length)throw Error('動画から画面を取り出せませんでした');
 return {duration:Math.round(d*10)/10,frames};
}
const allowed=name=>EXT.includes(path.extname(String(name)).toLowerCase());
module.exports={COUNT,MAX_SECONDS,EXT,extract,allowed};
