// 動きの書庫（MotionLibrary）
//   動き入りのモデル（GLB）を「動きの持ち主」として並べておくだけの部品。
//   3Dキャラ（Chara3D）は、自分に無い動きをここに並んだモデルから借りる。
//   ・骨が同じ種類（Mixamo）なら、そのまま使う（腰の高さだけ体の大きさに合わせる）
//   ・骨の種類が違う（Tripo：大学生・狂信者・グール・深きもの）なら、動きを移し替えて使う（部品 retarget.js）
//   先に見つかった物が使われる：モデルに入っている → motionFrom → clipsFrom → 書庫（上から順）
//
//   動きを増やす時：動き入りのGLBを assets/model3d に置き、下の SOURCES に1行足すだけ。
//   group：'common'＝全員が使う ／ 'human'＝人間の動きのキャラだけ ／ 'creature'＝クリーチャーだけ
//   キャラがどちらかは Chara3D の body（'human'|'creature'）。戦闘の見本では UNITS の body に書く。
//   同じ名前の動きは、上に書いた持ち主が優先。名前の呼び分け（待機＝Idle_10 など）は Chara3D の ALIAS。
(function(){
  var VERSION = '1.2.0';
  var base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^\/]*$/, '') : '';
  var SOURCES = [
    { file:'chinpira_sd.glb', name:'チンピラSD', group:'common' },  // 20種：歩く・走る・待機3・攻撃・蹴り・ジャブ・投げ・撃つ・倒れる・ジャンプ・飛び降り・乗り越え・登る・降りる…
    { file:'man1.glb', name:'男1', group:'human' }                   // 伏せて構える（Prone_Reload）など
  ];
  // body に合う持ち主だけ（共通＋その種類）。body が無ければ共通だけ
  function urls(body){ return SOURCES.filter(function(s){ var g = s.group || 'common'; return g === 'common' || (body && g === body); })
    .map(function(s){ return new URL(s.file, base || location.href).href; }); }
  window.MotionLibrary = {
    VERSION:VERSION,
    SOURCES:SOURCES,
    urls:urls,                                     // 持ち主のGLBの場所 urls(body)（読むのは Chara3D）
    add:function(file, name, group){ SOURCES.push({ file:file, name:name || file, group:group || 'common' }); }
  };
})();
