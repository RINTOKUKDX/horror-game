/* ============================================================================
   技能の成長ルール部品（HorrorGrowth） v1.0.0
   ※この部品を直したら、読み込む側の ?v= も同じ番号に上げる
   ----------------------------------------------------------------------------
   画面を持たない「計算だけ」の部品。数値はすべて下の DEFAULTS にまとめてある。

   決まり（仕様アイデア.md 成長判定）：
     ・ゲーム中、その場で成長する
     ・判定するのは「そのシナリオで初めて成功した時」と「クリティカルの時」
     ・1D100 が技能値より大きければ成功 → 技能値＋1D6
     ・上限 90（それ以上は特別なイベント・アイテムだけ。成長では超えない）
     ・成長しない技能がある（nogrow）

   使い方：
     var G = HorrorGrowth;
     var st = G.newScenario();                         // シナリオの始めに作る（初回の記録が空になる）
     var g = G.afterRoll(st, '目星', 60, 'success');   // 判定のあと毎回呼ぶ。outcome は 'critical'|'success'|'fail'|'fumble'
     // g が null なら成長判定なし。あれば { skill, before, roll, ok, gain, after, why:'first'|'critical', capped }
     // 技能値を g.after に書きかえるのは呼ぶ側の仕事
     G.tried(st)  // そのシナリオで判定済みの技能 { 目星:true, ... }
   ============================================================================ */
(function(){
  'use strict';
  var DEFAULTS = {
    die: 100,        // 成長判定のダイス（1D100）
    gainSides: 6,    // 伸びる量（1D6）
    gainDice: 1,
    cap: 90,         // 成長の上限
    nogrow: ['クトゥルフ神話', '信用', '母国語', '幸運', 'アイデア']   // 成長しない技能
  };

  function d(n){ return 1 + Math.floor(Math.random() * n); }
  function newScenario(){ return { tried:{} }; }
  function canGrow(skill){ return DEFAULTS.nogrow.indexOf(skill) < 0; }

  // 判定のタイミングか（そのシナリオで初めての成功／クリティカル）
  function timing(st, skill, outcome){
    if (!canGrow(skill)) return null;
    if (outcome === 'critical') return 'critical';
    if (outcome === 'success' && !st.tried[skill]) return 'first';
    return null;
  }

  // 成長のダイスを振る（rnd を渡すと出目を決められる：{ roll, gain }）
  function growRoll(skill, value, rnd){
    var D = DEFAULTS, roll = rnd && rnd.roll ? rnd.roll : d(D.die);
    var capped = value >= D.cap, ok = !capped && roll > value, gain = 0;
    if (ok){ if (rnd && rnd.gain) gain = rnd.gain; else for (var i = 0; i < D.gainDice; i++) gain += d(D.gainSides); }
    var after = ok ? Math.min(D.cap, value + gain) : value;
    return { skill:skill, before:value, roll:roll, ok:ok, gain:after - value, after:after, capped:capped };
  }

  function afterRoll(st, skill, value, outcome, rnd){
    var why = timing(st, skill, outcome);
    if (!why) return null;
    st.tried[skill] = true;
    var g = growRoll(skill, value, rnd); g.why = why;
    return g;
  }

  window.HorrorGrowth = {
    VERSION: '1.0.0', DEFAULTS: DEFAULTS,
    newScenario: newScenario, canGrow: canGrow, timing: timing,
    growRoll: growRoll, afterRoll: afterRoll,
    tried: function(st){ return st.tried; }
  };
})();
