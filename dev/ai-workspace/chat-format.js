'use strict';
// Chat format (v0.5.1): turns an AI reply's light Markdown into readable blocks, like the official apps.
// Builds DOM nodes with textContent only (no innerHTML), so reply text can never inject markup.
// Supports: # headings, 【見出し】 lines, **bold**, `code`, ``` code blocks, - * ・ bullets, 1. numbered lists, paragraphs.
(()=>{
 // One-tap copy (v0.5.2). Falls back to selecting the text when the clipboard is unavailable.
 async function copy(text,btn){try{await navigator.clipboard.writeText(text);btn.textContent='コピーしました'}catch(_){const r=document.createRange();r.selectNodeContents(btn.previousSibling||btn.parentNode);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);btn.textContent='選択しました'}setTimeout(()=>{btn.textContent='コピー'},1500)}
 function copyButton(get){const b=document.createElement('button');b.type='button';b.className='md-copy';b.textContent='コピー';b.onclick=e=>{e.stopPropagation();copy(get(),b)};return b}
 // v0.6.2: [名前](https://…) and bare https:// URLs become tappable links (http/https only, opened in a new tab).
 function link(parent,text){
  const re=/\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>「」（）()、。]+)/g;let last=0,m;
  while((m=re.exec(text))){if(m.index>last)parent.append(text.slice(last,m.index));const href=m[2]||m[3];let ok=false;try{ok=['http:','https:'].includes(new URL(href).protocol)}catch(_){}if(ok){const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=m[1]||href;parent.append(a)}else parent.append(m[0]);last=m.index+m[0].length}
  if(last<text.length)parent.append(text.slice(last));
 }
 function inline(parent,text){
  // **bold** and `code`; everything else stays plain text (links inside plain text and bold).
  const re=/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;let last=0,m;
  while((m=re.exec(text))){if(m.index>last)link(parent,text.slice(last,m.index));const tok=m[0];const el=document.createElement(tok.startsWith('**')?'strong':'code');if(tok.startsWith('**'))link(el,tok.slice(2,-2));else el.textContent=tok.slice(1,-1);parent.append(el);last=m.index+tok.length}
  if(last<text.length)link(parent,text.slice(last));
 }
 function fill(target,text){
  const root=document.createElement('div');root.className='md';
  const lines=String(text||'').replace(/\r\n?/g,'\n').split('\n');let list=null,para=null,code=null;
  const close=()=>{list=null;para=null};
  for(const raw of lines){
   if(code){if(/^\s*```/.test(raw)){code=null;continue}code.textContent+=(code.textContent?'\n':'')+raw;continue}
   if(/^\s*```/.test(raw)){close();const box=document.createElement('div');box.className='md-code';const pre=document.createElement('pre');code=document.createElement('code');pre.append(code);const c=code;box.append(pre,copyButton(()=>c.textContent));root.append(box);continue}
   const line=raw.replace(/\s+$/,'');
   if(!line.trim()){close();continue}
   let m;
   if((m=line.match(/^\s*#{1,6}\s+(.*)$/))||(m=line.match(/^\s*(【[^】]{1,40}】)\s*$/))){close();const h=document.createElement('div');h.className='md-h';inline(h,m[1].replace(/\*\*/g,''));root.append(h);continue}
   if((m=line.match(/^\s*(【[^】]{1,40}】)\s*(.+)$/))){close();const h=document.createElement('div');h.className='md-h';h.textContent=m[1];root.append(h);const p=document.createElement('p');inline(p,m[2]);root.append(p);continue}
   const bullet=line.match(/^(\s*)(?:[-*・•]|\d{1,2}[.)．])\s+(.*)$/);
   if(bullet){const ordered=/^\s*\d/.test(line);if(!list||list.tagName!==(ordered?'OL':'UL')){para=null;list=document.createElement(ordered?'ol':'ul');root.append(list)}const li=document.createElement('li');if(bullet[1].length>=2)li.className='md-sub';inline(li,bullet[2]);list.append(li);continue}
   if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){close();root.append(document.createElement('hr'));continue}
   list=null;if(!para){para=document.createElement('p');root.append(para)}else para.append(document.createElement('br'));inline(para,line.trim());
  }
  target.classList.add('formatted');target.append(root);
 }
 window.ChatFormat={fill,copyButton};
})();
