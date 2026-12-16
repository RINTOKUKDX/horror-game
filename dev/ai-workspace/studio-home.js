'use strict';
// Home reads the existing registry. No sample projects, conversations or AI calls.
window.StudioHome=(()=>{
 const $=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{
  const n=document.createElement(tag);n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
 };
 const paths={
  video:'M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z M10 9l5 3-5 3Z',
  moon:'M20.7 14.3A9 9 0 0 1 9.7 3.2a9 9 0 1 0 11 11.1ZM17 2.5v6m-3-3h6m1 4v3m-1.5-1.5h3',
  app:'M4 3h5v6H3V4a1 1 0 0 1 1-1Zm11 0h5a1 1 0 0 1 1 1v5h-6Zm0 12h6v5a1 1 0 0 1-1 1h-5Zm-12 0h6v6H4a1 1 0 0 1-1-1Z',
  chevron:'m9 5 7 7-7 7',
  settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'
 };
 function icon(kind){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  p.setAttribute('d',paths[kind]);svg.append(p);return svg;
 }
 const lastKey=id=>'studio-last-tab:'+id;
 let signature='',shown='';
 function initial(registry){
  // Migrate the previous version's single selection before another app replaces it.
  const previous=get('horror-ai-stream');
  const origin=previous&&registry.projects.find(p=>p.tabs.some(t=>!t.archivedAt&&t.id===previous));
  if(origin&&!get(lastKey(origin.id)))put(lastKey(origin.id),previous);
  const query=new URLSearchParams(location.search);
  const recovering=['resume','assets'].includes(query.get('studio'))||query.has('reload')||performance.getEntriesByType('navigation')[0]?.type==='reload';
  return recovering&&get('studio-last-screen')!=='home'&&previous?'overview':'home';
 }
 function remember(p,k){
  const value=p?p.id+'/'+k:'home';
  if(shown===value)return;
  shown=value;
  put('studio-last-screen',p?'app':'home');
  if(p){
   put(lastKey(p.id),k);
   if(get('horror-ai-stream')!==k)put('horror-ai-stream',k);
  }
 }
 function item(project){
  const tabs=project.tabs.filter(t=>!t.archivedAt);
  const previous=get(lastKey(project.id));
  const last=tabs.find(t=>t.id===previous);
  const target=last||tabs.find(t=>t.main)||tabs.find(t=>!t.summary)||tabs[0];
  const groups={error:[],check:[],active:[],waiting:[]};
  for(const t of tabs){
   const [title,to,type]=window.Progress.tabState(t);
   const group=title==='利用枠待ち'?'waiting':type;
   if(Object.hasOwn(groups,group))groups[group].push({id:t.id,to});
  }
  return {id:project.id,name:project.name,groups,last:!!last,key:target?.id,label:target?.name};
 }
 function card(x,actions){
  const article=el('article','home-card'),open=el('button','home-project');
  const kind=x.id==='horror'?'moon':x.id==='bakusoku'?'video':'app';
  open.type='button';open.dataset.project=x.id;
  open.onclick=()=>x.key?actions.navigate(x.key,'overview'):actions.manage(x.id);
  const badge=el('span','home-icon '+kind);badge.append(icon(kind));
  const text=el('span','home-name');
  text.append(el('strong','',x.name),el('small','',x.label?(x.last?'前回 · ':'')+x.label:'タブを管理'));
  open.append(badge,text,icon('chevron'));
  const footer=el('div','home-card-footer'),stats=el('div','home-stats');
  for(const [kind,label] of [['error','要対応'],['check','確認待ち'],['active','作業中'],['waiting','利用枠待ち']]){
   const group=x.groups[kind];if(!group.length)continue;
   const b=el('button','home-stat '+kind,label+' '+group.length+'件');
   b.type='button';b.onclick=()=>actions.navigate(group[0].id,group[0].to);
   stats.append(b);
  }
  if(!stats.childElementCount)stats.append(el('span','home-stat quiet','確認待ちなし'));
  const gear=el('button','home-manage');gear.type='button';gear.setAttribute('aria-label',x.name+' 管理');
  gear.append(icon('settings'),'管理');gear.onclick=()=>actions.manage(x.id);
  footer.append(stats,gear);article.append(open,footer);return article;
 }
 function render(data,actions){
  $('home-add').hidden=!data.workbench;
  const list=$('home-list'),rows=data.registry.projects.map(item);
  const sig=JSON.stringify(rows);
  if(sig===signature)return;
  signature=sig;
  const scroll=$('home-screen').scrollTop;
  list.replaceChildren(...rows.map(x=>card(x,actions)));
  $('home-count').textContent=String(rows.length);
  $('home-screen').scrollTop=scroll;
 }
 return {initial,remember,render};
})();
