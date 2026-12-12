'use strict';
// Chat format (v0.5.1): turns an AI reply's light Markdown into readable blocks, like the official apps.
// Builds DOM nodes with textContent only (no innerHTML), so reply text can never inject markup.
// Supports: # headings, 【見出し】 lines, **bold**, `code`, ``` code blocks, - * ・ bullets, 1. numbered lists, paragraphs.
(()=>{
 function inline(parent,text){
  // **bold** and `code`; everything else stays plain text.
  const re=/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;let last=0,m;
  while((m=re.exec(text))){if(m.index>last)parent.append(text.slice(last,m.index));const tok=m[0];const el=document.createElement(tok.startsWith('**')?'strong':'code');el.textContent=tok.startsWith('**')?tok.slice(2,-2):tok.slice(1,-1);parent.append(el);last=m.index+tok.length}
  if(last<text.length)parent.append(text.slice(last));
 }
 function fill(target,text){
  const root=document.createElement('div');root.className='md';
  const lines=String(text||'').replace(/\r\n?/g,'\n').split('\n');let list=null,para=null,code=null;
  const close=()=>{list=null;para=null};
  for(const raw of lines){
   if(code){if(/^\s*```/.test(raw)){code=null;continue}code.textContent+=(code.textContent?'\n':'')+raw;continue}
   if(/^\s*```/.test(raw)){close();const pre=document.createElement('pre');code=document.createElement('code');pre.append(code);root.append(pre);continue}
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
 window.ChatFormat={fill};
})();
