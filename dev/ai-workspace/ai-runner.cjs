'use strict';
// AI runner (v0.5.0): builds the read-only command for one AI and judges sign-in / usage-limit output.
// ChatGPT = Codex CLI (existing ChatGPT plan sign-in). Claude = Claude Code CLI (Claude plan sign-in only).
// API keys are never used: the caller passes a whitelisted environment without ANTHROPIC_* / OPENAI_*,
// Claude runs with --restricted (ignores user/project settings such as apiKeyHelper) and the sign-in
// method must be a plan login, not an API key. When a plan limit is reached the request stops; nothing
// switches to paid usage.
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const PROVIDERS=['chatgpt','claude'];
const LABEL={chatgpt:'ChatGPT',claude:'Claude'};
const CODEX_PREFIX=['-c','forced_login_method="chatgpt"','-c','approval_policy="never"'];
const BLOCKED_ENV=/^(ANTHROPIC_|CLAUDE_CODE_USE_|OPENAI_API|AWS_|GOOGLE_|VERTEX|BEDROCK)/i;

function cleanEnv(env){
 const out={};for(const [k,v] of Object.entries(env||{}))if(!BLOCKED_ENV.test(k)&&v!==undefined)out[k]=String(v);
 return out;
}
// Returns {cmd,args,stdinSuffix}. images: absolute paths inside the request folder.
// opt.read (v0.6.8, implementation only): Claude may Read/Grep/Glob inside the request folder (cwd), still no commands, edits, web or MCP.
function command(provider,images=[],opt={}){
 if(provider==='chatgpt')return {cmd:'codex',args:[...CODEX_PREFIX,...(opt.read?[]:['--disable','shell_tool','-c','web_search="disabled"']),'exec','--sandbox','read-only','--skip-git-repo-check','--ephemeral',...images.flatMap(p=>['--image',p]),'-'],stdinSuffix:'',env:{}};
 if(provider==='claude'){
  // Chat images are inline. Only the implementation fallback needs file tools.
  const tools=opt.read?'Read,Grep,Glob':'';
  const inline=!opt.read&&images.length>0;
  const note=opt.read?'\nこのフォルダ（作業ディレクトリ）のファイルはRead・Grep・Globで読んでよい。フォルダの外は読まない。'+(images.length?'\n添付画像（このフォルダ内。Readで確認してよい。他のファイルは読まない）：'+JSON.stringify(images.map(p=>path.basename(p))):''):'';
  return {cmd:'claude',args:['-p',...(inline?['--input-format','stream-json','--verbose']:[]),'--output-format',inline?'stream-json':'text','--restricted','--strict-mcp-config','--no-session-persistence','--tools',tools,'--permission-mode','default'],stdinSuffix:note,env:{DISABLE_AUTOUPDATER:'1'}};
 }
 throw Error('AIの種類が不明です');
}
// Plan sign-in only. Claude: `claude auth status --json` must say loggedIn with a non-API-key method.
function planLogin(provider,status){
 if(provider==='chatgpt')return status.code===0&&/logged in using ChatGPT/i.test(status.text);
 if(provider==='claude'){
  if(status.code!==0)return false;let j;try{j=JSON.parse(status.text)}catch(_){return false}
  const m=String(j.authMethod||'');
  return j.loggedIn===true&&!!m&&m!=='none'&&!/api.?key|console|bedrock|vertex|foundry/i.test(m)&&(!j.apiProvider||j.apiProvider==='firstParty');
 }
 return false;
}
function statusArgs(provider){return provider==='chatgpt'?{cmd:'codex',args:[...CODEX_PREFIX,'login','status']}:{cmd:'claude',args:['auth','status','--json']}}
function checkLogin(provider,env,cwd,run=spawnSync){
 const a=statusArgs(provider);const r=run(a.cmd,a.args,{env:cleanEnv(env),cwd,encoding:'utf8',timeout:10000,maxBuffer:65536});
 if(r.error)return {ok:false,installed:r.error.code!=='ENOENT',method:null};
 const text=provider==='claude'?(r.stdout||''):(r.stdout||'')+'\n'+(r.stderr||'');
 let method=null;if(provider==='claude')try{method=JSON.parse(text).authMethod??null}catch(_){}
 return {ok:planLogin(provider,{code:r.status,text}),installed:true,method};
}
// Plan usage limit / rate limit wording from either CLI. Matched on the tail of stdout+stderr.
function authExpired(text){
 return /failed to refresh token|refresh_token_(?:expired|reused|revoked)|\b401\s+unauthorized|please (?:log|sign) in again/i.test(String(text||'').slice(-4000));
}
function limited(text){
 const tail=String(text||'').slice(-4000);
 return !authExpired(tail)&&/usage limit|rate.?limit|limit (?:reached|exceeded)|hit your limit|quota|too many requests|(?:http(?:\/[\d.]+)?|status(?: code)?|error)[\s=:]+429\b|^429$|上限/im.test(tail);
}
function failureMessage(provider,text,timedOut){
 if(timedOut)return LABEL[provider]+'の応答が時間内に終わりませんでした。自動再送はしません。';
 if(provider==='chatgpt'&&authExpired(text))return 'Codexの認証を更新できませんでした。「Codexに再ログイン」から本人確認してください。自動再送はしません。';
 if(provider==='chatgpt'&&String(text).includes('通常枠待機：'))return 'ChatGPTの通常枠が上限です。その他で回復予定を確認し、回復後に再送するか、Claudeを選んでください。';
 if(provider==='chatgpt'&&String(text).includes('契約確認で停止：'))return 'ChatGPTへの送信を停止しました。'+detail(text);
 if(limited(text))return LABEL[provider]+'の利用上限に達したため停止しました。追加課金には切り替えていません。';
 const why=detail(text);
 return LABEL[provider]+'の応答を確認できませんでした。自動再送はしません。'+(why?'\n詳しい理由：'+why:'');
}
// v0.9.0: the last meaningful line the AI program printed, with folders and long secret-like strings hidden.
function detail(text){
 const lines=String(text||'').split('\n').map(x=>x.trim()).filter(x=>x&&!/^[-=─━*#>`]+$/.test(x));
 const last=lines.slice(-3).find(x=>/error|fail|denied|not found|invalid|refused|unable|cannot|timeout|sandbox|エラー|失敗|できません/i.test(x))||lines.at(-1)||'';
 return last.replace(/(?:\/[\w.@-]+){2,}\/?/g,'…').replace(/\b[A-Za-z0-9_\-]{32,}\b/g,'***').replace(/(token|key|secret|password)\s*[=:]\s*\S+/gi,'$1=***').slice(0,200);
}
function payload(provider,text,images){
 if(provider!=='claude'||!images.length)return text;
 const content=images.map(file=>({type:'image',source:{type:'base64',media_type:file.endsWith('.png')?'image/png':'image/jpeg',data:require('node:fs').readFileSync(file).toString('base64')}}));
 content.push({type:'text',text});
 return JSON.stringify({type:'user',message:{role:'user',content}})+'\n';
}
module.exports={payload,PROVIDERS,LABEL,cleanEnv,command,planLogin,checkLogin,limited,failureMessage,detail};
