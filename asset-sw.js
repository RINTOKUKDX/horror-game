// 素材の取り出し口（サービスワーカー）
// ページが assets/ の素材（画像・音・GLB・データ）を読む時、端末の「素材の倉庫」（AssetStore の IndexedDB）に
// 同じ場所の物があればそれを渡し、無ければ今まで通りサーバーから読む。
// プログラム（.js .css .html）と assets/lib・assets/store は絶対に差し替えない。素材をサーバーへ送ることもない。
// 登録は assets/store/asset-store.js がする。倉庫が空なら何もしない（いつも通り読む）。
var VERSION = '1.0.0';
var DB = 'assetStore', STORE = 'files', CH = 'assetStore';
var CODE = /\.(m?js|css|html?|map)$/i;
var index = null, pending = null;

self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

function openDB(){
  return new Promise(function(ok, ng){
    var r = indexedDB.open(DB, 1);
    r.onupgradeneeded = function(){ if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath:'path' }); };
    r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ng(r.error); };
  });
}
function req(mode, fn){
  return openDB().then(function(d){ return new Promise(function(ok, ng){
    var t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = function(){ d.close(); ok(q.result); }; t.onerror = function(){ d.close(); ng(t.error); };
  }); });
}
function loadIndex(){
  pending = req('readonly', function(s){ return s.getAllKeys(); })
    .then(function(keys){ index = new Set(keys || []); })
    .catch(function(){ index = new Set(); })
    .then(function(){ pending = null; });
  return pending;
}
function ready(){ return pending || (index ? Promise.resolve() : loadIndex()); }
try { new BroadcastChannel(CH).onmessage = function(e){ if (e.data && e.data.type === 'changed') loadIndex(); }; } catch(_){}
self.addEventListener('message', function(e){ if (e.data && e.data.type === 'changed') loadIndex(); });

function relOf(url){
  if (url.origin !== self.location.origin) return '';
  var base = new URL(self.registration.scope).pathname + 'assets/';
  if (url.pathname.indexOf(base) !== 0) return '';
  var rel = url.pathname.slice(base.length);
  try { rel = decodeURIComponent(rel); } catch(_){}
  rel = rel.normalize('NFC');
  if (!rel || CODE.test(rel) || /^(lib|store)\//.test(rel)) return '';
  return rel;
}
function answer(request, rec){
  var blob = rec.blob, type = rec.type || blob.type || 'application/octet-stream', size = blob.size;
  var range = request.headers.get('range'), m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m && (m[1] !== '' || m[2] !== '')){
    var s = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
    var en = (m[1] === '' || m[2] === '') ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (s <= en) return new Response(blob.slice(s, en + 1, type), { status:206, headers:{
      'Content-Type':type, 'Content-Length':String(en - s + 1), 'Content-Range':'bytes ' + s + '-' + en + '/' + size, 'Accept-Ranges':'bytes', 'Cache-Control':'no-store' } });
  }
  return new Response(blob, { status:200, headers:{ 'Content-Type':type, 'Content-Length':String(size), 'Accept-Ranges':'bytes', 'Cache-Control':'no-store' } });
}
function serve(request, rel){
  return ready().then(function(){
    if (!index.has(rel)) return fetch(request);
    return req('readonly', function(s){ return s.get(rel); }).then(function(rec){ return rec && rec.blob ? answer(request, rec) : fetch(request); });
  }).catch(function(){ return fetch(request); });
}
self.addEventListener('fetch', function(e){
  var request = e.request;
  if (request.method !== 'GET') return;
  var rel = relOf(new URL(request.url));
  if (!rel) return;
  if (index && !pending && !index.has(rel)) return;   // 倉庫に無い物はいつも通り（手を出さない）
  e.respondWith(serve(request, rel));
});
