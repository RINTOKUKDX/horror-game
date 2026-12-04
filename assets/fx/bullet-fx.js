/* 着弾の部品（BulletFX） v1.0.0
   撃たれた時の光と弾痕。
     味方が撃たれた：画面の手前に着弾の光（0.5秒）、その後ろに弾痕（5つから1つ）を残す。
                     場所はランダム、中心からの距離はダメージで決まる（弱いと端・強いと真ん中寄り）。弾痕は一部なら画面からはみ出してよい
     敵が撃たれた  ：3D盤の中の敵の胸に、小さな着弾の光。何発か当たると少しずつ散らす
   素材は assets/fx/bullet/（flash-sheet.webp＝光の16コマ、hole1〜5.webp＝弾痕）。
   使い方：
     var bf = BulletFX.create({ parent:舞台の要素, base:'../assets/fx/bullet/' });
     bf.screen(ダメージ)          画面に光＋弾痕
     bf.world(board, { c, r }, 何発目)   3D盤の敵に小さな光（board＝Board3D）
     bf.clear(秒)                 弾痕をフェードで消す（語りの窓が閉じた後）
   数値は DEFAULTS に集約。
*/
(function(){
  'use strict';
  var VERSION = '1.0.0';
  var DEFAULTS = {
    frames: 16, cols: 4, time: .5,     // 光のコマ数・並び・長さ（秒）
    flash: .62,                        // 画面の光の大きさ（画面の高さに対する割合）
    hole: [.34, .48],                  // 弾痕の大きさ（画面の高さに対する割合、ランダム）
    dmgMax: 6,                         // このダメージで一番真ん中寄り
    dist: [.92, .12],                  // 中心からの距離（端までを1として、弱い時・強い時）
    holeIn: .08, clear: .9,            // 弾痕が出る・消える（秒）
    world: { size:2.2, h:1.0, spread:.28 },   // 敵の光：大きさ（マス）・高さ（胸）・散らす幅（マス）
    z: 44                              // 画面の光と弾痕の重なり順（語りの窓 45 の下）
  };
  var css = '.bf-layer{position:absolute;inset:0;pointer-events:none;overflow:hidden;}'
    + '.bf-hole{position:absolute;transform:translate(-50%,-50%);opacity:0;transition:opacity var(--i) ease-out;filter:drop-shadow(0 0 1px rgba(0,0,0,.9)) drop-shadow(0 0 3px rgba(160,200,255,.35));}'
    + '.bf-hole.on{opacity:.88;}.bf-hole.off{opacity:0;transition:opacity var(--c) ease-in;}'
    + '.bf-flash{position:absolute;transform:translate(-50%,-50%);background-repeat:no-repeat;}';
  function inject(){ if (document.getElementById('bf-css')) return; var s = document.createElement('style'); s.id = 'bf-css'; s.textContent = css; document.head.appendChild(s); }
  function rnd(a, b){ return a + Math.random()*(b-a); }

  function create(o){
    inject(); o = o || {};
    var parent = o.parent || document.body, base = o.base || '../assets/fx/bullet/', D = Object.assign({}, DEFAULTS, o.opt || {});
    var layer = document.createElement('div'); layer.className = 'bf-layer'; layer.style.zIndex = D.z; parent.appendChild(layer);
    var sheet = base + 'flash-sheet.webp', holes = [1, 2, 3, 4, 5].map(function(i){ return base + 'hole' + i + '.webp'; });
    [sheet].concat(holes).forEach(function(u){ var im = new Image(); im.src = u; });   // 先に読んでおく
    // コマ送りの光（画面）
    function flashAt(x, y, size){
      var el = document.createElement('div'); el.className = 'bf-flash';
      el.style.cssText += 'left:'+x+'px;top:'+y+'px;width:'+size+'px;height:'+size+'px;background-image:url('+sheet+');background-size:'+(D.cols*100)+'% '+(Math.ceil(D.frames/D.cols)*100)+'%;';
      layer.appendChild(el);
      var t0 = performance.now(), rows = Math.ceil(D.frames/D.cols);
      (function step(){ var f = Math.max(0, Math.floor((performance.now() - t0)/(D.time*1000)*D.frames));
        if (f >= D.frames){ el.remove(); return; }
        el.style.backgroundPosition = (f%D.cols)/(D.cols-1)*100 + '% ' + Math.floor(f/D.cols)/(rows-1)*100 + '%';
        requestAnimationFrame(step); })();
    }
    function screen(dmg){
      var W = layer.clientWidth, H = layer.clientHeight, k = Math.max(0, Math.min(1, ((dmg || 1) - 1)/Math.max(1, D.dmgMax - 1)));
      var dist = D.dist[0] + (D.dist[1] - D.dist[0])*k + rnd(-.06, .06), a = rnd(0, 6.283);
      var x = W/2 + Math.cos(a)*dist*W/2, y = H/2 + Math.sin(a)*dist*H/2;
      x = Math.max(W*.03, Math.min(W*.97, x)); y = Math.max(H*.04, Math.min(H*.96, y));   // 真ん中は画面の中（弾痕は一部だけはみ出す）
      var hs = H*rnd(D.hole[0], D.hole[1]), img = document.createElement('img'); img.className = 'bf-hole'; img.src = holes[Math.random()*holes.length|0];
      img.style.cssText += 'left:'+x+'px;top:'+y+'px;width:'+hs+'px;height:'+hs+'px;transform:translate(-50%,-50%) rotate('+rnd(0, 360).toFixed(0)+'deg);';
      img.style.setProperty('--i', D.holeIn + 's'); img.style.setProperty('--c', D.clear + 's');
      layer.appendChild(img); void img.offsetWidth; img.classList.add('on');
      flashAt(x, y, H*D.flash);
    }
    // 3D盤の敵に小さな光（透ける光の絵）
    var tex = null;
    function world(B, u, i){
      if (!B || !B.THREE || !u) return; var T = B.THREE;
      if (!tex){ tex = new T.TextureLoader().load(sheet); tex.colorSpace = T.SRGBColorSpace; }
      var t = tex.clone(), rows = Math.ceil(D.frames/D.cols); t.repeat.set(1/D.cols, 1/rows); if (tex.image) t.needsUpdate = true;
      var m = new T.SpriteMaterial({ map:t, transparent:true, toneMapped:false, depthWrite:false, depthTest:false, fog:false }), s = new T.Sprite(m);
      var p = B.cellWorld(u.c, u.r, D.world.h), sp = D.world.spread, n = i || 0;
      s.position.set(p.x + rnd(-sp, sp), p.y + rnd(-sp*.6, sp*.8), p.z + rnd(-sp, sp)); var sz = D.world.size*rnd(.85, 1.15); s.scale.set(sz, sz, 1);
      s.renderOrder = 7; m.rotation = rnd(0, 6.283); B.scene.add(s);
      var t0 = performance.now();
      (function step(){ var f = Math.max(0, Math.floor((performance.now() - t0)/(D.time*1000)*D.frames));
        if (f >= D.frames){ B.scene.remove(s); m.dispose(); t.dispose(); return; }
        t.offset.set((f%D.cols)/D.cols, 1 - (Math.floor(f/D.cols) + 1)/rows);
        requestAnimationFrame(step); })();
    }
    function clear(sec){
      var c = sec != null ? sec : D.clear;
      layer.querySelectorAll('.bf-hole').forEach(function(h){ h.style.setProperty('--c', c + 's'); h.classList.add('off'); setTimeout(function(){ h.remove(); }, c*1000 + 50); });
    }
    return { screen:screen, world:world, clear:clear };
  }
  window.BulletFX = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
