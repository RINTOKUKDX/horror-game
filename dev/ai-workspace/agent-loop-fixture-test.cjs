'use strict';
// v0.8.0 fixture: the implementing AI edits a private copy, the studio checks it and hands problems back. Fake CLIs only.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const A=require('./agent-loop.cjs'),Multi=require('./multi-draft.cjs');
// Commands: ChatGPT may run commands in the folder only (workspace-write), Claude may edit files only (no Bash).
const cx=A.command('chatgpt',['/w/.studio-check/shot.png']).args;assert(cx.includes('workspace-write')&&!cx.includes('danger-full-access')&&cx.includes('--image'));
const cl=A.command('claude').args;assert(cl.includes('--restricted'));assert.equal(cl[cl.indexOf('--tools')+1],'Read,Grep,Glob,Edit,Write');assert(!cl.join(' ').includes('Bash'));
assert.match(A.firstPrompt('依頼X','claude'),/コマンドは使えません/);assert.match(A.firstPrompt('依頼X','chatgpt'),/コマンド/);
// Diff of the work folder: edits, new files, files outside the allowed places, deleted files, the check folder ignored.
const w=fs.mkdtempSync(path.join(os.tmpdir(),'agent-w-'));const put=(p,c)=>{fs.mkdirSync(path.dirname(path.join(w,p)),{recursive:true});fs.writeFileSync(path.join(w,p),c)};
put('assets/a.js','var a=1;\n');put('tools/b.html','<p>b</p>');put('docs/c.md','c');
const before=A.snapshot(w);put('assets/a.js','var a=2;\n');put('tools/new.html','<p>new</p>');put('scratch.txt','x');put('notes.md','n');put('.studio-check/result.json','{}');fs.rmSync(path.join(w,'docs/c.md'));
const d=A.collect(w,before,Multi.allowed);assert.deepEqual(d.files.map(f=>f.path).sort(),['assets/a.js','notes.md','tools/new.html']);
assert.deepEqual(d.removed,['docs/c.md']);assert.deepEqual(A.collect(w,before,p=>p!=='notes.md').ignored,['notes.md']);
// The diff goes through the same validation as before; more files are allowed than the old 12.
const j={kind:'multi',status:'running',id:'x'};const read=p=>before.has(p)?before.get(p):null;
const r=Multi.propose(j,{files:d.files},read,{max:40});assert.equal(r.status,'review');assert.equal(r.changes.find(c=>c.path==='assets/a.js').after,'var a=2;\n');
const many=Array.from({length:20},(_,i)=>({path:'tools/n'+i+'.html',create:'<p>'+i+'</p>'}));assert.throws(()=>Multi.propose(j,{files:many},()=>null),/12まで/);assert.equal(Multi.propose(j,{files:many},()=>null,{max:40}).changes.length,20);
// Syntax: broken classic JS and inline script found, modules and JSON handled.
put('assets/bad.js','var = ;');put('tools/s.html','<script>let x = ;</script><script type="module">import x from "./y.js"</script>');put('assets/m.js','export const a=1;');put('assets/j.json','{bad');
const syn=A.syntax(w,['assets/bad.js','tools/s.html','assets/m.js','assets/j.json','assets/a.js']);assert.equal(syn.length,3,syn.join('\n'));
const rep=A.report({syntax:[],screen:{status:'unavailable',reason:'画面の撮影部品（Playwright）がVPSに入っていません'},rounds:2,left:[]});assert.match(rep.join('\n'),/✔ 構文検査[\s\S]*Playwright[\s\S]*2回/);
console.log('PASS: agent commands, folder diff, validation, syntax, report');

