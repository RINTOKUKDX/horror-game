// 素材の倉庫（AssetStore）
// ゲームの素材（画像・効果音・BGM・GLB・シナリオのデータ）をスマホの中（IndexedDB）にしまい、共通の取り出し口から渡す部品。
// 素材は「sfx/〇〇.mp3」のような assets/ からの場所の名前のまま覚える。サーバーへは何も送らない。
// 倉庫にある物は倉庫から、無い物は今まで通りサーバー（GitHub）から読む。ゲームを更新しても倉庫は消えない。
// 見る・入れる画面は AssetStorePanel、ZIPの読み書きは ZipIO（必要な時に自分で読み込む）。
//
//   <script src="../assets/store/asset-store.js"></script>   ← ページの head に。これだけで取り出し口（asset-sw.js）が働く
//   共通の取り出し口
//     ・画像・音・GLB を今まで通り '../assets/sfx/〇〇.mp3' のように読めば、倉庫にある物は自動で倉庫から渡る（asset-sw.js）
//     AssetStore.url(path)        → Promise<string>  使える場所（倉庫にあれば blob:、無ければサーバーの場所）
//     AssetStore.get(path)        → Promise<Blob|null> 倉庫の中身だけ
//     AssetStore.fetch(path)      → Promise<Response>  倉庫→サーバーの順
//     AssetStore.text(path) / json(path)               シナリオのデータなど
//   しまう・消す
//     AssetStore.put(path, blob, { overwrite })  → Promise<'added'|'replaced'|'skipped'>
//     AssetStore.remove(path) / clear()
//     AssetStore.moveFolder(from, to, onProgress)  フォルダの中身をまとめて移す（平らに並べる）
//     AssetStore.importZip(file, opt) / importFiles(files, opt)   opt：{ overwrite:true, folder:'sfx', onProgress(done, total, name) }
//     AssetStore.backup(onProgress) → Promise<Blob>   全部をZIPに（assets/〇〇 の形）
//   見る
//     AssetStore.list() → Promise<[{ path, size, type, kind, time }]>   AssetStore.has(path)（同期・一覧を読んだ後）
//     AssetStore.usage() → Promise<{ count, bytes, quota, used, persisted }>
//     AssetStore.status() → 'on'（取り出し口が働いている）／'wait'（次に開いた時から）／'off'（使えないブラウザ）
//     AssetStore.onChange(fn)   中身が変わった時（ほかのタブも）
//     AssetStore.mergeManifest()  倉庫の効果音・背景・BGM を素材の一覧（window.ASSETS）に足す（素材えらび・曲の棚が呼ぶ）
(function(){
  'use strict';
  if (window.AssetStore) return;
  var VERSION = '1.1.1';
  var DB = 'assetStore', STORE = 'files', CH = 'assetStore', RELOAD_KEY = 'assetStore:reloaded';
  var me = (document.currentScript && document.currentScript.src) || '';
  var ROOT = me ? me.replace(/assets\/store\/asset-store\.js.*$/, '') : new URL('./', location.href).href;
  var BASE = ROOT + 'assets/';
  var TYPES = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', svg:'image/svg+xml',
    mp3:'audio/mpeg', ogg:'audio/ogg', wav:'audio/wav', m4a:'audio/mp4', aac:'audio/aac', opus:'audio/ogg',
    glb:'model/gltf-binary', gltf:'model/gltf+json', bin:'application/octet-stream', fbx:'application/octet-stream',
    json:'application/json', txt:'text/plain', md:'text/markdown', csv:'text/csv', ttf:'font/ttf', otf:'font/otf', woff2:'font/woff2' };
  var KINDS = { image:/^(png|jpe?g|webp|gif|svg)$/, sound:/^(mp3|ogg|wav|m4a|aac|opus)$/, model:/^(glb|gltf|bin|fbx)$/, data:/^(json|txt|md|csv)$/ };
  var CODE = /\.(m?js|css|html?|map)$/i;
  var KNOWN_TOP = /^(sfx|se|bg|bgm|model3d|chara|tachie|nakoto|fx|dice|event|scenario|sound|img|images|ui)$/;

  function ext(p){ var m = /\.([^.\/]+)$/.exec(p); return m ? m[1].toLowerCase() : ''; }
  function typeOf(p){ return TYPES[ext(p)] || 'application/octet-stream'; }
  function kindOf(p){ var e = ext(p); for (var k in KINDS) if (KINDS[k].test(e)) return k; return 'other'; }
  // どんな書き方でも「sfx/〇〇.mp3」の形にそろえる
  function norm(p){
    p = String(p || '');
    if (/^[a-z][a-z0-9+.-]*:/i.test(p)){ try { p = new URL(p).pathname; } catch(_){} }
    p = p.split('#')[0].split('?')[0].replace(/\\/g, '/');
    try { p = decodeURIComponent(p); } catch(_){}
    var s = p.split('/').filter(function(x){ return x && x !== '.' && x !== '..'; });
    var i = s.indexOf('assets'); if (i >= 0) s = s.slice(i + 1);
    return s.join('/').normalize('NFC');
  }
  function okPath(p){ return !!p && !CODE.test(p) && !/^(lib|store)\//.test(p) && !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/.test(p) && !/(^|\/)\./.test(p); }
  function serverURL(p){ return BASE + p.split('/').map(encodeURIComponent).join('/'); }

  /* ---------- しまう場所（IndexedDB） ---------- */
  var dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise(function(ok, ng){
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function(){ if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath:'path' }); };
      r.onsuccess = function(){ var d = r.result; d.onversionchange = function(){ d.close(); dbp = null; }; ok(d); };
      r.onerror = function(){ dbp = null; ng(r.error); };
    });
    return dbp;
  }
  function tx(mode, fn){
    return db().then(function(d){ return new Promise(function(ok, ng){
      var t = d.transaction(STORE, mode), out = fn(t.objectStore(STORE));
      t.oncomplete = function(){ ok(out instanceof IDBRequest ? out.result : out); };
      t.onerror = function(){ ng(t.error); }; t.onabort = function(){ ng(t.error || new Error('保存できませんでした（空きが足りない可能性）')); };
    }); });
  }

  /* ---------- 一覧（中身を読まずに場所と大きさだけ） ---------- */
  var idx = null, idxp = null, urls = {};
  function loadIndex(){
    idxp = tx('readonly', function(s){
      var out = [], c = s.openCursor();
      c.onsuccess = function(){ var cur = c.result; if (!cur) return; var v = cur.value; out.push({ path:v.path, size:v.size, type:v.type, kind:kindOf(v.path), time:v.time }); cur.continue(); };
      return out;
    }).then(function(list){ idx = {}; list.forEach(function(r){ idx[r.path] = r; }); return list; })
      .catch(function(){ idx = {}; return []; });
    return idxp;
  }
  function index(){ return idx ? Promise.resolve(idx) : (idxp || loadIndex()).then(function(){ return idx; }); }

  var listeners = [], chan = null;
  try { chan = new BroadcastChannel(CH); chan.onmessage = function(e){ if (e.data && e.data.type === 'changed') changed(false); }; } catch(_){}
  function changed(tell){
    Object.keys(urls).forEach(function(k){ URL.revokeObjectURL(urls[k]); }); urls = {};
    return loadIndex().then(function(){
      if (tell){
        try { if (chan) chan.postMessage({ type:'changed' }); } catch(_){}
        try { var sw = navigator.serviceWorker && navigator.serviceWorker.controller; if (sw) sw.postMessage({ type:'changed' }); } catch(_){}
      }
      merge();
      listeners.forEach(function(fn){ try { fn(); } catch(_){} });
    });
  }

  /* ---------- 取り出し口（サービスワーカー） ---------- */
  var swState = 'off';
  function startSW(){
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) return;
    swState = navigator.serviceWorker.controller ? 'on' : 'wait';
    navigator.serviceWorker.addEventListener('controllerchange', function(){ swState = 'on'; listeners.forEach(function(fn){ try { fn(); } catch(_){} }); });
    navigator.serviceWorker.register(ROOT + 'asset-sw.js', { scope:ROOT }).catch(function(e){ console.warn('AssetStore: 取り出し口を登録できません', e); swState = 'off'; });
    // 倉庫に素材があるのに、このページがまだ取り出し口を通っていない時（最初の1回）は、取り出し口が働いてから1度だけ読み直す
    index().then(function(ix){
      if (!Object.keys(ix).length || navigator.serviceWorker.controller) { try { sessionStorage.removeItem(RELOAD_KEY); } catch(_){} return; }
      navigator.serviceWorker.ready.then(function(){
        setTimeout(function(){
          var done = ''; try { done = sessionStorage.getItem(RELOAD_KEY) || ''; } catch(_){}
          if (navigator.serviceWorker.controller && !done){ try { sessionStorage.setItem(RELOAD_KEY, '1'); } catch(_){} location.reload(); }
        }, 300);
      });
    });
  }

  /* ---------- 素材の一覧（window.ASSETS）へ足す ---------- */
  var MERGE = [ ['sfx', 'mp3'], ['se', 'mp3'], ['bg', 'webp'], ['bgm', 'mp3'] ];
  function merge(){
    var A = window.ASSETS; if (!A || !idx) return;
    Object.keys(idx).forEach(function(p){
      MERGE.forEach(function(m){
        var pre = m[0] + '/', suf = '.' + m[1];
        if (p.indexOf(pre) !== 0 || p.slice(-suf.length) !== suf) return;
        var name = p.slice(pre.length, -suf.length); if (!name || name.indexOf('/') >= 0) return;
        A[m[0]] = A[m[0]] || []; if (A[m[0]].indexOf(name) < 0) A[m[0]].push(name);
      });
    });
  }

  /* ---------- ZIP部品を必要な時に読む ---------- */
  var zipp = null;
  function zip(){
    if (window.ZipIO) return Promise.resolve(window.ZipIO);
    if (zipp) return zipp;
    zipp = new Promise(function(ok, ng){
      var s = document.createElement('script'); s.src = BASE + 'store/zip-io.js?v=' + VERSION;
      s.onload = function(){ ok(window.ZipIO); }; s.onerror = function(){ zipp = null; ng(new Error('ZIP部品を読めません')); };
      document.head.appendChild(s);
    });
    return zipp;
  }

  // ZIPやフォルダの中の場所 → 倉庫の場所（assets/ より前は捨てる・全部が同じ箱に入っていればその箱を外す）
  function plan(names, folder){
    var paths = names.map(function(n){
      var s = String(n || '').replace(/\\/g, '/').split('/').filter(function(x){ return x && x !== '.' && x !== '..'; });
      var i = s.indexOf('assets'); return { s:i >= 0 ? s.slice(i + 1) : s, hadAssets:i >= 0 };
    });
    var tops = {}, deep = true;
    paths.forEach(function(x){ if (x.hadAssets) return; if (x.s.length < 2) deep = false; else tops[x.s[0]] = 1; });
    var t = Object.keys(tops);
    if (deep && t.length === 1 && !KNOWN_TOP.test(t[0])) paths.forEach(function(x){ if (!x.hadAssets) x.s = x.s.slice(1); });
    // 入れる場所が決まっていて、ゲームの素材フォルダ（sfx・bg…）で始まらない物は、入れる場所の直下に平らに並べる
    // （ZIPの中の「Airport/〇〇.mp3」なども sfx/〇〇.mp3 へ。同じ名前が重なる時だけ「Airport_〇〇.mp3」）
    var F = folder ? norm(folder).split('/').filter(Boolean) : [], seen = {};
    return paths.map(function(x){
      var s = x.s.slice();
      if (F.length && (s.length === 1 || !KNOWN_TOP.test(s[0]))){
        var name = s[s.length - 1], key = F.concat(name).join('/').normalize('NFC');
        if (seen[key] && s.length > 1) name = s.slice(0, -1).join('_') + '_' + name;
        s = F.concat(name);
      }
      var out = s.join('/').normalize('NFC'); seen[out] = 1;
      return out;
    });
  }
  function persist(){ try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch(_){} }

  function putOne(path, blob, overwrite){
    path = norm(path);
    if (!okPath(path)) return Promise.resolve('skipped');
    return index().then(function(ix){
      var had = !!ix[path];
      if (had && overwrite === false) return 'skipped';
      var type = typeOf(path);
      var b = blob.type === type ? blob : new Blob([blob], { type:type });
      var rec = { path:path, blob:b, type:type, size:b.size, time:Date.now() };
      return tx('readwrite', function(s){ s.put(rec); }).then(function(){ idx[path] = { path:path, size:rec.size, type:type, kind:kindOf(path), time:rec.time }; return had ? 'replaced' : 'added'; });
    });
  }
  function runAll(items, opt, read){
    opt = opt || {}; persist();
    var res = { added:0, replaced:0, skipped:0, failed:0, errors:[] }, i = 0;
    function next(){
      if (i >= items.length) return changed(true).then(function(){ return res; });
      var it = items[i++];
      if (opt.onProgress) opt.onProgress(i - 1, items.length, it.path);
      if (!okPath(it.path)){ res.skipped++; return next(); }
      return read(it).then(function(blob){ return putOne(it.path, blob, opt.overwrite !== false); })
        .then(function(r){ res[r]++; }, function(e){ res.failed++; res.errors.push(it.path + '：' + (e && e.message || e)); })
        .then(next);
    }
    return next().then(function(r){ if (opt.onProgress) opt.onProgress(items.length, items.length, ''); return r; });
  }

  window.AssetStore = {
    VERSION:VERSION, ROOT:ROOT, BASE:BASE, norm:norm, kindOf:kindOf, typeOf:typeOf, serverURL:function(p){ return serverURL(norm(p)); },

    list:function(){ return index().then(function(ix){ return Object.keys(ix).sort().map(function(k){ return ix[k]; }); }); },
    has:function(p){ return !!(idx && idx[norm(p)]); },
    get:function(p){ p = norm(p); return tx('readonly', function(s){ return s.get(p); }).then(function(r){ return r ? r.blob : null; }).catch(function(){ return null; }); },
    url:function(p){
      p = norm(p);
      return index().then(function(ix){
        if (!ix[p]) return serverURL(p);
        if (urls[p]) return urls[p];
        return window.AssetStore.get(p).then(function(b){ return b ? (urls[p] = URL.createObjectURL(b)) : serverURL(p); });
      });
    },
    fetch:function(p){
      p = norm(p);
      return window.AssetStore.get(p).then(function(b){ return b ? new Response(b, { headers:{ 'Content-Type':b.type || typeOf(p) } }) : fetch(serverURL(p)); });
    },
    text:function(p){ return window.AssetStore.fetch(p).then(function(r){ if (!r.ok) throw new Error('読めません：' + p); return r.text(); }); },
    json:function(p){ return window.AssetStore.text(p).then(JSON.parse); },

    put:function(p, blob, opt){ persist(); return putOne(p, blob, !(opt && opt.overwrite === false)).then(function(r){ return changed(true).then(function(){ return r; }); }); },
    remove:function(p){ p = norm(p); return tx('readwrite', function(s){ s.delete(p); }).then(function(){ return changed(true); }); },
    // フォルダの中身をまとめて別のフォルダへ移す（中のフォルダは名前を _ でつなげて平らに。同じ名前があれば「元のフォルダ名_」を付ける）
    moveFolder:function(from, to, onProgress){
      from = norm(from); to = norm(to);
      return index().then(function(ix){
        var list = Object.keys(ix).filter(function(p){ return p.indexOf(from + '/') === 0; }), i = 0, moved = 0;
        function next(){
          if (i >= list.length) return changed(true).then(function(){ return moved; });
          var p = list[i++], rest = p.slice(from.length + 1).split('/').join('_'), q = to + '/' + rest;
          if (ix[q] && q !== p) q = to + '/' + from.split('/').pop() + '_' + rest;
          if (onProgress) onProgress(i - 1, list.length, p);
          return window.AssetStore.get(p).then(function(b){
            if (!b) return;
            return putOne(q, b, true).then(function(){ return tx('readwrite', function(s){ s.delete(p); }); }).then(function(){ delete idx[p]; moved++; });
          }).then(next);
        }
        return next();
      });
    },
    clear:function(){ return tx('readwrite', function(s){ s.clear(); }).then(function(){ return changed(true); }); },

    importFiles:function(files, opt){
      files = Array.prototype.slice.call(files || []);
      var paths = plan(files.map(function(f){ return f.webkitRelativePath || f.name; }), opt && opt.folder);
      return runAll(files.map(function(f, k){ return { path:paths[k], file:f }; }), opt, function(it){ return it.file.arrayBuffer().then(function(b){ return new Blob([b]); }); });
    },
    importZip:function(file, opt){
      return zip().then(function(Z){ return Z.list(file).then(function(ents){
        ents = ents.filter(function(e){ return !e.dir; });
        var paths = plan(ents.map(function(e){ return e.name; }), opt && opt.folder);
        return runAll(ents.map(function(e, k){ return { path:paths[k], ent:e }; }), opt, function(it){ return Z.extract(file, it.ent, typeOf(it.path)); });
      }); });
    },
    // 選択したフォルダ直下だけを読み取り、元データを変更しない。
    backupFolder:function(folder, onProgress){
      return window.AssetStore.list().then(function(all){
        var selected = all.filter(function(r){ var i = r.path.lastIndexOf('/'); return (i < 0 ? '' : r.path.slice(0, i)) === folder; });
        if (!selected.length) throw new Error('対象の素材がありません');
        return zip().then(function(Z){
          return Z.build(selected.map(function(r){ return { name:'assets/' + r.path, get:function(){ return window.AssetStore.get(r.path).then(function(b){ if (!b || b.size !== r.size) throw new Error('素材を読み取れません：' + r.path); return b; }); } }; }), onProgress);
        });
      });
    },
    backup:function(onProgress){
      return Promise.all([zip(), window.AssetStore.list()]).then(function(a){
        return a[0].build(a[1].map(function(r){ return { name:'assets/' + r.path, get:function(){ return window.AssetStore.get(r.path); } }; }), onProgress);
      });
    },

    usage:function(){
      return index().then(function(ix){
        var keys = Object.keys(ix), bytes = keys.reduce(function(s, k){ return s + (ix[k].size || 0); }, 0);
        var est = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve({});
        var per = navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false);
        return Promise.all([est.catch(function(){ return {}; }), per.catch(function(){ return false; })]).then(function(r){
          return { count:keys.length, bytes:bytes, quota:r[0].quota || 0, used:r[0].usage || 0, persisted:!!r[1] };
        });
      });
    },
    status:function(){ return swState; },
    onChange:function(fn){ listeners.push(fn); return function(){ listeners = listeners.filter(function(f){ return f !== fn; }); }; },
    mergeManifest:merge
  };

  loadIndex().then(merge);
  startSW();
})();
