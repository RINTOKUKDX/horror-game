// 射線の判定（LineOfFire）  計算だけの部品。描くのは AimMarks、使うのはページ側
//   撃つ人の胸 → 相手の胸 の線（投擲は山なりの線）が、壁や箱にぶつかるかで「狙える／狙えない」を決める。
//   見た目の点線と同じ線で調べるので、「線は通って見えるのに×」が起きない。
//   距離が遠いと成功率に −（線の色も変わる）、相手より高い所からだと ＋。投擲は高い所からだとダメージにも ＋。
//   投擲は近い相手ほど低い山、遠い相手ほど高い山。物にぶつかる時は、もっと高い山で越えられるか試す。
//
// 使い方（ページ側）
//   var lof = LineOfFire.create({
//     stand:function(c, r){ return 立つ所の高さ（3Dの高さ・マス）; },
//     solid:function(c, r){ return そのマスでさえぎる物のてっぺんの高さ（3Dの高さ・マス）; } });
//   var L = lof.check({ c, r }, { c, r, hide:true }, { arc:true });   arc＝投擲（山なり）
//   L → { ok, cut（ぶつかる所。線の何割か）, block:{c,r}, lift（山の高さ）, dist, band（距離の段階）, color,
//         rate（成功率に足す%）, dmg（ダメージに足す数）, note:['遠い −10%', '高所 +10%'], label:'−10%' }
// 1マス＝長さ1。数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.1';
  var DEFAULTS = {
    lvH: .5,              // 1段の高さ（マス）
    chest: 1.0,           // 線の出る高さ・着く高さ（立つ所から・マス）
    chestHide: .35,       // しゃがんでいる相手の胸の高さ（低い箱でも隠れられる）
    step: .08,            // 線を調べる細かさ（マス）
    edge: .05,            // かすめる程度はぶつからない（マス）
    // 距離の段階：upTo マスまで。rate＝成功率に足す%、color＝線の色
    bands: [ { upTo:5,  rate:0,   color:0xe8d040, name:'' },          // 近い＝黄
             { upTo:9,  rate:-10, color:0xf08c28, name:'遠い' },      // 遠い＝オレンジ
             { upTo:999, rate:-20, color:0xeb3c32, name:'とても遠い' } ],   // とても遠い＝赤
    highPer: 10, highMax: 30,   // 相手より1段高いごとに成功率 ＋highPer%（最大 highMax）
    throwPer: 1, throwMax: 3,   // 投擲は1段高いごとにダメージ ＋throwPer（最大 throwMax）
    arcBase: .25, arcPer: .12,  // 投擲の山の高さ＝arcBase＋距離×arcPer（遠いほど山なり）
    arcTry: [1, 1.6, 2.4, 3.4], // ぶつかる時に試す山の高さの倍率（順に高く）
    arcMax: 5                   // 山の高さの上限（マス）
  };

  function create(o){
    var D = Object.assign({}, DEFAULTS, (o && o.opt) || {});
    D.bands = (o && o.opt && o.opt.bands) || DEFAULTS.bands;
    var stand = o.stand, solid = o.solid;

    function bandOf(dist){ for (var i=0;i<D.bands.length;i++) if (dist <= D.bands[i].upTo) return i; return D.bands.length - 1; }
    // 線（lift＞0 は山なり）に沿って調べ、最初にぶつかる所を返す（無ければ null）
    function hitOn(a, b, ya, yb, lift){
      var dc = b.c - a.c, dr = b.r - a.r, len = Math.hypot(dc, dr, yb - ya) + lift*2, n = Math.max(4, Math.ceil(len / D.step));
      for (var i=1;i<n;i++){
        var t = i/n, x = a.c + dc*t, z = a.r + dr*t, y = ya + (yb - ya)*t + lift*4*t*(1 - t);
        var c = Math.round(x), r = Math.round(z);
        if ((c===a.c && r===a.r) || (c===b.c && r===b.r)) continue;
        if (y < solid(c, r) - D.edge) return { t:t, c:c, r:r };
      }
      return null;
    }
    function check(a, b, opt){
      opt = opt || {}; var arc = !!opt.arc;
      var sa = stand(a.c, a.r), sb = stand(b.c, b.r), ya = sa + D.chest, yb = sb + (b.hide ? D.chestHide : D.chest);
      var dist = Math.hypot(b.c - a.c, b.r - a.r), bi = bandOf(dist), band = D.bands[bi];
      var hit, lift = 0;
      if (arc){
        var base = D.arcBase + dist*D.arcPer, first = null;
        for (var k=0;k<D.arcTry.length;k++){
          var lf = Math.min(D.arcMax, base*D.arcTry[k]), h = hitOn(a, b, ya, yb, lf);
          if (!first) first = { h:h, lift:lf };
          if (!h){ hit = null; lift = lf; break; }
          hit = first.h; lift = first.lift;
        }
      } else hit = hitOn(a, b, ya, yb, 0);
      var lv = Math.round((sa - sb) / D.lvH), high = lv > 0 ? Math.min(D.highMax, lv*D.highPer) : 0;
      var dmg = arc && lv > 0 ? Math.min(D.throwMax, lv*D.throwPer) : 0, rate = band.rate + high, note = [];
      if (band.rate) note.push(band.name+' '+(band.rate > 0 ? '+' : '−')+Math.abs(band.rate)+'%');
      if (high) note.push('高所 +'+high+'%');
      if (dmg) note.push('ダメージ +'+dmg);
      return { ok:!hit, cut:hit ? hit.t : 1, block:hit ? { c:hit.c, r:hit.r } : null, lift:lift, dist:dist, band:bi, color:band.color,
        rate:rate, dmg:dmg, high:high, note:note, label:rate ? (rate > 0 ? '+' : '−')+Math.abs(rate)+'%' : '' };
    }
    return { check:check, D:D };
  }
  window.LineOfFire = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
