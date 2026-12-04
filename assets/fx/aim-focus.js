// 狙いの演出（AimFocus）
// 遠距離攻撃で敵を選んだ後の「ワンクッション」。照準が相手にロックするまでを見せて、終わったら Promise を返す。
//   'shoulder'：上下に黒い帯（シネマの帯）＋相手に照準が絞られてロック（カメラを肩越しに回すのはページ側＝戦闘のカメラ）
//   'dark'    ：周りがフェードで暗くなり、撃つ人と相手だけが浮かぶ。二人を結ぶ赤い点線（流れる）＋相手に照準
// すべてフェードで出て、end() でフェードで消える。
//
// 使い方（ページ側）
//   <script src="../assets/fx/aim-focus.js"></script>
//   var af = AimFocus.create({ parent:stage, pos:function(who, 高さ){ return {x,y} } });   // pos＝キャラの画面上の位置（毎コマ聞く）
//   af.play('shoulder'|'dark', 撃つ人, 相手).then(...)   ロックし終わったら進む
//   af.play('dark', 撃つ人, 相手, { dark:.5, line:true, sight:true, lock:900 })   この時だけ暗さ・点線・照準・ロックの長さを変える
//   af.end()                                            消す
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = {
    lock: 900,          // ロックし終わるまで（ミリ秒）
    bar: .11,           // 黒い帯の高さ（画面の高さに対する割合）
    dark: .8,           // 暗さ
    hole: .2,           // 照らす丸の大きさ（画面の高さに対する割合）
    sight: 56,          // 照準の大きさ(px)
    color: '#ff5a50', fade: 350
  };
  var css = '.af-bar{position:absolute;left:0;right:0;background:#000;z-index:30;pointer-events:none;transition:transform .45s ease}'
    + '.af-top{top:0;transform:translateY(-100%)}.af-bot{bottom:0;transform:translateY(100%)}.af-on .af-top,.af-on .af-bot{transform:none}'
    + '.af-cv{position:absolute;inset:0;width:100%;height:100%;z-index:29;pointer-events:none;opacity:0;transition:opacity .35s ease}.af-on .af-cv{opacity:1}'
    + '.af-wrap{position:absolute;inset:0;pointer-events:none;z-index:29}';
  function create(o){
    if (!document.getElementById('afCss')){ var st = document.createElement('style'); st.id = 'afCss'; st.textContent = css; document.head.appendChild(st); }
    var D = Object.assign({}, DEFAULTS, o.opt || {});
    var wrap = document.createElement('div'); wrap.className = 'af-wrap';
    wrap.innerHTML = '<div class="af-bar af-top"></div><div class="af-bar af-bot"></div><canvas class="af-cv"></canvas>';
    o.parent.appendChild(wrap);
    var cv = wrap.querySelector('canvas'), g = cv.getContext('2d'), raf = 0, style = '', from = null, to = null, t0 = 0, alive = false, P = D;
    function bars(on){ wrap.querySelectorAll('.af-bar').forEach(function(b){ b.style.height = (D.bar*100) + '%'; b.style.display = on ? 'block' : 'none'; }); }
    function sight(x, y, k, a){   // k＝絞り（1→0でロック）
      var r = D.sight*(1 + k*1.6); g.save(); g.globalAlpha = a; g.strokeStyle = D.color; g.lineWidth = 3; g.shadowColor = D.color; g.shadowBlur = 10;
      g.translate(x, y); g.rotate(k*1.2); g.beginPath(); g.arc(0, 0, r*.5, 0, Math.PI*2); g.stroke();
      for (var i=0;i<4;i++){ g.rotate(Math.PI/2); g.beginPath(); g.moveTo(r*.3, 0); g.lineTo(r*.8, 0); g.stroke(); }
      g.fillStyle = D.color; g.beginPath(); g.arc(0, 0, 3, 0, Math.PI*2); g.fill(); g.restore();
    }
    function frame(now){
      if (!alive) return;
      var W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(W*dpr)){ cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var k = Math.max(0, 1 - (now - t0)/P.lock), e = k*k, a = o.pos(from, 1.0), b = o.pos(to, 1.0);
      if (style === 'dark'){
        g.fillStyle = 'rgba(0,0,0,' + P.dark + ')'; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'destination-out';
        [a, b].forEach(function(p){ if (!p) return; var R = H*D.hole, gr = g.createRadialGradient(p.x, p.y, R*.35, p.x, p.y, R);
          gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, R, 0, Math.PI*2); g.fill(); });
        g.globalCompositeOperation = 'source-over';
        if (a && b && P.line !== false){ g.save(); g.strokeStyle = D.color; g.lineWidth = 3; g.setLineDash([12, 9]); g.lineDashOffset = -now/30; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore(); }
      }
      if (b && P.sight !== false) sight(b.x, b.y, e, 1 - k*.6);
      raf = requestAnimationFrame(frame);
    }
    function play(st, f, t, o2){
      P = Object.assign({}, D, o2 || {});
      style = st === 'dark' ? 'dark' : 'shoulder'; from = f; to = t; alive = true; t0 = performance.now() + 250;   // カメラが回り込む間を少し待ってから絞る
      bars(style === 'shoulder'); void wrap.offsetWidth; wrap.classList.add('af-on');
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
      return new Promise(function(ok){ setTimeout(ok, P.lock + 250); });
    }
    function end(){ wrap.classList.remove('af-on'); setTimeout(function(){ if (wrap.classList.contains('af-on')) return; alive = false; cancelAnimationFrame(raf); g.clearRect(0, 0, cv.width, cv.height); }, 500); }
    return { play:play, end:end, dispose:function(){ end(); wrap.remove(); } };
  }
  window.AimFocus = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
