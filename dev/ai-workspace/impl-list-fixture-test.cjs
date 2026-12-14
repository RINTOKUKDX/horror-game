'use strict';
// v0.6.0 fixture: 実装一覧 buttons, 実装／再相談 send buttons, implementation report. No real AI, account or production data.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),R=require('./registry.cjs'),M=require('./state.cjs'),CI=require('./chat-implement.cjs');
// Server-side helpers first.
assert(CI.hasList('a\n[実装一覧]\n✔ x\n[/実装一覧]'));assert(!CI.hasList('a'));
assert.equal(CI.strip('本文\n[実装一覧]\n✔ x\n[/実装一覧]'),'本文');
assert(CI.WANT.test('ボタンを作って'));assert(!CI.WANT.test('どう思う？'));
assert.deepEqual(CI.clean(['a',' ',3,'b']),['a','b']);
assert(CI.request(['ボタン追加'],{reply:'x'.repeat(9000)}).length<=4000);
const s0=M.fresh();const k0=Object.keys(s0.streams)[0];s0.streams[k0].turns.push({id:'t1',user:'u',status:'done',reply:'r',picks:{impl:['A'],re:[],no:['B']}});
assert.match(M.prompt(s0,k0,{user:'next'}),/実装一覧のルール/);assert.match(M.prompt(s0,k0,{user:'next'}),/実装しない：B/);
// v0.6.9: attachment image bytes for thumbnails, same tab only, PNG/JPEG only.
{const os=require('node:os');const A=require('./attachments.cjs').store(fs.mkdtempSync(path.join(os.tmpdir(),'att-')));const png=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');const m=A.put('evidence',{name:'a.png',data:png.toString('base64')});assert.equal(A.image('evidence',m.id).kind,'png');assert.throws(()=>A.image('battle',m.id));const t=A.put('evidence',{name:'n.txt',data:Buffer.from('hi').toString('base64')});assert.throws(()=>A.image('evidence',t.id),/画像ではありません/)}
// v0.7.0: self status — success, failure, deep only when asked, no paths or secrets, placed in the prompt.
{const S=require('./self-status.cjs');const b={version:'0.7.0',commit:'abcdef1234',page:'0.6.9',update:{phase:'available'},active:1,queued:2,limit:2,chatgpt:true,claude:false,job:{status:'running',ai:'claude'},waiting:1};let called=0;
const ok=S.text({...b,diagnose:()=>{called++;return {uptimeSeconds:120,memory:{availableEstimateMiB:3000,totalMiB:3900},disk:{freeMiB:42000,backups:{successful:1}},pdf:'present',storage:'readable',recovery:'r'}}},true);assert.match(ok,/v0\.7\.0（abcdef1）/);assert.match(ok,/サーバーと違う/);assert.match(ok,/実装中（担当：Claude）/);assert.match(ok,/ディスク空き約42000MiB/);assert.equal(called,1);
assert.match(S.text({...b,diagnose:()=>{throw Error('時間切れ')}},true),/取得できませんでした（時間切れ）/);S.text({...b,diagnose:()=>{called++}},false);assert.equal(called,1);
assert(!/\/home|\/etc|secret|token|password/i.test(ok));assert(S.ASK.test('今の状態は？'));assert(!S.ASK.test('ボタンを赤くして'));
const s1=M.fresh();const k1=Object.keys(s1.streams)[0];const pr=M.prompt(s1,k1,{user:'q'},null,'XSTATUSX');assert(pr.indexOf('XSTATUSX')<pr.indexOf('今回の依頼'));}
// v0.7.1: per-tab document parts; topics add records; full sends everything; [資料が必要] marker.
{const DS=require('./doc-select.cjs');const claude='# t\n\n## 制作AIの現行情報\nstudio\n## 部品は小さく分ける\nrule\n## 3Dモデルを足す時\nmodel\n## 今ある部品\n- `assets/evidence/board-layout.js` 資料の配置\n- `assets/battle/hp-bars.js` 敵のHP';const spec='# spec\n## ゲーム概要\nov\n## 戦闘\nbattle\n## 調査資料の画面\nev';
const src={revision:'a'.repeat(40),docs:[['CLAUDE.md',claude],['docs/game-spec.md',spec],['docs/ai-handover.md','h'],['docs/decision-log.md','d'],['docs/pending-tasks.md','p'],['docs/dev-ai-studio-spec.md','s']].map(([path,text])=>({path,text}))};
const ctx={user:'ボタンを右に',tabName:'調査資料・UI',previewPath:'tools/evidence-board-lab.html'};const x=DS.pick(src,ctx);
assert.deepEqual(x.docs.map(d=>d.path),['CLAUDE.md','docs/game-spec.md']);const c=x.docs[0].text;assert(c.includes('board-layout')&&!c.includes('hp-bars')&&!c.includes('studio')&&c.includes('rule')&&!c.includes('model'));const g=x.docs[1].text;assert(g.includes('ev')&&g.includes('ov')&&!g.includes('battle'));assert(x.notSent.some(n=>n.includes('戦闘')));
assert.equal(DS.pick(src,{...ctx,user:'どこまで進んだ？'}).docs.length,5);assert(DS.pick(src,{...ctx,user:'制作AIの設計'}).docs[0].text.includes('studio'));assert.equal(DS.pick(src,{...ctx,full:true}),src);
assert(DS.NEED.test('[資料が必要：戦闘]'));assert.deepEqual(DS.words('調査資料・UI','tools/evidence-board-lab.html'),['調査資料','evidence','board']);
const big=Array.from({length:16},(_,i)=>({user:'u',status:'done',reply:'r'.repeat(5000)}));assert(JSON.stringify(M.conversation(big,null)).length<=31000);}
const state=M.fresh();const reply='一時停止ボタンが良さそうです。\n[実装一覧]\n？ メニューを消すと設定を開けなくなります\n💡 一時停止の画面に設定を置きます\n✔ 右上に一時停止ボタンを追加\n✔︎ メニューボタンを削除\n[/実装一覧]';
for(const k of Object.keys(state.streams))state.streams[k].turns.push({id:'fixture-list-0001',user:'一時停止を作って',status:'done',ai:'chatgpt',reply,at:'2026-12-13T00:00:00Z'},{id:'fixture-impl-0001',kind:'impl',ai:'impl',user:'',status:'done',phase:'done',preview:true,job:'j1',reply:'実装が終わりました（非公開に保存・まだ公開していません）\n- 前の作業',at:'2026-12-13T00:00:01Z'});
const payload={version:'fixture',streams:state.streams,registry:state.registry,labels:R.labels(state.registry),remaining:null,projectSources:true,workers:{active:[],queued:[],limit:2,queueLimit:12},gameDraft:{jobs:{},publishing:false,draftPages:{},history:{},files:Object.fromEntries(Object.keys(state.streams).map(k=>[k,['auto']]))},implementation:null,broken:false,update:null,providers:{chatgpt:true,claude:true}};
const posts=[];const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/api/state')return send(res,200,payload);if(p==='/api/chat-implement'||p==='/api/send'){let b='';req.on('data',x=>b+=x);req.on('end',()=>{posts.push([p,JSON.parse(b)]);send(res,200,{ok:true})});return}if(p.startsWith('/api/'))return send(res,400,{error:'fixture only'});const n=p==='/'?'index.html':p.slice(1);if(!/^[a-zA-Z0-9_.-]+$/.test(n)||!fs.existsSync(path.join(__dirname,n))){res.writeHead(404);return res.end()}res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':n.endsWith('.html')?'text/html':'application/json');res.end(fs.readFileSync(path.join(__dirname,n)))});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({headless:true});const errors=[];
 const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true});await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('#workspace').waitFor({state:'visible'});await page.locator('#streams button.active').click();
 const items=page.locator('#chat .impl-item');assert.equal(await items.count(),3);
 const text=await page.locator('#chat .message.reply').first().textContent();assert(!text.includes('[実装一覧]'),text);
 assert.match(await items.nth(2).textContent(),/💡 一時停止の画面に設定を置きます/);
 assert(await page.locator('#submit').isVisible());assert(await page.locator('#impl-actions').isHidden());
 await items.nth(0).click();assert.equal(await items.nth(0).getAttribute('data-state'),'impl');
 assert(await page.locator('#submit').isHidden());assert(await page.locator('#impl-go').isVisible());assert(await page.locator('#impl-re').isVisible());
 await items.nth(1).click();await items.nth(1).click();await items.nth(1).click();assert.equal(await items.nth(1).getAttribute('data-state'),'no');
 await items.nth(2).click();await items.nth(2).click();assert.equal(await items.nth(2).getAttribute('data-state'),'re');
 for(const sel of ['#impl-go','#impl-re']){const r=await page.locator(sel).boundingBox();assert(r&&r.x>=-1&&r.x+r.width<=321,sel+' '+JSON.stringify(r))}
 assert.equal(await page.locator('#chat .impl-note .impl-play').count(),1);
 await page.locator('#impl-go').click();await page.waitForFunction(()=>true);await page.waitForTimeout(300);
 assert.equal(posts[0][0],'/api/chat-implement');assert.equal(posts[0][1].op,'start');assert.deepEqual(posts[0][1].impl,['右上に一時停止ボタンを追加']);assert.deepEqual(posts[0][1].no,['メニューボタンを削除']);assert.equal(posts[0][1].re[0],'メニューを消すと設定を開けなくなります（解決案：一時停止の画面に設定を置きます）');
 assert.equal(posts[1][0],'/api/send');assert.match(posts[1][1].message,/実装と並行して相談したい点/);
 // v0.6.2: links are tappable, only http(s).
 await page.evaluate(()=>{const d=document.createElement('div');d.id='lt';window.ChatFormat.fill(d,'[見本](https://example.com/a.html) と https://example.org/b?c=1 と [悪い](javascript:alert(1))');document.body.append(d)});const as=page.locator('#lt a');assert.equal(await as.count(),2);assert.equal(await as.nth(0).getAttribute('href'),'https://example.com/a.html');assert.equal(await as.nth(0).textContent(),'見本');assert.equal(await as.nth(1).getAttribute('target'),'_blank');
 // v0.6.8: the AI implementing in this tab cannot be picked; the chat uses the other one.
 const k=await page.evaluate(()=>stream);payload.gameDraft.jobs[k]={id:'j2',stream:k,status:'running',ai:'claude',kind:'multi'};await page.waitForTimeout(3000);assert(await page.locator('#ai-pick button').isDisabled());assert.equal(await page.evaluate(()=>window.AIChoice.value()),'chatgpt');
 // v0.6.9: pending attachments and sent ones show as tiles (a file falls back to a card).
 await page.evaluate(()=>window.Attachments.pick(stream,{id:'00000000-0000-0000-0000-000000000001',name:'photo.png',kind:'png'}));assert.equal(await page.locator('#attach-list .att-tile').count(),1);assert.equal(await page.locator('#attach-list .att-x').count(),1);await page.locator('#attach-list .att-x').click();assert.equal(await page.locator('#attach-list .att-tile').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: implement list parse/strip, row states, 実装／再相談 buttons within 320px, start + parallel consult request, report with 試遊, list rule and picks in the prompt');
}finally{if(browser)await browser.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
