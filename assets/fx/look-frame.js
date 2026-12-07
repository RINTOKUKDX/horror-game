// 見渡す画面の見た目（LookFrame）
// 🎥で見渡している間だけ、画面を監視カメラ風にする（緑がかった白黒・走査線・四隅を暗く）。文字は出さない。フェードで入れてフェードで消す。
// ときどき「ザザッ」と映像が乱れる（細かい砂嵐と横の帯がさっと出て消える。邪魔にならない薄さ）。その時に onStatic(秒) を呼ぶので、ページが音を鳴らす。
// 濃さ（0〜1）はページが設定から渡す。0 なら何もしない。
//
//   var lf = LookFrame.create({ canvas:cv, parent:stage, onStatic:function(sec, vol){ snd.static(sec, vol); } });
//   lf.show(true/false)   見渡し始め・終わり
//   lf.level(.7)          濃さ（見渡している間に変えてもその場で変わる）
//   lf.el                 上に重ねる幕（ページがアイコンを消す時に残すため）
(function(){
  var VERSION = '1.2.0';
  var DEFAULTS = { fade:.45, level:.7,
    gray:.9, sepia:.3, hue:55, contrast:.18, bright:-.08,   // 濃さ 1 の時の色の変え方
    lines:.28, vignette:.8,                                 // 濃さ 1 の時の走査線と四隅の暗さ
    every:[8, 18], noise:.22, band:.35,                    // ザザッ：次までの秒（最短〜最長）・砂嵐の濃さ・横の帯の濃さ
    kinds:[ { len:[.3, .5], vol:1 }, { len:[.12, .22], vol:.8 }, { len:[.04, .09], vol:.6 } ] };   // ザザッの種類（長い・短い・もっと短い）。毎回どれかを選び、長さもその幅で決める                               // 濃さ 1 の時の走査線と四隅の暗さ
  var css = '.lfCover{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity var(--lf-fade) ease;z-index:5}'
    + '.lfCover .ln{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,var(--lf-ln)) 0 1px,transparent 1px 3px)}'
    + '.lfCover canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;image-rendering:pixelated;mix-blend-mode:screen}'
    + '.lfCover .bd{position:absolute;left:0;right:0;height:12%;opacity:0;background:linear-gradient(transparent,rgba(220,255,220,.5),transparent)}'
    + '.lfCover .vg{position:absolute;inset:0;box-shadow:inset 0 0 18vh 6vh rgba(0,0,0,var(--lf-vg))}';
  function create(o){
    o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {});
    if (!document.getElementById('lfCss')){ var st = document.createElement('style'); st.id = 'lfCss'; st.textContent = css; document.head.appendChild(st); }
    var cv = o.canvas, on = false, k = D.level;
    var el = document.createElement('div'); el.className = 'lfCover'; el.innerHTML = '<i class="ln"></i><canvas width="160" height="90"></canvas><i class="bd"></i><i class="vg"></i>';
    var nz = el.querySelector('canvas'), nx = nz.getContext('2d'), bd = el.querySelector('.bd'), tm = 0, raf = 0;
    el.style.setProperty('--lf-fade', D.fade + 's');
    (o.parent || document.body).appendChild(el);
    if (cv) cv.style.transition = 'filter ' + D.fade + 's ease';
    function paint(){
      var a = on ? k : 0;
      el.style.setProperty('--lf-ln', (D.lines * Math.min(1, k * 1.2)).toFixed(3));
      el.style.setProperty('--lf-vg', (D.vignette * k).toFixed(3));
      el.style.opacity = a > 0 ? 1 : 0;
      if (cv) cv.style.filter = a > 0 ? 'grayscale(' + (D.gray*a) + ') sepia(' + (D.sepia*a) + ') hue-rotate(' + (D.hue*a) + 'deg) contrast(' + (1 + D.contrast*a) + ') brightness(' + (1 + D.bright*a) + ')' : 'none';
    }
    function rr(a){ return a[0] + Math.random()*(a[1] - a[0]); }
    // ザザッ：始めと終わりは素早くフェード
    function burst(){
      if (!on || k <= 0) return;
      var kd = D.kinds[Math.floor(Math.random()*D.kinds.length)], len = rr(kd.len), t0 = performance.now(); if (o.onStatic) o.onStatic(len, kd.vol);
      var im = nx.createImageData(160, 90), by = Math.random()*80;
      cancelAnimationFrame(raf);
      (function f(now){
        var p = (now - t0) / (len*1000); if (p >= 1 || !on){ nz.style.opacity = 0; bd.style.opacity = 0; if (cv) cv.style.transform = ''; return; }
        var env = Math.min(1, p / .15, (1 - p) / .25) * (kd.vol || 1);
        for (var i = 0; i < im.data.length; i += 4){ var v = Math.random()*255; im.data[i] = v*.85; im.data[i+1] = v; im.data[i+2] = v*.85; im.data[i+3] = 255; }
        nx.putImageData(im, 0, 0);
        nz.style.opacity = (D.noise * k * env).toFixed(3);
        by = (by + 7 + Math.random()*9) % 100; bd.style.top = by + '%'; bd.style.opacity = (D.band * k * env).toFixed(3);
        if (cv) cv.style.transform = Math.random() < .3 ? 'translateX(' + ((Math.random() - .5)*4*k*env).toFixed(1) + 'px)' : '';
        raf = requestAnimationFrame(f);
      })(t0);
    }
    function loop(){ clearTimeout(tm); if (!on) return; tm = setTimeout(function(){ burst(); loop(); }, rr(D.every)*1000); }
    paint();
    return { show:function(v){ var was = on; on = !!v; paint(); if (on && !was) loop(); if (!on){ clearTimeout(tm); } }, burst:burst, level:function(v){ k = Math.max(0, Math.min(1, +v || 0)); paint(); }, el:el };
  }
  window.LookFrame = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
