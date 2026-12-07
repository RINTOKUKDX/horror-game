// キャラの目印（UnitMarks）
// 3D盤の上で、敵・味方・今のターンのキャラの位置をはっきり見せる部品。描くのは3D盤（Board3D）の scene の中。
//   味方：青い輪／敵：ふわっと光る赤い輪（やわらかい光のにじみ＋ゆっくり息をする）／今のターン：金の二重輪（脈打つ）
//   倒れたキャラ（hp 0 以下）には出さない。すべてフェードで出て、フェードで消える。
//
// 使い方（ページ側）
//   <script src="../assets/board3d/unit-marks.js"></script>
//   var um = UnitMarks.create({ board:b });   // b＝Board3D.create の戻り値
//   um.set(UNITS, 今のターンのキャラ)          // UNITS＝{ id, side('enemy'|他), hp } の並び。手番や倒れた時に呼ぶ
//   um.show(true / false)                      // 出す・消す（フェード）
// 1マス＝長さ1。数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    ally: 0x4a9bff, enemy: 0xff3b3b, cur: 0xffd45a,
    size: 1.5,        // 輪の大きさ（マス）
    glow: .9,         // 敵の光のにじみの強さ
    breath: 1.6,      // 敵の光が息をする速さ
    pulse: 3,         // 今のターンの脈打つ速さ
    fade: 5,          // 出る・消える速さ
    follow: 14        // 動くキャラへの追いつき方
  };
  function hex(n){ return '#' + ('000000' + n.toString(16)).slice(-6); }
  function tex(T, draw){ var c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
  // 味方：細めの輪
  function ringTex(T, col){ return tex(T, function(g){ g.strokeStyle = hex(col); g.lineWidth = 14; g.beginPath(); g.arc(128, 128, 76, 0, Math.PI*2); g.stroke(); }); }
  // 敵：ふわっとした光のにじみ＋ぼかした輪
  function glowTex(T, col){ return tex(T, function(g){
    var gr = g.createRadialGradient(128, 128, 20, 128, 128, 126), c = hex(col);
    gr.addColorStop(0, 'rgba(255,60,60,0)'); gr.addColorStop(.45, 'rgba(255,60,60,.28)'); gr.addColorStop(.62, 'rgba(255,90,90,.5)'); gr.addColorStop(1, 'rgba(255,60,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.shadowColor = c; g.shadowBlur = 22; g.strokeStyle = '#ff9a9a'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 78, 0, Math.PI*2); g.stroke(); }); }
  // 今のターン：金の二重輪
  function curTex(T, col){ return tex(T, function(g){ g.strokeStyle = hex(col); g.shadowColor = hex(col); g.shadowBlur = 14;
    g.lineWidth = 14; g.beginPath(); g.arc(128, 128, 78, 0, Math.PI*2); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI*2); g.stroke(); }); }

  function create(o){
    var B = o.board, T = B.THREE, D = Object.assign({}, DEFAULTS, o.opt || {});
    var root = new T.Group(); B.scene.add(root);
    var maps = { ally:ringTex(T, D.ally), enemy:glowTex(T, D.enemy), cur:curTex(T, D.cur) };
    var items = {}, curId = null, k = 0, goal = 0, raf = 0, last = 0;
    function mk(kind, blend){
      var m = new T.MeshBasicMaterial({ map:maps[kind], transparent:true, opacity:0, depthWrite:false, depthTest:false, fog:false, blending:blend ? T.AdditiveBlending : T.NormalBlending });
      var s = D.size*(kind === 'enemy' ? 1.25 : kind === 'cur' ? 1.3 : 1), p = new T.Mesh(new T.PlaneGeometry(s, s), m);
      p.rotation.x = -Math.PI/2; p.renderOrder = 5; p.visible = false; root.add(p); return p;
    }
    function set(units, cur){
      curId = cur ? cur.id : null;
      var seen = {};
      (units || []).forEach(function(u){
        if (u.hp <= 0) return; seen[u.id] = 1;
        var it = items[u.id], kind = u.side === 'enemy' ? 'enemy' : 'ally';
        if (!it || it.kind !== kind){ if (it) drop(u.id); it = items[u.id] = { kind:kind, main:mk(kind, kind === 'enemy'), cur:null, k:0, goal:1, pos:null }; }
        it.goal = 1;
      });
      Object.keys(items).forEach(function(id){ if (!seen[id]) items[id].goal = 0; });   // 倒れた・いなくなったらフェードで消す
      start();
    }
    function drop(id){ var it = items[id]; if (!it) return; [it.main, it.cur].forEach(function(p){ if (p){ root.remove(p); p.material.dispose(); p.geometry.dispose(); } }); delete items[id]; }
    function show(on){ goal = on ? 1 : 0; start(); }
    function start(){ if (!raf){ last = performance.now(); raf = requestAnimationFrame(step); } }
    function step(now){
      var dt = Math.min(.05, (now - last)/1000); last = now; var t = now/1000;
      k += (goal - k)*(1 - Math.exp(-D.fade*dt)); if (Math.abs(k - goal) < .01) k = goal;
      var busy = k > 0;
      Object.keys(items).forEach(function(id){
        var it = items[id], u = B.unit(id);
        it.k += (it.goal - it.k)*(1 - Math.exp(-D.fade*dt)); if (it.goal === 0 && it.k < .02){ drop(id); return; }
        if (!u){ it.main.visible = false; if (it.cur) it.cur.visible = false; return; }
        var w = B.cellWorld(u.c, u.r, 0), y = w.y + .035;
        if (!it.pos) it.pos = { x:w.x, z:w.z }; var f = 1 - Math.exp(-D.follow*dt); it.pos.x += (w.x - it.pos.x)*f; it.pos.z += (w.z - it.pos.z)*f;   // 歩く時はなめらかに追う
        var a = k*it.k, m = it.main;
        m.visible = a > .005; m.position.set(it.pos.x, y, it.pos.z);
        if (it.kind === 'enemy'){ var br = .5 + .5*Math.sin(t*D.breath*Math.PI); m.material.opacity = a*D.glow*(.55 + .45*br); m.scale.setScalar(1 + .06*br); }
        else m.material.opacity = a*.85;
        var isCur = id === curId;
        if (isCur && !it.cur) it.cur = mk('cur', true);
        if (it.cur){
          var p = it.cur; it.cc = (it.cc || 0) + ((isCur ? 1 : 0) - (it.cc || 0))*(1 - Math.exp(-D.fade*dt));
          p.visible = k*it.cc > .005; p.position.set(it.pos.x, y + .01, it.pos.z);
          var pu = .5 + .5*Math.sin(t*D.pulse); p.material.opacity = k*it.k*it.cc*(.6 + .4*pu); p.scale.setScalar(1 + .12*pu);
        }
      });
      if (k === 0 && goal === 0 && !Object.keys(items).some(function(id){ return items[id].k > 0 && items[id].goal; }) ){ Object.keys(items).forEach(function(id){ items[id].main.visible = false; if (items[id].cur) items[id].cur.visible = false; }); raf = 0; return; }
      raf = requestAnimationFrame(step);
    }
    return { set:set, show:show, dispose:function(){ cancelAnimationFrame(raf); raf = 0; Object.keys(items).forEach(drop); B.scene.remove(root); } };
  }
  window.UnitMarks = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
