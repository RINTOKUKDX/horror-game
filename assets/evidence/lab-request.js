(function(){
'use strict';
const $=id=>document.getElementById(id),panel=$('panel'),tools=$('playTools'),box=$('requestBox'),input=$('requestText'),mq=matchMedia('(orientation: landscape)'),KEY='evidence-lab-claude-draft-v1';
let transition=0,mode='edit';
try{input.value=localStorage.getItem(KEY)||''}catch(_){}
input.addEventListener('input',()=>{try{localStorage.setItem(KEY,input.value)}catch(_){}});
function status(t){$('requestStatus').textContent=t}
function showPanel(request=false){clearTimeout(transition);mode=request?'request':'edit';document.body.classList.remove('play-mode');panel.hidden=false;panel.classList.remove('panel-leaving','panel-entering');void panel.offsetWidth;panel.classList.add('panel-entering');panel.classList.toggle('request-mode',request);box.hidden=!request;tools.hidden=true;$('show').hidden=true}
function play(){clearTimeout(transition);mode='play';if(document.activeElement===input)input.blur();document.body.classList.add('play-mode');tools.hidden=false;panel.classList.add('panel-leaving');transition=setTimeout(()=>{if(mode==='play')panel.hidden=true},185)}
function orientation(){if(mq.matches)play();else if(mode!=='request')showPanel(false)}
// Avoid switching layout in response to the on-screen keyboard shrinking a portrait viewport.
let lastPhysical=screen.orientation?.type||null;
function onOrientation(){if(document.activeElement===input)return;const now=screen.orientation?.type||null;if(now&&lastPhysical===now)return;lastPhysical=now;orientation()}
if(screen.orientation?.addEventListener)screen.orientation.addEventListener('change',onOrientation);
mq.addEventListener?.('change',()=>{if(!document.activeElement?.matches('textarea,input,select'))orientation()});
$('playSettings').onclick=()=>showPanel(false);$('playRequest').onclick=()=>showPanel(true);$('requestToggle').onclick=()=>showPanel(mode!=='request');$('requestBack').onclick=()=>showPanel(false);
$('playFullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen();else status('このブラウザは全画面APIに対応していません')}catch(_){status('全画面表示に切り替えられませんでした')}};
function prompt(){const t=input.value.trim();if(!t){status('修正内容を入力してください');input.focus();return null}const snapshot=window.EvidenceLabSnapshot?.()||{};return '@claude\n\n調査資料の試遊ページからの修正依頼です。まず最新の main と CLAUDE.md、docs/game-spec.md、ui-preview/map-design.md を確認し、ユーザーの指示に必要な部品だけを変更してください。未確定仕様は勝手に確定せず、アニメーション・効果音の全体ルールを守り、バージョン・更新日時・関連資料を更新してください。変更はレビュー可能なPRにし、テスト内容と未確認事項を報告してください。\n\n## 修正指示\n'+t+'\n\n## 試遊時の状態（参考・すべて仮資料）\n\n```json\n'+JSON.stringify(snapshot,null,2)+'\n```'}
$('requestCopy').onclick=async()=>{const t=prompt();if(!t)return;try{await navigator.clipboard.writeText(t);status('指示と調整値をコピーしました。Claudeに貼り付けられます。')}catch(_){const a=document.createElement('textarea');a.value=t;box.append(a);a.select();try{if(document.execCommand('copy')){a.remove();status('コピーしました');return}}catch(_){}status('自動コピーできないため、下の文章を手動でコピーしてください')}};
$('requestIssue').onclick=()=>{const t=prompt();if(!t)return;const title='調査資料の修正依頼：'+input.value.trim().split('\n')[0].slice(0,75);const base='https://github.com/RINTOKUKDX/horror-game/issues/new';let body=t;const url=()=>base+'?title='+encodeURIComponent(title)+'&body='+encodeURIComponent(body);if(url().length>12000){const snap=window.EvidenceLabSnapshot?.()||{};delete snap.entries;body=t.split('## 試遊時の状態')[0]+'## 調整値（配置一覧は省略）\n```json\n'+JSON.stringify(snap,null,2)+'\n```'}if(url().length>12000){status('指示が長いため「指示をコピー」でGitHubへ貼り付けてください');window.open(base,'_blank','noopener');return}window.open(url(),'_blank','noopener');status('GitHubで内容を確認してIssueを作成してください。まだ送信されていません。')};
window.EvidenceLabUI={play,edit:()=>showPanel(false),request:()=>showPanel(true)};
orientation();
})();