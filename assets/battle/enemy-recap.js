// 敵の行動の振り返り（EnemyRecap）
// 敵の手番が終わったあと、真上の画面で「どこを通って動いたか」「飛び道具を撃ったならその軌跡」を見せ、画面をタップするまで次へ進めない部品。
//   動いた道：出発の所から行き先まで、線が伸びていく（点＋矢印）。出発＝輪・行き先＝矢印
//   飛び道具：撃った所から狙った相手まで、赤い点線が流れる＋着いた所に赤い輪
//   下に「敵の名前の動き ／ 画面をタップで次へ」。タップするとフェードで消えて Promise が終わる。
//   すべてフェードで出て、フェードで消える。カメラはページ側（真上）。
//
// 使い方（ページ側）
//   <script src="../assets/battle/enemy-recap.js"></script>
//   var rc = EnemyRecap.create({ board:b, parent:画面の要素 });
//   await rc.play('名前', { from:{c,r}, steps:[ [[c,r],…], … ], shots:[ { from:{c,r}, to:{c,r} }, … ] })   // タップされると解ける
//   rc.cancel()   // 途中で消す
// 1マス＝長さ1。数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    path: 0xffa23c, shot: 0xff3030, start: 0xffffff,
    width: .13,        // 道の線の太さ（マス）
    draw: 1.1,         // 道が伸びる時間（秒）
    gap: .35,          // 道が伸びたあと、撃った軌跡が出るまで（秒）
    dash: .22, space: .2, flow: 1.6,   // 点線の長さ・すき間・流れる速さ（マス/秒）
    chest: 1.0,        // 軌跡の高さ（マス）
    fade: 5,           // 出る・消える速さ
    lock: .6           // 出てからタップを受けるまで（秒）。押しっぱなしで飛ばさない
  };
  function create(o){
    var B = o.board, T = B.THREE, D = Object.assign({}, DEFAULTS, o.opt || {}), host = o.parent || document.body;
    var root = new T.Group(); B.scene.add(root);
    var mats = [], cur = null, raf = 0;
    var label = document.createElement('div');
    label.style.cssText = 'position:absolute;left:50%;bottom:6%;transform:translateX(-50%);padding:8px 20px;border-radius:999px;background:rgba(10,8,6,.72);border:1px solid rgba(255,210,120,.6);color:#ffe6b0;font:600 15px/1.4 serif;letter-spacing:.06em;opacity:0;transition:opacity .35s;pointer-events:none;z-index:60;white-space:pre;text-align:center';
    host.appendChild(label);
    var tap = document.createElement('div');
    tap.style.cssText = 'position:absolute;inset:0;z-index:59;display:none;touch-action:none;pointer-events:none';
    host.appendChild(tap);
    function mat(col, dt){ var m = new T.MeshBasicMaterial({ color:col, transparent:true, opacity:0, depthWrite:false, depthTest:false, fog:false, side:T.DoubleSide }); mats.push(m); return m; }
    function pt(c, r, h){ var w = B.cellWorld(c, r, h || 0); return new T.Vector3(w.x, w.y + (h ? 0 : .08), w.z); }
    function disc(col, rad, ring){ var g = ring ? new T.RingGeometry(rad*.72, rad, 32) : new T.CircleGeometry(rad, 24), m = new T.Mesh(g, mat(col)); m.rotation.x = -Math.PI/2; m.renderOrder = 7; root.add(m); return m; }
    function arrow(col, size){ var m = new T.Mesh(new T.ConeGeometry(size*.6, size*1.5, 3), mat(col)); m.renderOrder = 8; root.add(m); return m; }
    function clear(){ while (root.children.length) root.remove(root.children[0]); mats.forEach(function(m){ m.dispose(); }); mats = []; }

    function play(name, rec){
      cancel();
      return new Promise(function(resolve){
        var pts = [], segs = [], total = 0, shots = [];
        var p0 = pt(rec.from.c, rec.from.r); pts.push(p0);
        (rec.steps || []).forEach(function(path){ (path || []).forEach(function(q){ var p = pt(q[0], q[1]); if (p.distanceTo(pts[pts.length-1]) > .01) pts.push(p); }); });
        for (var i = 1; i < pts.length; i++){ var len = pts[i].distanceTo(pts[i-1]); segs.push({ a:pts[i-1], b:pts[i], len:len, at:total }); total += len; }
        var bars = segs.map(function(s){ var m = new T.Mesh(new T.PlaneGeometry(1, D.width), mat(D.path)); m.rotation.x = -Math.PI/2; m.renderOrder = 7; m.visible = false; root.add(m); return m; });
        var dots = pts.map(function(p){ var d = disc(D.path, D.width*.9); d.position.copy(p); d.visible = false; return d; });
        var startRing = disc(D.start, .42, true); startRing.position.copy(p0);
        var head = pts.length > 1 ? arrow(D.path, .32) : null;
        (rec.shots || []).forEach(function(s){
          var a = pt(s.from.c, s.from.r, D.chest), b = pt(s.to.c, s.to.r, D.chest), len = a.distanceTo(b);
          var n = Math.max(2, Math.floor(len/(D.dash + D.space))), geo = new T.BoxGeometry(D.dash, .06, .06), m = mat(D.shot), list = [];
          for (var k = 0; k < n; k++){ var d = new T.Mesh(geo, m); d.renderOrder = 8; root.add(d); list.push(d); }
          var hit = disc(D.shot, .5, true); hit.position.set(b.x, b.y - D.chest + .1, b.z);
          var hit2 = disc(D.shot, .2); hit2.position.copy(hit.position);
          var from = disc(D.shot, .25, true); from.position.set(a.x, a.y - D.chest + .1, a.z);
          shots.push({ a:a, b:b, len:len, n:n, list:list, m:m, hit:hit, hit2:hit2, from:from });
        });
        
        tap.style.display = 'block';
        var t0 = performance.now(), last = t0, k = 0, goal = 1, done = false, ready = false;
        cur = { cancel:function(){ finish(true); } };
        function finish(now){ if (done) return; done = true; goal = 0; label.style.opacity = '0'; tap.style.display = 'none'; document.removeEventListener('pointerdown', onTap, true); tap.onpointerdown = null; if (now){ clear(); cancelAnimationFrame(raf); raf = 0; cur = null; } resolve(); }
        // 画面のどこを押しても次へ（ボタンは除く＝ボタンはそのまま働く）
        function onTap(e){ if (e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,[role=button],.spBtn,.spWrap,.spPanel')) return; if (!ready) return; e.preventDefault(); e.stopPropagation(); finish(false); }
        document.addEventListener('pointerdown', onTap, true);
        function step(nowT){
          var dt = Math.min(.05, (nowT - last)/1000); last = nowT; var t = (nowT - t0)/1000; ready = t > D.lock;
          k += (goal - k)*(1 - Math.exp(-D.fade*dt)); if (Math.abs(k - goal) < .01) k = goal;
          if (goal === 0 && k === 0){ clear(); raf = 0; cur = null; return; }
          var prog = Math.min(1, t/D.draw), reach = prog*total;
          segs.forEach(function(s, i){ var f = Math.max(0, Math.min(1, (reach - s.at)/(s.len || 1))), m = bars[i];
            m.visible = f > 0; if (!m.visible) return;
            var e = s.a.clone().lerp(s.b, f), mid = s.a.clone().add(e).multiplyScalar(.5), dir = e.clone().sub(s.a);
            m.position.copy(mid); m.scale.set(Math.max(.001, dir.length()), 1, 1); m.rotation.z = -Math.atan2(dir.z, dir.x); m.material.opacity = k*.9; });
          dots.forEach(function(d, i){ var at = i ? segs[i-1].at + segs[i-1].len : 0; d.visible = reach >= at - .001; d.material.opacity = k; });
          startRing.material.opacity = k*(.7 + .3*Math.sin(t*4));
          if (head){ var hp = reach, seg = segs[segs.length-1]; for (var q = 0; q < segs.length; q++){ if (hp <= segs[q].at + segs[q].len){ seg = segs[q]; break; } }
            var f2 = Math.max(0, Math.min(1, (hp - seg.at)/(seg.len || 1))), e2 = seg.a.clone().lerp(seg.b, f2), dr = seg.b.clone().sub(seg.a);
            head.position.set(e2.x, e2.y + .02, e2.z); dr.y = 0; if (dr.lengthSq() > 0) head.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dr.normalize());
            head.material.opacity = k; }
          var ts = t - D.draw - D.gap, sf = Math.max(0, Math.min(1, ts/.5));
          shots.forEach(function(s){ var dir = s.b.clone().sub(s.a).normalize(), yaw = Math.atan2(-dir.z, dir.x);
            s.list.forEach(function(d, i){ var u = (((i*(D.dash + D.space) + t*D.flow) % (s.n*(D.dash + D.space))) / (s.n*(D.dash + D.space))); d.position.copy(s.a).lerp(s.b, u); d.rotation.y = yaw; d.visible = sf > 0; });
            s.m.opacity = k*sf; var pu = .5 + .5*Math.sin(t*5);
            [s.hit, s.hit2, s.from].forEach(function(x){ x.visible = sf > 0; x.material.opacity = k*sf*(.6 + .4*pu); }); });
          raf = requestAnimationFrame(step);
        }
        raf = requestAnimationFrame(step);
      });
    }
    function cancel(){ if (cur) cur.cancel(); }
    return { play:play, cancel:cancel, dispose:function(){ cancel(); clear(); B.scene.remove(root); label.remove(); tap.remove(); } };
  }
  window.EnemyRecap = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
