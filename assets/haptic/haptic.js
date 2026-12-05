// 振動（Haptic）
// スマホをブルッと震わせるだけの小さな部品。ほかの部品から「コツッ」「カチッ」と頼むだけで使う。
//   Haptic.tick()   かすかな刻み（ドラムを回す時のコリコリ・タブ切替）
//   Haptic.click()  カチッ（スイッチの切替・ボタンを押した時）
//   Haptic.thud()   ドンッ（決定・重い動き）
//   Haptic.warn()   ブブッ（押せない・失敗）
//   Haptic.set(false)  振動を切る（端末に覚える）   Haptic.on()  今の入り切り
// 振動に対応していない端末（iPhoneなど）では何も起きない。
(function(){
  var VERSION = '1.0.0', KEY = 'hapticOn';
  var DEFAULTS = { tick:6, click:[14], thud:[30], warn:[24, 40, 24] };   // 振動の長さ(ms)。配列は「震える・止まる」の繰り返し
  var enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch(_){}
  function go(p){ if (!enabled) return; try { if (navigator.vibrate) navigator.vibrate(p); } catch(_){} }
  window.Haptic = {
    VERSION: VERSION, DEFAULTS: DEFAULTS,
    tick: function(){ go(DEFAULTS.tick); }, click: function(){ go(DEFAULTS.click); },
    thud: function(){ go(DEFAULTS.thud); }, warn: function(){ go(DEFAULTS.warn); },
    on: function(){ return enabled; },
    set: function(v){ enabled = !!v; try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch(_){} }
  };
})();
