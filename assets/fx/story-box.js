// 語りの窓（StoryBox）
// 行動のあとの文章（TRPG風の語り）を、画面のど真ん中に出す部品。
// 出ている間は後ろを少しぼかして暗くし、ページ側に「止めて」と頼む（盤とキャラの動きを止める）。
// 自動では進まない。画面をタップすると次の文へ。最後の文でタップすると閉じる。出入りはフェード。
//
//   var sb = StoryBox.create({ parent:要素, freeze:function(on){ 盤とキャラを止める／動かす } });
//   sb.show('1行目\n2行目') または sb.show(['1行目', '2行目']) → Promise（最後まで読んで閉じたら終わる）
//   sb.close()
// 数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    width: '90%',                           // 文字の幅（画面に対して）
    size: 'clamp(18px,5.4vmin,30px)',       // 文字の大きさ
    blur: 3, dark: .3,                      // 後ろのぼかし(px)・暗さ
    fade: .35, lineFade: .25,               // 窓の出入り・文の入れかわり（秒）
    tapWait: .35                            // 文が出てから次のタップを受けるまで（秒）
  };
  var css = ''
    + '.sb-back{position:absolute;inset:0;z-index:45;background:rgba(0,0,0,0);backdrop-filter:blur(0px);-webkit-backdrop-filter:blur(0px);'
    + 'transition:background var(--fd) ease,backdrop-filter var(--fd) ease,-webkit-backdrop-filter var(--fd) ease;touch-action:none;-webkit-tap-highlight-color:transparent;}'
    + '.sb-back.on{background:rgba(0,0,0,var(--dk));backdrop-filter:blur(var(--bl));-webkit-backdrop-filter:blur(var(--bl));}'
    + '.sb-text{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;white-space:pre-wrap;color:#f3ead6;letter-spacing:.08em;line-height:1.7;'
    + 'font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;text-shadow:0 0 8px #000,0 0 3px #000,0 2px 6px #000;opacity:0;transition:opacity var(--lf) ease;pointer-events:none;}'
    + '.sb-text.on{opacity:1;}'
    + '.sb-next{position:absolute;left:50%;bottom:12%;transform:translateX(-50%);color:#c7b07c;font-size:16px;opacity:0;transition:opacity .3s ease;pointer-events:none;}'
    + '.sb-next.on{opacity:.9;animation:sb-blink 1.2s ease-in-out infinite;}'
    + '@keyframes sb-blink{50%{opacity:.25}}';
  function addCss(){ if (document.getElementById('sb-css')) return; var s = document.createElement('style'); s.id = 'sb-css'; s.textContent = css; document.head.appendChild(s); }

  function create(o){
    addCss(); var D = Object.assign({}, DEFAULTS, o.opt || {}), parent = o.parent || document.body, cur = null;
    function show(text){
      if (cur) cur.finish();
      var lines = (Array.isArray(text) ? text : String(text || '').split('\n')).filter(function(s){ return s && s.trim(); });
      if (!lines.length) return Promise.resolve();
      return new Promise(function(ok){
        var back = document.createElement('div'); back.className = 'sb-back';
        back.style.setProperty('--fd', D.fade + 's'); back.style.setProperty('--lf', D.lineFade + 's');
        back.style.setProperty('--bl', D.blur + 'px'); back.style.setProperty('--dk', D.dark);
        var tx = document.createElement('div'); tx.className = 'sb-text'; tx.style.width = D.width; tx.style.fontSize = D.size;
        var nx = document.createElement('div'); nx.className = 'sb-next'; nx.textContent = '▼';
        back.appendChild(tx); back.appendChild(nx); parent.appendChild(back);
        if (o.freeze) o.freeze(true);
        var i = -1, ready = false, done = false, t1 = 0, t2 = 0;
        function next(){
          i++; ready = false; nx.classList.remove('on');
          if (i >= lines.length){ finish(); return; }
          var put = function(){ tx.textContent = lines[i]; tx.classList.add('on');
            t2 = setTimeout(function(){ ready = true; nx.classList.add('on'); }, D.tapWait*1000); };
          if (i === 0) put(); else { tx.classList.remove('on'); t1 = setTimeout(put, D.lineFade*1000); }
        }
        function finish(){
          if (done) return; done = true; clearTimeout(t1); clearTimeout(t2); cur = null;
          tx.classList.remove('on'); nx.classList.remove('on'); back.classList.remove('on');
          if (o.freeze) o.freeze(false);
          setTimeout(function(){ back.remove(); ok(); }, D.fade*1000);
        }
        back.addEventListener('pointerdown', function(e){ e.stopPropagation(); e.preventDefault(); if (ready && !done) next(); });
        back.addEventListener('click', function(e){ e.stopPropagation(); });
        cur = { finish:finish };
        requestAnimationFrame(function(){ requestAnimationFrame(function(){ back.classList.add('on'); next(); }); });
      });
    }
    return { show:show, close:function(){ if (cur) cur.finish(); } };
  }
  window.StoryBox = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
