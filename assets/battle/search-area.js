// 調べる広さ（SearchArea）  目星のミニゲーム。調べたいマスを選ぶと金色の円が出て、画面をなぞると円の大きさが変わる。
//   円が小さい＝成功率＋（狭く確実に）、大きい＝成功率−（広く調べられるが見落としやすい）。
//   円・上の字・ボタン・ヒントを持つ。盤・ダイス・手番は知らない（ページが場所を教え、押されたら値を受け取る）。
//   出るのも消えるのもフェード。
//
// 使い方（ページ側）
//   var sa = SearchArea.create({ parent:舞台の要素 });
//   sa.show({ name:'目星', rate:65, c:3, r:2, cols:12, rows:8,
//     place:function(c, r){ return { x, y, px:1マスの画面上の大きさ } | null },   // 円を置く画面の位置（毎フレーム呼ぶ）
//     tap:function(x, y){ ... },          // 円の外を軽く押した（別のマスを選び直す）
//     change:function(info){ ... },       // 大きさが変わった
//     press:function(info){ ... } })      // 「調べる」が押された
//   sa.setCenter(c, r)   円を別のマスへ      sa.hide()
//   info＝{ level, c, r, cells:[[c,r]…], mod:成功率に足す%, rate:足したあとの成功率, label:'半径2マス（13マス）' }
//   SearchArea.cells(c, r, level, cols, rows) / SearchArea.mod(level) は計算だけ（画面なしでも使える）
// 数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = {
    levels: [ { r:0, mod:20 }, { r:1, mod:5 }, { r:2, mod:-10 }, { r:3, mod:-25 }, { r:4, mod:-40 } ],   // 円の半径（マス）と、成功率に足す%（仮の数値）
    drag: 55,        // 指を横に何px動かすと1段変わるか
    fade: .25,       // 出入りの秒
    ease: 12,        // 円の大きさがなじむ速さ
    color: '#f0d27a',
    hint: ['狭くすると成功しやすいが、調べられるのは1マス', '広くすると一度に多く調べられるが、見落としやすい']
  };
  var css = '.sa{position:absolute;inset:0;z-index:31;touch-action:none;opacity:0;pointer-events:none;transition:opacity var(--fd,.25s) ease;font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif}'
    + '.sa.on{opacity:1;pointer-events:auto}'
    + '.sa svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}'
    + '.sa-top{position:absolute;left:50%;top:3.5%;transform:translateX(-50%);text-align:center;color:#f4ead0;text-shadow:0 2px 6px #000;pointer-events:none;white-space:nowrap}'
    + '.sa-top b{font-size:24px;letter-spacing:3px;font-weight:600}.sa-top .m{font-size:20px;margin-left:10px}.sa-top .m.up{color:#9fe0a0}.sa-top .m.dn{color:#ff8a80}'
    + '.sa-top div{font-size:13px;opacity:.85;margin-top:2px}'
    + '.sa-hint{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);padding:6px 16px;font-size:13px;color:#efe2c2;background:rgba(14,11,8,.85);border:1px solid #8a7140;border-radius:6px;pointer-events:none;white-space:nowrap}'
    + '.sa-btn{position:absolute;right:22px;bottom:7%;padding:8px 24px;text-align:center;color:#f4ead0;background:rgba(20,14,12,.92);border:2px solid #e0a030;border-radius:6px;box-shadow:0 0 14px rgba(224,160,48,.5);cursor:pointer;-webkit-user-select:none;user-select:none}'
    + '.sa-btn:active{background:rgba(70,40,30,.95)}.sa-btn b{display:block;font-size:20px;letter-spacing:5px;font-weight:600}.sa-btn small{font-size:12px;opacity:.85}';
  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
  function mod(level, opt){ var L = (opt || DEFAULTS).levels; return L[clamp(level, 0, L.length - 1)].mod; }
  function cells(c, r, level, cols, rows, opt){
    var R = ((opt || DEFAULTS).levels[clamp(level, 0, (opt || DEFAULTS).levels.length - 1)]).r, out = [];
    for (var dy = -R; dy <= R; dy++) for (var dx = -R; dx <= R; dx++){
      if (dx*dx + dy*dy > R*R + .01) continue;
      var x = c + dx, y = r + dy; if (x < 0 || y < 0 || (cols != null && x >= cols) || (rows != null && y >= rows)) continue;
      out.push([x, y]); }
    return out;
  }
  function create(o){
    if (!document.getElementById('saCss')){ var st = document.createElement('style'); st.id = 'saCss'; st.textContent = css; document.head.appendChild(st); }
    var D = Object.assign({}, DEFAULTS, o.opt || {}), el = null, P = null, lv = 0, shown = 0, raf = 0, tm = 0, last = 0;
    var ring, dash, eye, top, btn, hint;
    function build(){
      el = document.createElement('div'); el.className = 'sa'; el.style.setProperty('--fd', D.fade + 's');
      el.innerHTML = '<svg><circle class="r" fill="rgba(240,210,122,.10)" stroke="' + D.color + '" stroke-width="3"/><circle class="d" fill="none" stroke="' + D.color + '" stroke-width="1.5" stroke-dasharray="6 5" opacity=".7"/>'
        + '<text class="e" text-anchor="middle" dominant-baseline="central" font-size="26" fill="#f4ead0">👁</text></svg>'
        + '<div class="sa-top"></div><div class="sa-hint"></div><div class="sa-btn"><b>調べる</b><small></small></div>';
      (o.parent || document.body).appendChild(el);
      ring = el.querySelector('.r'); dash = el.querySelector('.d'); eye = el.querySelector('.e'); top = el.querySelector('.sa-top'); btn = el.querySelector('.sa-btn'); hint = el.querySelector('.sa-hint');
      btn.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
      btn.addEventListener('click', function(e){ e.stopPropagation(); if (P && P.press) P.press(info()); });
      var down = null;
      el.addEventListener('pointerdown', function(e){ if (e.target.closest('.sa-btn')) return; down = { x:e.clientX, y:e.clientY, sx:e.clientX, lv0:lv, moved:0, id:e.pointerId }; try{ el.setPointerCapture(e.pointerId); }catch(_){} });
      el.addEventListener('pointermove', function(e){ if (!down || e.pointerId !== down.id || !P) return;
        down.moved = Math.max(down.moved, Math.hypot(e.clientX - down.x, e.clientY - down.y));
        if (down.moved > 8) setLevel(down.lv0 + Math.round((e.clientX - down.sx) / D.drag)); });
      el.addEventListener('pointerup', function(e){ if (!down || e.pointerId !== down.id) return; var d = down; down = null; if (d.moved <= 8 && P && P.tap) P.tap(e.clientX, e.clientY); });
      el.addEventListener('pointercancel', function(){ down = null; });
    }
    function info(){
      var m = mod(lv, D), n = cells(P.c, P.r, lv, P.cols, P.rows, D).length, R = D.levels[lv].r;
      return { level:lv, c:P.c, r:P.r, cells:cells(P.c, P.r, lv, P.cols, P.rows, D), mod:m, rate:clamp(P.rate + m, 1, 99), label:(R ? '半径' + R + 'マス' : '1マス') + (R ? '（' + n + 'マス）' : '') };
    }
    function text(){
      var i = info(); top.innerHTML = '<b>' + (P.name || '目星') + ' ' + P.rate + '%</b><span class="m ' + (i.mod >= 0 ? 'up' : 'dn') + '">' + (i.mod >= 0 ? '＋' : '−') + Math.abs(i.mod) + '%</span><div>調べる広さ：' + i.label + '</div>';
      btn.querySelector('small').textContent = '成功率 ' + i.rate + '%'; hint.textContent = D.hint[lv >= 1 ? 1 : 0];
    }
    function setLevel(v){ v = clamp(v, 0, D.levels.length - 1); if (v === lv) return; lv = v; text(); if (P.change) P.change(info()); }
    function frame(now){
      if (!P) return; var dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
      var p = P.place ? P.place(P.c, P.r) : null;
      if (p){ var want = (D.levels[lv].r + .5) * p.px; shown += (want - shown) * (1 - Math.exp(-D.ease * dt)); if (!shown) shown = want;
        ring.setAttribute('cx', p.x); ring.setAttribute('cy', p.y); ring.setAttribute('r', shown);
        dash.setAttribute('cx', p.x); dash.setAttribute('cy', p.y); dash.setAttribute('r', .5 * p.px);
        eye.setAttribute('x', p.x); eye.setAttribute('y', p.y); }
      raf = requestAnimationFrame(frame);
    }
    function show(p){
      clearTimeout(tm); if (!el) build(); var fresh = !P; P = p; if (fresh) lv = p.level || 0; shown = 0; text();
      if (p.change) p.change(info());
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ if (el && P) el.classList.add('on'); }); });
    }
    function setCenter(c, r){ if (!P) return; P.c = c; P.r = r; text(); if (P.change) P.change(info()); }
    function hide(){
      if (!el) return; P = null; el.classList.remove('on'); clearTimeout(tm);
      tm = setTimeout(function(){ if (!P) cancelAnimationFrame(raf); }, D.fade * 1000 + 80);
    }
    return { show:show, setCenter:setCenter, hide:hide, info:function(){ return P ? info() : null; } };
  }
  window.SearchArea = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create, cells:cells, mod:mod };
})();
