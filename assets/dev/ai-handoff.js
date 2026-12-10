(function(g){
'use strict';
// Development-only navigation helper. No AI API, credentials, or automated submission.
const providers={chatgpt:{label:'ChatGPT',host:'chatgpt.com',home:'https://chatgpt.com/',route:/^\/(?:g\/[A-Za-z0-9_-]+\/)?c\/[A-Za-z0-9_-]+\/?$/},claude:{label:'Claude',host:'claude.ai',home:'https://claude.ai/',route:/^\/(?:chat|code)\/[A-Za-z0-9_-]+\/?$/}};
function normalize(provider,value){
 const p=providers[provider];if(!p)throw Error('未対応のAIです');
 const raw=String(value||'').trim();if(!raw)return '';
 const m=/^https:\/\/([^/?#]+)(\/[^?#\r\n]*)(?:[?#][^\r\n]*)?$/.exec(raw);
 if(!m||m[1]!==p.host||!p.route.test(m[2]))throw Error('公式サイトの既存会話URLを登録してください。共有リンクは使いません。');
 return 'https://'+p.host+m[2].replace(/\/$/,'');
}
function create(o){
 const p=providers[o.provider];if(!p)throw Error('未対応のAIです');
 const key='horror-dev-ai-link-v1:'+o.pageId+':'+o.provider;let url='';
 try{url=normalize(o.provider,g.localStorage.getItem(key))}catch(_){}
 function store(value){const next=normalize(o.provider,value);try{if(next)g.localStorage.setItem(key,next);else g.localStorage.removeItem(key)}catch(_){throw Error('端末に会話URLを保存できませんでした')}url=next;return url}
 function open(){
  if(!url)return false; // Never send an existing conversation user back to the provider home.
  if(o.beforeOpen&&o.beforeOpen()===false)return false;
  const a=g.document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.style.display='none';g.document.body.append(a);try{a.click()}finally{a.remove()}return true;
 }
 function message(text){const snapshot=o.snapshot?.();return [o.context||'修正依頼',String(text||'').trim()||'現在の試遊状態を確認してください。',snapshot?'## 試遊状態（参考）\n'+String.fromCharCode(96,96,96)+'json\n'+JSON.stringify(snapshot,null,2)+'\n'+String.fromCharCode(96,96,96):''].filter(Boolean).join('\n\n')}
 async function copy(text){const msg=message(text);try{await g.navigator.clipboard.writeText(msg);return {ok:true,text:msg}}catch(_){return {ok:false,text:msg}}}
 return {provider:o.provider,label:p.label,getLink:()=>url,setLink:store,open,message,copy};
}
g.DevAIHandoff={VERSION:'0.2.0',normalize,create};
})(window);