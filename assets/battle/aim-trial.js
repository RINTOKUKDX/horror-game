// 照準の試し打ち（AimTrial）
// 撃つ場面（射撃シーン ShootScene）を、本体の戦闘とは別に何度でも再現する画面。数値を調整しながら、その場で撃って確かめる。
// 銃は持ち物の一覧（ItemList）の銃から選ぶ（撃ち方・連射の速さ・装弾数・リロードの秒はその銃のもの）。
// 自分で作った簡単な背景と的の絵を使うので、3D盤・手番・ダイス・音には触らない。消しても本体は変わらない
//（調整画面 AimTunePanel は、この部品があれば「試し打ち」ボタンを出し、無ければ出さない）。
// 射撃シーンの数値（DEFAULTS・調整画面で変えた値）はそのまま使う。
//
//   AimTrial.open({ parent:要素, onClose:function(){}, onFire:function(i, 連射の間ms){} })   onFire＝1発撃つたび（音を鳴らしたい時に）
//   画面：銃・撃ち方・撃つ時間(P)・技能の値・距離を選ぶ →「構える」→ 射撃シーン → 結果（的に当たった／味方に当たった／外れ）
(function(){
  var VERSION = '2.1.0';
  var DEFAULTS = {
    weapons: null,      // null＝ItemList の銃すべて
    times: [1, 2, 3, 4, 5, 6],   // 撃つ時間（P。1P＝ShootScene.DEFAULTS.msPerP）
    rate: 40, rateStep: 5,
    dists: [ { name:'近', s:.5, spread:70 }, { name:'中', s:.3, spread:38 }, { name:'遠', s:.16, spread:20 } ],   // spread＝散弾が散る広さ(px)   // 的の大きさ（画面の高さに対する割合）
    ally: true          // 的のそばに味方も立てる（流れ弾の確認）
  };
  var css = ''
    + '.atr{position:absolute;inset:0;z-index:95;background:#0c0d12;opacity:0;transition:opacity .3s ease;overflow:hidden;font-family:"Noto Serif JP","Yu Mincho",serif;color:#e8e2da;touch-action:none;}'
    + '.atr.on{opacity:1;}.atr canvas.bg{position:absolute;inset:0;width:100%;height:100%;}'
    + '.atr-top{position:absolute;left:0;right:0;top:0;display:flex;gap:8px;align-items:center;padding:8px 12px;z-index:40;pointer-events:none;}'
    + '.atr-top b{flex:1;font-weight:normal;font-size:15px;color:#c7b07c;text-shadow:0 1px 3px #000;}'
    + '.atr-btn{pointer-events:auto;font:inherit;font-size:13px;padding:7px 14px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;}'
    + '.atr-btn.go{background:#7a2a14;color:#ffe6c0;border-color:#b5361e;font-size:15px;padding:9px 22px;}'
    + '.atr-box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;width:min(520px,calc(100% - 24px));max-height:calc(100% - 70px);overflow-y:auto;background:rgba(18,14,11,.9);border:1px solid #6b5a3a;border-radius:6px;padding:10px 14px 14px;transition:opacity .25s ease;}'
    + '.atr-box.off{opacity:0;pointer-events:none;}'
    + '.atr-row{display:flex;align-items:center;gap:6px;margin:8px 0;flex-wrap:wrap;font-size:13px;}.atr-row>i{font-style:normal;color:#928b82;width:5.5em;}'
    + '.atr-chip{font:inherit;font-size:13px;padding:6px 10px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;}'
    + '.atr-chip.on{background:#3a2614;color:#ffe6a0;border-color:#c28a2a;}'
    + '.atr-num{display:inline-block;min-width:3.4em;text-align:center;color:#f3e3bd;font-size:15px;}'
    + '.atr-res{margin-top:10px;font-size:13px;line-height:1.7;border-top:1px solid #3a3020;padding-top:8px;}'
    + '.atr-res .hit{color:#ffe9a0;}.atr-res .miss{color:#ff8a80;}.atr-res .ally{color:#8ab4ff;}.atr-sum{margin-top:4px;color:#c7b07c;}'
    + '.atr-go{text-align:center;margin-top:10px;}';
  function inject(){ if (document.getElementById('atr-css')) return; var s = document.createElement('style'); s.id = 'atr-css'; s.textContent = css; document.head.appendChild(s); }
  function h(tag, cls, txt){ var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function open(o){
    inject(); o = o || {};
    if (!window.ShootScene){ return { close:function(){} }; }
    var D = DEFAULTS, guns = D.weapons || (window.ItemList ? ItemList.list({ shoot:true }).filter(function(it){ return it.shoot && it.shoot.mag && ['拳銃', 'ライフル', 'ショットガン', '短機関銃', '機関銃'].indexOf(it.cat) >= 0; }) : []);
    if (!guns.length) return { close:function(){} };
    var st = { w:0, mode:0, t:1, rate:D.rate, d:0, lx:0, ly:0, flash:0, playing:false };
    function gun(){ return guns[st.w]; }
    function modes(){ return window.ItemList && ItemList.modesOf ? ItemList.modesOf(gun()) : ['semi']; }
    var layer = h('div', 'atr'), cv = h('canvas', 'bg'), g = cv.getContext('2d');
    var top = h('div', 'atr-top'), box = h('div', 'atr-box');
    layer.appendChild(cv);
    var cl = h('button', 'atr-btn', '◂ 閉じる'); top.appendChild(cl); top.appendChild(h('b', '', '照準の試し打ち'));   // 右上は設定ボタンがあるので左に置く
    layer.appendChild(top); layer.appendChild(box);
    (o.parent || document.body).appendChild(layer);
    requestAnimationFrame(function(){ layer.classList.add('on'); });
    var ag = ShootScene.create({ parent:layer, opt:o.opt }), raf = 0, alive = true, W = 0, H = 0;

    function size(){ W = layer.clientWidth || innerWidth; H = layer.clientHeight || innerHeight; var r = devicePixelRatio || 1; cv.width = W*r; cv.height = H*r; g.setTransform(r, 0, 0, r, 0, 0); }
    // 的の四角（画面）。景色は、照準の向き（look）と逆に動く
    function figs(){
      var hh = H*D.dists[st.d].s, w = hh*.36, ox = -st.lx, oy = -st.ly, cx = W/2, base = H/2 + hh*.48;
      var list = [{ id:'t', x:cx - w/2 + ox, y:base - hh + oy, w:w, h:hh, foe:true }];
      if (D.ally) list.push({ id:'a', x:cx - w/2 - hh*.7 + ox, y:base - hh + oy, w:w, h:hh, foe:false });
      return list;
    }
    function person(s, col, label){
      var hr = s.w*.28, bx = s.x, by = s.y + hr*2.1, bh = s.h - hr*2.1;
      g.save(); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 8;
      g.beginPath(); g.arc(s.x + s.w/2, s.y + hr, hr, 0, Math.PI*2); g.fill();
      var r = Math.min(s.w*.3, 14); g.beginPath(); g.moveTo(bx + r, by); g.arcTo(bx + s.w, by, bx + s.w, by + bh, r); g.arcTo(bx + s.w, by + bh, bx, by + bh, r); g.arcTo(bx, by + bh, bx, by, r); g.arcTo(bx, by, bx + s.w, by, r); g.fill();
      g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.7)'; g.font = Math.max(10, Math.min(14, s.h*.12)) + 'px sans-serif'; g.textAlign = 'center'; g.fillText(label, s.x + s.w/2, s.y - 6); g.restore();
    }
    function draw(now){
      if (!alive) return; raf = requestAnimationFrame(draw);
      var ox = -st.lx, oy = -st.ly, hor = H*.62 + oy;
      var sky = g.createLinearGradient(0, 0, 0, Math.max(10, hor)); sky.addColorStop(0, '#0e1420'); sky.addColorStop(1, '#2a3446'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1b1a18'; g.fillRect(0, hor, W, H - hor);
      g.strokeStyle = 'rgba(200,190,160,.12)'; g.lineWidth = 1;
      for (var i=-12;i<=12;i++){ var x = W/2 + ox + i*120; g.beginPath(); g.moveTo(x, hor - 60); g.lineTo(x, hor); g.stroke(); }   // 景色が動くのが分かる柱
      for (var j=0;j<8;j++){ var y = hor + 8 + j*j*7; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (var k=-14;k<=14;k++){ g.beginPath(); g.moveTo(W/2 + ox + k*40, hor); g.lineTo(W/2 + ox + k*140, H); g.stroke(); }
      var fs = figs(); fs.slice().reverse().forEach(function(s){ person(s, s.id === 't' ? '#8a3a3a' : '#3a5f8a', s.id === 't' ? '的' : '味方'); });
      if (st.flash && now - st.flash < 110){ g.fillStyle = 'rgba(255,240,200,' + (.22*(1 - (now - st.flash)/110)) + ')'; g.fillRect(0, 0, W, H); }
    }

    function chips(row, items, cur, pick){
      items.forEach(function(it, i){ var b = h('button', 'atr-chip' + (i === cur ? ' on' : ''), it); b.onclick = function(){ pick(i); render(); }; row.appendChild(b); });
    }
    var resBox = h('div', 'atr-res'); resBox.style.display = 'none';
    var MN = { semi:'単発', burst:'3点', full:'連射' };
    function render(){
      box.innerHTML = '';
      var r1 = h('div', 'atr-row'); r1.appendChild(h('i', '', '銃'));
      chips(r1, guns.map(function(w){ return w.name; }), st.w, function(i){ st.w = i; st.mode = 0; }); box.appendChild(r1);
      var g0 = gun(), sh = g0.shoot || {}, ms = modes();
      var r2 = h('div', 'atr-row'); r2.appendChild(h('i', '', '撃ち方'));
      chips(r2, ms.map(function(m){ return MN[m] || m; }), Math.min(st.mode, ms.length - 1), function(i){ st.mode = i; });
      var m = ms[Math.min(st.mode, ms.length - 1)], gp = (sh.rof && sh.rof[m]) || 0;
      r2.appendChild(h('span', 'atr-ex', '　弾 ' + (sh.mag || 0) + '発・' + (gp ? (m === 'semi' ? '押し直し ' : '連射 1分に約') + (m === 'semi' ? gp + 'ms' : Math.round(60000/gp) + '発') : '') + '・リロード ' + (sh.reloadSec || 2.5) + '秒'));
      box.appendChild(r2);
      var r5 = h('div', 'atr-row'); r5.appendChild(h('i', '', '撃つ時間'));
      chips(r5, D.times.map(function(t){ return t + 'P'; }), D.times.indexOf(st.t), function(i){ st.t = D.times[i]; }); box.appendChild(r5);
      var r3 = h('div', 'atr-row'); r3.appendChild(h('i', '', '技能の値'));
      var m3 = h('button', 'atr-chip', '−'), v3 = h('span', 'atr-num', st.rate + '%'), p3 = h('button', 'atr-chip', '＋');
      m3.onclick = function(){ st.rate = Math.max(5, st.rate - D.rateStep); render(); }; p3.onclick = function(){ st.rate = Math.min(95, st.rate + D.rateStep); render(); };
      r3.appendChild(m3); r3.appendChild(v3); r3.appendChild(p3); box.appendChild(r3);
      var r4 = h('div', 'atr-row'); r4.appendChild(h('i', '', '距離'));
      chips(r4, D.dists.map(function(d){ return d.name; }), st.d, function(i){ st.d = i; }); box.appendChild(r4);
      var go = h('div', 'atr-go'), gb = h('button', 'atr-btn go', '構える'); gb.onclick = fire; go.appendChild(gb); box.appendChild(go);
      box.appendChild(resBox);
    }

    function fire(){
      if (st.playing) return; st.playing = true; box.classList.add('off'); top.style.visibility = 'hidden';
      var g0 = gun(), sh = g0.shoot || {}, ms = modes(), m = ms[Math.min(st.mode, ms.length - 1)], gp = (sh.rof && sh.rof[m]) || 300, mag = sh.mag || 6;
      var msP = (ShootScene.DEFAULTS && ShootScene.DEFAULTS.msPerP) || 1000;
      var p = ag.play({ time:st.t*msP, mode:m, rof:sh.rof, have:mag, mag:mag, reserve:mag*3, reloadSec:sh.reloadSec || 2.5, perRound:sh.perRound, closeSec:sh.closeSec, kind:sh.kind, spread:sh.kind === 'shot' ? D.dists[st.d].spread : 0, rate:st.rate, grade:'success', target:'t',
        look:function(x, y){ if (x == null){ st.lx = 0; st.ly = 0; return; } st.lx = x; st.ly = y; },
        shapes:function(){ return figs(); },
        fire:function(i){ st.flash = performance.now(); if (o.onFire) o.onFire(i, m === 'semi' ? 0 : gp, sh.kind); },
        reload:function(on, info){ if (o.onReload) o.onReload(on, info, sh); } });
      p.then(function(r){ st.playing = false; box.classList.remove('off'); top.style.visibility = ''; if (r) show(r); });
    }
    function show(r){
      resBox.innerHTML = ''; resBox.style.display = '';
      var list = r.shots || [], hit = 0, ally = 0, miss = 0, row = h('div', '');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;margin-bottom:6px;';
      list.forEach(function(x){ var b = h('span', ''); b.style.cssText = 'width:7px;height:16px;border-radius:4px 4px 1px 1px;display:inline-block;';
        if (x.id === 't'){ hit++; b.style.background = '#ff6a3a'; b.style.boxShadow = '0 0 5px #ff6a3a'; } else if (x.id === 'a'){ ally++; b.style.background = '#6ab0ff'; } else { miss++; b.style.background = '#5a554c'; }
        row.appendChild(b); });
      resBox.appendChild(row);
      var t1 = h('div', ''); t1.innerHTML = '<span class="hit">的に命中 ' + hit + '</span>　<span class="ally">味方に ' + ally + '</span>　<span class="miss">外れ ' + miss + '</span>　（' + (r.fired != null ? r.fired : list.length) + '発撃った）';
      resBox.appendChild(t1);
      resBox.appendChild(h('div', 'atr-sum', '命中率 ' + (list.length ? Math.round(hit/list.length*100) : 0) + '%　リロード ' + (r.reloads || 0) + '回　' + gun().name + '・技能 ' + st.rate + '%・' + D.dists[st.d].name + '距離'));
    }
    function close(){ if (!alive) return; alive = false; cancelAnimationFrame(raf); try{ ag.stop(); }catch(_){} layer.classList.remove('on'); setTimeout(function(){ layer.remove(); }, 320); if (o.onClose) o.onClose(); }
    cl.onclick = close;
    size(); render(); raf = requestAnimationFrame(draw);
    return { close:close };
  }
  window.AimTrial = { VERSION:VERSION, DEFAULTS:DEFAULTS, open:open };
})();
