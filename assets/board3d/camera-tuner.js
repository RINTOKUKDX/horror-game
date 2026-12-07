// カメラの調整（CameraTuner）
// 今映っている画面のまま、カメラの位置（上下左右）・大きさ（ズーム）・角度を指で決めて覚える部品。動かすのは戦闘のカメラ（BattleCamera）。
// 覚え方：キャラが真ん中の場面は「キャラからどれだけずらす・寄る」、全体・真上は「マップの真ん中からどれだけずらす・寄る」。
// 値は { x, y：画面の幅・高さに対してずらす割合（右・上が＋）, k：寄る倍率, tilt・yaw：角度（角度タブで決めた時だけ） }。
// マップごと・場面ごとに覚える。「デフォルトに設定」をオンにした値は、自分の値が無いほかのマップのその場面でも使う（デフォルトは場面ごとに1つだけ）。
//
//   var ct = CameraTuner.create({ key:'battle3dCamAdj', names:{ turn:'手番', … } });
//   ct.setMap('dock')                 今のマップ
//   ct.get('turn') → 値（このマップの値 → デフォルト → null）
//   ct.edit('turn', { refresh:function(){ 今の値で映し直す }, view:function(){ return { tilt, yaw }; 今の角度 }, done, cancel })
//   create の bases(場面) → { list:['map','chara','ghost','none'], def:'chara' } を渡すと、帯に「基準」の切り替えが出る（値の base に覚える）
//   ct.base('ring') → 今の基準（覚えた値 → def）
//   ct.editing()  ct.resetMap()（このマップの値をすべて消す）  ct.resetAll()
(function(){
  var VERSION = '2.1.0';
  var DEFAULTS = {
    fade:.25,
    k:[.35, 4],          // 大きさの範囲
    xy:.6,               // ずらせる幅（画面の割合）
    tilt:[10, 89.5],     // 角度（見下ろす）の範囲
    yawPerPx:.35, tiltPerPx:.25   // 角度タブ：指1pxで回る・傾く量（度）
  };

  var css = ''
    + '.ctBar{position:fixed;left:50%;top:8px;transform:translate(-50%,-8px);z-index:121;width:min(760px,calc(100% - 16px));background:rgba(16,13,12,.9);border:1px solid #c7b07c;border-radius:6px;color:#e8e2da;'
    + 'font-family:"Noto Serif JP","Yu Mincho",serif;padding:6px 10px;opacity:0;transition:opacity .25s ease,transform .25s ease;box-sizing:border-box;}'
    + '.ctBar.on{opacity:1;transform:translate(-50%,0);}'
    + '.ctRow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}'
    + '.ctRow+.ctRow{margin-top:5px;}'
    + '.ctTitle{flex:1;min-width:140px;font-size:13px;color:#c7b07c;}'
    + '.ctTitle small{display:block;font-size:11px;color:#928b82;}'
    + '.ctBtn{font:inherit;font-size:13px;padding:6px 12px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;white-space:nowrap;}'
    + '.ctBtn.main{background:#3a2a14;color:#f3e3bd;border-color:#c7a35a;}'
    + '.ctTabs{display:flex;border:1px solid #6b5a3a;border-radius:4px;overflow:hidden;}'
    + '.ctTab{font:inherit;font-size:12px;padding:5px 12px;background:#1d1712;color:#928b82;border:0;}'
    + '.ctTab.on{background:#3a2a14;color:#f3e3bd;}'
    + '.ctSw{display:flex;align-items:center;gap:6px;font-size:12px;color:#cfc6b8;margin-left:auto;}'
    + '.ctSw i{position:relative;width:38px;height:20px;border-radius:10px;background:#2a221b;border:1px solid #6b5a3a;transition:background .2s;}'
    + '.ctSw i:after{content:"";position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#928b82;transition:left .2s,background .2s;}'
    + '.ctSw.on i{background:#5a4320;}'
    + '.ctSw.on i:after{left:20px;background:#f3d58a;}'
    + '.ctVal{font-size:11px;color:#928b82;min-width:120px;}'
    + '.ctCover{position:fixed;inset:0;z-index:120;touch-action:none;}';
  function inject(){ if (document.getElementById('ct-css2')) return; var s = document.createElement('style'); s.id = 'ct-css2'; s.textContent = css; document.head.appendChild(s); }
  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
  function copy(v){ return v ? JSON.parse(JSON.stringify(v)) : null; }

  function create(o){
    var D = DEFAULTS, names = o.names || {}, map = o.map || '', data = { maps:{}, def:{} };
    try { data = Object.assign(data, JSON.parse(localStorage.getItem(o.key) || '{}') || {}); } catch(_){}
    function save(){ try { localStorage.setItem(o.key, JSON.stringify(data)); } catch(_){} }
    function own(sc){ var m = data.maps[map]; return m && m[sc] || null; }
    function def(sc){ return data.def[sc] || null; }
    var ed = null;   // 調整中 { sc, w, on }
    var BASE_NAME = { map:'マップ', chara:'キャラ', ghost:'半透明', none:'なし' };
    function bases(sc){ return (o.bases && o.bases(sc)) || null; }
    function base(sc){ var b = bases(sc), v = get(sc); if (!b) return null; return v && v.base && b.list.indexOf(v.base) >= 0 ? v.base : b.def; }

    function get(sc){
      if (ed && ed.sc === sc) return ed.w || (def(sc) && def(sc).map !== map ? def(sc).v : null);
      return own(sc) || (def(sc) && def(sc).v) || null;
    }

    function edit(sc, cb){
      inject(); cb = cb || {}; if (ed) return;
      var d0 = def(sc), first = copy(own(sc) || (d0 && d0.v)), on0 = !!(d0 && d0.map === map);
      ed = { sc:sc, w:first, on:on0, dirty:false };
      var tab = 'pos';
      var cover = document.createElement('div'); cover.className = 'ctCover';
      var bar = document.createElement('div'); bar.className = 'ctBar';
      bar.innerHTML = '<div class="ctRow"><div class="ctTitle"></div><button class="ctBtn" data-k="reset">元に戻す</button><button class="ctBtn" data-k="no">やめる</button><button class="ctBtn main" data-k="ok">決定</button></div>'
        + '<div class="ctRow"><div class="ctTabs"><button class="ctTab on" data-t="pos">位置・大きさ</button><button class="ctTab" data-t="ang">角度</button></div><span class="ctVal"></span>'
        + '<label class="ctSw"><i></i>デフォルトに設定</label></div>'
        + '<div class="ctRow ctBaseRow"><span class="ctVal" style="min-width:0">基準</span><div class="ctTabs ctBases"></div></div>';
      var bl = bases(sc), bRow = bar.querySelector('.ctBaseRow'), bBox = bar.querySelector('.ctBases');
      if (!bl) bRow.style.display = 'none';
      else bl.list.forEach(function(k){ var b = document.createElement('button'); b.className = 'ctTab'; b.dataset.b = k; b.textContent = BASE_NAME[k] || k;
        b.onclick = function(){ var w = work(); w.base = k; w.x = 0; w.y = 0; changed(); }; bBox.appendChild(b); });
      var title = bar.querySelector('.ctTitle'), val = bar.querySelector('.ctVal'), sw = bar.querySelector('.ctSw');
      function hint(){ return tab === 'pos' ? '指で動かす＝位置　2本指でつまむ＝大きさ' : '左右になぞる＝回す　上下になぞる＝傾ける'; }
      function paint(){
        title.innerHTML = ''; title.appendChild(document.createTextNode('「' + (names[sc] || sc) + '」のカメラ（このマップ）'));
        var s = document.createElement('small'); s.textContent = hint(); title.appendChild(s);
        var w = get(sc) || {};
        val.textContent = tab === 'pos' ? '大きさ ×' + (w.k || 1).toFixed(2) : (w.tilt != null ? '傾き ' + Math.round(w.tilt) + '°　向き ' + Math.round(w.yaw || 0) + '°' : '角度：いつもどおり');
        sw.classList.toggle('on', ed.on);
        bar.querySelectorAll('.ctTab[data-t]').forEach(function(b){ b.classList.toggle('on', b.dataset.t === tab); });
        var bs = base(sc); bar.querySelectorAll('.ctTab[data-b]').forEach(function(b){ b.classList.toggle('on', b.dataset.b === bs); });
      }
      function work(){ if (!ed.w) ed.w = copy(get(sc)) || {}; ed.dirty = true; return ed.w; }
      function changed(){ paint(); if (cb.refresh) cb.refresh(); }

      // 指の操作（画面全体を覆って、盤やキャラには触らせない）
      var pts = {}, last = null;
      function list(){ return Object.keys(pts).map(function(k){ return pts[k]; }); }
      function snap(){ var l = list(); if (l.length >= 2) return { n:2, d:Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y), x:(l[0].x + l[1].x)/2, y:(l[0].y + l[1].y)/2 }; if (l.length === 1) return { n:1, x:l[0].x, y:l[0].y }; return null; }
      cover.addEventListener('pointerdown', function(e){ pts[e.pointerId] = { x:e.clientX, y:e.clientY }; try{ cover.setPointerCapture(e.pointerId); }catch(_){} last = snap(); });
      cover.addEventListener('pointermove', function(e){
        if (!pts[e.pointerId]) return; pts[e.pointerId] = { x:e.clientX, y:e.clientY };
        var s = snap(); if (!s || !last || s.n !== last.n){ last = s; return; }
        var w = work(), W = window.innerWidth || 1, H = window.innerHeight || 1, dx = s.x - last.x, dy = s.y - last.y;
        if (s.n === 2 && last.d > 0) w.k = clamp((w.k || 1) * s.d / last.d, D.k[0], D.k[1]);
        if (tab === 'pos'){ w.x = clamp((w.x || 0) + dx/W, -D.xy, D.xy); w.y = clamp((w.y || 0) - dy/H, -D.xy, D.xy); }
        else if (s.n === 1){
          if (w.tilt == null){ var g = (cb.view && cb.view()) || {}; w.tilt = g.tilt != null ? g.tilt : 60; w.yaw = g.yaw || 0; }
          w.yaw = (w.yaw || 0) - dx*D.yawPerPx; w.tilt = clamp(w.tilt + dy*D.tiltPerPx, D.tilt[0], D.tilt[1]);
        }
        last = s; changed();
      });
      function up(e){ delete pts[e.pointerId]; last = snap(); }
      cover.addEventListener('pointerup', up); cover.addEventListener('pointercancel', up);

      bar.querySelectorAll('.ctTab[data-t]').forEach(function(b){ b.onclick = function(){ tab = b.dataset.t; paint(); }; });
      sw.onclick = function(e){ e.preventDefault(); ed.on = !ed.on; ed.dirty = true; if (ed.on && !ed.w) ed.w = copy(get(sc)) || {}; changed(); };
      bar.querySelector('[data-k="reset"]').onclick = function(){
        if (tab === 'ang'){ var w = work(); delete w.tilt; delete w.yaw; }   // 角度タブ：角度だけ戻す
        else { ed.w = null; ed.dirty = true; if (ed.on) ed.w = {}; }        // 位置・大きさタブ：このマップの値を消す
        changed();
      };
      function close(){
        var c = cover, b = bar; ed = null; c.remove(); b.classList.remove('on');
        setTimeout(function(){ b.remove(); }, D.fade*1000 + 50);
      }
      bar.querySelector('[data-k="no"]').onclick = function(){ close(); if (cb.refresh) cb.refresh(); if (cb.cancel) cb.cancel(); };
      bar.querySelector('[data-k="ok"]').onclick = function(){
        if (ed.dirty){
          var w = ed.w, M = data.maps[map] = data.maps[map] || {};
          if (w) M[sc] = w; else delete M[sc];
          if (ed.on) data.def[sc] = { map:map, v:copy(w) || {} };          // デフォルトは1つだけ：前にオンだったマップは外れる
          else if (def(sc) && def(sc).map === map) delete data.def[sc];
          save();
        }
        var on = ed.on; close(); if (cb.done) cb.done(get(sc), on);
      };
      document.body.appendChild(cover); document.body.appendChild(bar);
      paint();
      requestAnimationFrame(function(){ bar.classList.add('on'); });
    }

    return { get:get, edit:edit, base:base, editing:function(){ return !!ed; },
      setMap:function(m){ map = m; },
      isDefault:function(sc){ var d = def(sc); return !!(d && d.map === map); },
      resetMap:function(){ var M = data.maps[map] || {}; Object.keys(data.def).forEach(function(sc){ if (data.def[sc].map === map) delete data.def[sc]; }); delete data.maps[map]; save(); return Object.keys(M).length; },
      resetAll:function(){ data = { maps:{}, def:{} }; save(); } };
  }

  window.CameraTuner = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
