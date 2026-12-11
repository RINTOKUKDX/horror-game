'use strict';
window.RegistryUI=(()=>{
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n};
 const button=(txt,fn,cls)=>{const b=el('button',txt,cls);b.type='button';b.onclick=()=>{try{Promise.resolve(fn()).catch(()=>{})}catch(_){}};return b};
 let last='',manageId=null,callbacks,model,selected,editing=false,manageSig='',previousActive=null;
 function find(id){return model.registry.projects.find(p=>p.id===id)}
 function status(t){const x=model.streams[t.id];return x?.unread?'attention':x?.turns.some(t=>t.status==='running')?'running':''}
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
 for(const p of data.registry.projects){const g=el('div','','tab-group');g.append(el('small',p.name));const row=el('div','','tab-row');g.append(row);
 const hidden=p.tabs.filter(t=>!t.pinned&&status(t)==='attention').length;
 const m=button('⚙'+(hidden?' '+hidden:''),()=>cb.manage(p.id),'group-manage'+(hidden?' attention':''));m.setAttribute('aria-label',p.name+' 管理');if(!p.tabs.some(t=>t.main))row.append(m);
 for(const t of p.tabs.filter(t=>t.pinned)){const b=button(t.name+(status(t)==='attention'?' · 要確認':status(t)==='running'?' · 処理中':''),()=>cb.select(t.id),[active===t.id?'active':'',status(t)].join(' '));if(t.main){long(b,()=>cb.manage(p.id));b.title='長押しで管理'}b.dataset.tabId=t.id;row.append(b)}if(p.tabs.some(t=>t.main))row.append(m);n.append(g)}
 n.scrollLeft=old;requestAnimationFrame(()=>{if(changedActive){const b=[...n.querySelectorAll('[data-tab-id]')].find(b=>b.dataset.tabId===active);if(b){const a=n.getBoundingClientRect(),q=b.getBoundingClientRect();if(q.left<a.left||q.right>a.right)n.scrollLeft+=q.left-a.left}}edges()})}
 if(manageId!==null&&!editing){const ms=JSON.stringify([manageId,data.registry,data.registry.projects.flatMap(p=>p.tabs.map(t=>[t.id,status(t)]))]);if(ms!==manageSig){manageSig=ms;drawManagement()}}
 }
 function drawManagement(){const box=document.getElementById('management');box.replaceChildren();const p=find(manageId);const y=box.scrollTop;box.append(el('h2',p?p.name+' 管理':'プロジェクト管理'));box.append(button('閉じる ×',()=>callbacks.closeManage()));
 const form=(title,submit,initial='',mainOption=false)=>{const f=el('form','','manage-form'),label=el('label',title),i=el('input');i.value=initial;i.maxLength=40;i.required=true;label.append(i);f.append(label);let check;if(mainOption){const lbl=el('label','本体として登録 ');check=el('input');check.type='checkbox';lbl.append(check);f.append(lbl)}const b=el('button','保存');b.type='submit';f.append(b);f.onfocusin=()=>editing=true;f.onfocusout=()=>{setTimeout(()=>{if(!f.contains(document.activeElement))editing=false},0)};f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{if(await submit(i.value,!!check?.checked)){editing=false;drawManagement()}}catch(_){}finally{b.disabled=false}};return f};
 if(!p){for(const project of model.registry.projects)box.append(button(project.name,()=>open(project.id)));box.append(form('新しいアプリ名',(name)=>callbacks.change({op:'project-add',name})));box.scrollTop=y;return}
 box.append(button('全プロジェクト',()=>open('all')));box.append(form('プロジェクト名',name=>callbacks.change({op:'project-rename',project:p.id,name}),p.name));
 for(const t of p.tabs){const card=el('div','','manage-card'),b=button(t.name+(t.pinned?' · 常設':' · 非表示')+(status(t)==='attention'?' · 要確認':''),()=>callbacks.select(t.id),status(t));if(!t.main)long(b,()=>{if(!t.pinned)callbacks.change({op:'pin',project:p.id,tab:t.id,pinned:true})});card.append(b);
 const actions=el('div','','manage-actions');if(!t.main){actions.append(button(t.pinned?'常設解除':'常設追加',()=>callbacks.change({op:'pin',project:p.id,tab:t.id,pinned:!t.pinned})));actions.append(button('↑',()=>callbacks.change({op:'move',project:p.id,tab:t.id,direction:-1})),button('↓',()=>callbacks.change({op:'move',project:p.id,tab:t.id,direction:1})))}
 actions.append(button('名前変更',()=>{editing=true;card.querySelector('form')?.remove();card.append(form('新しい名前',name=>callbacks.change({op:'tab-rename',project:p.id,tab:t.id,name}),t.name));card.querySelector('input').focus()}));card.append(actions);if(['horror','bakusoku'].includes(p.id)){const v=t.preview??({"horror-main":{"mode":"landscape","path":"index.html"},"battle":{"mode":"landscape","path":"tools/battle3d-sample.html"},"dice":{"mode":"landscape","path":"tools/dice-sample.html"},"evidence":{"mode":"landscape","path":"tools/evidence-board-lab.html"},"baku-main":{"mode":"portrait","path":"index.html"}}[t.id]||{mode:'none',path:''});const pf=el('form','','manage-form'),label=el('label','試遊画面'),sel=el('select'),path=el('input');for(const [value,caption] of [['none','なし'],['portrait','縦'],['landscape','横'],['both','縦横']]){const o=el('option',caption);o.value=value;sel.append(o)}sel.value=v.mode;path.value=v.path;path.placeholder='公開ページの相対パス';path.maxLength=200;path.hidden=sel.value==='none';sel.onchange=()=>path.hidden=sel.value==='none';label.append(sel,path);pf.append(label);const sb=el('button','保存');sb.type='submit';pf.append(sb);pf.onfocusin=()=>editing=true;pf.onfocusout=()=>setTimeout(()=>{if(!pf.contains(document.activeElement))editing=false},0);pf.onsubmit=async e=>{e.preventDefault();sb.disabled=true;try{if(await callbacks.change({op:'preview',project:p.id,tab:t.id,mode:sel.value,path:path.value.trim()})){editing=false;drawManagement()}}finally{sb.disabled=false}};card.append(pf)}box.append(card)}
 box.append(form('新しい制作名',(name,main)=>callbacks.change({op:'tab-add',project:p.id,name,main}),'',!p.tabs.some(t=>t.main)));box.append(el('p','仕様書・情報源・素材・部品構成・管理AI・完全削除は未実装。','muted'));box.scrollTop=y;
 }
 function open(id){manageId=id||'all';editing=false;manageSig='';drawManagement()}
 function close(){manageId=null;editing=false;manageSig=''}
 const n=document.getElementById('streams');n.addEventListener('scroll',edges,{passive:true});window.addEventListener('resize',edges);
 document.getElementById('left-tab').onclick=()=>n.scrollBy({left:-n.clientWidth*.8,behavior:'smooth'});document.getElementById('right-tab').onclick=()=>n.scrollBy({left:n.clientWidth*.8,behavior:'smooth'});
 return {render,open,close};
})();