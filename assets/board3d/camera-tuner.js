// 画角を決める（CameraTuner）
// 場面ごとの「基準の画角」を、プレイヤーが指で決めて登録する部品。登録した画角はこの端末に覚える。
// 決めている間は画面の上に細い帯が出る。指でなぞる＝回す・角度、2本指＝寄る・引く（3D盤の操作）。
// 指では動かせない値（見る高さ・キャラの横位置・回る速さ）は帯の中のつまみで決める。
//
//   var ct = CameraTuner.create({ key:'battle3dCam', board:b, scenes:{ overview:{ name:'全体', value:{…}, knobs:[…] }, … } });
//   ct.get('ring') → 登録した画角（無ければ value）
//   ct.edit('ring', { show:function(v){ 今の値で画面を見せる }, done:function(v){ 登録した } , cancel })
//   ct.reset('ring')   ct.resetAll()
//   base:'別のkey' を渡すと、自分で登録していない場面はそのkeyの登録を使う（例：どのマップも埠頭の画角を基準に）
//   onSave(id) 登録した・初めに戻した時に呼ばれる   CameraTuner.clear(key, id) そのkeyの場面の登録を消す（基準に戻す）
//   knobs：[{ key:'lookY', label:'見る高さ', min:0, max:3, step:.05 }, …]
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = { fade:.25 };

  var css = ''
    + '.ctBar{position:fixed;left:50%;top:8px;transform:translate(-50%,-8px);z-index:70;width:min(720px,calc(100% - 16px));background:rgba(16,13,12,.92);border:1px solid #c7b07c;border-radius:6px;color:#e8e2da;'
    + 'font-family:"Noto Serif JP","Yu Mincho",serif;padding:6px 10px;opacity:0;transition:opacity .25s ease,transform .25s ease;}'
    + '.ctBar.on{opacity:1;transform:translate(-50%,0);}'
    + '.ctTop{display:flex;align-items:center;gap:8px;}'
    + '.ctTop b{flex:1;font-weight:normal;font-size:13px;color:#c7b07c;}'
    + '.ctTop small{display:block;font-size:11px;color:#928b82;}'
    + '.ctBtn{font:inherit;font-size:13px;padding:6px 12px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;white-space:nowrap;}'
    + '.ctBtn.main{background:#3a2a14;color:#f3e3bd;border-color:#c7a35a;}'
    + '.ctKnobs{display:flex;gap:12px;flex-wrap:wrap;margin-top:4px;}'
    + '.ctK{flex:1;min-width:140px;font-size:11px;color:#cfc6b8;}'
    + '.ctK div{display:flex;justify-content:space-between;}'
    + '.ctK b{font-weight:normal;color:#c7b07c;}'
    + '.ctK input{width:100%;accent-color:#c7b07c;touch-action:none;margin:0;}';
  function inject(){ if (document.getElementById('ct-css')) return; var s = document.createElement('style'); s.id = 'ct-css'; s.textContent = css; document.head.appendChild(s); }

  function create(o){
    var B = o.board, scenes = o.scenes || {}, saved = {};
    try { saved = JSON.parse(localStorage.getItem(o.key) || '{}') || {}; } catch(_){ saved = {}; }
    function save(){ try { localStorage.setItem(o.key, JSON.stringify(saved)); } catch(_){} }
    function load(k){ try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch(_){ return {}; } }
    function get(id){ var S = scenes[id] || {}, bs = o.base && o.base !== o.key ? load(o.base)[id] : null; return Object.assign({}, S.value || {}, bs || {}, saved[id] || {}); }

    var bar = null;
    function edit(id, cb){
      inject(); cb = cb || {}; if (bar) bar.remove();
      var S = scenes[id] || {}, v = get(id);
      bar = document.createElement('div'); bar.className = 'ctBar';
      var top = document.createElement('div'); top.className = 'ctTop';
      var t = document.createElement('b'); t.textContent = '「' + (S.name || id) + '」の画角';
      var hint = document.createElement('small'); hint.textContent = 'なぞる＝回す・角度　2本指＝寄る・引く'; t.appendChild(hint);
      var ok = document.createElement('button'); ok.className = 'ctBtn main'; ok.textContent = '登録';
      var rs = document.createElement('button'); rs.className = 'ctBtn'; rs.textContent = '元に戻す';
      var no = document.createElement('button'); no.className = 'ctBtn'; no.textContent = 'やめる';
      top.appendChild(t); top.appendChild(rs); top.appendChild(no); top.appendChild(ok); bar.appendChild(top);
      var knobs = document.createElement('div'); knobs.className = 'ctKnobs'; var inps = {};
      (S.knobs || []).forEach(function(k){
        var w = document.createElement('label'); w.className = 'ctK';
        w.innerHTML = '<div><span></span><b></b></div><input type="range">';
        w.querySelector('span').textContent = k.label;
        var out = w.querySelector('b'), inp = w.querySelector('input');
        inp.min = k.min; inp.max = k.max; inp.step = k.step || .05; inp.value = v[k.key] != null ? v[k.key] : 0; out.textContent = (+inp.value).toFixed(2).replace(/\.?0+$/, '') || '0';
        inp.oninput = function(){ v[k.key] = +inp.value; out.textContent = String(Math.round(v[k.key]*100)/100); var now = Object.assign({}, v, view()); if (cb.show) cb.show(now, true); };
        inps[k.key] = inp; knobs.appendChild(w);
      });
      if ((S.knobs || []).length) bar.appendChild(knobs);
      document.body.appendChild(bar);
      requestAnimationFrame(function(){ bar.classList.add('on'); });
      function view(){ var g = B.getView(), r = {}; (S.take || ['tilt', 'yaw', 'dist', 'pitch']).forEach(function(k){ r[k] = Math.round(g[k]*100)/100; }); return r; }
      function close(){ var b = bar; bar = null; if (!b) return; b.classList.remove('on'); setTimeout(function(){ b.remove(); }, DEFAULTS.fade*1000 + 50); }
      ok.onclick = function(){ saved[id] = Object.assign({}, v, view()); save(); close(); if (o.onSave) o.onSave(id); if (cb.done) cb.done(get(id)); };
      no.onclick = function(){ close(); if (cb.cancel) cb.cancel(); };
      rs.onclick = function(){ delete saved[id]; save(); if (o.onSave) o.onSave(id); v = get(id); Object.keys(inps).forEach(function(k){ inps[k].value = v[k] != null ? v[k] : 0; inps[k].oninput(); }); if (cb.show) cb.show(v); };
      if (cb.show) cb.show(v);
    }
    return { get:get, edit:edit, editing:function(){ return !!bar; },
      reset:function(id){ delete saved[id]; save(); if (o.onSave) o.onSave(id); }, resetAll:function(){ var ks = Object.keys(saved); saved = {}; save(); if (o.onSave) ks.forEach(function(id){ o.onSave(id); }); } };
  }

  function clear(key, id){ try { var s = JSON.parse(localStorage.getItem(key) || '{}') || {}; delete s[id]; localStorage.setItem(key, JSON.stringify(s)); } catch(_){} }
  window.CameraTuner = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create, clear:clear };
})();
