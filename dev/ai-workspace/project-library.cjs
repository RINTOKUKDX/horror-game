'use strict';
// Public, fixed-source read-only project library. No user-supplied URL or path.
const {execFileSync}=require('node:child_process');
const URL='https://github.com/RINTOKUKDX/horror-game.git';
const PATHS=Object.freeze(['CLAUDE.md','docs/game-spec.md','docs/ai-handover.md','docs/decision-log.md','docs/pending-tasks.md','docs/dev-ai-studio-spec.md']);
const R=require('./registry.cjs');
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
function applies(s,k){return R.locate(s.registry,k)?.p.id==='horror'}
function context(s,k,read){
 if(!applies(s,k))return null;
 const result=read();
 if(!sha(result?.revision)||!Array.isArray(result.docs)||result.docs.length!==PATHS.length)throw Error('Invalid source bundle');
 let size=0;
 for(const [i,d] of result.docs.entries()){
  if(d.path!==PATHS[i]||typeof d.text!=='string'||!d.text.trim())throw Error('Missing source');
  size+=d.text.length;
 }
 if(size>180000)throw Error('Source bundle exceeds limit');
 return result;
}
function readLatest(repo){
 // Dedicated update repository, already configured on the private VPS.
 const git=(args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',timeout:18000,maxBuffer:1024*1024,env:{PATH:process.env.PATH,HOME:process.env.HOME,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}}).trim();
 git(['fetch','--no-tags','--no-recurse-submodules',URL,'+refs/heads/main:refs/horror-ai/project-source']);
 const revision=git(['rev-parse','refs/horror-ai/project-source']);
 if(!sha(revision))throw Error('Invalid revision');
 return {revision,docs:PATHS.map(path=>({path,text:git(['show',revision+':'+path])}))};
}
module.exports={PATHS,applies,context,readLatest};
