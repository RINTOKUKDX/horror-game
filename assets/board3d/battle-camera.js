// 戦闘のカメラ（BattleCamera）
// ターン制の戦闘で「カメラをどう動かすか」だけを決める部品。描くのは3D盤（Board3D）。
// 決まり（ターン制ゲームの作り方の資料より）：
//   1. 動かしすぎない：映したい物がもう画面の内側に見えていれば、カメラは動かさない（行ったり来たりしない）
//   2. 画角（角度・距離）は戦闘中ずっと同じ。寄ったり引いたりを繰り返さない
//   3. 動かす時は、映したい物（動く人と相手・行き先）をまとめて1つの画面に入れる
//   4. 攻撃は同じ画面のまま見せる（別の画面に切り替えない）
//   5. 回すのはプレイヤーの指で（3D盤の操作）。部品からは回さない
//
//   var cam = BattleCamera.create({ board:b, view:{ tilt, yaw, dist } });
//   cam.show([{ c, r }, ...])        これらが画面の内側に入るようにする（入っていれば何もしない）
//   cam.show(list, true)             入っていても、まん中に寄せる
//   cam.reset(view)                  画角を決め直す（マップを変えた時）
(function(){
  var VERSION = '1.0.0';

  var DEFAULTS = {
    safe: { l:.28, r:.16, t:.16, b:.22 },   // 画面の内側とみなす範囲（端からの割合）。この外に出たらカメラを動かす。左は行動の輪があるので広め
    head: 1.6                               // 頭の高さ（マス）。足元と頭の両方が内側にあれば「見えている」
  };

  function create(o){
    var B = o.board, S = Object.assign({}, DEFAULTS.safe, o.safe || {}), H = o.head || DEFAULTS.head;
    function inside(p, w, h){ return p && p.x >= w*S.l && p.x <= w*(1-S.r) && p.y >= h*S.t && p.y <= h*(1-S.b); }
    function seen(list){
      var cv = B.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight;
      return list.every(function(q){ return inside(B.cellScreen(q.c, q.r, 0), w, h) && inside(B.cellScreen(q.c, q.r, H), w, h); });
    }
    function show(list, force){
      list = list.filter(Boolean); if (!list.length) return;
      if (!force && seen(list)) return;
      var c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9;
      list.forEach(function(q){ c0 = Math.min(c0, q.c); c1 = Math.max(c1, q.c); r0 = Math.min(r0, q.r); r1 = Math.max(r1, q.r); });
      B.focus((c0 + c1)/2, (r0 + r1)/2);
    }
    function reset(v){ if (v) B.view(v); }
    reset(o.view);
    return { show:show, reset:reset, seen:seen };
  }

  window.BattleCamera = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
