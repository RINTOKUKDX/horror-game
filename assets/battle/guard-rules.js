// 構えのルール（GuardRules）
// 行動の輪の「隠れる」「防御」「庇う」の決まりを計算するだけの部品。見せ方も手番の流れも知らない。
// 構えは unit.stance に 'hide'|'defend'|'cover' を書く。次の自分の手番が来たら clear する（手番の流れ BattleTurns が呼ぶ）。
//
//   隠れる：障害物の隣で、その場にしゃがむ。しゃがんでいる間は1段の障害物でも射線をさえぎる
//   防御  ：受けるダメージが半分
//   庇う  ：受けるダメージが半分＋当たり判定が自分のまわり3×3（9マス）。その中の味方への攻撃は自分が受ける。敵は3×3を通れない
//
//   GuardRules.items(隣に障害物があるか) → 行動の輪の項目（隠れる／防御［防御・庇う］）
//   GuardRules.set(u, 構え)  clear(u)  name(構え) → '隠れる' など
//   GuardRules.reduce(u, ダメージ) → 構えで減らしたダメージ
//   GuardRules.coverOf(units, u) → u を庇っている味方（いなければ null）
//   GuardRules.inZone(p, c, r) → そのマスが p の庇う範囲か
//   GuardRules.blocksMove(units, u, c, r) → u（動く人）にとって、そのマスが相手の庇う範囲でふさがれているか
//   GuardRules.hitDist(a, t) → a から t の当たり判定までの距離（マス）
//   GuardRules.seeNeed(t) → t を射線がさえぎるのに要る段の差（しゃがんでいると小さくなる）
(function(){
  var VERSION = '1.0.0';

  // 数値はここに集める
  var DEFAULTS = {
    cost: 2,          // 隠れる・防御・庇うの行動P（選ぶと手番が終わる）
    cut: .5,          // 防御・庇うのダメージの倍率（半分。端数は切り上げ）
    coverRad: 1,      // 庇う範囲（自分から何マス。1＝3×3）
    see: 2,           // 射線をさえぎる段の差（ふだん）
    seeHide: 1        // しゃがんでいる時
  };
  var NAMES = { hide:'隠れる', defend:'防御', cover:'庇う' };

  function items(nextToCover){
    var c = DEFAULTS.cost;
    if (nextToCover) return { id:'hide', label:'隠れる', icon:'hide', cost:c };
    return { id:'guard', label:'防御', icon:'guard', cost:c, children:[
      { id:'defend', label:'防御', icon:'guard', cost:c },
      { id:'cover',  label:'庇う', icon:'cover', cost:c } ] };
  }
  function set(u, k){ u.stance = k; }
  function clear(u){ var k = u.stance; u.stance = null; return k; }
  function name(k){ return NAMES[k] || ''; }
  function reduce(u, dmg){ return (u.stance==='defend' || u.stance==='cover') ? Math.ceil(dmg*DEFAULTS.cut) : dmg; }
  function cheb(a, c, r){ return Math.max(Math.abs(a.c-c), Math.abs(a.r-r)); }
  function inZone(p, c, r){ return !!p && p.stance==='cover' && p.hp > 0 && cheb(p, c, r) <= DEFAULTS.coverRad; }
  function coverOf(units, u){
    for (var i=0;i<units.length;i++){ var p = units[i];
      if (p!==u && p.side===u.side && inZone(p, u.c, u.r)) return p; }
    return null;
  }
  function blocksMove(units, u, c, r){
    for (var i=0;i<units.length;i++){ var p = units[i];
      if (p.side!==u.side && inZone(p, c, r) && !inZone(p, u.c, u.r)) return true; }   // すでに中にいる時は出られる
    return false;
  }
  function hitDist(a, t){ var d = cheb(a, t.c, t.r); return t.stance==='cover' ? Math.max(0, d - DEFAULTS.coverRad) : d; }
  function seeNeed(t){ return t && t.stance==='hide' ? DEFAULTS.seeHide : DEFAULTS.see; }

  window.GuardRules = { VERSION:VERSION, DEFAULTS:DEFAULTS, items:items, set:set, clear:clear, name:name, reduce:reduce,
    coverOf:coverOf, inZone:inZone, blocksMove:blocksMove, hitDist:hitDist, seeNeed:seeNeed };
})();
