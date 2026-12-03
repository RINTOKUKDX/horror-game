/* 空と天気の部品（SkyWeather） v1.2.0
   夕方・青空・曇り・夜を一つ選んで、3D盤の空の色・霧・光の色と強さ・明るさをなめらかに切り替える。
   値を決めて 3D盤 の setSky に渡すだけ（盤の中身は触らない）。
   使い方：
     SkyWeather.LIST → [{ id, name }]
     SkyWeather.apply(board, 'dusk', { bright:1, haze:1, mist:1, mistH:1, wind:1, fade:1.5 })
       bright＝明るさの倍率、haze＝遠くの霞みの倍率（0でなし）、mist＝モヤ（地を這う霧）の量の倍率（0でなし）、mistH＝モヤの厚みの倍率、wind＝モヤの流れる速さ、fade＝切り替えの秒（0で即）
     SkyWeather.apply(board, null)   空の上書きをやめて盤の元の明るさへ
   数値は PRESETS に集約。色は 0xRRGGBB、sun は [色, 強さ]、el＝日の高さ（度）、az＝日の向き（度）、mist＝地を這う霧の濃さ、mistH＝霧の厚み、glow＝日の方の霧が光る強さ。
*/
(function(){
  'use strict';
  var VERSION = '1.2.0';
  var PRESETS = {
    clear:  { name:'青空', top:0x3a74c4, horizon:0xb4cde2, fog:[60, 320], hemi:[0xbcd6f5, 0x8a7a62, 1.5], sun:[0xfff4e2, 3.6], el:55, az:135, exposure:1.25, water:0x2e5a70, mist:.12, mistH:.9, glow:.5 },
    dusk:   { name:'夕方', top:0x2e2c58, horizon:0xe0864a, fog:[35, 240], hemi:[0xd0a090, 0x6a4a34, 1.7], sun:[0xffa060, 3.4], el:16, az:200, exposure:1.3, water:0x3a3040, mist:.35, mistH:1.1, glow:.9 },
    cloudy: { name:'曇り', top:0x666d76, horizon:0x9aa0a6, fog:[22, 170], hemi:[0xb4bac0, 0x6e6a62, 2.3], sun:[0xdfe4ea, .7], el:60, az:135, exposure:1.15, water:0x3a4448, mist:.45, mistH:1.3, glow:.2 },
    night:  { name:'夜',   top:0x0a1222, horizon:0x34465e, fog:[16, 110], hemi:[0x6a7ab0, 0x2a2430, 1.5], sun:[0xa4bce8, 1.6], el:42, az:60, exposure:1.35, water:0x0a1620, mist:.45, mistH:1.0, glow:.7 }
  };
  var LIST = Object.keys(PRESETS).map(function(id){ return { id:id, name:PRESETS[id].name }; });

  function lerpC(a, b, t){ var r = (a>>16)+((b>>16)-(a>>16))*t, g = (a>>8&255)+((b>>8&255)-(a>>8&255))*t, bl = (a&255)+((b&255)-(a&255))*t;
    return (Math.round(r)<<16) | (Math.round(g)<<8) | Math.round(bl); }
  function lerp(a, b, t){ return a + (b-a)*t; }
  function target(id, o){
    var P = PRESETS[id]; if (!P) return null; var br = o.bright == null ? 1 : o.bright, hz = o.haze == null ? 1 : o.haze, mk = o.mist == null ? 1 : o.mist, hk = o.mistH == null ? 1 : o.mistH;
    var fog = hz <= .01 ? [5000, 9000] : [P.fog[0]/hz, P.fog[1]/hz];   // 霞みなし＝とても遠くから
    return { top:P.top, horizon:P.horizon, fog:fog, hemi:[P.hemi[0], P.hemi[1], P.hemi[2]], sun:[P.sun[0], P.sun[1]], el:P.el, az:P.az, exposure:P.exposure*br, water:P.water, mist:P.mist*mk, mistH:P.mistH*hk, glow:P.glow, wind:o.wind == null ? 1 : o.wind };
  }
  function mixSky(a, b, t){
    return { top:lerpC(a.top, b.top, t), horizon:lerpC(a.horizon, b.horizon, t), fog:[lerp(a.fog[0], b.fog[0], t), lerp(a.fog[1], b.fog[1], t)],
      hemi:[lerpC(a.hemi[0], b.hemi[0], t), lerpC(a.hemi[1], b.hemi[1], t), lerp(a.hemi[2], b.hemi[2], t)], sun:[lerpC(a.sun[0], b.sun[0], t), lerp(a.sun[1], b.sun[1], t)],
      el:lerp(a.el, b.el, t), az:lerp(a.az, b.az, t), exposure:lerp(a.exposure, b.exposure, t), water:lerpC(a.water, b.water, t), mist:lerp(a.mist, b.mist, t), mistH:lerp(a.mistH, b.mistH, t), glow:lerp(a.glow, b.glow, t), wind:lerp(a.wind, b.wind, t) };
  }
  var state = new WeakMap();   // 盤ごとの今の空
  function apply(board, id, o){
    o = o || {}; if (!board || !board.setSky) return;
    var S = state.get(board) || {}; cancelAnimationFrame(S.raf);
    var to = id ? target(id, o) : null;
    if (!to){ board.setSky(null); state.set(board, {}); return; }
    var from = S.cur, fade = o.fade == null ? 1.5 : o.fade;
    if (!from || fade <= 0){ S.cur = to; board.setSky(to); state.set(board, S); return; }
    var t0 = performance.now();
    (function step(){
      var t = Math.min(1, (performance.now() - t0)/(fade*1000)), e = t*t*(3-2*t);
      S.cur = mixSky(from, to, e); board.setSky(S.cur);
      if (t < 1) S.raf = requestAnimationFrame(step);
    })();
    state.set(board, S);
  }
  window.SkyWeather = { VERSION:VERSION, PRESETS:PRESETS, LIST:LIST, apply:apply };
})();
