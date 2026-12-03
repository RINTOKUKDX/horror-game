// 戦闘のカメラ（BattleCamera）
// ターン制の戦闘で「カメラをどう動かすか」だけを決める部品。描くのは3D盤（Board3D）。
// 場面ごとの画角（きんきんさんの指定）：
//   overview  何も選んでいない時：俯瞰でマップ全体
//   closeUp   行動・技能を選んでいる時：キャラに寄って、メニューの反対側にキャラを置き、ジワッとキャラの周りを回る
//   top       移動を選んでいる時：真上に近い角度から（動けるマスを光らせるのは3D盤の markCells）
//   show      攻撃などの動き：関わる人が見えていれば動かさない。見えなければまとめて映す（行ったり来たりしない）
// 回すのはプレイヤーの指でも（3D盤の操作）。寄りの時だけ部品がゆっくり回す。
//
//   var cam = BattleCamera.create({ board:b, cols, rows, view:{ tilt, dist } });
//   cam.overview()   cam.closeUp(u, 'left'|'right')   cam.top(u)   cam.show([{ c, r }, ...])   cam.setMap(cols, rows, view)
(function(){
  var VERSION = '2.0.0';

  // 数値はここに集める
  var DEFAULTS = {
    safe: { l:.28, r:.16, t:.16, b:.22 },   // show：画面の内側とみなす範囲（端からの割合）
    head: 1.6,                              // 頭の高さ（マス）
    overview: { tilt:62, fit:1.0 },        // 全体：角度・余白（大きいほど引く）
    closeUp: { tilt:16, dist:4.6, lookY:.55, side:1.25, spin:5 },   // 寄り：角度・距離・見る高さ・キャラを横へずらす量（マス）・回る速さ（度/秒）
    top: { tilt:82, dist:11 }               // 真上：角度・距離
  };

  function create(o){
    var B = o.board, D = DEFAULTS, S = Object.assign({}, D.safe, o.safe || {}), H = o.head || D.head;
    var cols = o.cols || 10, rows = o.rows || 10, base = o.view || { tilt:56, dist:12 }, mode = '', orbit = null, raf = 0;

    function stopOrbit(){ orbit = null; cancelAnimationFrame(raf); }
    function aspect(){ var cv = B.renderer.domElement; return (cv.clientWidth || 1) / (cv.clientHeight || 1); }

    // 何も選んでいない時：マップ全体
    function overview(){
      stopOrbit(); mode = 'overview';
      var fov = B.camera.fov*Math.PI/180, t = D.overview.tilt*Math.PI/180, tan = Math.tan(fov/2);
      var dz = rows*Math.sin(t)/2 / tan, dx = cols/2 / (tan*aspect());   // 縦と横の両方が入る距離
      B.focus((cols-1)/2, (rows-1)/2); B.view({ tilt:D.overview.tilt, dist:Math.max(dz, dx)*D.overview.fit });
    }
    // 選んでいる時：キャラに寄って、ゆっくり回る。side＝キャラを置く側（メニューの反対）
    function closeUp(u, side){
      stopOrbit(); mode = 'closeUp';
      var C = D.closeUp, k = side === 'left' ? 1 : -1, yaw = B.yaw(), last = performance.now(), me = {};
      orbit = me;
      (function f(){
        if (orbit !== me) return;
        var now = performance.now(), dt = Math.min(.05, (now - last)/1000); last = now;
        yaw += C.spin*dt; var y = yaw*Math.PI/180;
        // 画面の右向き＝(cos y, -sin y)。見る所をキャラから右へずらすと、キャラは画面の左に来る
        B.focus(u.c + Math.cos(y)*C.side*k, u.r - Math.sin(y)*C.side*k);
        B.view({ tilt:C.tilt, dist:C.dist, yaw:yaw, lookY:C.lookY });
        raf = requestAnimationFrame(f);
      })();
    }
    // 移動を選んでいる時：真上に近い角度
    function top(u){ stopOrbit(); mode = 'top'; B.focus(u.c, u.r); B.view({ tilt:D.top.tilt, dist:D.top.dist }); }

    // 動きを見せる時：見えていれば動かさない
    function inside(p, w, h){ return p && p.x >= w*S.l && p.x <= w*(1-S.r) && p.y >= h*S.t && p.y <= h*(1-S.b); }
    function seen(list){
      var cv = B.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight;
      return list.every(function(q){ return inside(B.cellScreen(q.c, q.r, 0), w, h) && inside(B.cellScreen(q.c, q.r, H), w, h); });
    }
    function show(list, force){
      list = list.filter(Boolean); if (!list.length) return;
      if (mode !== 'show'){ stopOrbit(); B.view({ tilt:base.tilt, dist:base.dist }); mode = 'show'; force = true; }   // 全体・寄り・真上から、動きを見せるいつもの画角へ
      if (!force && seen(list)) return;
      var c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9;
      list.forEach(function(q){ c0 = Math.min(c0, q.c); c1 = Math.max(c1, q.c); r0 = Math.min(r0, q.r); r1 = Math.max(r1, q.r); });
      B.focus((c0 + c1)/2, (r0 + r1)/2);
    }
    function setMap(c, r, v){ cols = c; rows = r; if (v) base = v; }

    return { overview:overview, closeUp:closeUp, top:top, show:show, setMap:setMap, seen:seen, mode:function(){ return mode; }, stop:stopOrbit };
  }

  window.BattleCamera = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
