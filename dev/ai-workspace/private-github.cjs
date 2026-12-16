'use strict';
// Private, owner-only GitHub account. Tokens live in this process for a limited session.
// No arbitrary URL, Git remote, shell command, branch name or response text from a client.
const crypto=require('node:crypto'),App=require('./private-app.cjs');
const OWNER='RINTOKUKDX',API='https://api.github.com',SESSION=8*60*60*1000;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const blob=body=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0').update(body).digest('hex');
class Problem extends Error{}
const fail=m=>{throw new Problem(m)};
const validName=x=>typeof x==='string'&&/^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/.test(x)&&!['horror-game','bakusoku'].includes(x.toLowerCase());
function privateRepo(r,name){
 return r?.private===true&&!r.archived&&!r.fork&&r.owner?.login===OWNER&&r.full_name===OWNER+'/'+name&&
  r.name===name&&Number.isSafeInteger(r.id)&&r.default_branch==='main'&&r.has_pages!==true;
}
function checkFile(text){
 try{App.validate(text)}catch{fail('外部ファイル不要の単体HTMLを選んでください。UTF-8で100万文字までです。')}
 return text;
}
function connect({fetcher=globalThis.fetch,now=Date.now}={}){
 let session=null,timer;
 function clear(){clearTimeout(timer);timer=undefined;session=null}
 function active(){
  if(session&&session.until<=now())clear();
  return session;
 }
 const info=()=>({connected:!!active(),names:session?.names||[],video:!!session?.video});
 async function request(key,endpoint,method='GET',body=null,allowEmpty=false){
  let r;
  try{
   r=await fetcher(API+endpoint,{method,redirect:'error',signal:AbortSignal.timeout(11000),
    headers:{Authorization:'Bearer '+key,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',
     'Content-Type':'application/json','User-Agent':'private-studio-sync'},
    ...(body?{body:JSON.stringify(body)}:{})});
  }catch{fail(method==='GET'?'GitHubとの通信に失敗しました。再度確認してください。':'保存の結果は未確認です。先に「最新版を確認」を押してください。')}
  if(allowEmpty&&[404,409].includes(r.status))return null;
  if(r.status===401){if(session?.key===key)clear();fail('GitHubの認証が切れました。接続し直してください。')}
  if([403,404].includes(r.status))fail('非公開の保存先とアクセス権を確認してください。保存時には書き込み権限も必要です。');
  if([422,409].includes(r.status))fail('別の更新または保存先の制限を検出しました。最新版を確認してください。');
  if(!r.ok)fail('GitHubの処理を確認できません。最新版を確認してください。');
  try{return await r.json()}catch{fail('GitHubの応答を確認できません。最新版を確認してください。')}
 }
 async function login(key){
  if(typeof key!=='string'||!/^github_pat_[A-Za-z0-9_]{20,250}$/.test(key))fail('対象を限定したGitHubトークンを入力してください。');
  const user=await request(key,'/user');
  if(user?.login!==OWNER)fail('この制作AIの所有者とアカウントが一致しません。');
  const names=[];let video=false;
  for(let page=1;page<=5;page++){
   const repos=await request(key,'/user/repos?visibility=private&affiliation=owner&per_page=100&page='+page);
   if(!Array.isArray(repos))fail('保存先の一覧を取得できません。');
   for(const r of repos){
    if(r?.name==='bakusoku'&&r.private===true&&r.full_name===OWNER+'/bakusoku')video=true;
    if(validName(r?.name)&&privateRepo(r,r.name))names.push(r.name);
   }
   if(repos.length<100)break;
  }
  clear();
  session={key,until:now()+SESSION,names:[...new Set(names)].sort(),video};
  timer=setTimeout(clear,SESSION);timer.unref();
  return info();
 }
 function scope(name){
  const s=active();
  if(!s)fail('非公開GitHubに接続してください。');
  if(!validName(name)||!s.names.includes(name))fail('接続できる本人の非公開保存先を選んでください。');
  const path='/repos/'+OWNER+'/'+name;
  const get=(suffix,empty=false)=>request(s.key,path+suffix,'GET',null,empty);
  async function meta(id){
   const repo=await get('');
   if(!privateRepo(repo,name)||id!==undefined&&id!==repo.id)fail('保存先の所有者、非公開設定、または識別番号が変わりました。処理を止めました。');
   return repo;
  }
  async function head(allowEmpty){
   const ref=await get('/git/ref/heads/main',allowEmpty);
   if(!ref&&allowEmpty){
    const branches=await get('/branches?per_page=1');
    if(Array.isArray(branches)&&!branches.length)return null;
   }
   if(!sha(ref?.object?.sha)||ref.object.type!=='commit')fail('main の最新版が見つかりません。');
   return ref.object.sha;
  }
  async function read(id,expectedPath,local){
   const repo=await meta(id);
   const rev=await head(true);
   let file=expectedPath||'index.html',hash=null,html=null;
   if(rev){
    const commit=await get('/git/commits/'+rev);
    if(!sha(commit?.tree?.sha)||commit.sha!==rev)fail('GitHubの版を確認できません。');
    const tree=await get('/git/trees/'+commit.tree.sha);
    if(!Array.isArray(tree?.tree)||tree.truncated)fail('ファイル一覧を確認できません。');
    const pages=tree.tree.filter(f=>/\.html?$/i.test(f.path));
    if(!pages.length&&tree.tree.some(f=>! /^(?:readme(?:\.md)?|license(?:\.md)?|\.gitignore|\.gitattributes|docs)$/i.test(f.path)))
     fail('既存の別アプリを保護するため、新規の非公開保存先か、単体のHTMLがある保存先を選んでください。');
    if(pages.length>1)fail('複数のHTMLがあります。単体HTML用の専用保存先を選んでください。');
    if(pages.length){
     const row=pages[0];
     if(row.mode!=='100644'||row.type!=='blob'||!sha(row.sha)||!/^[-_ a-zA-Z0-9ぁ-んァ-ヶ一-龠ー.]{1,120}\.html?$/i.test(row.path)||row.size>App.MAX_BYTES)
      fail('単体のHTMLとファイルサイズを確認してください。');
     if(expectedPath&&row.path!==expectedPath)fail('対象のファイル名が変わっています。保存を止めました。');
     file=row.path;hash=row.sha;
     // When the tree names the exact local bytes, avoid transferring the entire app.
     if(local&&hash===local.hash&&row.size===Buffer.byteLength(local.text)&&blob(local.text)===hash){
      html=local.text;
     }else{
      const b=await get('/git/blobs/'+hash);
      if(b?.encoding!=='base64'||typeof b.content!=='string'||b.content.length>6000000)fail('HTMLを読み込めません。');
      const buf=Buffer.from(b.content,'base64');
      if(buf.length!==row.size||blob(buf)!==hash)fail('HTMLの照合に失敗しました。');
      try{html=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf)}catch{fail('UTF-8のHTMLを選んでください。')}
     }
     checkFile(html);
    }
   }
   if(active()!==s)fail('GitHubに再接続してください。');
   return {name,id:repo.id,rev,file,hash,html};
  }
  async function write(base,text){
   checkFile(text);
   // A PUSH never overwrites a competing edit. GitHub atomically checks the old blob.
   if(base.name!==name||!base.file||base.file.includes('/')||!(/\.html?$/i.test(base.file)))fail('対象が変わりました。');
   await meta(base.id);
   if(await head(!base.rev)!==base.rev||active()!==s)fail('GitHubの版が変わりました。最新版を確認してください。');
   const result=await request(s.key,path+'/contents/'+encodeURIComponent(base.file),'PUT',{
    message:'制作AIでアプリ本体を更新',content:Buffer.from(text).toString('base64'),
    ...(base.rev?{branch:'main'}:{}),...(base.hash?{sha:base.hash}:{})
   });
   if(result?.content?.sha!==blob(text)||!sha(result?.commit?.sha))fail('保存結果の確認が必要です。最新版を確認してください。');
   const next=await read(base.id,base.file);
   if(next.hash!==blob(text)||next.html!==text)fail('保存直後に別の変更を検出しました。両方の版を保持します。');
   return next;
  }
  return {read,write};
 }
 return {info,login,clear,scope,videoCredential:()=>active()?.video?session.key:null};
}
module.exports={connect,Problem,fail,checkFile,blob};
