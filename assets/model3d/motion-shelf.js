// 動きの棚（MotionShelf）
// スマホから読み込んだ「動き入りGLB」を端末にしまい、キャラ（モデル）の動きの枠（待機・歩く…）に割り当てを覚える。
// 覚えるだけの部品。読み込んだ動きを実際に当てるのは 3Dキャラ部品（Chara3D）、見る・選ぶ画面は MotionLab。
//
//   <script src="../assets/model3d/motion-shelf.js"></script>
//   MotionShelf.addFile(file)            → Promise<{ id, name }>   GLBファイルをしまう（IndexedDB）
//   MotionShelf.files()                  → Promise<[{ id, name, size }]>
//   MotionShelf.load(id)                 → Promise<ArrayBuffer>
//   MotionShelf.removeFile(id)           → Promise  （そのファイルを使った割り当ても外す）
//   MotionShelf.assign(modelUrl, slot, fileId, clipName)   割り当てる（端末に覚える）
//   MotionShelf.unassign(modelUrl, slot)
//   MotionShelf.assigned(modelUrl)       → { slot:{ file, clip } }
//   モデルはファイル名で見分ける（ページの場所が違っても同じ割り当て）
(function(){
  var VERSION = '1.0.0';
  var DB = 'motionShelf', STORE = 'files', LS = 'motionShelfAssign';
  var dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise(function(ok, ng){
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function(){ r.result.createObjectStore(STORE, { keyPath:'id' }); };
      r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ng(r.error); };
    });
    return dbp;
  }
  function tx(mode, fn){ return db().then(function(d){ return new Promise(function(ok, ng){ var t = d.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s); t.oncomplete = function(){ ok(out instanceof IDBRequest ? out.result : out); }; t.onerror = function(){ ng(t.error); }; }); }); }
  function keyOf(url){ return String(url || '').split('?')[0].split('/').pop(); }
  function readAll(){ try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch(_){ return {}; } }
  function writeAll(a){ try { localStorage.setItem(LS, JSON.stringify(a)); } catch(_){} }

  window.MotionShelf = {
    VERSION: VERSION,
    addFile: function(file){
      return file.arrayBuffer().then(function(buf){
        var id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = { id:id, name:file.name.replace(/\.glb$/i, ''), size:buf.byteLength, buf:buf };
        return tx('readwrite', function(s){ s.put(rec); }).then(function(){ return { id:id, name:rec.name }; });
      });
    },
    files: function(){
      return tx('readonly', function(s){ return s.getAll(); }).then(function(all){ return (all || []).map(function(r){ return { id:r.id, name:r.name, size:r.size }; }); });
    },
    load: function(id){ return tx('readonly', function(s){ return s.get(id); }).then(function(r){ return r ? r.buf : null; }); },
    removeFile: function(id){
      var a = readAll(); Object.keys(a).forEach(function(m){ Object.keys(a[m]).forEach(function(k){ if (a[m][k].file === id) delete a[m][k]; }); }); writeAll(a);
      return tx('readwrite', function(s){ s.delete(id); });
    },
    assign: function(url, slot, file, clip){ var a = readAll(), k = keyOf(url); (a[k] = a[k] || {})[slot] = { file:file, clip:clip }; writeAll(a); },
    unassign: function(url, slot){ var a = readAll(), k = keyOf(url); if (a[k]){ delete a[k][slot]; writeAll(a); } },
    assigned: function(url){ return readAll()[keyOf(url)] || {}; }
  };
})();
