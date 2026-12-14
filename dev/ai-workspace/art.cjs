'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
// Decode an explicitly chosen image with no filename or metadata from the upload.
function raster(buf,filter,format,quality){
 const codec=format==='webp'?['-c:v','libwebp','-quality',String(quality)]:['-c:v','png'];
 const r=spawnSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-max_alloc','134217728','-protocol_whitelist','pipe','-f','image2pipe','-threads','1','-i','pipe:0','-frames:v','1','-map_metadata','-1','-vf',filter,...codec,'-threads','1','-f','image2pipe','pipe:1'],{env:{PATH:process.env.PATH},input:buf,timeout:9000,maxBuffer:5*1024*1024});
 if(r.error?.code==='ENOENT')throw Error('素材変換に使うffmpegがVPSにありません');
 if(r.status!==0||!r.stdout?.length)throw Error('画像を変換できません。画像形式・サイズを確認してください');
 return r.stdout;
}
function variant(buf,n){
 if(![0,1,2].includes(n))throw Error('案を選んでください');
 return raster(buf,'crop=floor(iw/3):ih:'+n+'*floor(iw/3):0','png');
}
function pack(buf,transparent=false){
 let bytes;
 for(const side of [1280,896,640,448]){
  const filter=(transparent?'format=rgba,colorkey=0x00ff00:0.17:0.07,':'')+"scale='min("+side+",iw)':'min("+side+",ih)':force_original_aspect_ratio=decrease";
  bytes=raster(buf,filter,'webp',side>=896?84:74);
  if(bytes.length<129000)break;
 }
 if(bytes.length>=129000)throw Error('素材の圧縮後サイズが上限を超えました');
 const name='art'+crypto.createHash('sha256').update(bytes).digest('hex').slice(0,18);
 return {name,file:'assets/studio/'+name+'.js',code:'(window.studioArt??={}).'+name+'="data:image/webp;base64,'+bytes.toString('base64')+'";\n'};
}
function prepare(folder,attachments,j,before){
 if(!j.art)return null;
 const id=j.art.id,m=j.attachments?.find(x=>x.id===id);
 if(!m||!['png','jpeg'].includes(m.kind))throw Error('選択した画像が今回の添付にありません');
 const asset=pack(attachments.image(j.stream,id).buf,j.art.transparent);
 const dest=path.join(folder,asset.file);
 if(before.has(asset.file)&&before.get(asset.file)!==asset.code)throw Error('素材の保存先が競合しました');
 if(fs.existsSync(dest)){
  if(fs.realpathSync(dest)!==dest||fs.readFileSync(dest,'utf8')!==asset.code)throw Error('途中保存した素材が一致しません');
 }else{
  fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});
  fs.writeFileSync(dest,asset.code,{mode:0o600,flag:'wx'});
 }
 asset.prompt='本人が組み込みを指定した素材は '+asset.file+' に準備済み。変更せず、対象HTMLから相対パスの通常のscript srcで読み込み、window.studioArt.'+asset.name+' の画像URLを描画に使用する。画像そのものをコードへ複写しない。歩行シートならフレームを分けて方向・速度を調整できるようにする。';
 return asset;
}
function verify(asset,folder,files,html){
 if(!asset)return [];
 if(!html||!fs.existsSync(path.join(folder,html)))return ['素材を表示する画面がありません'];
 const file=path.join(folder,asset.file);
 if(!fs.existsSync(file)||fs.realpathSync(file)!==file||fs.readFileSync(file,'utf8')!==asset.code)return ['準備した素材が変更されました'];
 const body=fs.readFileSync(path.join(folder,html),'utf8');
 return body.includes(asset.name+'.js')&&files.some(f=>(f.create??f.edits[0].new).includes('studioArt.'+asset.name)&&f.path!==asset.file)?[]:['素材を入口HTMLから読み込み、描画に使用してください'];
}
module.exports={variant,pack,prepare,verify};
