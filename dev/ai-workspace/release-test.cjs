'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),R=require('./multi-release.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const base='a'.repeat(40),tree='b'.repeat(40),nextTree='c'.repeat(40),next='d'.repeat(40),other='e'.repeat(40);
const path='assets/test.js',before='let n=1;',after='let n=2;';
const plan=()=>R.prepare('evidence',base,[{path,before,after,baseHash:hash(before),resultHash:hash(after)}]);
function fixture({lost=false,conflict=false,wrong=false}={}){
 let head=conflict?other:base,files={[path]:wrong?'changed':before},pending=null,writes=0,patches=0;
 async function api(method,url,body){
  if(method==='GET'&&url==='/git/ref/heads/main')return {object:{sha:head}};
  if(method==='GET'&&url.startsWith('/contents/')){const p=url.slice(10).split('?')[0];return files[p]===undefined?null:{type:'file',encoding:'base64',content:Buffer.from(files[p]).toString('base64')}}
  if(method==='GET'&&url.startsWith('/git/commits/'))return {tree:{sha:tree}};
  if(method==='POST'&&url==='/git/trees'){writes++;assert.equal(body.base_tree,tree);pending=body.tree;return {sha:nextTree}}
  if(method==='POST'&&url==='/git/commits'){writes++;assert.deepEqual(body.parents,[base]);return {sha:next}}
  if(method==='PATCH'&&url==='/git/refs/heads/main'){patches++;assert.equal(body.force,false);assert.equal(body.sha,next);head=next;for(const x of pending)files[x.path]=x.content;if(lost)throw Error('simulated lost response');return {}}
  if(method==='GET'&&url==='/pages/builds/latest')return {commit:head,status:'built'};
  throw Error('unexpected mock request '+method+' '+url);
 }
 return {api,stats:()=>({head,files,writes,patches})};
}
(async()=>{
 const a=fixture(),records=[];const registered=await R.publish(plan(),a.api,x=>records.push(x));assert.equal(registered.status,'registered');assert.equal(a.stats().files[path],after);assert.equal(a.stats().patches,1);assert.equal(records[0].status,'uncertain');assert.equal((await R.pages(registered,a.api)).status,'published');
 const restore=R.recovery(registered,next,p=>a.stats().files[p]);assert.equal(restore.changes[0].after,before);assert.equal(restore.changes[0].before,after);assert.throws(()=>R.recovery(registered,next,()=> 'subsequent edit'));
 const l=fixture({lost:true});const uncertain=await R.publish(plan(),l.api,()=>{});assert.equal(uncertain.status,'uncertain');const retry=await R.publish(uncertain,l.api,()=>{});assert.equal(retry.status,'registered');assert.equal(l.stats().patches,1);
 for(const options of [{conflict:true},{wrong:true}]){const x=fixture(options);const result=await R.publish(plan(),x.api,()=>{});assert.equal(result.status,'prepared');assert.equal(x.stats().writes,0);assert.equal(x.stats().patches,0)}
 const p=plan();await assert.rejects(R.publish({...p,digest:'invalid'},a.api,()=>{}));assert.throws(()=>R.recovery(p,base,()=>before));
 assert.equal((await R.pages(registered,async()=>({commit:other,status:'built'}))).status,'unconfirmed');
 console.log('PASS: mock release, uncertain retry, conflict, restore preparation and Pages verification');
})().catch(e=>{console.error(e);process.exitCode=1});
