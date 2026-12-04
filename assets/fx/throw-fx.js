/* 投擲の演出（ThrowFX） v1.0.0
   投げた物そのものは描かず、速い光の軌跡だけを山なりに描く（品物ごとの形を作らなくてよい）。
   着いた所に破片と土ぼこりを散らす。どれもすっと消える。描くのは3D盤（Board3D）の scene。
   使い方：
     var tf = ThrowFX.create({ board:B });
     tf.fly({ c, r, h }, { c, r, h }, 山の高さ, { color:0xffe0a0 }).then(...)   着いたら進む（h＝立つ所からの高さ）
     tf.impact({ c, r, h })      破片と土ぼこり
   数値は DEFAULTS に集約。
*/
(function(){
  'use strict';
  var VERSION = '1.0.0';
  var DEFAULTS = {
    time: [160, 16],        // 飛ぶ時間（ミリ秒）＝ 1つ目 ＋ 距離（マス）× 2つ目
    trail: { life:200, size:.3, per:6 },   // 軌跡の点：消えるまで（ミリ秒）・大きさ（マス）・1コマに置く数
    head: .45,               // 先頭の光の大きさ（マス）
    color: 0xffe2a8,        // 軌跡の色
    debris: { n:9, speed:[1.6, 3.2], up:[1.2, 2.6], size:[.06, .13], life:620, color:[0x4a3b2c, 0x6b5a46, 0x2c2622] },
    dust: { n:6, size:[.45, .75], grow:2.2, life:720, color:0xd8cfbf, alpha:.7 },
    gravity: 9
  };
  function rnd(a, b){ return a + Math.random()*(b - a); }

  function create(o){
    o = o || {}; var B = o.board, T = B.THREE, D = Object.assign({}, DEFAULTS, o.opt || {});
    var dotTex = null;
    function glow(){
      if (dotTex) return dotTex;
      var cv = document.createElement('canvas'); cv.width = cv.height = 64; var g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); dotTex = new T.CanvasTexture(cv); return dotTex;
    }
    function sprite(color, size, add, alpha){
      var m = new T.SpriteMaterial({ map:glow(), color:color, transparent:true, opacity:alpha != null ? alpha : 1, depthWrite:false, depthTest:false, toneMapped:false, fog:false,
        blending:add ? T.AdditiveBlending : T.NormalBlending });
      var s = new T.Sprite(m); s.scale.set(size, size, 1); s.renderOrder = 6; return s;
    }
    function kill(obj){ B.scene.remove(obj); if (obj.material) obj.material.dispose(); if (obj.geometry) obj.geometry.dispose(); }
    // 一定の時間、毎コマ step(k, 経過ミリ秒) を呼ぶ
    function run(ms, step, end){ var t0 = performance.now();
      (function f(){ var e = performance.now() - t0, k = Math.min(1, e/ms); step(k, e); if (k < 1) requestAnimationFrame(f); else if (end) end(); })(); }

    function fly(a, b, lift, opt){
      opt = opt || {};
      var pa = B.cellWorld(a.c, a.r, a.h != null ? a.h : 1.2), pb = B.cellWorld(b.c, b.r, b.h != null ? b.h : 1.0), color = opt.color || D.color;
      var dist = Math.hypot(pb.x - pa.x, pb.z - pa.z), ms = D.time[0] + dist*D.time[1], up = lift || (.4 + dist*.1);
      function at(k){ return new T.Vector3(pa.x + (pb.x - pa.x)*k, pa.y + (pb.y - pa.y)*k + up*4*k*(1 - k), pa.z + (pb.z - pa.z)*k); }
      var head = sprite(color, D.head, true); B.scene.add(head); var last = 0;
      var dots = [];
      return new Promise(function(ok){
        run(ms, function(k){
          head.position.copy(at(k));
          // 前のコマから今までの間に点を並べて、途切れない線にする
          for (var i=1;i<=D.trail.per;i++){ var kk = last + (k - last)*i/D.trail.per, d = sprite(color, D.trail.size, true, .9); d.position.copy(at(kk)); d.userData.t0 = performance.now(); B.scene.add(d); dots.push(d); }
          last = k;
        }, function(){ kill(head); ok(); });
        // 軌跡の点を細く・薄くして消す（飛び終わっても少し残る）
        (function fade(){ var now = performance.now();
          dots = dots.filter(function(d){ var q = (now - d.userData.t0)/D.trail.life; if (q >= 1){ kill(d); return false; }
            d.material.opacity = .9*(1 - q); var s = D.trail.size*(1 - q*.7); d.scale.set(s, s, 1); return true; });
          if (dots.length || head.parent) requestAnimationFrame(fade); })();
      });
    }
    function impact(p){
      var c = B.cellWorld(p.c, p.r, p.h != null ? p.h : 1.0), g0 = B.cellWorld(p.c, p.r, 0).y, Db = D.debris, Dd = D.dust;
      // 破片：四方へ飛んで、落ちて、消える
      for (var i=0;i<Db.n;i++){ (function(){
        var sz = rnd(Db.size[0], Db.size[1]), m = new T.Mesh(new T.BoxGeometry(sz, sz*.6, sz*.8), new T.MeshStandardMaterial({ color:Db.color[i % Db.color.length], roughness:.9, transparent:true }));
        m.position.copy(c); B.scene.add(m);
        var a = rnd(0, 6.283), sp = rnd(Db.speed[0], Db.speed[1]), v = new T.Vector3(Math.cos(a)*sp, rnd(Db.up[0], Db.up[1]), Math.sin(a)*sp), spin = new T.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), lastE = 0;
        run(Db.life, function(k, e){ var dt = (e - lastE)/1000; lastE = e;
          v.y -= D.gravity*dt; m.position.addScaledVector(v, dt);
          if (m.position.y < g0 + sz*.3){ m.position.y = g0 + sz*.3; v.y = Math.abs(v.y)*.3; v.x *= .6; v.z *= .6; }
          m.rotation.x += spin.x*dt; m.rotation.y += spin.y*dt; m.rotation.z += spin.z*dt;
          m.material.opacity = k < .6 ? 1 : 1 - (k - .6)/.4; }, function(){ kill(m); });
      })(); }
      // 土ぼこり：ふわっと広がって、薄くなって消える
      for (var j=0;j<Dd.n;j++){ (function(){
        var s0 = rnd(Dd.size[0], Dd.size[1]), s = sprite(Dd.color, s0, false, 0), drift = new T.Vector3(rnd(-.5, .5), rnd(.2, .5), rnd(-.5, .5));
        s.position.set(c.x + rnd(-.15, .15), c.y + rnd(-.25, .05), c.z + rnd(-.15, .15)); B.scene.add(s); var p0 = s.position.clone();
        run(Dd.life, function(k){ var sc = s0*(1 + (Dd.grow - 1)*Math.sqrt(k)); s.scale.set(sc, sc, 1);
          s.material.opacity = Dd.alpha*(k < .15 ? k/.15 : 1 - (k - .15)/.85); s.position.copy(p0).addScaledVector(drift, k); }, function(){ kill(s); });
      })(); }
    }
    return { fly:fly, impact:impact };
  }
  window.ThrowFX = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
