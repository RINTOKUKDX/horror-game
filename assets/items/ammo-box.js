// 弾の箱（AmmoBox）
// 人ごとに「銃の中の弾」と「予備の弾（弾の種類ごと）」を覚える。戦闘が終わっても残る（端末に覚える）。計算と記憶だけ。
//   AmmoBox.inGun(人id, 武器id, 装弾数) → 銃の中の弾（初めては満タン）
//   AmmoBox.setGun(人id, 武器id, 数)
//   AmmoBox.reserve(人id, 弾の種類, 初めの数) → 予備の弾（初めては 初めの数）
//   AmmoBox.setReserve(人id, 弾の種類, 数)
//   AmmoBox.broken(人id, 武器id) / setBroken(人id, 武器id, true/false)   暴発で壊れた武器
//   AmmoBox.reset()   全部忘れる（満タンに戻る）
(function(){
  var VERSION = '1.0.0', KEY = 'ammoBox';
  var DEFAULTS = { reserveMags: 3 };   // 予備の弾の初めの数（装弾数の何倍）
  var S = { gun:{}, res:{}, broken:{} };
  try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v) S = Object.assign(S, v); } catch(_){}
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(_){} }
  window.AmmoBox = {
    VERSION: VERSION, DEFAULTS: DEFAULTS,
    inGun: function(u, w, mag){ var k = u + '|' + w; if (S.gun[k] == null){ S.gun[k] = mag || 0; save(); } return S.gun[k]; },
    setGun: function(u, w, n){ S.gun[u + '|' + w] = Math.max(0, n|0); save(); },
    reserve: function(u, type, first){ var k = u + '|' + (type || '?'); if (S.res[k] == null){ S.res[k] = first || 0; save(); } return S.res[k]; },
    setReserve: function(u, type, n){ S.res[u + '|' + (type || '?')] = Math.max(0, n|0); save(); },
    broken: function(u, w){ return !!S.broken[u + '|' + w]; },
    setBroken: function(u, w, on){ if (on) S.broken[u + '|' + w] = true; else delete S.broken[u + '|' + w]; save(); },
    reset: function(){ S = { gun:{}, res:{}, broken:{} }; save(); }
  };
})();
