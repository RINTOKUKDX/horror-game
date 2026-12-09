// 戦闘開始の幕（LoadCurtain）
// 読み込みが終わるまで、場所の名前・ENCOUNTER・細い進み具合の線・ひとことを出して待つ。
// 終わったらフェードで開く。いきなり出さず、フェードで入れる。
//
// 使い方（ページ側）
//   var lc = LoadCurtain.create({ parent:document.body });
//   lc.show({ title:'物流の港', tip:'波の音が、さっきより近い。' })   幕を出す（フェード）
//   lc.progress(0.6)          進み具合（0〜1）。線がなめらかに伸びる
//   lc.open() → Promise       線を伸ばし切ってからフェードで開く
//   lc.wait(ready, opt) → Promise  ready() が true か、進み具合の数（0〜1）を返す間待ち、そろったら open。
//                              opt.min：最低でも出しておく秒、opt.max：これ以上は待たない秒
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = { fadeIn:.5, fadeOut:.9, min:1.2, max:25,
    tips:['波の音が、さっきより近い。', '霧の向こうで、何かが息をひそめている。', '足音がひとつ、多い気がする。', '灯りの届かない所を、見てはいけない。'] };
  var css = '\
.lcRoot{position:fixed;inset:0;z-index:150;opacity:0;transition:opacity .5s ease;pointer-events:auto;background:radial-gradient(ellipse at 50% 60%,#1b2228 0,#07090b 70%);color:#d8c7a2;font-family:inherit;text-align:center}\
.lcRoot .lcT{position:absolute;left:0;right:0;top:37%;font-size:min(8.5vh,46px);letter-spacing:.5em;padding-left:.5em}\
.lcRoot .lcU{position:absolute;left:0;right:0;top:50.5%;font-size:min(3.3vh,18px);letter-spacing:.6em;padding-left:.6em;color:#8f7f63}\
.lcRoot .lcBar{position:absolute;left:37.5%;width:25%;top:61%;height:2px;background:rgba(216,199,162,.15);overflow:hidden}\
.lcRoot .lcBar i{display:block;height:100%;width:0;background:linear-gradient(90deg,transparent,#d8c7a2)}\
.lcRoot .lcTip{position:absolute;left:0;right:0;bottom:7.5%;font-size:min(2.8vh,15px);letter-spacing:.15em;color:#6f6450;opacity:0;transition:opacity 1.2s ease .4s}\
.lcRoot.on .lcTip{opacity:1}\
';
  function addCss(){ if (document.getElementById('lcCss')) return; var s = document.createElement('style'); s.id = 'lcCss'; s.textContent = css; document.head.appendChild(s); }

  function create(opt){
    opt = opt || {}; addCss();
    var D = Object.assign({}, DEFAULTS, opt.tune || {});
    var root = document.createElement('div'); root.className = 'lcRoot'; root.style.display = 'none';
    root.innerHTML = '<div class="lcT"></div><div class="lcU">ENCOUNTER</div><div class="lcBar"><i></i></div><div class="lcTip"></div>';
    (opt.parent || document.body).appendChild(root);
    var bar = root.querySelector('.lcBar i'), goal = 0, shown = 0, raf = 0, t0 = 0, opening = null;

    function tick(){   // 線はなめらかに追いつく
      raf = 0; var now = performance.now(), dt = Math.min(.25, (now - (tick.t || now))/1000); tick.t = now; shown += (goal - shown)*(1 - Math.exp(-dt*7)); if (Math.abs(goal - shown) < .004) shown = goal;
      bar.style.width = (shown*100).toFixed(1) + '%';
      if (shown !== goal) raf = requestAnimationFrame(tick); else tick.t = 0;
    }
    function progress(v){ goal = Math.max(goal, Math.max(0, Math.min(1, v || 0))); if (!raf) raf = requestAnimationFrame(tick); }
    function show(o){
      o = o || {}; opening = null;
      root.querySelector('.lcT').textContent = o.title || '';
      root.querySelector('.lcTip').textContent = o.tip != null ? o.tip : D.tips[Math.floor(Math.random()*D.tips.length)];
      goal = shown = 0; bar.style.width = '0%';
      root.style.transition = 'opacity ' + D.fadeIn + 's ease';
      root.style.display = 'block'; void root.offsetWidth; root.style.opacity = '1'; root.classList.add('on'); root.style.pointerEvents = 'auto';
      t0 = performance.now();
    }
    function open(){
      if (opening) return opening;
      progress(1);
      opening = new Promise(function(done){
        var tw = performance.now();
        (function fill(){ if (shown < .985 && performance.now() - tw < 1500){ setTimeout(fill, 60); return; } setTimeout(go, 250); })();   // 線が伸び切ってから開く
        function go(){
          root.style.transition = 'opacity ' + D.fadeOut + 's ease'; root.style.opacity = '0'; root.style.pointerEvents = 'none'; root.classList.remove('on');
          setTimeout(function(){ root.style.display = 'none'; done(); }, D.fadeOut*1000);
        }
      });
      return opening;
    }
    function wait(ready, o){
      o = o || {}; var min = (o.min != null ? o.min : D.min)*1000, max = (o.max != null ? o.max : D.max)*1000;
      return new Promise(function(done){
        (function loop(){
          var r = 0; try{ r = ready(); }catch(_){ r = 0; }
          var k = r === true ? 1 : (typeof r === 'number' ? r : 0), el = performance.now() - t0;
          progress(Math.min(k, .97));
          if ((k >= 1 && el >= min) || el >= max) open().then(done);
          else setTimeout(loop, 120);
        })();
      });
    }
    return { el:root, show:show, progress:progress, open:open, wait:wait, active:function(){ return root.style.display !== 'none'; } };
  }
  window.LoadCurtain = { create:create, DEFAULTS:DEFAULTS, VERSION:VERSION };
})();
