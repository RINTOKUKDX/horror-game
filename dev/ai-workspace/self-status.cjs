'use strict';
// Self status (v0.7.0): what the consulting AI is told about the app it runs in.
// GUIDE: how the 制作AI app works (fixed text). text(): the live state, read only, built from values the server
// already has (no new data source, no paths, no secrets, no conversation text). When the request asks about the
// state, the existing diagnostics are added; a failure there is reported as 取得できませんでした, never guessed.
const GUIDE='【あなたが動いているアプリ（制作AI）の仕組み】本人はスマホの「制作AI」アプリで、タブ（制作区分）ごとにあなたと相談しています。画面：上にそのタブの試遊画面、チャット、入力欄の下に＋（写真・動画・ファイルを添付。動画は制作AIが数枚の静止画にしてAIに渡す）・画像（ChatGPTの画像生成）・AI切替（GPT・Claude・自動）、画像の完成案、タブの記憶、試遊画面での直接調整。右上の「更新確認」で新しい版に更新、「その他」に公開・履歴、保存済み資料、状態診断、動作報告、全画面などがあります。あなたが返事の最後に[実装一覧]を付けると、本人が行を選んで「実装」を押せます。「実装」を押すと、手動選択または自動で選んだAIが、このタブの対象のゲームのファイル（assets/ tools/ docs/ ui-preview/ など）をゲームの非公開コピーの上で直接変更し、制作AIが構文検査とスマホの大きさでの画面撮影で確かめ、問題があれば同じAIが工程別に修正してから非公開に保存し、結果と「未公開版を試遊」ボタンがこのチャットに出ます。正式な公開は「その他→公開・履歴」から本人が行います。実装で変えられるのはゲームのファイルだけで、制作AIアプリ自身・VPS・更新の仕組みは変えられません。制作AIアプリ自身の不具合や改良は、「その他」の制作AI開発で隔離試作が可能。認証や更新管理には触れず必要に応じて保守担当に頼みます。その場合は実装一覧を付けず、保守担当に渡す短い依頼文を書いてください。';
const ASK=/状態|版|バージョン|動いて|動作|診断|エラー|調子|不具合|止まっ|容量|メモリ|ディスク|ログイン|更新/;
const PHASE={idle:'待機中',checking:'確認中',available:'新しい版あり（未適用）',applying:'適用中',failed:'失敗',none:'なし'};
const JOB={planned:'準備済み',queued:'AIの空き待ち',running:'実装中',review:'保存前の確認中',accepted:'非公開に保存済み',failed:'失敗',cancelled:'取消・停止',interrupted:'中断'};
function text(x,deep){
 const L=['【制作AIの今の状態（サーバーが読み取った実際の値。これを根拠に答え、ここに無いことは推測しない）】',
  '・サーバーで動いている版：v'+x.version+(x.commit?'（'+String(x.commit).slice(0,7)+'）':''),
  '・本人の画面の版：'+(x.page?'v'+x.page+(x.page!==x.version?'（サーバーと違う。画面を読み直すか「更新確認」が必要）':''):'不明'),
  '・更新管理：'+(x.update?(PHASE[x.update.phase]||x.update.phase||'不明'):'なし（更新管理の外で起動）'),
  '・AIの処理：実行中'+x.active+'件・待機'+x.queued+'件（同時に'+x.limit+'件まで）'+(x.publishing?'・公開処理中':'')+(x.updating?'・更新中':''),
  '・保存：'+(x.broken?'エラーで停止中':'正常'),
  '・ログイン：ChatGPT '+(x.chatgpt?'OK':'未確認')+'／Claude '+(x.claude?'OK':'未ログインまたは未確認'),
  '・このタブの実装：'+(x.job?(JOB[x.job.status]||x.job.status)+'（担当：'+(x.job.ai==='claude'?'Claude':'ChatGPT')+'）'+(x.job.error?'・理由：'+String(x.job.error).slice(0,120):''):'なし')+(x.waiting?'・順番待ち'+x.waiting+'件':'')];
 if(deep){
  let d=null;try{d=x.diagnose()}catch(e){d={error:String(e&&e.message||'').slice(0,60)}}
  if(!d||d.error)L.push('・詳しい診断：取得できませんでした'+(d&&d.error?'（'+d.error+'）':''));
  else L.push('・詳しい診断：稼働'+Math.floor(d.uptimeSeconds/60)+'分、メモリ空き約'+d.memory.availableEstimateMiB+'MiB（全体'+d.memory.totalMiB+'MiB）'+(d.disk?'、ディスク空き約'+d.disk.freeMiB+'MiB、更新バックアップ成功'+d.disk.backups.successful+'件':'')+'、PDF読み取り：'+({present:'あり',missing:'なし'}[d.pdf]||'不明')+'、保存ファイル：'+({readable:'正常',error:'エラー'}[d.storage]||d.storage)+'、助言：'+d.recovery);
 }
 return L.join('\n');
}
module.exports={GUIDE,ASK,text};
