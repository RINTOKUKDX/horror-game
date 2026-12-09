// 戦闘開始の幕（LoadCurtain）
// 読み込みが終わるまで、場所の名前・ENCOUNTER・細い進み具合の線・ひとことを出して待つ。
// 終わったらフェードで開く。いきなり出さず、フェードで入れる。
//
// 使い方（ページ側）
//   var lc = LoadCurtain.create({ parent:document.body });
//   lc.show({ title:'物流の港', tip:'波の音が、さっきより近い。', style:'line' })   幕を出す（フェード）
//     style＝文字の出方：line 線が左から伸びる／rise 一文字ずつ浮かぶ／split 線から現れる／type 一文字ずつ打つ／focus ピントが合う（STYLES）
//   lc.progress(0.6)          進み具合（0〜1）。線がなめらかに伸びる
//   lc.open() → Promise       線を伸ばし切ってからフェードで開く
//   lc.ready(fn, opt) → Promise   読み込みを待つだけ（開けない）
//   lc.reveal()   背景だけ消して文字を残す（後ろの盤が見える）／ lc.dip() → Promise  黒をはさむ（真っ暗の所で終わる。そこでカメラを替える）／ lc.dissolve(canvas, 秒)  前のカットの絵を重ねて溶かすように次へ／ lc.close() → Promise  文字ごとフェードで消す
//   lc.wait(ready, opt) → Promise  ready() が true か、進み具合の数（0〜1）を返す間待ち、そろったら open。
//                              opt.min：最低でも出しておく秒、opt.max：これ以上は待たない秒
(function(){
  var VERSION = '1.4.0';
  var STYLES = { line:'線が左から伸びる', rise:'一文字ずつ浮かぶ', split:'線から現れる', type:'一文字ずつ打つ', focus:'ピントが合う' };
  var DEFAULTS = { fadeIn:.5, fadeOut:.9, min:4, max:25,
    tips:['波の音が、さっきより近い。', '霧の向こうで、何かが息をひそめている。', '足音がひとつ、多い気がする。', '灯りの届かない所を、見てはいけない。'] };
  var css = '\
.lcRoot{position:fixed;inset:0;z-index:150;opacity:0;transition:opacity .5s ease;pointer-events:auto;color:#d8c7a2;font-family:inherit;text-align:center}\
.lcRoot .lcBg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 60%,#1b2228 0,#07090b 70%);transition:opacity 1.2s ease}\
.lcRoot .lcDip{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}\
.lcRoot.shown .lcT,.lcRoot.shown .lcU{text-shadow:0 0 14px rgba(0,0,0,.95),0 0 4px rgba(0,0,0,.9)}\
.lcRoot.shown .lcBar,.lcRoot.shown .lcTip{opacity:0 !important;transition:opacity .8s ease}\
.lcRoot .lcT{position:absolute;left:0;right:0;top:37%;font-size:min(8.5vh,46px);letter-spacing:.5em;padding-left:.5em}\
.lcRoot .lcU{position:absolute;left:0;right:0;top:50.5%;font-size:min(3.3vh,18px);letter-spacing:.6em;padding-left:.6em;color:#8f7f63}\
.lcRoot .lcBar{position:absolute;left:37.5%;width:25%;top:61%;height:2px;background:rgba(216,199,162,.15);overflow:hidden}\
.lcRoot .lcBar i{display:block;height:100%;width:0;background:linear-gradient(90deg,transparent,#d8c7a2)}\
.lcRoot .lcTip{position:absolute;left:0;right:0;bottom:7.5%;font-size:min(2.8vh,15px);letter-spacing:.15em;color:#6f6450;opacity:0;transition:opacity 1.2s ease .4s}\
.lcRoot.on .lcTip{opacity:1}\
.lcRoot .lcT span{display:inline-block;transition:opacity .7s ease,transform .9s cubic-bezier(.2,.7,.2,1),filter .9s ease}\
.lcRoot .lcLine{position:absolute;left:35%;width:30%;top:48.3%;height:1px;background:linear-gradient(90deg,transparent,#c9a868 20%,#c9a868 80%,transparent);transform:scaleX(0);transition:transform 1.3s cubic-bezier(.6,0,.2,1)}\
.lcRoot .lcU{transition:opacity .9s ease,transform .9s cubic-bezier(.2,.7,.2,1),letter-spacing 1.4s ease}\
.lcRoot .lcT{transition:letter-spacing 1.6s cubic-bezier(.2,.7,.2,1),filter 1.4s ease,opacity 1.2s ease,clip-path 1.1s cubic-bezier(.2,.7,.2,1)}\
';
  function addCss(){ if (document.getElementById('lcCss')) return; var s = document.createElement('style'); s.id = 'lcCss'; s.textContent = css; document.head.appendChild(s); }

  function create(opt){
    opt = opt || {}; addCss();
    var D = Object.assign({}, DEFAULTS, opt.tune || {});
    var root = document.createElement('div'); root.className = 'lcRoot'; root.style.display = 'none';
    root.innerHTML = '<div class="lcBg"></div><div class="lcDip"></div><div class="lcT"></div><div class="lcLine"></div><div class="lcU">ENCOUNTER</div><div class="lcBar"><i></i></div><div class="lcTip"></div>';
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
      setTitle(o.title || '', STYLES[o.style] ? o.style : 'line');
      root.querySelector('.lcTip').textContent = o.tip != null ? o.tip : D.tips[Math.floor(Math.random()*D.tips.length)];
      goal = shown = 0; bar.style.width = '0%'; root.classList.remove('shown'); root.querySelector('.lcBg').style.opacity = '1';
      root.style.transition = 'opacity ' + D.fadeIn + 's ease';
      root.style.display = 'block'; void root.offsetWidth; root.style.opacity = '1'; root.classList.add('on'); root.style.pointerEvents = 'auto';
      t0 = performance.now();
    }
    // 文字の出方：最初の形を置いてから、次のこまで最後の形へ（CSS のなめらかな変化）
    function setTitle(text, st){
      var T = root.querySelector('.lcT'), L = root.querySelector('.lcLine'), U = root.querySelector('.lcU'), chars = text.split('');
      T.innerHTML = chars.map(function(c){ return '<span>' + c.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>'; }).join('');
      var sp = Array.prototype.slice.call(T.children);
      function each(fn){ sp.forEach(fn); }
      // 戻す
      [T, L, U].forEach(function(e){ e.style.transition = 'none'; e.style.cssText = e.style.cssText.replace(/(transform|opacity|filter|clip-path|letter-spacing|transform-origin)[^;]*;?/g, ''); });
      each(function(e){ e.style.transition = 'none'; e.style.opacity = ''; e.style.transform = ''; e.style.filter = ''; });
      L.style.transform = 'scaleX(0)'; U.style.opacity = '0';
      if (st === 'line'){ L.style.transformOrigin = '0 50%'; T.style.opacity = '0'; T.style.transform = 'translateY(10px)'; U.style.transform = 'translateY(-6px)'; }
      else if (st === 'rise'){ each(function(e){ e.style.opacity = '0'; e.style.transform = 'translateY(14px)'; e.style.filter = 'blur(6px)'; }); L.style.transformOrigin = '50% 50%'; }
      else if (st === 'split'){ L.style.transformOrigin = '50% 50%'; T.style.clipPath = 'inset(100% 0 0 0)'; T.style.transform = 'translateY(30px)'; U.style.transform = 'translateY(-14px)'; }
      else if (st === 'type'){ each(function(e){ e.style.opacity = '0'; }); L.style.transformOrigin = '0 50%'; }
      else if (st === 'focus'){ T.style.opacity = '0'; T.style.filter = 'blur(14px)'; T.style.letterSpacing = '1.4em'; U.style.letterSpacing = '1.6em'; L.style.transformOrigin = '50% 50%'; }
      void root.offsetWidth;
      requestAnimationFrame(function(){ requestAnimationFrame(function(){
        [T, L, U].forEach(function(e){ e.style.transition = ''; }); each(function(e){ e.style.transition = ''; });
        if (st === 'line'){
          L.style.transform = 'scaleX(1)';
          T.style.transition = 'opacity 1.1s ease .5s,transform 1.3s cubic-bezier(.2,.7,.2,1) .5s'; T.style.opacity = '1'; T.style.transform = 'none';
          U.style.transition = 'opacity .9s ease 1.2s,transform .9s ease 1.2s'; U.style.opacity = '1'; U.style.transform = 'none';
        } else if (st === 'rise'){
          each(function(e, i){ e.style.transitionDelay = (.2 + i*.16) + 's'; e.style.opacity = '1'; e.style.transform = 'none'; e.style.filter = 'none'; });
          var t1 = .2 + sp.length*.16 + .3; L.style.transition = 'transform 1.1s cubic-bezier(.6,0,.2,1) ' + t1 + 's'; L.style.transform = 'scaleX(1)';
          U.style.transition = 'opacity .9s ease ' + (t1 + .4) + 's'; U.style.opacity = '1';
        } else if (st === 'split'){
          L.style.transition = 'transform .9s cubic-bezier(.6,0,.2,1)'; L.style.transform = 'scaleX(1)';
          T.style.transition = 'clip-path 1.1s cubic-bezier(.2,.7,.2,1) .7s,transform 1.1s cubic-bezier(.2,.7,.2,1) .7s'; T.style.clipPath = 'inset(0 0 0 0)'; T.style.transform = 'none';
          U.style.transition = 'opacity .9s ease .9s,transform 1s cubic-bezier(.2,.7,.2,1) .9s'; U.style.opacity = '1'; U.style.transform = 'none';
        } else if (st === 'type'){
          each(function(e, i){ e.style.transition = 'opacity .05s linear ' + (.3 + i*.22) + 's'; e.style.opacity = '1'; });
          var t2 = .3 + sp.length*.22 + .2; L.style.transition = 'transform .8s ease ' + t2 + 's'; L.style.transform = 'scaleX(1)';
          U.style.transition = 'opacity .6s ease ' + (t2 + .3) + 's'; U.style.opacity = '1';
        } else {
          T.style.transition = 'opacity 1.4s ease .2s,filter 1.6s ease .2s,letter-spacing 1.8s cubic-bezier(.2,.7,.2,1) .2s'; T.style.opacity = '1'; T.style.filter = 'none'; T.style.letterSpacing = '';
          U.style.transition = 'opacity 1.2s ease .8s,letter-spacing 1.8s cubic-bezier(.2,.7,.2,1) .8s'; U.style.opacity = '1'; U.style.letterSpacing = '';
          L.style.transition = 'transform 1.2s ease 1.2s'; L.style.transform = 'scaleX(1)';
        }
      }); });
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
    // 見せ場のカット割り：背景だけ消して文字を残す（盤が見える）→ dip で黒をはさんでカットを替える → close で文字ごとフェードで消す
    function reveal(sec){ progress(1); root.classList.add('shown'); root.style.pointerEvents = 'none'; var bg = root.querySelector('.lcBg'); bg.style.transition = 'opacity ' + (sec || 1.2) + 's ease'; bg.style.opacity = '0'; }   // sec＝背景が消えるまでの秒
    function dip(){   // 黒く落として、真っ暗になった所で Promise が終わる（そこでカメラを替える）→ 自分で明ける
      var d = root.querySelector('.lcDip');
      return new Promise(function(done){
        d.style.transition = 'opacity .28s ease'; d.style.opacity = '1';
        setTimeout(function(){ done(); setTimeout(function(){ d.style.transition = 'opacity .45s ease'; d.style.opacity = '0'; }, 90); }, 300);
      });
    }
    function dissolve(img, sec){   // ディゾルブ：前のカットの絵（img＝canvas など）を文字の後ろに重ね、ゆっくり消して次のカットへ溶かす
      if (!img) return;
      img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:1;pointer-events:none';
      root.insertBefore(img, root.querySelector('.lcT'));
      void img.offsetWidth; img.style.transition = 'opacity ' + (sec || 1.1) + 's ease'; img.style.opacity = '0';
      setTimeout(function(){ img.remove(); }, (sec || 1.1)*1000 + 100);
    }
    function close(){
      return new Promise(function(done){
        root.style.transition = 'opacity ' + D.fadeOut + 's ease'; root.style.opacity = '0'; root.classList.remove('on');
        setTimeout(function(){ root.style.display = 'none'; root.classList.remove('shown'); done(); }, D.fadeOut*1000);
      });
    }
    // 読み込みを待つだけ（開けない）。そろうと Promise が終わる
    function ready(fn, o){
      o = o || {}; var min = (o.min != null ? o.min : D.min)*1000, max = (o.max != null ? o.max : D.max)*1000;
      return new Promise(function(done){
        (function loop(){
          var r = 0; try{ r = fn(); }catch(_){ r = 0; }
          var k = r === true ? 1 : (typeof r === 'number' ? r : 0), el = performance.now() - t0;
          progress(Math.min(k, .97));
          if ((k >= 1 && el >= min) || el >= max){ progress(1); done(); }
          else setTimeout(loop, 120);
        })();
      });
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
    return { el:root, show:show, progress:progress, open:open, wait:wait, ready:ready, reveal:reveal, dip:dip, dissolve:dissolve, close:close, active:function(){ return root.style.display !== 'none'; } };
  }
  window.LoadCurtain = { create:create, DEFAULTS:DEFAULTS, STYLES:STYLES, VERSION:VERSION };
})();