// Screen check and the full loop with a fake ChatGPT that first makes a broken page, then fixes it, then confirms the look.
(async()=>{
 let hasPw=true;try{require.resolve('playwright')}catch(_){hasPw=false}
 if(hasPw){put('tools/err.html','<!doctype html><body><p>見本</p><script>missing()</script></body>');const s=await A.screen(w,'tools/err.html','landscape',60000);
  assert.equal(s.status,'ok',JSON.stringify(s));assert.equal(s.mode,'landscape');assert(s.errors.some(e=>/missing/.test(e)),s.errors.join());assert(fs.existsSync(s.shot));
  put('tools/ok.html','<!doctype html><body><p>ok</p></body>');const ok=await A.screen(w,'tools/ok.html','portrait');assert.deepEqual(ok.errors,[]);
  console.log('PASS: screen check in a phone-sized browser with screenshot and errors')}
 else console.log('SKIP: screen check (no Playwright here)');
 const bin=fs.mkdtempSync(path.join(os.tmpdir(),'agent-bin-'));const log=path.join(bin,'log');
 fs.writeFileSync(path.join(bin,'codex'),'#!/bin/sh\nin=$(cat)\necho "$*" >> '+log+'\necho "--" >> '+log+'\ncase "$in" in\n*"読み取り専用の変更案"*) printf \'{"files":[{"path":"tools/backup.js","create":"const backup=1;"}]}\';;\n*"INVALID"*) printf "const = ;" > tools/broken.js; printf "invalid";;\n*"検査で見つかった問題"*) printf \'<!doctype html><body><p>直した</p></body>\' > tools/game.html; printf "直しました";;\n*"見た目の確認"*) printf "確認OK";;\n*"FAILSTART"*) echo "sandbox error" >&2; exit 1;;\n*) printf \'<!doctype html><body><p>x</p><script>boom()</script></body>\' > tools/game.html; printf "画面を作りました";;\nesac\n',{mode:0o755});
 const run=async(text,extra={})=>{const f=fs.mkdtempSync(path.join(os.tmpdir(),'agent-f-'));fs.mkdirSync(path.join(f,'tools'));fs.writeFileSync(path.join(f,'tools/keep.html'),'<p>k</p>');const kids=[];
  const res=await A.loop({folder:f,before:A.snapshot(f),provider:'chatgpt',text,images:[],page:'tools/game.html',mode:'portrait',request:'画面',env:{PATH:bin+':'+process.env.PATH,HOME:bin,PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH||''},allowed:Multi.allowed,deadline:Date.now()+120000,stopped:()=>false,limited:()=>false,label:'ChatGPT',onChild:(p,first)=>kids.push(first),...extra});return {res,kids,f}};
 const {res,kids,f}=await run('作って');
 assert.equal(res.status,'done',JSON.stringify(res));assert.deepEqual(res.files.map(x=>x.path),['tools/game.html']);
 if(hasPw){assert.equal(res.rounds,3);assert.deepEqual(kids,[true,false,false]);assert.match(fs.readFileSync(path.join(f,'tools/game.html'),'utf8'),/直した/);assert.equal(res.summary,'直しました');assert.deepEqual(res.left,[]);
  const calls=fs.readFileSync(log,'utf8');assert(calls.includes('--image'),'screenshot passed to the AI on the fix round');assert(calls.split('--\n').every(x=>!x||x.includes('workspace-write')))}
 const bad=await run('INVALID',{strict:true,page:'',verify:()=>['INVALID']});assert.equal(bad.res.status,'failed');assert.match(bad.res.error,/問題が残りました/);assert.equal(bad.res.rounds,2);
 const safe=await run('FAILSTART',{strict:true,page:''});assert.equal(safe.res.status,'done',JSON.stringify(safe.res));assert.equal(safe.res.files[0].path,'tools/backup.js');
 const fb=await run('FAILSTART');assert.equal(fb.res.status,'fallback');
 const st=await run('作って',{stopped:()=>true});assert.equal(st.res.status,'failed');assert.equal(st.res.error,'停止しました');
 console.log('PASS: make -> check -> fix -> look check loop, fallback when it cannot start, stop');
})().catch(e=>{console.error(e);process.exit(1)});
