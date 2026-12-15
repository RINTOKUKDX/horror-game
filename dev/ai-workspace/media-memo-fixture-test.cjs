'use strict';
// v0.9.0 fixture: video attachments become still pictures for the AI, tab memo, readable failure reasons, upload guard.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const Memo=require('./tab-memo.cjs'),AI=require('./ai-runner.cjs'),G=require('./request-guard.cjs'),Store=require('./attachments.cjs'),V=require('./video-frames.cjs');
// Upload guard: the video route takes the raw file, still with the custom header and same-origin only.
assert(G.validUpload({'x-horror-request':'1','content-type':'application/octet-stream','sec-fetch-site':'same-origin'}));
assert(!G.validUpload({'content-type':'application/octet-stream'}));assert(!G.validUpload({'x-horror-request':'1','content-type':'application/octet-stream','sec-fetch-site':'cross-site'}));
assert(!G.validPost({'x-horror-request':'1','content-type':'application/octet-stream'}));
// Failure reason: last meaningful line, folders and secret-like strings hidden.
const f=AI.failureMessage('claude','some output\nError: permission denied at /home/studio/.claude/x.json key=sk-ant-0123456789abcdef0123456789abcdef',false);
assert.match(f,/詳しい理由：Error: permission denied at …/);assert(!f.includes('/home/')&&!f.includes('sk-ant'));
assert.equal(AI.failureMessage('chatgpt','',false),'ChatGPTの応答を確認できませんでした。自動再送はしません。');
console.log('PASS: upload guard, readable failure reasons without folders or secrets');
// Tab memo.
const d=fs.mkdtempSync(path.join(os.tmpdir(),'memo-'));const m=Memo.store(d);
const reply='決めました。[メモ：ボタンは右下に置く]\n本文[メモ：色は赤]';assert.deepEqual(Memo.picks(reply),['ボタンは右下に置く','色は赤']);assert.equal(Memo.strip(reply),'決めました。\n本文');
m.add('a','ボタンは右下','note');m.add('a','ボタンは右下','note');m.add('a','x → 非公開に保存','impl');assert.equal(m.list('a').length,2);assert.equal(m.text('b'),'');
for(let i=0;i<30;i++)m.add('a','n'+i);assert.equal(m.list('a').length,Memo.KEEP);assert.match(Memo.store(d).text('a'),/作業メモ[\s\S]*n29/);
console.log('PASS: tab memo from [メモ：…], implementation notes, newest kept, saved to disk');
// Video -> frames.
let ff=true;try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'})}catch(_){ff=false}
(async()=>{
 if(!ff){console.log('SKIP: video frames (no ffmpeg here)');return}
 const w=fs.mkdtempSync(path.join(os.tmpdir(),'video-'));const src=path.join(w,'in.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=duration=4:size=320x240:rate=10','-pix_fmt','yuv420p',src]);
 const A=Store.store(path.join(w,'att'));const tmp=path.join(A.dir,'upload-x.tmp');fs.copyFileSync(src,tmp);
 const meta=await A.putVideo('tab',src.endsWith('.mp4')?'clip.mp4':'',tmp);assert.equal(meta.kind,'video');assert.equal(meta.frames.length,V.COUNT);assert(meta.duration>3.5&&meta.duration<4.5);assert(!fs.existsSync(tmp));
 assert.equal(A.image('tab',meta.id).kind,'jpeg');assert(A.image('tab',meta.id,3).buf.length>100);
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'in-'));const big=A.put('tab',{name:'a.png',data:Buffer.from('89504e470d0a1a0a00','hex').toString('base64')});
 const inp=A.input('tab',[meta.id,big.id],folder);assert.equal(inp.images.length,V.COUNT+1);assert.match(inp.context,/添付動画[\s\S]*clip\.mp4[\s\S]*seconds/);
 await assert.rejects(A.putVideo('tab','x.exe',(fs.copyFileSync(src,path.join(A.dir,'t2.tmp')),path.join(A.dir,'t2.tmp'))),/mp4/);assert(!fs.existsSync(path.join(A.dir,'t2.tmp')));
 const bad=path.join(A.dir,'t3.tmp');fs.writeFileSync(bad,'not a video');await assert.rejects(A.putVideo('tab','b.mp4',bad),/読み取れません|長さ/);
 A.remove('tab',meta.id);assert(!fs.readdirSync(A.dir).some(n=>n.startsWith(meta.id)));
 console.log('PASS: video upload to frames with times, frames passed to the AI as pictures, wrong type and broken file refused, removal');
})().catch(e=>{console.error(e);process.exit(1)});

// No provider requests. Exercise the bytes and the decision to send them separately.
{
 const A=Store.store(path.join(d,'refs'));
 const data='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
 const image=A.put('tab',{name:'sample.png',data});
 const turns=[{status:'done',image}];
 assert.deepEqual(Store.references(turns,'別の相談です'),[]);
 assert.deepEqual(Store.references(turns,'前の画像は使わない'),[]);
 for(const q of ['その画像はいらない','さっきの画像は使わなくていい','そのイラストはなしで','前の写真は参照しないで','この画像を送らないで','その画像を外して']){
  assert.deepEqual(Store.references(turns,q),[],q);
 }
 const ids=Store.references(turns,'生成した画像に合わせて');
 assert.deepEqual(ids,[image.id]);
 assert.deepEqual(Store.references(turns,'その画像の背景を抜きたい'),ids);
 assert.throws(()=>A.resolve('other',ids),/不一致/);
 const {images}=A.input('tab',ids,d);
 const msg=JSON.parse(AI.payload('claude','質問',images));
 assert.equal(msg.message.content[0].source.data,data);
 assert.equal(msg.message.content[1].text,'質問');
 assert(AI.command('chatgpt',images).args.includes(images[0]));
 assert.equal(AI.payload('claude','質問',[]),'質問');
 assert.deepEqual(Store.references([{status:'done',attachments:[image,{kind:'text'}]}],'さっきの画像'),ids);
 assert.match(Store.reason({code:'ENOENT'}),/再添付/);
 const Astra=require('./astra.cjs');
 const account={type:'chatgpt',planType:'plus'};
 const catalog={data:[{model:'gpt-6.3-astra',hidden:false,supportedReasoningEfforts:[{reasoningEffort:'medium'}]}]};
 const usage={ordinaryUsageAllowed:true,rateLimits:{credits:{hasCredits:false,unlimited:false}}};
 assert.equal(Astra.check(account,usage,catalog),'');
 assert(Astra.check(account,usage,{data:[]}));
 assert(Astra.check({type:'apiKey'},usage,catalog));
 assert(Astra.check(account,{...usage,ordinaryUsageAllowed:null},catalog));
 assert(Astra.check(account,{...usage,rateLimits:{...usage.rateLimits,spendControlReached:true}},catalog));
 assert.deepEqual(Astra.windows({primary:{usedPercent:120},secondary:{usedPercent:null}}),[]);
 assert.deepEqual(Astra.windows({primary:{usedPercent:0,resetsAt:null,secret:'hidden'}}),[{slot:1,used:0}]);
 usage.rateLimits.credits.hasCredits=true;
 assert(Astra.check(account,usage,catalog));
 console.log('PASS: isolated image references, provider payloads and Astra plan checks (fixtures)');
}
