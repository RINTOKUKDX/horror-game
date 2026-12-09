// 曲の棚（BgmShelf）
// スマホの中の曲をまとめて取り込み、その端末に保存しておく部品。棚を開いて、試し聞き・選ぶ・消すができる。
// 曲を鳴らすのは音係（SoundBox）。この部品は「曲をしまう・選ぶ」だけ。
//
//   BgmShelf.open({
//     parent: 要素, title: '戦闘のBGM',
//     current: 今選んでいる鍵,               '' ＝仮の曲、'bgm/曲.mp3' ＝最初から入っている曲、'dev:番号' ＝取り込んだ曲
//     onPick: function(key, name){ ... },   選んだとき
//     onClose: function(){ ... }
//   });
//   BgmShelf.url(key) → Promise（鳴らせる場所。'dev:' は端末の中の曲を取り出して渡す。'' は null）
//   BgmShelf.name(key) → Promise（曲の名前）
//   最初から入っている曲は assets/manifest.js の bgm（window.ASSETS.bgm）から並べる
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = { db:'bgmShelf', store:'songs', fadeOut:.6, previewVol:.8, base:'../assets/' };

  // ===== 端末に保存（IndexedDB）=====
  var dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise(function(ok, ng){
      var rq = indexedDB.open(DEFAULTS.db, 1);
      rq.onupgradeneeded = function(){ rq.result.createObjectStore(DEFAULTS.store, { keyPath:'id', autoIncrement:true }); };
      rq.onsuccess = function(){ ok(rq.result); }; rq.onerror = function(){ ng(rq.error); };
    });
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch(_){}   // 勝手に消されないように頼む
    return dbp;
  }
  function tx(mode, fn){ return db().then(function(d){ return new Promise(function(ok, ng){
    var t = d.transaction(DEFAULTS.store, mode), s = t.objectStore(DEFAULTS.store), r = fn(s);
    t.oncomplete = function(){ ok(r && r.result); }; t.onerror = function(){ ng(t.error); }; }); }); }
  function all(){ return tx('readonly', function(s){ return s.getAll(); }).then(function(a){ return a || []; }); }
  function getOne(id){ return tx('readonly', function(s){ return s.get(id); }); }
  function add(file){ return tx('readwrite', function(s){ return s.add({ name:file.name.replace(/\.[^.]+$/, ''), blob:file, size:file.size, added:Date.now() }); }); }
  function del(id){ return tx('readwrite', function(s){ return s.delete(id); }); }

  var urls = {};
  function url(key){
    if (!key) return Promise.resolve(null);
    if (key.indexOf('dev:') === 0){
      var id = +key.slice(4); if (urls[id]) return Promise.resolve(urls[id]);
      return getOne(id).then(function(r){ if (!r) return null; return (urls[id] = URL.createObjectURL(r.blob)); }).catch(function(){ return null; });
    }
    return Promise.resolve(DEFAULTS.base + key.split('/').map(encodeURIComponent).join('/'));
  }
  function name(key){
    if (!key) return Promise.resolve('仮の曲');
    if (key.indexOf('dev:') === 0) return getOne(+key.slice(4)).then(function(r){ return r ? r.name : null; }).catch(function(){ return null; });
    return Promise.resolve(key.replace(/^bgm\/|\.mp3$/g, ''));
  }

  // ===== 見た目 =====
  var css = ''
    + '.bs-back{position:absolute;inset:0;z-index:80;background:rgba(0,0,0,.55);opacity:0;transition:opacity .3s ease;display:flex;align-items:center;justify-content:center;}'
    + '.bs-back.on{opacity:1;}'
    + '.bs-panel{width:min(620px,calc(100% - 24px));height:calc(100% - 24px);display:flex;flex-direction:column;background:#120e0b;border:1px solid #6b5a3a;border-radius:6px;color:#e8e2da;font-family:"Noto Serif JP","Yu Mincho",serif;}'
    + '.bs-top{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #3a3020;}'
    + '.bs-top b{flex:1;font-weight:normal;font-size:15px;color:#c7b07c;}'
    + '.bs-btn{font:inherit;font-size:13px;padding:7px 12px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;cursor:pointer;white-space:nowrap;}'
    + '.bs-btn.main{background:#3a2a14;color:#f3e3bd;border-color:#c7a35a;}'
    + '.bs-btn.warn{color:#ff9a8a;border-color:#8e3a2e;}'
    + '.bs-list{flex:1;overflow-y:auto;padding:4px 8px;-webkit-overflow-scrolling:touch;}'
    + '.bs-row{display:flex;align-items:center;gap:8px;padding:6px 4px;border-bottom:1px solid rgba(199,176,124,.12);}'
    + '.bs-row.cur{background:rgba(199,176,124,.12);}'
    + '.bs-nm{flex:1;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}'
    + '.bs-nm small{color:#928b82;font-size:11px;margin-left:6px;}'
    + '.bs-play{width:36px;padding:7px 0;text-align:center;}'
    + '.bs-sec{font-size:11px;color:#928b82;padding:8px 4px 2px;letter-spacing:.1em;}'
    + '.bs-note{font-size:12px;color:#928b82;padding:10px 4px;line-height:1.6;}';
  function inject(){ if (document.getElementById('bs-css')) return; var s = document.createElement('style'); s.id = 'bs-css'; s.textContent = css; document.head.appendChild(s); }
  function h(tag, cls, txt){ var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function open(o){
    inject(); o = o || {};
    var back = h('div', 'bs-back'), panel = h('div', 'bs-panel'), top = h('div', 'bs-top'), list = h('div', 'bs-list');
    var addB = h('label', 'bs-btn main', '＋ 曲を追加'), inp = h('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.multiple = true; inp.style.display = 'none'; addB.appendChild(inp);
    var closeB = h('button', 'bs-btn', '閉じる');
    top.appendChild(h('b', '', o.title || 'BGM')); top.appendChild(addB); top.appendChild(closeB);
    panel.appendChild(top); panel.appendChild(list); back.appendChild(panel); (o.parent || document.body).appendChild(back);
    requestAnimationFrame(function(){ back.classList.add('on'); });
    var cur = o.current || '', au = null, playing = null, sure = null;

    // 試し聞き（止める時はフェード）
    function stopPreview(){
      if (!au) return; var a = au, v = a.volume, t0 = performance.now(); au = null; playing = null;
      (function f(){ var k = 1 - (performance.now() - t0)/(DEFAULTS.fadeOut*1000); if (k <= 0){ a.pause(); return; } a.volume = v*k; requestAnimationFrame(f); })();
    }
    function preview(key, btn){
      var again = playing === key; stopPreview(); render();
      if (again) return;
      url(key).then(function(u){ if (!u) return; au = new Audio(u); au.volume = DEFAULTS.previewVol; au.loop = true; au.play().catch(function(){}); playing = key; render(); });
    }
    function row(key, nm, sub, canDel){
      var r = h('div', 'bs-row' + (key===cur ? ' cur' : ''));
      if (key){ var p = h('button', 'bs-btn bs-play', playing===key ? '■' : '▶'); p.onclick = function(){ preview(key, p); }; r.appendChild(p); }
      var n = h('div', 'bs-nm', nm); if (sub){ n.appendChild(h('small', '', sub)); } r.appendChild(n);
      if (canDel){ var d = h('button', 'bs-btn warn', sure===key ? '本当に消す' : '消す');
        d.onclick = function(){ if (sure !== key){ sure = key; render(); return; } sure = null; if (playing===key) stopPreview();
          var id = +key.slice(4); if (urls[id]){ URL.revokeObjectURL(urls[id]); delete urls[id]; } del(id).then(render); };
        r.appendChild(d); }
      var pk = h('button', 'bs-btn main', key===cur ? '使用中' : 'これ');
      pk.onclick = function(){ cur = key; if (o.onPick) o.onPick(key, nm); close(); };
      r.appendChild(pk); list.appendChild(r);
    }
    function render(){
      all().then(function(songs){
        list.innerHTML = '';
        row('', '仮の曲', 'プログラムで作った音', false);
        if (window.AssetStore) AssetStore.mergeManifest();   // 端末の倉庫（AssetStore）の曲も並べる
        var A = (window.ASSETS && window.ASSETS.bgm) || [];
        if (A.length){ list.appendChild(h('div', 'bs-sec', '最初から入っている曲')); A.forEach(function(n){ row('bgm/'+n+'.mp3', n, '', false); }); }
        list.appendChild(h('div', 'bs-sec', 'この端末に入れた曲'));
        if (!songs.length) list.appendChild(h('div', 'bs-note', '「＋ 曲を追加」から、スマホの中の曲をまとめて選べます。入れた曲はこの端末だけに保存されます。'));
        songs.forEach(function(s){ row('dev:'+s.id, s.name, (s.size/1048576).toFixed(1)+'MB', true); });
      }).catch(function(){ list.innerHTML = ''; list.appendChild(h('div', 'bs-note', 'この端末では曲を保存できませんでした。')); });
    }
    inp.onchange = function(){
      var fs = [].slice.call(inp.files || []); inp.value = ''; if (!fs.length) return;
      list.appendChild(h('div', 'bs-note', fs.length + '曲を入れています……'));
      fs.reduce(function(p, f){ return p.then(function(){ return add(f).catch(function(e){ console.warn("bgmShelf add", e); }); }); }, Promise.resolve()).then(render);
    };
    function close(){ stopPreview(); back.classList.remove('on'); setTimeout(function(){ back.remove(); }, 320); if (o.onClose) o.onClose(); }
    closeB.onclick = close;
    back.addEventListener('pointerdown', function(e){ if (e.target === back) close(); });
    render();
    return { close:close };
  }

  window.BgmShelf = { VERSION:VERSION, DEFAULTS:DEFAULTS, open:open, url:url, name:name, list:all };
})();
