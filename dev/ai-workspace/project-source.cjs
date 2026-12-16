'use strict';
const path=require('node:path'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),R=require('./registry.cjs'),L=require('./project-library.cjs');
const App=require('./private-app.cjs');
const projects=Object.freeze({horror:Object.freeze({id:'horror',name:'RINTOKUKDX/horror-game',root:'https://rintokukdx.github.io/horror-game/'}),bakusoku:Object.freeze({id:'bakusoku',name:'RINTOKUKDX/bakusoku',root:'https://rintokukdx.github.io/bakusoku/'})});
function target(s,k){const loc=R.locate(s.registry,k),id=loc?.p.id;
 if(loc?.p.localApp&&!loc.t.summary&&App.validId(id))return {id,name:loc.p.name,localApp:true,digest:loc.p.sourceDigest,root:App.root};
 return Object.hasOwn(projects,id)?projects[id]:null}
function repo(dir,t){if(t?.localApp&&App.validId(t.id))return new App.Source(dir,t);if(!t||projects[t.id]!==t)throw Error('対象外');return path.join(dir,t.id==='horror'?'update-repo.git':'bakusoku-source.git')}
function latest(dir,s,k){const t=target(s,k),folder=repo(dir,t);if(t.localApp)return {revision:folder.revision,project:t.id,localApp:true,docs:[]};
 if(t.id==='horror')return L.context(s,k,()=>L.readLatest(folder));
 const git=(args,cwd=folder)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,env:{PATH:process.env.PATH,HOME:process.env.HOME,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}});
 if(!fs.existsSync(folder)){fs.mkdirSync(folder,{mode:0o700});git(['init','--bare'])}
 if(git(['rev-parse','--is-bare-repository']).trim()!=='true')throw Error('保管領域不正');
 git(['fetch','--no-tags','--no-recurse-submodules','https://github.com/RINTOKUKDX/bakusoku.git','+refs/heads/main:refs/studio/source']);
 const revision=git(['rev-parse','refs/studio/source']).trim();if(!/^[a-f0-9]{40}$/.test(revision))throw Error('基準版不正');
 const tree=git(['ls-tree','-r','-l',revision]);const docs=[];let size=0;
 for(const line of tree.split('\n')){const m=line.match(/^100644 blob [a-f0-9]{40}\s+(\d+)\t(CLAUDE\.md|README\.md|docs\/[a-zA-Z0-9_-]+\.md)$/);if(!m||Number(m[1])>180000||size+Number(m[1])>180000)continue;const text=git(['show',revision+':'+m[2]]);size+=text.length;docs.push({path:m[2],text})}
 return {revision,project:t.id,docs};
}
module.exports={target,repo,latest,projects};
