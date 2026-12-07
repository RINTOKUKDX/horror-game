// 移動の下見（MovePreview）
// 移動で行き先のマスを押した時に「そこへ行ったらどうなるか」を見せる部品。描くのは3D盤（Board3D）の scene と、画面の上の小さな飾り。
//   ・半透明のキャラ（3D盤の ghost）がそのマスに立つ
//   ・通る道を点線で（足元を流れる金の点）
//   ・その地点での残り行動P（キャラの下に小さな札）
//   ・近接の攻撃範囲（赤い塗り）と長物（槍など・2マス先）の範囲（青い塗り）。持っていない武器の範囲は出さない
//   ・射線（部品 AimMarks）：通る敵は赤い線と輪と「62%」、通らない敵は灰色の点線と×。投擲（山なり）と狙撃（直線）をスイッチで切り替え
//     どちらか片方しか持っていなければスイッチは出さない
//   ・画面の下の端に1行の説明、右下に「やめる」「移動する」
// すべてフェードで出て、フェードで消える。どのマスへ行けるか・射線が通るか・確率は、ページが計算して渡す（この部品は見せるだけ）。
//
//   var mp = MovePreview.create({ board:b, parent:stage, sound:function(kind){…} });
//   mp.show({
//     unit:{ id, c, r }, to:{ c, r }, path:[[c,r],...], left:残りP,
//     melee:1（近接の届くマス。0 で出さない）, reach:2（長物の届くマス。1以下で出さない）,
//     aims:{ shoot:[AimMarks の目標…] | null, throw:[…] | null },   目標の label に '62%' などを入れて渡す
//     mode:'shoot'|'throw'（最初にどちらを見せるか）, buttons:true（false で「やめる」「移動する」を出さない＝敵の手番）,
//     go:function(){ 移動するが押された }, cancel:function(){ やめるが押された }
//   })
//   mp.hide()   mp.shown() → true/false
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    melee: 0xff4632, meleeA: .38,     // 近接の範囲：色・濃さ
    reach: 0x5a96ff, reachA: .3,      // 長物（2マス先）の範囲
    dest: 0x9be8ff, destA: .3,        // 行き先のマス
    path: 0xffe08a, dot: .09, gap: .28, flow: .8,   // 道の点：色・大きさ（マス）・間・流れる速さ（マス/秒）
    lift: .04,                        // 床から浮かせる高さ（マス）
    fade: 6,
    names: { melee:'近接', reach:'長物', line:'射線', block:'さえぎられる', shoot:'狙撃', throw:'投擲' }
  };
  var css = ''
    + '.mpv{position:absolute;z-index:40;transition:opacity .3s ease;opacity:0;pointer-events:none}.mpv.on{opacity:1}.mpv.on.tap{pointer-events:auto}'
    + '.mpv-p{transform:translate(-50%,0);padding:1px 10px;border-radius:14px;background:rgba(18,15,14,.88);border:1px solid #c9a34a;color:#ffe2a0;font-size:13px;white-space:nowrap;box-shadow:0 0 8px rgba(201,163,74,.5)}'
    + '.mpv-p b{font-size:18px;color:#fff3c8;margin:0 1px}'
    + '.mpv-leg{left:50%;bottom:4px;transform:translateX(-50%);font-size:11px;color:#ddd;background:rgba(0,0,0,.55);padding:2px 10px;border-radius:5px;white-space:nowrap}'
    + '.mpv-leg i{display:inline-block;width:12px;height:9px;margin:0 4px 0 8px;vertical-align:middle}.mpv-leg i:first-child{margin-left:0}'
    + '.mpv-btns{right:14px;bottom:14px;display:flex;gap:8px}'
    + '.mpv-btns button{font:inherit;padding:8px 18px;border-radius:6px;background:rgba(18,15,14,.92);border:1px solid #c9a34a;color:#ffe2a0;font-size:16px;box-shadow:0 0 8px rgba(201,163,74,.45)}'
    + '.mpv-btns button.go{font-size:19px;padding:9px 26px;background:linear-gradient(#5a4320,#2a1e0e);color:#fff1c4}.mpv-btns button:active{transform:scale(.95)}'
    + '.mpv-tog{right:14px;bottom:66px;display:flex;align-items:center;gap:8px;padding:5px 10px;border-radius:22px;background:rgba(18,15,14,.92);border:1px solid #c9a34a;box-shadow:0 0 8px rgba(201,163,74,.4)}'
    + '.mpv-tog span{font-size:14px;color:#7d6a4a;transition:color .2s,text-shadow .2s}.mpv-tog span.on{color:#ffe2a0;text-shadow:0 0 6px rgba(255,210,120,.7)}'
    + '.mpv-sw{position:relative;width:46px;height:24px;border-radius:12px;background:linear-gradient(#2a2118,#3d301e);border:1px solid #8a6d36;box-shadow:inset 0 1px 4px rgba(0,0,0,.7)}'
    + '.mpv-sw i{position:absolute;top:2px;left:24px;width:18px;height:18px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff2c4,#c9a34a 60%,#7a5a22);box-shadow:0 1px 3px rgba(0,0,0,.6),0 0 6px rgba(255,210,120,.6);transition:left .2s ease}'
    + '.mpv-sw.l i{left:2px}';

  function create(o){
    var B = o.board, T = B.THREE, D = Object.assign({}, DEFAULTS, o.opt || {}), parent = o.parent || document.body;
    if (!document.getElementById('mpvCss')){ var st = document.createElement('style'); st.id = 'mpvCss'; st.textContent = css; document.head.appendChild(st); }
    var root = new T.Group(); root.renderOrder = 4; B.scene.add(root);
    var mats = [], k = 0, goal = 0, raf = 0, last = 0, dots = null, cur = null, mode = 'shoot', AIM = window.AimMarks ? AimMarks.create({ board:B }) : null;
    function div(cls, html){ var e = document.createElement('div'); e.className = 'mpv ' + cls; if (html) e.innerHTML = html; parent.appendChild(e); return e; }
    var tagP = div('mpv-p'), leg = div('mpv-leg'), btns = div('mpv-btns tap', '<button class="no">やめる</button><button class="go">移動する</button>'),
      tog = div('mpv-tog tap', '<span class="t">' + D.names.throw + '</span><span class="mpv-sw"><i></i></span><span class="s">' + D.names.shoot + '</span>');
    [btns, tog].forEach(function(e){ e.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); }); });
    btns.querySelector('.go').onclick = function(ev){ ev.stopPropagation(); if (!cur) return; var f = cur.go; snd('go'); hide(); if (f) f(); };
    btns.querySelector('.no').onclick = function(ev){ ev.stopPropagation(); if (!cur) return; var f = cur.cancel; snd('no'); hide(); if (f) f(); };
    tog.onclick = function(ev){ ev.stopPropagation(); if (!cur) return; mode = mode === 'shoot' ? 'throw' : 'shoot'; snd('mode'); drawAim(); paintTog(); };
    function snd(kd){ if (o.sound) o.sound(kd); }
    function mat(col, a){ var m = new T.MeshBasicMaterial({ color:col, transparent:true, opacity:0, depthWrite:false, side:T.DoubleSide, fog:false }); m.userData.a = a; mats.push(m); return m; }
    function clear(){ while (root.children.length){ var ch = root.children.pop(); if (ch.geometry) ch.geometry.dispose(); } mats.forEach(function(m){ m.dispose(); }); mats = []; dots = null; }
    function w(c, r, h){ var p = B.cellWorld(c, r, h || 0); return new T.Vector3(p.x, p.y, p.z); }
    function tile(c, r, col, a){ var m = new T.Mesh(new T.PlaneGeometry(.92, .92), mat(col, a)); m.rotation.x = -Math.PI/2; m.position.copy(w(c, r, D.lift)); m.renderOrder = 4; root.add(m); }
    // 道：足元に小さな光の点を並べて、行き先へ流す
    function pathDots(from, path){
      var pts = [w(from.c, from.r, D.lift + .02)].concat(path.map(function(p){ return w(p[0], p[1], D.lift + .02); }));
      if (pts.length < 2) return;
      var curve = new T.CurvePath(); for (var i=1;i<pts.length;i++) curve.add(new T.LineCurve3(pts[i-1], pts[i]));
      var len = curve.getLength(), n = Math.max(2, Math.floor(len / D.gap)), geo = new T.SphereGeometry(D.dot, 8, 6), m = mat(D.path, 1), list = [];
      for (var j=0;j<n;j++){ var d = new T.Mesh(geo, m); d.renderOrder = 5; root.add(d); list.push(d); }
      dots = { curve:curve, list:list, len:len };
    }
    function ring(u, n){ var out = []; for (var dy=-n; dy<=n; dy++) for (var dx=-n; dx<=n; dx++){ if (Math.max(Math.abs(dx), Math.abs(dy)) === n) out.push([u.c+dx, u.r+dy]); } return out; }
    function drawAim(){
      if (!AIM || !cur) return; var a = cur.aims || {}, list = a[mode];
      if (!list || !list.length){ AIM.hide(); return; }
      AIM.show(cur.to, list, { arc:mode === 'throw' });
    }
    function paintTog(){ var sw = tog.querySelector('.mpv-sw'); sw.classList.toggle('l', mode === 'throw'); tog.querySelector('.t').classList.toggle('on', mode === 'throw'); tog.querySelector('.s').classList.toggle('on', mode === 'shoot'); }
    function show(s){
      clear(); cur = s; goal = 1;
      var to = s.to, a = s.aims || {}, hasS = !!(a.shoot && a.shoot.length), hasT = !!(a.throw && a.throw.length);
      mode = s.mode || (hasS ? 'shoot' : 'throw'); if (mode === 'shoot' && !hasS && hasT) mode = 'throw'; if (mode === 'throw' && !hasT && hasS) mode = 'shoot';
      if (s.reach > 1) for (var n=2; n<=s.reach; n++) ring(to, n).forEach(function(p){ tile(p[0], p[1], D.reach, D.reachA); });
      if (s.melee > 0) ring(to, 1).forEach(function(p){ tile(p[0], p[1], D.melee, D.meleeA); });
      tile(to.c, to.r, D.dest, D.destA);
      pathDots(s.unit, s.path || []);
      if (B.ghost) B.ghost(s.unit.id, to.c, to.r, { dir:s.dir });
      drawAim();
      tagP.innerHTML = '残り <b>' + s.left + '</b>P';
      var lg = []; if (s.melee > 0) lg.push('<i style="background:rgba(255,70,50,.75)"></i>' + D.names.melee); if (s.reach > 1) lg.push('<i style="background:rgba(90,150,255,.75)"></i>' + D.names.reach);
      if (hasS || hasT) lg.push('<i style="background:#ff4a3a;height:3px"></i>' + D.names.line + '　<span style="color:#ff6a5a">×</span>' + D.names.block);
      leg.innerHTML = lg.join(''); leg.style.display = lg.length ? '' : 'none';
      [tagP, leg].forEach(function(e){ e.classList.add('on'); });
      btns.classList.toggle('on', s.buttons !== false); tog.classList.toggle('on', s.buttons !== false && hasS && hasT); paintTog();
      if (!raf){ last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function hide(){
      if (!cur && goal === 0) return; cur = null; goal = 0;
      if (B.ghost) B.ghost(null); if (AIM) AIM.hide();
      [tagP, leg, btns, tog].forEach(function(e){ e.classList.remove('on'); });
      if (!raf){ last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    var tmp = new T.Vector3();
    function tick(now){
      var dt = Math.min(.05, (now - last)/1000); last = now;
      k += (goal - k) * (1 - Math.exp(-D.fade*dt)); if (Math.abs(goal - k) < .01) k = goal;
      mats.forEach(function(m){ m.opacity = k * m.userData.a; });
      if (dots){ var t = now/1000*D.flow, sp = dots.len / dots.list.length; dots.list.forEach(function(d, i){ var u = ((i*sp + t) % dots.len) / dots.len; dots.curve.getPoint(u, d.position); var e = Math.min(1, u*6, (1-u)*6); d.scale.setScalar(.5 + .5*e); }); }
      if (cur){ tmp.copy(w(cur.to.c, cur.to.r, 0)).project(B.camera); var cv = B.renderer.domElement, rc = cv.getBoundingClientRect(), pr = parent.getBoundingClientRect();
        tagP.style.left = ((tmp.x + 1)/2*rc.width + rc.left - pr.left) + 'px'; tagP.style.top = ((1 - tmp.y)/2*rc.height + rc.top - pr.top + 10) + 'px'; }
      if (goal === 0 && k === 0){ clear(); raf = 0; return; }
      raf = requestAnimationFrame(tick);
    }
    return { show:show, hide:hide, shown:function(){ return !!cur; } };
  }
  window.MovePreview = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
