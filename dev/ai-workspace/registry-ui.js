'use strict';
window.RegistryUI=(()=>{
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n};
 const button=(txt,fn,cls)=>{const b=el('button',txt,cls);b.type='button';b.onclick=()=>{try{Promise.resolve(fn()).catch(()=>{})}catch(_){}};return b};
 let last='',manageId=null,callbacks,model,selected,editing=false,manageSig='',previousActive=null,archiveView=false,settingsId=null,dragging=false;
 function find(id){return model.registry.projects.find(p=>p.id===id)}
 function status(t){const x=model.streams[t.id];const j=model.gameDraft?.jobs?.[t.id];return x?.unread||j?.status==='review'?'attention':x?.turns.some(t=>['running','queued'].includes(t.status))||['running','queued'].includes(j?.status)?'running':''}
 function long(b,fn){let timer=0,x=0,y=0,fired=false;function clear(){clearTimeout(timer);timer=0}
 b.addEventListener('pointerdown',e=>{if(e.button!==0)return;fired=false;x=e.clientX;y=e.clientY;timer=setTimeout(()=>{fired=true;fn()},550)});
 b.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>9)clear()});for(const a of ['pointerup','pointercancel','pointerleave'])b.addEventListener(a,clear);b.addEventListener('contextmenu',e=>e.preventDefault());b.addEventListener('click',e=>{if(fired){e.stopImmediatePropagation();e.preventDefault();fired=false}},true)}
 function edges(){const n=document.getElementById('streams'),l=document.getElementById('left-tab'),r=document.getElementById('right-tab'),a=n.getBoundingClientRect();let left=0,right=0;
 for(const b of n.querySelectorAll('.attention')){const q=b.getBoundingClientRect();if(q.left<a.left-2)left++;else if(q.right>a.right+2)right++}
 l.textContent=left?'‹ '+left:'‹';r.textContent=right?right+' ›':'›';l.classList.toggle('attention',!!left);r.classList.toggle('attention',!!right);
 l.disabled=n.scrollLeft<2;r.disabled=n.scrollLeft+n.clientWidth>=n.scrollWidth-2;
 }
 function render(data,active,cb){model=data;selected=active;callbacks=cb;const n=document.getElementById('streams');const changedActive=previousActive!==active;previousActive=active;
 const sig=JSON.stringify([data.registry,active,data.registry.projects.flatMap(p=>p.tabs.map(t=>[t.id,status(t)]))]);if(sig!==last){last=sig;const old=n.scrollLeft;n.replaceChildren();
 for(const p of data.registry.projects){const g=el('div','','tab-group');g.setAttribute('aria-label',p.name);const row=el('div','','tab-row');g.append(row);
 const hidden=0;
 const m=button('⚙'+(hidden?' '+hidden:''),()=>cb.manage(p.id),'group-manage'+(hidden?' attention':''));m.setAttribute('aria-label',p.name+' 管理');if(!p.tabs.some(t=>t.main&&!t.archivedAt))row.append(m);
 for(const t of p.tabs.filter(t=>!t.archivedAt)){const b=button(t.name,()=>cb.select(t.id),[active===t.id?'active':'',status(t)].join(' '));if(t.main){long(b,()=>cb.manage(p.id));b.title='長押しで管理'}b.setAttribute('aria-label',t.name+(status(t)==='attention'?' 要確認':status(t)==='running'?' 処理中':''));b.dataset.tabId=t.id;row.append(b)}if(p.tabs.some(t=>t.main&&!t.archivedAt))row.append(m);n.append(g)}
 n.scrollLeft=old;requestAnimationFrame(()=>{if(changedActive){const b=[...n.querySelectorAll('[data-tab-id]')].find(b=>b.dataset.tabId===active);if(b){const a=n.getBoundingClientRect(),q=b.getBoundingClientRect();if(q.left<a.left||q.right>a.right)n.scrollLeft+=q.left-a.left}}edges()})}
 if(manageId!==null&&!editing&&!dragging){const ms=JSON.stringify([manageId,data.registry,data.registry.projects.flatMap(p=>p.tabs.map(t=>[t.id,status(t)]))]);if(ms!==manageSig){manageSig=ms;drawManagement()}}
 }
 function doubleTap(b,fn){let at=0;b.style.touchAction='manipulation';b.onclick=()=>{const now=Date.now();if(at&&now-at<450){at=0;fn()}else at=now}}
 function drawManagement(){const box=document.getElementById('management'),y=box.scrollTop;box.replaceChildren();const p=find(manageId);const heading=el('div','','management-heading');heading.append(el('h2',p?p.name+' 管理':'プロジェクト管理'),button('×',()=>callbacks.closeManage(),'management-close'));box.append(heading);
 const form=(title,submit,initial='')=>{const f=el('form','','manage-form'),label=el('label',title),i=el('input');i.value=initial;i.maxLength=40;i.required=true;label.append(i);f.append(label);const b=el('button','保存');b.type='submit';f.append(b,button('取消',()=>{editing=false;drawManagement()}));f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{if(await submit(i.value)){editing=false;drawManagement()}}finally{b.disabled=false}};return f};
 function rename(node,initial,fn){if(editing)return;editing=true;const f=form('名前',fn,initial);node.after(f);f.querySelector('input').focus()}
 if(!p){for(const project of model.registry.projects)box.append(button(project.name,()=>open(project.id)));box.append(button('＋新規プロジェクト',()=>rename(box.lastChild,'',name=>callbacks.change({op:'project-add',name}))));return}
 box.append(button(archiveView?'‹ 管理に戻る':'全プロジェクト',()=>{if(archiveView){archiveView=false;drawManagement()}else open('all')}));
 if(archiveView){box.append(el('h3','アーカイブ'));for(const t of p.tabs.filter(t=>t.archivedAt)){const row=el('div','','compact-tab'),n=el('div','','compact-name');n.append(el('strong',t.name),el('small',Math.max(0,Math.floor((Date.now()-Date.parse(t.archivedAt))/86400000))+'日前'));row.append(n,button('戻す',()=>callbacks.change({op:'restore',project:p.id,tab:t.id})));box.append(row)}if(!p.tabs.some(t=>t.archivedAt))box.append(el('p','アーカイブはありません','muted'));return}
 const title=box.querySelector('h2');doubleTap(title,()=>rename(title,p.name,name=>callbacks.change({op:'project-rename',project:p.id,name})));
 const list=el('div','','compact-list');box.append(list);
 for(const t of p.tabs.filter(t=>!t.archivedAt)){const row=el('div','','compact-tab');row.dataset.manageTab=t.id;const grip=button('☰',()=>{},'compact-grip');grip.setAttribute('aria-label',t.name+' 並べ替え');grip.disabled=t.main;let target=null,originY=0,originX=0,held=false,timer=0;
 grip.onpointerdown=e=>{if(t.main||editing||e.button!==0)return;originY=e.clientY;originX=e.clientX;held=false;target=null;dragging=true;grip.setPointerCapture(e.pointerId);timer=setTimeout(()=>{held=true;dragging=true;row.classList.add('dragging')},300)};
 grip.onpointermove=e=>{if(!held){if(Math.hypot(e.clientX-originX,e.clientY-originY)>12)clearTimeout(timer);return}const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-manage-tab]');list.querySelectorAll('.drop-target').forEach(x=>x.classList.remove('drop-target'));target=hit&&hit!==row&&!p.tabs.find(x=>x.id===hit.dataset.manageTab)?.main?hit:null;target?.classList.add('drop-target')};
 const end=async e=>{clearTimeout(timer);if(!held){dragging=false;return}held=false;row.classList.remove('dragging');target?.classList.remove('drop-target');try{if(e.type==='pointerup'&&target)await callbacks.change({op:'reorder',project:p.id,tab:t.id,target:target.dataset.manageTab})}finally{dragging=false;drawManagement()}};grip.onpointerup=end;grip.onpointercancel=end;grip.onlostpointercapture=end;grip.oncontextmenu=e=>e.preventDefault();
 const label=button(t.name,()=>{},'compact-name '+status(t));if(t.summary){row.append(grip,label);list.append(row);continue}label.setAttribute('aria-label',t.name+' ダブルタップで名前変更');doubleTap(label,()=>rename(row,t.name,name=>callbacks.change({op:'tab-rename',project:p.id,tab:t.id,name})));
 const gear=button('⚙',()=>{settingsId=settingsId===t.id?null:t.id;drawManagement()},'compact-gear');gear.setAttribute('aria-label',t.name+' 設定');row.append(grip,label,gear);list.append(row);
 if(settingsId===t.id){const panel=el('div','','compact-settings');const v=t.preview??({"horror-main":{mode:"landscape",path:"index.html"},"battle":{mode:"landscape",path:"tools/battle3d-sample.html"},"dice":{mode:"landscape",path:"tools/dice-sample.html"},"evidence":{mode:"landscape",path:"tools/evidence-board-lab.html"},"baku-main":{mode:"portrait",path:"index.html"}}[t.id]||{mode:'none',path:''});
 panel.append(el('small','試遊画面'));const modes=el('div','','compact-modes');for(const [value,caption] of [['portrait','縦'],['landscape','横'],['both','縦横'],['none','なし']]){const b=button(caption,()=>callbacks.change({op:'orientation',project:p.id,tab:t.id,mode:value}),(t.preferredOrientation??v.mode)===value?'active':'');modes.append(b)}panel.append(modes,button('アーカイブする',async()=>{if(await callbacks.change({op:'archive',project:p.id,tab:t.id})){settingsId=null;drawManagement()}}));list.append(panel)}}
 box.append(button('＋新規タブ作成',()=>{const anchor=box.querySelector('.new-tab');rename(anchor,'',name=>callbacks.change({op:'tab-add',project:p.id,name,main:false}))},'new-tab'),button('アーカイブ',()=>{archiveView=true;settingsId=null;drawManagement()},'archive-list-button'));box.scrollTop=y;
 }
 function open(id){manageId=id||'all';archiveView=false;settingsId=null;editing=false;manageSig='';drawManagement()}
 function close(){manageId=null;editing=false;dragging=false;manageSig=''}
 const n=document.getElementById('streams');n.addEventListener('scroll',edges,{passive:true});window.addEventListener('resize',edges);
 document.getElementById('left-tab').onclick=()=>n.scrollBy({left:-n.clientWidth*.8,behavior:'smooth'});document.getElementById('right-tab').onclick=()=>n.scrollBy({left:n.clientWidth*.8,behavior:'smooth'});
 return {render,open,close};
})();