// 照準のミニゲーム（AimGame）
// 遠距離で「射撃」ボタンを押したあとの数秒。照準は画面の真ん中に固定で、画面のどこをなぞっても景色（カメラ）のほうが動く。
// 上のバーが満タンになると自動で撃つ。照準はときどき、操作と違う方へゆらっと流れる（技能が高いほど小さく・少なく）。
// 弾は照準の円の中へ。円の中を一番広く占めるキャラに当たる（乱数なし）。そのキャラの占める割合が、成功率の補正になる。相手が円に入っていなければ外れ（null）。
// 部品は計算と見せ方だけ。カメラを動かすのも、キャラの画面上の形を出すのもページ側。
//
// 使い方（ページ側）
//   <script src="../assets/battle/aim-game.js"></script>
//   var ag = AimGame.create({ parent:stage });
//   ag.play({
//     n: 3, rate: 50, gap:連射の間（ミリ秒。省略は DEFAULTS.gap）,                         弾の数・技能の成功率（ブレの大きさに使う）
//     target: 'e1',                           狙う相手の id
//     look(x, y)                              景色の向き（px。右・下が＋）。ページがカメラへ（Board3D.aimLook など）
//     shapes() → [{ id, x, y, w, h, foe }]   キャラの画面上の四角（x,y＝左上）。手前の順。撃つ人は入れない
//     fire(i)                                 i 発目を撃った時（銃声・反動はページ側）
//   }).then(function(list){ … })             list＝[{ id|null, mod, u, v }…]（弾ごと。mod＝成功率に足す%：円の中を相手が占める割合が多いほど＋、少ないほど−。
//                                            u・v＝当たったキャラの四角の中のどこか（0〜1。u＝左→右、v＝上→下）。撃った瞬間は着弾を見せない（見せるのはダイスのあとページ側で）
// 連射は1発ごとに照準が上へ跳ね上がる（反動＝マズルライズ）。半分は自然に戻るが、残り半分は指でなぞって下げないと次の弾は上へ。撃ち始めたあとほったらかすと、じわじわ空の方へ流れる。跳ねた所で次の弾を決める
// 技能（rate）が低いほど円が大きく、ブレが強く・多く・速い。
//   ag.stop()                                 途中でやめる（Promise は null で終わる）
(function(){
  var VERSION = '1.7.0';
  var DEFAULTS = {
    time: 3000,          // 狙える長さ（ミリ秒）
    radius: [.10, .05],  // 照準の円の半径（画面の高さに対する割合。成功率0%→100%）
    minR: 20,            // 円の半径の最小(px)
    drag: .9,            // 指の動き → 景色の動き
    gap: 300,            // 連射の間（ミリ秒）
    kick: { up:[1.3, .55], side:.25, auto:.7, back:3.5, drift:[1.4, .6] },   // 反動（マズルライズ）：1発で跳ね上がる量（円の半径の何倍。成功率0%→100%）・横へずれる幅（上がる量に対して）・勝手に戻る割合（auto。.5＝半分は自然に戻り、残り半分は指でなぞって下げる）・戻る速さ・撃ち始めてから、ほったらかすとさらに上（空）へ流れる速さ（円の半径の何倍／秒。成功率0%→100%）
    sway: { amp:[1.6, .55], move:[.9, .4], wait:[500, 1400], speed:[3.2, 1.8] },   // ゆらっと流れる：大きさ（円の半径の何倍）・流れる確率・次に流れるまで（ミリ秒）・追う速さ（どれも成功率0%→100%）
    mod: [-30, 0, 5],   // 撃った瞬間に円の中を相手が占める割合 → 成功率に足す%：［ほぼ0, cover.mid, cover.full 以上］
    cover: { mid:.3, full:.6 },
    samples: 240,        // 円の中を数える点の数
    color: '#e8e2d0', hot: '#ff4a40', fade: 300,
    after: 450           // 撃ち終わってから閉じるまで（ミリ秒）
  };
  var css = '.agm{position:absolute;inset:0;z-index:31;touch-action:none;opacity:0;pointer-events:none;transition:opacity .3s ease}.agm.on{opacity:1;pointer-events:auto}'
    + '.agm canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}'
    + '.agm-bar{position:absolute;left:50%;top:7%;width:38%;height:10px;transform:translateX(-50%);border:1px solid rgba(232,226,208,.7);border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden;pointer-events:none}'
    + '.agm-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#c9a34a,#ff5a40)}'
    + '.agm-tip{position:absolute;left:50%;top:calc(7% + 16px);transform:translateX(-50%);color:#e8e2d0;font:13px/1.4 sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;white-space:nowrap}';
  function lerp(a, b, k){ return a + (b - a)*k; }
  function create(o){
    if (!document.getElementById('agmCss')){ var st = document.createElement('style'); st.id = 'agmCss'; st.textContent = css; document.head.appendChild(st); }
    var D = Object.assign({}, DEFAULTS, o.opt || {});
    var el = null, cv, g, bar, raf = 0, cur = null;
    // 円の中の点（ひまわりの並び）。半径1の円
    var pts = []; for (var i=0;i<D.samples;i++){ var rr = Math.sqrt((i+.5)/D.samples), a = i*2.39996; pts.push([Math.cos(a)*rr, Math.sin(a)*rr]); }
    function build(){
      el = document.createElement('div'); el.className = 'agm';
      el.innerHTML = '<canvas></canvas><div class="agm-bar"><i></i></div><div class="agm-tip">画面をなぞって狙う</div>';
      o.parent.appendChild(el); cv = el.querySelector('canvas'); g = cv.getContext('2d'); bar = el.querySelector('.agm-bar i');
    }
    // 円に重なったキャラ：点ごとに一番手前のキャラを数える
    function cover(cx, cy, R, list){
      var cnt = {}, hit = [];
      for (var i=0;i<pts.length;i++){ var x = cx + pts[i][0]*R, y = cy + pts[i][1]*R;
        for (var j=0;j<list.length;j++){ var s = list[j]; if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h){ cnt[s.id] = (cnt[s.id]||0) + 1; hit.push([x, y, s.id]); break; } } }
      return { cnt:cnt, hit:hit };
    }
    function play(p){
      D = Object.assign({}, DEFAULTS, o.opt || {});   // 調整の画面で変えた数値を、狙うたびに読み直す
      stop(); if (!el) build();
      var W = o.parent.clientWidth || innerWidth, H = o.parent.clientHeight || innerHeight;
      cv.width = W*(devicePixelRatio||1); cv.height = H*(devicePixelRatio||1); g.setTransform(devicePixelRatio||1, 0, 0, devicePixelRatio||1, 0, 0);
      var k = Math.max(0, Math.min(1, (p.rate||0)/100)), R = Math.max(D.minR, H*lerp(D.radius[0], D.radius[1], k)), S = D.sway, spd = lerp(S.speed[0], S.speed[1], k);
      var amp = R*lerp(S.amp[0], S.amp[1], k), mv = lerp(S.move[0], S.move[1], k);
      var kup = R*lerp(D.kick.up[0], D.kick.up[1], k);
      var c = { p:p, t0:performance.now(), dx:0, dy:0, sx:0, sy:0, kx:0, ky:0, qx:0, qy:0, gx:0, gy:0, next:0, fired:[], shot:0, done:false, last:performance.now(), sparks:[] };
      cur = c; bar.style.width = '0'; el.querySelector('.agm-tip').style.opacity = '1';
      var down = null;
      el.onpointerdown = function(e){ down = { x:e.clientX, y:e.clientY, id:e.pointerId }; try{ el.setPointerCapture(e.pointerId); }catch(_){} };
      el.onpointermove = function(e){ if (!down || e.pointerId !== down.id || c.done) return; c.dx += (e.clientX - down.x)*D.drag; c.dy += (e.clientY - down.y)*D.drag; down.x = e.clientX; down.y = e.clientY; };
      el.onpointerup = el.onpointercancel = function(){ down = null; };
      requestAnimationFrame(function(){ el.classList.add('on'); });
      return new Promise(function(ok){
        c.ok = ok;
        function frame(now){
          if (cur !== c) return;
          var dt = Math.min(.05, (now - c.last)/1000); c.last = now;
          // ゆらっと流れる：時々、新しい行き先を決める（動かない時もある）
          if (now >= c.next){ c.next = now + lerp(S.wait[0], S.wait[1], Math.random());
            if (Math.random() < mv){ var a = Math.random()*Math.PI*2, m = amp*(.4 + .6*Math.random()); c.gx = Math.cos(a)*m; c.gy = Math.sin(a)*m; } }
          var e = 1 - Math.exp(-spd*dt); c.sx += (c.gx - c.sx)*e; c.sy += (c.gy - c.sy)*e;
          var eb = 1 - Math.exp(-D.kick.back*dt); c.qx -= c.qx*eb; c.qy -= c.qy*eb;   // 跳ね上がりのうち「自然に戻る分」だけ戻る（残りは手で下げる）
          if (c.shot > 0 && !c.done) c.ky -= R*lerp(D.kick.drift[0], D.kick.drift[1], k)*dt;   // 撃ち始めたらほったらかしだと銃口が空の方へ
          if (p.look) p.look(c.dx + c.sx + c.kx + c.qx, c.dy + c.sy + c.ky + c.qy);
          var list = p.shapes ? p.shapes() || [] : [];
          var cx = W/2, cy = H/2, cvr = cover(cx, cy, R, list), onFoe = !!cvr.cnt[p.target];
          var el2 = now - c.t0, fill = Math.min(1, el2/D.time); bar.style.width = (fill*100) + '%';
          // 満タン：弾の数だけ連射。弾ごとに、その時の円で当たるキャラを決める
          if (fill >= 1 && c.shot < (p.n||1) && now >= (c.nextShot||0)){
            var pick = null, uu = .5, vv = .5, md = 0, n0 = cvr.cnt[p.target] || 0;
            if (n0 && cvr.hit.length){   // 当たるキャラ：円の中を一番広く占めるキャラ（同じなら狙っている相手）。乱数は使わない
              pick = p.target; Object.keys(cvr.cnt).forEach(function(id){ if (cvr.cnt[id] > cvr.cnt[pick]) pick = id; });
              var sx = 0, sy = 0, sn = 0; cvr.hit.forEach(function(q){ if (q[2] === pick){ sx += q[0]; sy += q[1]; sn++; } });   // 着弾の位置は、円の中でそのキャラが占める所の真ん中
              list.forEach(function(s2){ if (s2.id === pick && sn){ uu = (sx/sn - s2.x)/s2.w; vv = (sy/sn - s2.y)/s2.h; } }); }
            if (pick === p.target){   // 狙いの良さ：円の中を相手が占める割合
              var f = n0/pts.length, C = D.cover;
              md = Math.round(f >= C.mid ? lerp(D.mod[1], D.mod[2], Math.min(1, (f - C.mid)/(C.full - C.mid))) : lerp(D.mod[0], D.mod[1], f/C.mid)); }
            c.fired.push({ id:pick, mod:md, u:uu, v:vv }); c.sparks.push({ t:now, mod:pick === p.target ? md : null, i:c.shot });
            c.ky -= kup*(1 - D.kick.auto); c.qy -= kup*D.kick.auto; c.kx += (Math.random()*2 - 1)*kup*D.kick.side;   // 反動：照準が上へ跳ねる
            if (p.fire) p.fire(c.shot); c.shot++; c.nextShot = now + (p.gap || D.gap);
            if (c.shot >= (p.n||1)){ c.done = true; c.end = now + D.after; el.querySelector('.agm-tip').style.opacity = '0'; }
          }
          draw(cx, cy, R, onFoe, now, c);
          if (c.done && now >= c.end){ var res = c.fired; close(); ok(res); return; }
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
      });
    }
    function draw(cx, cy, R, hot, now, c){
      var W = cv.width/(devicePixelRatio||1), H = cv.height/(devicePixelRatio||1);
      g.clearRect(0, 0, W, H);
      var vg = g.createRadialGradient(cx, cy, H*.25, cx, cy, Math.max(W, H)*.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');   // 周りを少し暗く
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
      var col = hot ? D.hot : D.color;
      g.save(); g.strokeStyle = col; g.lineWidth = 2; g.shadowColor = col; g.shadowBlur = hot ? 12 : 6;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI*2); g.stroke();
      for (var i=0;i<4;i++){ var a = i*Math.PI/2; g.beginPath(); g.moveTo(cx + Math.cos(a)*(R+4), cy + Math.sin(a)*(R+4)); g.lineTo(cx + Math.cos(a)*(R+14), cy + Math.sin(a)*(R+14)); g.stroke(); }
      g.fillStyle = col; g.beginPath(); g.arc(cx, cy, 2, 0, Math.PI*2); g.fill(); g.restore();
      c.sparks.forEach(function(s){ if (s.mod == null) return; var k = (now - s.t)/1200; if (k > 1) return;   // 狙いの良さ（成功率の ±）を円の右に縦に並べる（重ならない）
        g.save(); g.globalAlpha = k < .1 ? k/.1 : k > .7 ? 1 - (k - .7)/.3 : 1; g.font = 'bold 15px sans-serif'; g.textAlign = 'left'; g.fillStyle = s.mod >= 0 ? '#ffe9a0' : '#ff8a80'; g.shadowColor = '#000'; g.shadowBlur = 4;
        g.fillText((s.mod >= 0 ? '+' : '−') + Math.abs(s.mod) + '%', cx + R + 18, cy - R*.4 + s.i*18); g.restore(); });
    }
    function close(){
      cancelAnimationFrame(raf); var c = cur; cur = null; if (!el) return;
      el.classList.remove('on'); el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null;
      if (c && c.p.look) c.p.look(null);
      var e2 = el; setTimeout(function(){ if (!cur && e2 === el) g.clearRect(0, 0, cv.width, cv.height); }, D.fade);
    }
    function stop(){ if (!cur) return; var c = cur; close(); if (c.ok) c.ok(null); }
    return { play:play, stop:stop };
  }
  // ===== 調整できる数値（調整の画面 AimTunePanel が表にして出す。変えた値は端末に覚える）=====
  //   AimGame.tune.list → 項目の並び（group・name・ex・key＝DEFAULTS の中の場所・step・min・max・scale＝画面に出す倍率・unit）
  //   AimGame.tune.get(key)  set(key, 値)  reset()
  var TUNE = [
    { group:'反動（マズルライズ）', key:'kick.auto', name:'自然に戻る割合', ex:'跳ね上がった量のうち、勝手に戻る分。大きいほど簡単', step:.05, min:0, max:1, scale:100, unit:'%' },
    { group:'反動（マズルライズ）', key:'kick.back', name:'自然に戻る速さ', ex:'大きいほど早く戻る', step:.5, min:0, max:12, scale:1, unit:'' },
    { group:'反動（マズルライズ）', key:'kick.up.0', name:'1発の跳ね上がり：技能が低い時', ex:'円の半径の何倍', step:.1, min:0, max:4, scale:1, unit:'倍' },
    { group:'反動（マズルライズ）', key:'kick.up.1', name:'1発の跳ね上がり：技能が高い時', ex:'円の半径の何倍', step:.1, min:0, max:4, scale:1, unit:'倍' },
    { group:'反動（マズルライズ）', key:'kick.side', name:'横へのずれ', ex:'跳ね上がりに対する割合', step:.05, min:0, max:1, scale:100, unit:'%' },
    { group:'反動（マズルライズ）', key:'kick.drift.0', name:'放っておくと空へ流れる速さ：技能が低い時', ex:'円の半径の何倍／秒。0で流れない', step:.1, min:0, max:4, scale:1, unit:'倍/秒' },
    { group:'反動（マズルライズ）', key:'kick.drift.1', name:'放っておくと空へ流れる速さ：技能が高い時', ex:'円の半径の何倍／秒', step:.1, min:0, max:4, scale:1, unit:'倍/秒' },
    { group:'当たりの補正', key:'mod.0', name:'円から相手が外れかけた時の補正', ex:'成功率に足す%（マイナス）', step:5, min:-60, max:0, scale:1, unit:'%' },
    { group:'当たりの補正', key:'mod.2', name:'円いっぱいに相手が入った時の補正', ex:'成功率に足す%', step:1, min:0, max:30, scale:1, unit:'%' },
    { group:'当たりの補正', key:'cover.mid', name:'補正が±0になる占める割合', ex:'円の中を相手が占める割合', step:.05, min:.05, max:.9, scale:100, unit:'%' },
    { group:'当たりの補正', key:'cover.full', name:'補正が最大になる占める割合', ex:'', step:.05, min:.1, max:1, scale:100, unit:'%' },
    { group:'円とブレ', key:'radius.0', name:'円の大きさ：技能が低い時', ex:'画面の高さに対する半径', step:.01, min:.02, max:.3, scale:100, unit:'%' },
    { group:'円とブレ', key:'radius.1', name:'円の大きさ：技能が高い時', ex:'', step:.01, min:.02, max:.3, scale:100, unit:'%' },
    { group:'円とブレ', key:'sway.amp.0', name:'ゆらっと流れる大きさ：技能が低い時', ex:'円の半径の何倍', step:.1, min:0, max:4, scale:1, unit:'倍' },
    { group:'円とブレ', key:'sway.amp.1', name:'ゆらっと流れる大きさ：技能が高い時', ex:'', step:.1, min:0, max:4, scale:1, unit:'倍' },
    { group:'時間', key:'time', name:'狙える時間', ex:'バーが満タンになるまで', step:250, min:1000, max:8000, scale:.001, unit:'秒' },
    { group:'時間', key:'gap', name:'連射の間（標準）', ex:'武器に連射の間があればそちら', step:50, min:50, max:1000, scale:1, unit:'ms' }
  ];
  var TKEY = 'aimGameTune', ORIG = JSON.parse(JSON.stringify(DEFAULTS)), over = {};
  function getAt(o, key){ var ks = key.split('.'); for (var i=0;i<ks.length;i++) o = o[ks[i]]; return o; }
  function setAt(o, key, v){ var ks = key.split('.'); for (var i=0;i<ks.length-1;i++) o = o[ks[i]]; o[ks[ks.length-1]] = v; }
  function tsave(){ try { localStorage.setItem(TKEY, JSON.stringify(over)); } catch(_){} }
  try { over = JSON.parse(localStorage.getItem(TKEY) || '{}') || {}; } catch(_){ over = {}; }
  Object.keys(over).forEach(function(k){ try { setAt(DEFAULTS, k, over[k]); } catch(_){ delete over[k]; } });
  var tune = {
    list: TUNE,
    get: function(key){ return getAt(DEFAULTS, key); },
    set: function(key, v){ v = Math.round(v*10000)/10000; setAt(DEFAULTS, key, v); over[key] = v; tsave(); },
    reset: function(){ Object.keys(over).forEach(function(k){ setAt(DEFAULTS, k, getAt(ORIG, k)); }); over = {}; tsave(); },
    changed: function(key){ return key in over; }
  };
  window.AimGame = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create, tune:tune };
})();
