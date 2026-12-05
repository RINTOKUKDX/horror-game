// 照準の試し打ち（AimTrial）
// 撃つ場面（照準のミニゲーム）を、本体の戦闘とは別に何度でも再現する画面。数値を調整しながら、その場で撃って確かめる。
// 自分で作った簡単な背景と的の絵を使うので、3D盤・手番・ダイス・音には触らない。消しても本体は変わらない
//（調整画面 AimTunePanel は、この部品があれば「試し打ち」ボタンを出し、無ければ出さない）。
// 照準のミニゲーム本体（AimGame）の数値（DEFAULTS・調整画面で変えた値）はそのまま使う。
//
//   AimTrial.open({ parent:要素, onClose:function(){}, onFire:function(i, 連射の間ms){} })   onFire＝1発撃つたび（音を鳴らしたい時に）
//   画面：武器・技能の成功率・距離を選ぶ →「構える」→ 照準のミニゲーム → 弾ごとの結果（当たり／外れ／味方に当たった）
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    weapons: [ { name:'ハンドガン', n:3, gap:300 }, { name:'マシンガン', n:12, gap:150 }, { name:'ライフル', n:1, gap:300 }, { name:'狙撃銃', n:1, gap:300 } ],
    rate: 40, rateStep: 5,
    dists: [ { name:'近', s:.5 }, { name:'中', s:.3 }, { name:'遠', s:.16 } ],   // 的の大きさ（画面の高さに対する割合）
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
    if (!window.AimGame){ return { close:function(){} }; }
    var D = DEFAULTS, st = { w:0, n:D.weapons[0].n, gap:D.weapons[0].gap, rate:D.rate, d:0, lx:0, ly:0, flash:0, playing:false };
    var layer = h('div', 'atr'), cv = h('canvas', 'bg'), g = cv.getContext('2d');
    var top = h('div', 'atr-top'), box = h('div', 'atr-box');
    layer.appendChild(cv);
    var cl = h('button', 'atr-btn', '◂ 閉じる'); top.appendChild(cl); top.appendChild(h('b', '', '照準の試し打ち'));   // 右上は設定ボタンがあるので左に置く
    layer.appendChild(top); layer.appendChild(box);
    (o.parent || document.body).appendChild(layer);
    requestAnimationFrame(function(){ layer.classList.add('on'); });
    var ag = AimGame.create({ parent:layer }), raf = 0, alive = true, W = 0, H = 0;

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
    function render(){
      box.innerHTML = '';
      var r1 = h('div', 'atr-row'); r1.appendChild(h('i', '', '武器'));
      chips(r1, D.weapons.map(function(w){ return w.name; }), st.w, function(i){ st.w = i; st.n = D.weapons[i].n; st.gap = D.weapons[i].gap; }); box.appendChild(r1);
      var r2 = h('div', 'atr-row'); r2.appendChild(h('i', '', '弾の数'));
      var m2 = h('button', 'atr-chip', '−'), v2 = h('span', 'atr-num', st.n + '発'), p2 = h('button', 'atr-chip', '＋');
      m2.onclick = function(){ st.n = Math.max(1, st.n - 1); render(); }; p2.onclick = function(){ st.n = Math.min(30, st.n + 1); render(); };
      r2.appendChild(m2); r2.appendChild(v2); r2.appendChild(p2); r2.appendChild(h('span', '', '　連射の間 ' + st.gap + 'ms')); box.appendChild(r2);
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
      var p = ag.play({ n:st.n, rate:st.rate, gap:st.gap, target:'t',
        look:function(x, y){ if (x == null){ st.lx = 0; st.ly = 0; return; } st.lx = x; st.ly = y; },
        shapes:function(){ return figs(); },
        fire:function(i){ st.flash = performance.now(); if (o.onFire) o.onFire(i, st.gap); } });
      p.then(function(list){ st.playing = false; box.classList.remove('off'); top.style.visibility = ''; if (list) show(list); });
    }
    function show(list){
      resBox.innerHTML = ''; resBox.style.display = ''; var hits = 0, sum = 0;
      list.forEach(function(x, i){
        var line = h('div', ''), mod = x.mod || 0, rate = Math.max(1, Math.min(99, st.rate + mod)), tag;
        if (x.id === 't'){ var ok = Math.random()*100 < rate; if (ok) hits++; sum += mod; line.className = ok ? 'hit' : 'miss'; tag = (ok ? '○ 命中' : '× 外れ') + '（成功率 ' + rate + '%＝' + st.rate + (mod >= 0 ? '＋' : '−') + Math.abs(mod) + '）'; }
        else if (x.id === 'a'){ line.className = 'ally'; tag = '味方に当たりかけた（流れ弾）'; }
        else { line.className = 'miss'; tag = '× 照準から外れた'; }
        line.textContent = (i + 1) + '発目　' + tag; resBox.appendChild(line);
      });
      var onT = list.filter(function(x){ return x.id === 't'; }).length;
      resBox.appendChild(h('div', 'atr-sum', '的に入った ' + onT + '／' + list.length + '発　命中 ' + hits + '発' + (onT ? '　照準の補正の平均 ' + (sum/onT >= 0 ? '＋' : '−') + Math.abs(Math.round(sum/onT)) + '%' : '')));
    }
    function close(){ if (!alive) return; alive = false; cancelAnimationFrame(raf); try{ ag.stop(); }catch(_){} layer.classList.remove('on'); setTimeout(function(){ layer.remove(); }, 320); if (o.onClose) o.onClose(); }
    cl.onclick = close;
    size(); render(); raf = requestAnimationFrame(draw);
    return { close:close };
  }
  window.AimTrial = { VERSION:VERSION, DEFAULTS:DEFAULTS, open:open };
})();
