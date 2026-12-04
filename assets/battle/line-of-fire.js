// 射線の判定（LineOfFire）  計算だけの部品。描くのは AimMarks、使うのはページ側
//   撃つ人の胸 → 相手の胸 の線（投擲は山なりの線）が、壁や箱にぶつかるかで「狙える／狙えない」を決める。
//   見た目の点線と同じ線で調べるので、「線は通って見えるのに×」が起きない。
//   距離が遠いと成功率に −（線の色も変わる）、相手より高い所からだと ＋。投擲は高い所からだとダメージにも ＋。
//   しゃがんでいる相手（hide）は、体の何点か（頭・肩・脇など）へ線を引き、見えている割合で決める（射撃だけ）。
//     全部見える（真横・後ろ）＝成功率 ＋、一部だけ＝見えていない分だけ −、1点も見えない＝狙えない。
//     投擲は山なりの線で同じように調べ、射撃より緩い（ふちをかすめても通す幅が広い・下げ幅が小さい）。
//   投擲は近い相手ほど低い山、遠い相手ほど高い山。物にぶつかる時は、もっと高い山で越えられるか試す。
//
// 使い方（ページ側）
//   var lof = LineOfFire.create({
//     stand:function(c, r){ return 立つ所の高さ（3Dの高さ・マス）; },
//     solid:function(c, r){ return そのマスでさえぎる物のてっぺんの高さ（3Dの高さ・マス）; } });
//   var L = lof.check({ c, r }, { c, r, hide:true }, { arc:true });   arc＝投擲（山なり）
//   L → { ok, cut（ぶつかる所。線の何割か）, block:{c,r}, lift（山の高さ）, dist, band（距離の段階）, color,
//         rate（成功率に足す%）, seen（しゃがむ相手の見えている割合 0〜1）, aimH（線の着く高さ）, dmg（ダメージに足す数）, note:['遠い −10%', '高所 +10%'], label:'−10%' }
// 1マス＝長さ1。数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.2.0';
  var DEFAULTS = {
    lvH: .5,              // 1段の高さ（マス）
    chest: 1.0,           // 線の出る高さ・着く高さ（立つ所から・マス）
    chestHide: .35,       // しゃがんでいる相手の胸の高さ（低い箱でも隠れられる）
    // しゃがんでいる相手の体の点：[横のずれ（撃つ線に直角・マス）, 高さ（立つ所から・マス）]
    hidePts: [ [0, .35], [0, .62], [-.24, .45], [.24, .45], [-.2, .18], [.2, .18] ],
    hideAll: 10,          // 全部見えている時の成功率 ＋%
    hidePart: 40,         // 見えていない割合 × これ を成功率から引く（半分見えていれば −20%）
    throwEdge: .15,       // 投擲：ふちをかすめても通す幅（マス。射撃は edge）
    throwPart: 20,        // 投擲：見えていない割合 × これ を引く（半分見えていれば −10%）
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
    function hitOn(a, b, ya, yb, lift, edge){
      if (edge == null) edge = D.edge;
      var dc = b.c - a.c, dr = b.r - a.r, len = Math.hypot(dc, dr, yb - ya) + lift*2, n = Math.max(4, Math.ceil(len / D.step));
      for (var i=1;i<n;i++){
        var t = i/n, x = a.c + dc*t, z = a.r + dr*t, y = ya + (yb - ya)*t + lift*4*t*(1 - t);
        var c = Math.round(x), r = Math.round(z);
        if ((c===a.c && r===a.r) || (c===b.c && r===b.r)) continue;
        if (y < solid(c, r) - edge) return { t:t, c:c, r:r };
      }
      return null;
    }
    function check(a, b, opt){
      opt = opt || {}; var arc = !!opt.arc;
      var sa = stand(a.c, a.r), sb = stand(b.c, b.r), ya = sa + D.chest, yb = sb + (b.hide ? D.chestHide : D.chest);
      var dist = Math.hypot(b.c - a.c, b.r - a.r), bi = bandOf(dist), band = D.bands[bi];
      var hit, lift = 0, seen = null, aimH = null;
      if (arc && b.hide){
        // 投擲：体の点ごとに山なりの線。見えている割合はいつもの山で数え（ふちは throwEdge まで通す）、
        //       届くかどうかは山を順に高くして試す（高く放れば箱越しにも届くが、見えていない分は −）
        var ux2 = b.c - a.c, uz2 = b.r - a.r, ul2 = Math.hypot(ux2, uz2) || 1, px2 = -uz2/ul2, pz2 = ux2/ul2, base2 = D.arcBase + dist*D.arcPer, fh = null, reach = null;
        seen = 0;
        D.hidePts.forEach(function(pt){
          var tb = { c:b.c + px2*pt[0], r:b.r + pz2*pt[0] };
          for (var k2=0;k2<D.arcTry.length;k2++){
            var lf2 = Math.min(D.arcMax, base2*D.arcTry[k2]), h2 = hitOn(a, tb, ya, sb + pt[1], lf2, D.throwEdge);
            if (!h2){ if (!k2) seen++; if (!reach || (k2 < reach.k)) reach = { k:k2, h:pt[1], lift:lf2 }; break; }
            if (!k2 && !fh) fh = h2;
          }
        });
        seen = seen / D.hidePts.length; hit = reach ? null : fh;
        if (reach){ aimH = reach.h; lift = reach.lift; } else lift = Math.min(D.arcMax, base2);
      } else if (arc){
        var base = D.arcBase + dist*D.arcPer, first = null;
        for (var k=0;k<D.arcTry.length;k++){
          var lf = Math.min(D.arcMax, base*D.arcTry[k]), h = hitOn(a, b, ya, yb, lf);
          if (!first) first = { h:h, lift:lf };
          if (!h){ hit = null; lift = lf; break; }
          hit = first.h; lift = first.lift;
        }
      } else if (b.hide){
        // 体の点ごとに線を引く。見えた点の数で決める（線は見えた点のうち先の物へ）
        var ux = b.c - a.c, uz = b.r - a.r, ul = Math.hypot(ux, uz) || 1, px = -uz/ul, pz = ux/ul, firstHit = null;
        seen = 0;
        D.hidePts.forEach(function(pt){
          var h = hitOn(a, { c:b.c + px*pt[0], r:b.r + pz*pt[0] }, ya, sb + pt[1], 0);
          if (!h){ seen++; if (aimH == null) aimH = pt[1]; } else if (!firstHit) firstHit = h;
        });
        seen = seen / D.hidePts.length; hit = seen > 0 ? null : firstHit;
      } else hit = hitOn(a, b, ya, yb, 0);
      var lv = Math.round((sa - sb) / D.lvH), high = lv > 0 ? Math.min(D.highMax, lv*D.highPer) : 0;
      var dmg = arc && lv > 0 ? Math.min(D.throwMax, lv*D.throwPer) : 0, rate = band.rate + high, note = [];
      var hid = 0;
      if (seen != null && (seen > 0 || (arc && !hit))){ hid = seen >= 1 ? D.hideAll : -Math.round((1 - seen)*(arc ? D.throwPart : D.hidePart)); rate += hid; }
      if (hid) note.push((hid > 0 ? '丸見え +' : seen > 0 ? '一部しか見えない −' : '見えない −')+Math.abs(hid)+'%');
      if (band.rate) note.push(band.name+' '+(band.rate > 0 ? '+' : '−')+Math.abs(band.rate)+'%');
      if (high) note.push('高所 +'+high+'%');
      if (dmg) note.push('ダメージ +'+dmg);
      return { ok:!hit, cut:hit ? hit.t : 1, block:hit ? { c:hit.c, r:hit.r } : null, lift:lift, dist:dist, band:bi, color:band.color,
        rate:rate, dmg:dmg, high:high, seen:seen, aimH:aimH != null ? aimH : (b.hide ? D.chestHide : D.chest), note:note, label:rate ? (rate > 0 ? '+' : '−')+Math.abs(rate)+'%' : '' };
    }
    return { check:check, D:D };
  }
  window.LineOfFire = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
