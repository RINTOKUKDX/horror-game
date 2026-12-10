(function(){
'use strict';
const $=id=>document.getElementById(id),panel=$('panel'),tools=$('playTools'),box=$('requestBox'),input=$('requestText'),mq=matchMedia('(orientation: landscape)'),KEY='evidence-lab-chatgpt-draft-v1';
let transition=0,mode='edit';
try{input.value=localStorage.getItem(KEY)??localStorage.getItem('evidence-lab-claude-draft-v1')??''}catch(_){}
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
$('playSettings').onclick=()=>showPanel(false);$('requestToggle').onclick=()=>showPanel(mode!=='request');$('requestBack').onclick=()=>showPanel(false);
$('playFullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen();else status('このブラウザは全画面APIに対応していません')}catch(_){status('全画面表示に切り替えられませんでした')}};
const urlInput=$('requestUrl'),linkStatus=$('linkStatus');
const handoff=DevAIHandoff.create({provider:'chatgpt',pageId:'evidence-board-lab',context:'深淵の胎動・調査資料の試遊ページからの修正依頼。リポジトリ RINTOKUKDX/horror-game の最新 main、CLAUDE.md、docs/game-spec.md、ui-preview/map-design.md を参照してください。既存の仕様と全体演出ルールを守り、必要な部品のみ修正・テストし、版数・更新日時・関連資料・公開状況を報告してください。',snapshot:()=>window.EvidenceLabSnapshot?.(),beforeOpen:()=>{const ok=window.EvidenceLabSaveForSwitch?.();if(!ok){status('試遊状態を保存できないか、移動演出中です。移動が終わってから再度お試しください。');return false}play();return true}});
function syncLink(){urlInput.value=handoff.getLink();linkStatus.textContent=handoff.getLink()?'会話URL登録済み（この端末のみ）':'未登録：公式トップから既存の会話を選べます'}
function saveLink(){try{handoff.setLink(urlInput.value);syncLink();status('会話URLを登録しました');return true}catch(e){status(e.message);return false}}
function launch(){try{if(handoff.open())status('公式サイトへ移動する操作を行いました。アプリ切替で試遊へ戻れます。');else showPanel(true)}catch(e){showPanel(true);status('開けませんでした。公式サイトから会話を開いてください。')}}
$('playRequest').onclick=()=>{if(handoff.getLink())launch();else showPanel(true)};
$('requestSave').onclick=saveLink;$('requestClear').onclick=()=>{try{handoff.setLink('');syncLink();status('登録を解除しました')}catch(e){status(e.message)}};
$('requestOpen').onclick=()=>{if(urlInput.value.trim()!==handoff.getLink()&&!saveLink())return;launch()};
$('requestCopy').onclick=async()=>{const r=await handoff.copy(input.value);const fallback=$('copyFallback');fallback.hidden=r.ok;if(r.ok){status('コピーしました。ChatGPTに貼り付けて送信してください。')}else{fallback.value=r.text;fallback.focus();fallback.select();status('自動コピーできないため、下の文章を手動でコピーしてください。')}};
syncLink();window.EvidenceLabUI={play,edit:()=>showPanel(false),request:()=>showPanel(true)};orientation();
})();