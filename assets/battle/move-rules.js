// 移動のルール（MoveRules）
// 移動にかかる行動P（平ら・斜め・よじ登る・よじ降りる）と、飛び降りた時のダメージを計算するだけの部品。
// 数値は DEFAULTS に集める。設定の「移動時のダメージ計算」（MoveRulesPanel）で変えた値はこの端末に覚える。
//
//   MoveRules.get()                         今の数値（DEFAULTS に変えた分を重ねたもの）
//   MoveRules.set(key, 値)  MoveRules.reset()
//   MoveRules.stepCost(斜めの回数, 元の段, 先の段, 'jump'|'climb')
//     → { cost:行動P, fall:飛び降りた段数（危ない時だけ）, climb:登る段数（climbRoll 以上の時だけ。登攀を振る）, up:登る分のP }
//       斜めの回数＝この1歩を入れて何回目の斜めか（0＝まっすぐ）。2回目ごとに diag P（1→2→1→2…で円に近い範囲になる）
//   MoveRules.fallRoll(段数) → { hit:当たったか, dmg:ダメージ, chance:%, formula:'1D3' }
//   MoveRules.roll('2D6')   ダイスの式を振る
(function(){
  var VERSION = '1.1.0';
  var KEY = 'moveRulesV2';   // V1 から upN だけ外して引き継ぐ（2段目からも1段＋1Pに変えたため）

  var DEFAULTS = {
    step: 1,            // 平らな1マス
    diag: 2,            // 斜めの2回目ごとの1マス（1回目は step）
    up1: 1,             // 1段よじ登る（移動の P に足す）
    upN: 1,             // 2段目からも1段ごと
    climbRoll: 3,       // この段数以上を一度に登る時は「登攀」を振る（成功＝登る分のPが半分、失敗＝登れない）
    jumpFree: 2,        // ここまでの高さなら飛び降りてもタダ・安全（段）
    down1: 1,           // よじ降りる：1段
    down2: 2,           // よじ降りる：2段（合計）
    downN: 2,           // よじ降りる：3段目からは1段ごと
    // 飛び降りのダメージ（jumpFree より高い時）。chance＝ダメージを受ける確率(%)、dmg＝ダメージの式。これより高い所は一番上の段を使う
    fall: { 3:{ chance:50, dmg:'1D3' }, 4:{ chance:65, dmg:'1D6' }, 5:{ chance:80, dmg:'2D6' } }
  };
  var DICE = ['1', '2', '1D2', '1D3', '1D4', '1D6', '1D8', '1D10', '2D6', '3D6', '4D6'];   // 設定で選べるダメージの式

  var over = {}, previewHeight = null;
  try { var raw = localStorage.getItem(KEY); if (raw == null){ var o1 = JSON.parse(localStorage.getItem('moveRulesV1') || '{}') || {}; delete o1.upN; over = o1; } else over = JSON.parse(raw) || {}; } catch(_){ over = {}; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(over)); } catch(_){} }
  function get(){
    var R = JSON.parse(JSON.stringify(DEFAULTS));
    Object.keys(over).forEach(function(k){
      if (k.indexOf('fall.') === 0){ var p = k.split('.'); R.fall[p[1]] = R.fall[p[1]] || {}; R.fall[p[1]][p[2]] = over[k]; }
      else R[k] = over[k];
    });
    if(previewHeight!==null)R.climbRoll=previewHeight;
    return R;
  }
  function set(k, v){ if(k==="climbRoll")previewHeight=null; over[k] = v; save(); }
  function reset(){ previewHeight=null; over = {}; save(); }

  // よじ登る・よじ降りるのP
  function upCost(R, d){ return d <= 0 ? 0 : R.up1 + R.upN*(d-1); }
  function downCost(R, d){ return d <= 0 ? 0 : d === 1 ? R.down1 : d === 2 ? R.down2 : R.down2 + R.downN*(d-2); }

  function stepCost(diagN, from, to, mode){
    var R = get(), cost = diagN > 0 && diagN % 2 === 0 ? R.diag : R.step, d = (to || 0) - (from || 0), fall = 0;
    var climb = 0, up = 0;
    if (d > 0){ up = upCost(R, d); cost += up; if (d >= R.climbRoll) climb = d; }
    else if (d < 0){
      var h = -d;
      if (h > R.jumpFree){ if (mode === 'climb') cost += downCost(R, h); else fall = h; }   // 高い所：よじ降りる（P）か、飛び降りる（危ない）
    }
    return { cost:cost, fall:fall, climb:climb, up:up };
  }
  function roll(f){
    var m = String(f).match(/^(\d+)D(\d+)$/i);
    if (!m) return +f || 0;
    var n = 0; for (var i=0;i<+m[1];i++) n += 1 + Math.floor(Math.random()*+m[2]);
    return n;
  }
  function fallOf(h){ var R = get(), ks = Object.keys(R.fall).map(Number).sort(function(a, b){ return a-b; }), k = ks[0];
    ks.forEach(function(x){ if (x <= h) k = x; }); return R.fall[k]; }
  function fallRoll(h){
    var F = fallOf(h), hit = Math.random()*100 < F.chance;
    return { hit:hit, dmg:hit ? roll(F.dmg) : 0, chance:F.chance, formula:F.dmg };
  }

  window.MoveRules = { VERSION:VERSION, DEFAULTS:DEFAULTS, DICE:DICE,
    trialHeight:function(v){if(window!==window.parent&&(v===null||Number.isSafeInteger(v)&&v>=2))previewHeight=v;}, get:get, set:set, reset:reset,
    stepCost:stepCost, upCost:function(d){ return upCost(get(), d); }, downCost:function(d){ return downCost(get(), d); },
    fallOf:fallOf, fallRoll:fallRoll, roll:roll };
})();
