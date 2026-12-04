// 敵の図鑑（EnemyLore）  計算と記憶だけの部品。画面は持たない（見せるのは EnemyInfo）
//   敵の種類（kind）ごとに、分かったことを端末に覚える。負けて挑み直しても残る。同じ種類なら別の個体でも共通。
//     装甲の見当：最初は分からない。攻撃が当たるたびに、本当の値を含む幅（3〜8 → 4〜7 …）で少しずつ絞れる。
//                 幅を縮める側は乱数で決めるので、どちらが本当の値に近いかは分からない
//     説明      ：クトゥルフ神話技能に成功すると明かされる
//     武器      ：見て分かる大きな武器は最初から。目星に成功すると隠し持った物も。使われたらその時に足す
//
// 使い方（ページ側）
//   var lore = EnemyLore.create();                 // 端末に覚える（localStorage）
//   lore.get(kind)          → { armor:[下, 上] | null, desc:true/false, weapons:['ナイフ', …] }
//   lore.hit(kind, 本当の装甲) → 新しい見当 [下, 上]（当たるたびに呼ぶ）
//   lore.reveal(kind)        説明が明かされた
//   lore.weapon(kind, 名前)   武器が分かった（もう知っていれば何もしない）。新しく分かったら true
//   lore.reset()             全部忘れる（確かめる時用）
// 数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    key: 'horror.enemyLore.v1',   // 端末に覚える時の名前
    start: 5,                     // 初めて当てた時の見当の幅（3〜8 なら 5）
    shrink: [1, 2]                // 1回当てるごとに縮める幅（この間で乱数）
  };
  function create(o){
    o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {}), mem = {};
    try { mem = JSON.parse(localStorage.getItem(D.key) || '{}') || {}; } catch(_){ mem = {}; }
    function save(){ try { localStorage.setItem(D.key, JSON.stringify(mem)); } catch(_){} }
    function rec(kind){ if (!mem[kind]) mem[kind] = { armor:null, desc:false, weapons:[] }; return mem[kind]; }
    function rint(a, b){ return a + Math.floor(Math.random()*(b - a + 1)); }
    function get(kind){ var m = mem[kind] || {}; return { armor:m.armor ? m.armor.slice() : null, desc:!!m.desc, weapons:(m.weapons || []).slice() }; }
    function hit(kind, a){
      a = Math.max(0, a|0); var m = rec(kind);
      if (!m.armor || a < m.armor[0] || a > m.armor[1]){   // 初めて（または値が変わった）：本当の値を含む幅で始める
        var lo = rint(Math.max(0, a - D.start), a); m.armor = [lo, lo + D.start];
      } else {
        var n = rint(D.shrink[0], D.shrink[1]);
        for (var i=0;i<n;i++){
          var can = []; if (m.armor[0] < a) can.push(0); if (m.armor[1] > a) can.push(1);
          if (!can.length) break;
          if (can[rint(0, can.length - 1)] === 0) m.armor[0]++; else m.armor[1]--;
        }
      }
      save(); return m.armor.slice();
    }
    function reveal(kind){ rec(kind).desc = true; save(); }
    function weapon(kind, name){ var m = rec(kind); if (!name || m.weapons.indexOf(name) >= 0) return false; m.weapons.push(name); save(); return true; }
    function reset(){ mem = {}; save(); }
    return { get:get, hit:hit, reveal:reveal, weapon:weapon, reset:reset, D:D };
  }
  window.EnemyLore = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
