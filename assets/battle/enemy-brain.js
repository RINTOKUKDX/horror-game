// 敵の考え（EnemyBrain）
// 敵の手番で「次に何をするか」を1手ずつ決めるだけの部品（計算だけ。動かすのは手番の流れ BattleTurns）。
// 敵も味方と同じ行動Pを持ち、Pが残る限り「攻撃できるなら攻撃」「できなければ攻撃できる所へ動く」をくり返して、本気で倒しに来る。
//   ・狙う相手：倒しやすい（HPの残りが少ない）→ 近い の順。庇っている味方がいれば、その味方が受ける（ページの coverOf）
//   ・攻撃できる所が今の行動Pで届くなら、攻撃のPを残せる一番近い所へ。銃を持つ敵は物陰の隣・仲間が射線に入らない所を好む
//   ・届かなければ、全部のPを使って一番近づける所へ（銃の敵は物陰を伝う）
//   ・何もできなければ手番を終える
//
//   var act = EnemyBrain.next({
//     me:{ c, r, ranged }, pts:残りP, atkP:攻撃1回のP, foes:[{ c, r, hp, hpMax, ... }],
//     cells:function(P){ return [{ c, r, path, cost }]; }   今のPで行ける所（今いる所は含めない）
//     canHit:function(from{c,r}, foe){ return true/false; } その場所から攻撃が届くか（近接は距離、銃は距離と射線）
//     score:function(from{c,r}, foe){ return 小さいほど良い数; }   省略可。場所の好み（物陰・射線の仲間など）
//     dist:function(a, b){ return マス; }
//   })
//   → { kind:'attack', target } | { kind:'move', cell:{ c, r, path, cost }, target } | { kind:'end' }
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    hpWeight: 6,     // 相手のHPの残り（割合）を、どれだけ重く見るか（大きいほど弱った相手を狙う）
    distWeight: 1,   // 相手までの遠さを、どれだけ重く見るか
    moveWeight: .4   // 動くPの多さを、どれだけ嫌うか
  };
  function next(o){
    var D = Object.assign({}, DEFAULTS, o.rule || {}), me = o.me, foes = (o.foes || []).filter(function(f){ return f.hp > 0; });
    if (!foes.length) return { kind:'end' };
    function prio(f){ return (f.hp / Math.max(1, f.hpMax || f.hp)) * D.hpWeight + o.dist(me, f) * D.distWeight; }
    function bestFrom(p){ var b = null, bs = 1e9; foes.forEach(function(f){ if (!o.canHit(p, f)) return; var s = prio(f) + (o.score ? o.score(p, f) : 0); if (s < bs){ bs = s; b = f; } }); return b ? { t:b, s:bs } : null; }
    // 1) 今いる所から攻撃できるなら攻撃
    if (o.pts >= o.atkP){ var h = bestFrom(me); if (h) return { kind:'attack', target:h.t }; }
    var cells = o.cells(o.pts) || [];
    // 2) 攻撃のPを残して、攻撃できる所へ
    if (o.pts >= o.atkP){
      var best = null, bs = 1e9;
      cells.forEach(function(cl){ if (cl.cost + o.atkP > o.pts) return; var h2 = bestFrom(cl); if (!h2) return; var s = h2.s + cl.cost * D.moveWeight; if (s < bs){ bs = s; best = { cell:cl, t:h2.t }; } });
      if (best) return { kind:'move', cell:best.cell, target:best.t };
    }
    // 3) 届かない：一番狙いたい相手へ、できるだけ近づく（今より近づけなければ終わり）
    var goal = foes.slice().sort(function(a, b){ return prio(a) - prio(b); })[0], d0 = o.dist(me, goal), near = null, nd = d0, ns = 1e9;
    cells.forEach(function(cl){ var d = o.dist(cl, goal), s = d * 10 + (o.score ? o.score(cl, goal) : 0) + cl.cost * D.moveWeight; if (d < d0 && (d < nd || (d === nd && s < ns))){ nd = d; ns = s; near = cl; } });
    if (near) return { kind:'move', cell:near, target:null };
    return { kind:'end' };
  }
  window.EnemyBrain = { VERSION:VERSION, DEFAULTS:DEFAULTS, next:next };
})();
