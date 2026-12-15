// 自動更新（AutoUpdate）
// ページを開いた時に「サーバーにもっと新しい版があるか」を確かめ、あれば自動で読み直す。
// スマホやGitHubの保存（キャッシュ）で古いページが出たままになるのを防ぐ。
//
// 使い方（ページ側）：<head> に版を書き、この部品を読み込むだけ
//   <meta name="page-ver" content="1.15.6">
//   <script src="../assets/update/auto-update.js"></script>
//   ・開いた時：新しい版があれば、すぐ読み直す（1回だけ。読み直しても同じなら止める）
//   ・ほかのアプリから戻ってきた時：新しい版があれば、上に「新しい版があります（タップで更新）」を出す（遊んでいる途中で勝手に読み直さない）
//   window.AutoUpdate.ver で今の版がわかる
(function(){
  var VERSION = '1.0.1';
  var meta = document.querySelector('meta[name="page-ver"]');
  var cur = meta ? meta.content : '';
  window.AutoUpdate = { VERSION:VERSION, ver:cur };
  if (!cur || location.protocol === 'file:') return;
  var KEY = 'autoUpdate:' + location.pathname;

  function latest(){
    return fetch(location.pathname + '?nocache=' + Date.now(), { cache:'no-store' })
      .then(function(r){ return r.ok ? r.text() : ''; })
      .then(function(t){ var m = t.match(/<meta name="page-ver" content="([^"]+)"/); return m ? m[1] : ''; })
      .catch(function(){ return ''; });
  }
  function go(v){
    var url=new URL(location.href);
    url.searchParams.set('v',v);url.searchParams.set('r',Date.now());
    location.replace(url.href);
  }

  // 開いた時：新しければすぐ読み直す（同じ版へ2回は読み直さない＝止まらなくなるのを防ぐ）
  latest().then(function(v){
    if (!v || v === cur) { try{ sessionStorage.removeItem(KEY); }catch(_){} return; }
    var tried = ''; try{ tried = sessionStorage.getItem(KEY) || ''; }catch(_){}
    if (tried === v) return;
    try{ sessionStorage.setItem(KEY, v); }catch(_){}
    go(v);
  });

  // 戻ってきた時：新しければ上に知らせる（タップで更新）
  var bar = null;
  function show(v){
    if (bar) return;
    bar = document.createElement('div');
    bar.textContent = '新しい版があります（v' + v + '）　タップで更新';
    bar.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99999;padding:8px 16px;border-radius:6px;' +
      'background:rgba(20,14,8,.92);color:#e6c877;border:1px solid #a8864a;font-size:14px;letter-spacing:.05em;opacity:0;transition:opacity .4s;cursor:pointer';
    bar.addEventListener('click', function(){ go(v); });
    document.body.appendChild(bar); requestAnimationFrame(function(){ bar.style.opacity = '1'; });
  }
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState !== 'visible') return;
    latest().then(function(v){ if (v && v !== cur) show(v); });
  });
})();
