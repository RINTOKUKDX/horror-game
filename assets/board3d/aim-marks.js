// 射線の目印（AimMarks）
// 遠距離攻撃で狙う相手を選ぶ時に、3D盤の上へ目印を出す部品。描くのは3D盤（Board3D）の scene の中。
//   狙える敵：足元に赤い二重の輪（ゆっくり脈打つ）＋撃つ人から弧をえがく赤い点線（相手へ流れる）＋頭の上に照準
//   狙えない敵：さえぎる所まで灰色の点線＋赤い×
// すべてフェードで出て、フェードで消える。
//
// 使い方（ページ側）
//   <script src="../assets/board3d/aim-marks.js"></script>
//   var aim = AimMarks.create({ board:b });   // b＝Board3D.create の戻り値
//   aim.show(撃つ人{c,r}, [{ c, r, ok:true }, { c, r, ok:false, block:{ c, r } }, ...], { arc:false })
//     arc:true にすると点線が山なり（投擲用）。省略か false は直線（銃など）
//   aim.hide()
// 1マス＝長さ1。数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = {
    red: 0xeb3c32, gray: 0x9a9a9a, white: 0xffe6dc,
    chest: 1.0,            // 点線の出る高さ・着く高さ（マス）
    arc: .5, arcPer: .06,  // 弧の高さ（マス）＝arc＋距離×arcPer
    dash: .22, dashW: .045, gap: .16,   // 点線のひとつの長さ・太さ・すき間（マス）
    flow: .9,              // 点線の流れる速さ（マス/秒）
    ring: [.42, .6],       // 二重の輪の大きさ（半径・マス）
    pulse: 2.2,            // 輪の脈打つ速さ
    sight: .8, sightH: 2.0,   // 照準の大きさ・高さ（マス）
    cross: .6,             // ×の大きさ（マス）
    fade: 6                // 出る・消える速さ
  };
  var texCache = {};
  function tex(T, name, draw){
    if (texCache[name]) return texCache[name];
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var g = cv.getContext('2d'); draw(g, 128);
    var t = new T.CanvasTexture(cv); texCache[name] = t; return t;
  }
  function ringTex(T){ return tex(T, 'ring', function(g, s){ g.strokeStyle = '#fff'; g.lineWidth = 9; g.setLineDash([16, 10]); g.beginPath(); g.arc(s/2, s/2, s/2 - 8, 0, Math.PI*2); g.stroke(); }); }
  function sightTex(T){ return tex(T, 'sight', function(g, s){ g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(s/2, s/2, s*.3, 0, Math.PI*2); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(s/2, 6); g.lineTo(s/2, s*.32); g.moveTo(s/2, s*.68); g.lineTo(s/2, s-6); g.moveTo(6, s/2); g.lineTo(s*.32, s/2); g.moveTo(s*.68, s/2); g.lineTo(s-6, s/2); g.stroke(); }); }
  function crossTex(T){ return tex(T, 'cross', function(g, s){ g.strokeStyle = '#fff'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(22, 22); g.lineTo(s-22, s-22); g.moveTo(s-22, 22); g.lineTo(22, s-22); g.stroke(); }); }

  function create(o){
    var B = o.board, T = B.THREE, D = Object.assign({}, DEFAULTS, o.opt || {});
    var root = new T.Group(); root.renderOrder = 5; B.scene.add(root);
    var mats = [], items = [], k = 0, goal = 0, raf = 0, last = 0;
    function mat(col, map, dt){ var m = new T.MeshBasicMaterial({ color:col, map:map || null, transparent:true, opacity:0, depthWrite:false, depthTest:dt !== false, side:T.DoubleSide, fog:false }); mats.push(m); return m; }
    function sprite(col, map, size){ var m = new T.SpriteMaterial({ color:col, map:map, transparent:true, opacity:0, depthTest:false, depthWrite:false, fog:false }); mats.push(m); var s = new T.Sprite(m); s.scale.set(size, size, 1); s.renderOrder = 6; return s; }
    function world(c, r, h){ var w = B.cellWorld(c, r, h); return new T.Vector3(w.x, w.y, w.z); }
    function clear(){ items = []; while (root.children.length) root.remove(root.children[0]); mats.forEach(function(m){ m.dispose(); }); mats = []; }
    // 点線：曲線に沿って短い棒を並べ、時間で前へ流す
    function dashes(curve, len, col){
      var n = Math.max(2, Math.floor(len / (D.dash + D.gap))), geo = new T.CylinderGeometry(D.dashW, D.dashW, D.dash, 6), m = mat(col, null, false), list = [];
      geo.rotateX(Math.PI/2);   // 長さを z の向きに
      for (var i=0;i<n;i++){ var d = new T.Mesh(geo, m); d.renderOrder = 6; root.add(d); list.push(d); }
      return { curve:curve, list:list, n:n, len:len };
    }
    function show(from, targets, opt){
      clear(); goal = 1; var arc = !!(opt && opt.arc);
      var a = world(from.c, from.r, D.chest);
      (targets || []).forEach(function(t){
        var b = world(t.c, t.r, D.chest), foot = world(t.c, t.r, .03);
        if (t.ok){
          var dist = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5); mid.y += D.arc + dist*D.arcPer;
          var curve = arc ? new T.QuadraticBezierCurve3(a, mid, b) : new T.LineCurve3(a, b);
          var rings = [D.ring[0], D.ring[1]].map(function(rad, i){ var m = new T.Mesh(new T.PlaneGeometry(rad*2, rad*2), mat(D.red, ringTex(T))); m.rotation.x = -Math.PI/2; m.position.copy(foot); m.position.y += .01*i; root.add(m); return m; });
          var sg = sprite(D.white, sightTex(T), D.sight); sg.position.copy(world(t.c, t.r, D.sightH)); root.add(sg);
          items.push({ ok:true, line:dashes(curve, curve.getLength(), D.red), rings:rings, sight:sg });
        } else {
          var bp = t.block ? world(t.block.c, t.block.r, D.chest) : a.clone().lerp(b, .5);
          var line = new T.LineCurve3(a, bp), cx = sprite(D.red, crossTex(T), D.cross); cx.position.copy(bp); root.add(cx);
          items.push({ ok:false, line:dashes(line, a.distanceTo(bp), D.gray), cross:cx });
        }
      });
      start();
    }
    function hide(){ goal = 0; start(); }
    function start(){ if (!raf){ last = performance.now(); raf = requestAnimationFrame(step); } }
    var p = new T.Vector3(), q = new T.Vector3();
    function step(now){
      var dt = Math.min(.05, (now - last)/1000), t = now/1000; last = now;
      k += (goal - k) * (1 - Math.exp(-D.fade*dt)); if (Math.abs(k - goal) < .01) k = goal;
      items.forEach(function(it){
        var L = it.line, step = 1 / L.n, off = ((t*D.flow) / L.len) % step;
        L.list.forEach(function(d, i){ var u = Math.min(1, i*step + off), u2 = Math.min(1, u + D.dash/L.len);
          L.curve.getPoint(u, p); L.curve.getPoint(u2, q); d.position.copy(p).add(q).multiplyScalar(.5); d.lookAt(q); });
        if (it.rings){ var s = 1 + .08*Math.sin(t*D.pulse); it.rings[0].scale.set(s, s, 1); it.rings[1].scale.set(2 - s, 2 - s, 1); it.rings[0].rotation.z += dt*.6; it.rings[1].rotation.z -= dt*.4; }
        if (it.sight) it.sight.material.rotation += dt*.8;
      });
      mats.forEach(function(m){ m.opacity = k * (m.userData.op || .95); });
      if (k === 0 && goal === 0){ clear(); raf = 0; return; }
      raf = requestAnimationFrame(step);
    }
    return { show:show, hide:hide, dispose:function(){ hide(); cancelAnimationFrame(raf); raf = 0; clear(); B.scene.remove(root); } };
  }
  window.AimMarks = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
