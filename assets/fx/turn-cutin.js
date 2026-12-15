// 手番のカットイン（TurnCutin）
// 行動するキャラが変わった時に、立ち絵と名前をそっと出す。フェードで入れてフェードで消す。
// ページからは「出して」「止めて」「消して」だけを頼む。カメラ・HPなどの飾りを消すのはページ側。
//
// 使い方（ページ側）
//   var tc = TurnCutin.create({ parent:stage, scene:canvas });   // scene：盤の canvas（セピアの型で色を落とす）
//   tc.play({ name:'探索者B', side:'ally', img:'立ち絵.png', style:'name', sub:'第2巡' }) → Promise（消え終わると終わる）
//     style：'name' 名前を大きく（案2）／'sepia' セピア・縦書き（案4）／'face' 顔を大きく（案5）
//     img が無いキャラ（敵など）は立ち絵なしで同じ型の文字だけ出す
//     wait:true でボタン以外を押すまで出したまま（押すと消える）
//     hold:true で消さずに出したまま（押しても消えない。カメラの調整用）。tc.hide() で消す
//   tc.keep()             今出ているものを消さずに出したままにする（tc.hide() で消す）
//   tc.pause(true/false)  時間を止める（設定を開いている間など）
//   tc.skip()             すぐフェードで消す。ボタン以外の画面を押しても消える
//   tc.active()           出ているか
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = {
    fadeIn:.35, fadeOut:.45,   // 秒
    hold:1.7, holdNoImg:1.1,   // 出している秒（立ち絵あり／なし）
    lock:.35,                  // 出てからタップを受けるまで（秒）
    ally:'#9fc0e8', enemy:'#e07a6a'
  };
  var FONT = 'inherit';   // 文字はページと同じ
  var css = '\
.tcRoot{position:absolute;inset:0;z-index:58;pointer-events:none;opacity:0;overflow:hidden;font-family:' + FONT + ';color:#efe3c8}\
.tcRoot .tcShade,.tcRoot .tcMist{position:absolute;inset:0}\
.tcRoot .tcMist{background:linear-gradient(transparent 58%,rgba(180,190,200,.16) 78%,rgba(0,0,0,.5))}\
.tcRoot img{position:absolute;max-width:none;transform:translateX(-24px);transition:transform 2.4s cubic-bezier(.2,.7,.2,1)}\
.tcRoot.on img{transform:none}\
.tcRoot .tcName{position:absolute;white-space:nowrap;text-shadow:0 2px 12px #000}\
.tcRoot .tcSub{position:absolute;white-space:nowrap;text-shadow:0 1px 6px #000}\
.tcRoot .tcLine{position:absolute}\
';
  function addCss(){ if (document.getElementById('tcCss')) return; var s = document.createElement('style'); s.id = 'tcCss'; s.textContent = css; document.head.appendChild(s); }
  var TM = 'linear-gradient(#000 45%,transparent 85%)';

  function create(opt){
    opt = opt || {}; addCss();
    var D = Object.assign({}, DEFAULTS, opt.tune || {});
    var host = opt.parent || document.body, scene = opt.scene || null;
    var root = document.createElement('div'); root.className = 'tcRoot'; host.appendChild(root);
    var cur = null, raf = 0, paused = false;

    function sceneFilter(f){ if (!scene) return; scene.style.transition = 'filter ' + (f ? D.fadeIn : D.fadeOut) + 's ease'; scene.style.filter = f || ''; }
    function vh(){ return root.clientHeight || innerHeight; }

    // 型ごとの中身（大きさは画面の高さに合わせる）
    function build(o){
      var h = vh(), col = o.side === 'enemy' ? D.enemy : D.ally, sub = (o.sub ? o.sub + '　' : '') + (o.side === 'enemy' ? '敵の手番' : '味方の手番');
      var img = o.img ? '<img src="' + o.img + '">' : '', html = '', st = o.style;
      if (st === 'sepia'){
        html = '<div class="tcShade" style="background:radial-gradient(ellipse at 30% 50%,transparent 10%,rgba(0,0,0,.9) 75%)"></div>' + img +
          '<div class="tcLine"></div><div class="tcName tcV" style="line-height:1.22"></div><div class="tcSub tcV" style="line-height:1.5"></div>';
      } else if (st === 'face'){
        html = '<div class="tcShade" style="background:linear-gradient(90deg,rgba(0,0,0,.85) 0,rgba(0,0,0,.55) 40%,transparent 65%)"></div>' + img +
          '<div class="tcName" style="letter-spacing:.6em"></div><div class="tcLine"></div><div class="tcSub" style="letter-spacing:.5em"></div>';
      } else {
        html = '<div class="tcShade" style="background:linear-gradient(90deg,rgba(0,0,0,.75),rgba(0,0,0,.25) 55%,transparent)"></div>' + img + '<div class="tcMist"></div>' +
          '<div class="tcName" style="letter-spacing:.35em"></div><div class="tcSub" style="letter-spacing:.6em"></div>';
      }
      root.innerHTML = html;
      var im = root.querySelector('img'), nm = root.querySelector('.tcName'), sb = root.querySelector('.tcSub'), ln = root.querySelector('.tcLine');
      if(im) im.onerror=function(){
        im.onerror=null;
        var retry=new URL(o.img,document.baseURI);
        retry.searchParams.set('portrait-retry','1');
        im.src=retry.href;
      };
      nm.textContent = o.name; sb.textContent = sub; sb.style.color = col;
      [nm, sb].forEach(function(e){ if (e.classList.contains('tcV')){ e.style.whiteSpace = 'pre'; e.style.textAlign = 'center'; e.textContent = e.textContent.replace(/\s+/g, '').split('').join('\n'); } });   // 縦書きは1文字ずつ改行（端末の字形に左右されない）
      if (st === 'sepia'){
        if (im){ im.style.cssText = 'left:' + (h*.33) + 'px;top:' + (h*.055) + 'px;height:' + (h*1.11) + 'px;filter:sepia(.8) brightness(.85) contrast(1.05);-webkit-mask:' + TM + ';mask:' + TM; }
        var nx = o.img ? h*.78 : h*.3;
        nm.style.cssText += ';left:' + nx + 'px;top:' + (h*.15) + 'px;font-size:' + (h*.104) + 'px';
        sb.style.cssText += ';left:' + (nx + h*.13) + 'px;top:' + (h*.17) + 'px;font-size:' + (h*.028) + 'px';
        ln.style.cssText = 'left:' + (nx - h*.05) + 'px;top:' + (h*.17) + 'px;width:1px;height:' + (h*.6) + 'px;background:linear-gradient(#c9a868,transparent)';
      } else if (st === 'face'){
        if (im){ im.style.cssText = 'left:' + (-h*.11) + 'px;top:' + (-h*.075) + 'px;height:' + (h*2.2) + 'px;filter:grayscale(.45) brightness(.85);-webkit-mask:linear-gradient(90deg,#000 50%,transparent 95%),linear-gradient(#000 30%,transparent 60%);-webkit-mask-composite:source-in;mask:linear-gradient(90deg,#000 50%,transparent 95%),linear-gradient(#000 30%,transparent 60%);mask-composite:intersect'; }
        var fx = o.img ? h*.87 : h*.12;
        nm.style.cssText += ';left:' + fx + 'px;top:' + (h*.76) + 'px;font-size:' + (h*.05) + 'px';
        ln.style.cssText = 'left:' + fx + 'px;top:' + (h*.855) + 'px;width:' + (h*.37) + 'px;height:1px;background:linear-gradient(90deg,' + col + ',transparent)';
        sb.style.cssText += ';left:' + fx + 'px;top:' + (h*.87) + 'px;font-size:' + (h*.024) + 'px';
      } else {
        if (im){ im.style.cssText = 'left:' + (h*.11) + 'px;top:' + (h*.075) + 'px;height:' + (h*1.15) + 'px;filter:grayscale(.35) brightness(.9);-webkit-mask:' + TM + ';mask:' + TM; }
        var ax = o.img ? h*.67 : h*.12;
        nm.style.cssText += ';left:' + ax + 'px;top:' + (h*.44) + 'px;font-size:' + (h*.085) + 'px';
        sb.style.cssText += ';left:' + (ax + 4) + 'px;top:' + (h*.585) + 'px;font-size:' + (h*.025) + 'px';
      }
    }

    // Recompute pixel layout after rotating the device, without advancing the turn.
    var observer = typeof ResizeObserver==='function' ? new ResizeObserver(function(){
      if(cur && cur.options) build(cur.options);
    }) : null;
    if(observer) observer.observe(root);
    function setK(k){ root.style.opacity = String(k); }
    function onTap(e){
      if (!cur || cur.hold || paused) return;
      if ((performance.now() - cur.t0)/1000 < D.lock) return;
      var t = e.target; if (t && t.closest && t.closest('button,a,input,select,textarea,[role=button],.spBtn,.spWrap')) return;
      skip();
    }
    document.addEventListener('pointerdown', onTap, true);

    function loop(){
      raf = 0; if (!cur) return;
      var now = performance.now(), dt = Math.min(.05, (now - cur.last)/1000); cur.last = now;
      if (!paused || cur.phase !== 'stay') cur.t += dt;   // 止めるのは出している時間だけ（フェードは進める）
      if (cur.phase === 'in'){ var a = Math.min(1, cur.t/D.fadeIn); setK(a); if (a >= 1){ cur.phase = 'stay'; cur.t = 0; } }
      else if (cur.phase === 'stay'){ setK(1); if (!cur.hold && !cur.wait && cur.t >= cur.stay) { cur.phase = 'out'; cur.t = 0; out(); } }
      else if (cur.phase === 'out'){ var b = Math.max(0, 1 - cur.t/D.fadeOut); setK(b); if (b <= 0){ var c = cur; cur = null; root.classList.remove('on'); root.innerHTML = ''; c.done(); return; } }
      raf = requestAnimationFrame(loop);
    }
    function out(){ sceneFilter(null); if (cur && cur.onOut) cur.onOut(); }

    function play(o){
      o = o || {};
      if (cur){ var c0 = cur; cur = null; c0.done(); }
      build(o);
      sceneFilter(o.style === 'sepia' ? 'sepia(.5) brightness(.6)' : null);
      return new Promise(function(done){
        cur = { options:o, t:0, last:performance.now(), t0:performance.now(), phase:'in', hold:!!o.hold, wait:!!o.wait, stay:o.img ? D.hold : D.holdNoImg, done:done, onOut:o.onOut, onKeep:o.onKeep };
        requestAnimationFrame(function(){ root.classList.add('on'); });
        if (!raf) raf = requestAnimationFrame(loop);
      });
    }
    function skip(){ if (!cur || cur.phase === 'out') return; var k = parseFloat(root.style.opacity) || 0; cur.phase = 'out'; cur.t = (1 - k)*D.fadeOut; cur.hold = false; out(); if (!raf) raf = requestAnimationFrame(loop); }

    return {
      el:root, play:play, skip:skip, hide:skip,
      pause:function(on){ paused = !!on; },
      keep:function(){ if (!cur) return false; cur.hold = true; if (cur.phase === 'out'){ var k = parseFloat(root.style.opacity) || 0; cur.phase = 'in'; cur.t = k*D.fadeIn; if (cur.onKeep) cur.onKeep(); } if (!raf) raf = requestAnimationFrame(loop); return true; },   // 消さずに出したままにする（カメラの調整）
      active:function(){ return !!cur; },
      dispose:function(){ if(observer)observer.disconnect(); document.removeEventListener('pointerdown', onTap, true); if (raf) cancelAnimationFrame(raf); sceneFilter(null); root.remove(); }
    };
  }
  window.TurnCutin = { create:create, DEFAULTS:DEFAULTS, VERSION:VERSION };
})();
