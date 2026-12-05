// 持ち物の一覧（ItemList）  武器も日用品も、持てる物ぜんぶの「情報」だけを持つ部品。画面・盤・ダイスは知らない。
//   1つの品物は、撃つ・殴る・投げる の3つの使い方を持つ。できない使い方は null。
//   ほかの部品（技能表・照準・ダイス・持ち物）は ItemList.get(id) で情報をもらうだけにする。
//
//   ItemList.get('handgun')                 → 品物（無ければ null）
//   ItemList.list({ cat:'拳銃' })            → 条件に合う品物の並び（cat・basic・shoot:true（撃てる物）など）
//   ItemList.cats                            → 分類の並び（一覧の画面のタブの順）
//   ItemList.modesOf(品物) → 撃ち方の並び（無ければ ['semi']）  ItemList.MODES → { semi:{ name:'単発', n:1 }, burst:{ name:'3点バースト', n:3 }, full:{ name:'フルオート', n:0 } }（n＝1回押して出る発数、0＝押している間）
//   ItemList.band(マス)                      → 'near' | 'mid' | 'far'（距離の区分）
//   ItemList.BANDS                           → 距離の区分のマス数と名前
//
// 品物の形
//   { id, name, cat, icon, basic:true（技能表に最初から出す基本の武器）, dur:耐久, note,
//     shoot:{ range:['near','mid','far']（撃てる距離）, best:'mid'（狙いやすい距離）, min:撃てない近さ（マス。2なら2マス以内は撃てない）,
//             max:届く最大マス, dmg:'1D10'（区分で変わる物は dmgBand:{near,mid,far}）, shots:1回の射撃で選べる最大発数, mag:装弾数,
//             reload:リロードの行動P（0＝使い捨てで弾込め無し）,
//             per1P:1Pで撃てる弾の数（連射できる銃ほど多い。省略は kick があれば3、なければ1）, perTurn:1手番に撃てる数の上限（狙撃銃は1。省略は無し）,
//             gap:連射の間（ミリ秒。見た目の撃つ速さ。省略は標準＝300）,
//             modes:撃ち方（実銃にある物だけ。'semi'＝単発・'burst'＝3点バースト・'full'＝フルオート。省略は ['semi']）,
//             rof:{ semi, burst, full }＝撃つ間隔（ミリ秒。semi は押し直しの最短、burst は3発のあいだ、full は連射）, reloadSec:リロードの動きの秒数,
//             ammoType:弾の種類（口径。手持ちの弾を数える単位。省略は null）,
//             sway:ブレの強さ（1が普通・小さいほど安定）, scope:スコープ付き, kick:何発目から照準が大きく跳ねるか（null＝跳ねない）,
//             burst:{ r:炸裂の半径マス, fall:1マス外へ行くごとの威力の割合 }（null＝炸裂しない）, fire:燃える } | null,
//     melee:{ dmg:'1D4', misuse:true（本来の使い方ではない＝殴ると耐久が減る） } | null,
//     throw:{ dmg:'1D3', max:届く最大マス, burst:{…}（炸裂する物）, misuse:true } | null }
//   耐久：本来の使い方をしなかった時（misuse）とファンブルで1減り、0で壊れる。
//   obtain:{ how:'anyone'|'job'|'steal'|'rare'|'craft', job:'警察官' }（省略時は分類から決める）
//   effect:'stun'（気絶させる）|'blind'（目をくらます）  reach:殴れる距離（マス。省略は1）
//   craft:{ skill:'製作', time:作る分, turns:戦闘中なら何手番, mats:['材料'…], fumble:'欠陥品の時' }
//     製作の品は、撃つ・殴るに quality:{ best, good, normal, poor }（完成度ごとの威力）を持つ。dmg は普通の値
//   ItemList.add([品物…])  一覧に足す（製作の品 craft-items.js など。同じ id は上書き）。sub＝製作の小分け
//   ItemList.obtain(品物) → '職業：警察官' などの文   ItemList.QUALITY → 完成度の並び
// 数値はクトゥルフ神話TRPGの武器を元にした「それっぽい」仮の値。1マス＝約2m。
(function(){
  var VERSION = '1.7.0';
  var BANDS = { near:{ name:'近距離', to:3 }, mid:{ name:'中距離', to:8 }, far:{ name:'長距離', to:99 } };   // to＝その区分の最後のマス
  var CATS = ['拳銃', 'ライフル', 'ショットガン', '短機関銃', '機関銃', '重火器', '弓', '爆発物', '近接武器', '護身具', '日用品', '製作'];
  // 手に入れ方：anyone＝だれでも（店・家にある）、job＝職業があれば（job に職業名）、steal＝奪う・裏ルート、rare＝海外の舞台や特別なルート、craft＝製作で作る
  var OBTAIN = { anyone:'だれでも', job:'職業', steal:'奪う・裏ルート', rare:'海外・特別なルート', craft:'製作' };
  var QUALITY = [ ['best', '傑作（決定的成功）'], ['good', '上出来（イクストリーム成功）'], ['normal', '普通（ハード成功）'], ['poor', '粗末（成功）'] ];   // 製作の完成度
  var N = ['near'], NM = ['near', 'mid'], NMF = ['near', 'mid', 'far'], MF = ['mid', 'far'];
  var FIRE_MELEE = { dmg:'1D4', misuse:true }, LONG_MELEE = { dmg:'1D6', misuse:true }, HEAVY_MELEE = { dmg:'1D8', misuse:true };
  var GUN_THROW = { dmg:'1D3', max:4, misuse:true }, LONG_THROW = { dmg:'1D4', max:3, misuse:true };
  function gun(o){ var g = Object.assign({ min:0, shots:1, reload:3, sway:1, scope:false, kick:null, burst:null, fire:false, per1P:null, perTurn:null, gap:null, modes:['semi'], rof:null, reloadSec:2.5, ammoType:null }, o); if (g.per1P == null) g.per1P = g.kick ? 3 : 1; return g; }   // 1Pで撃てる数：連射する銃（kick あり）は3、ほかは1

  var ITEMS = [
    // ===== 拳銃（射撃・近〜中距離）=====
    { id:'handgun', name:'ブローニング・ハイパワー', cat:'拳銃', icon:'🔫', basic:true, dur:3, note:'9mm オートマチック。扱いやすい',
      shoot:gun({ range:NM, best:'near', max:10, dmg:'1D10', shots:3, mag:8 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'derringer', name:'デリンジャー', cat:'拳銃', icon:'🔫', dur:2, note:'袖に隠せる小さな拳銃。1発だけ',
      shoot:gun({ range:N, best:'near', max:4, dmg:'1D8', shots:1, mag:1, sway:1.3 }), melee:{ dmg:'1D2', misuse:true }, throw:GUN_THROW },
    { id:'pistol25', name:'ベビー・ブローニング', cat:'拳銃', icon:'🔫', dur:2, note:'.25口径。弱いが隠し持てる',
      shoot:gun({ range:NM, best:'near', max:7, dmg:'1D6', shots:3, mag:6, sway:1.1 }), melee:{ dmg:'1D2', misuse:true }, throw:GUN_THROW },
    { id:'rev32', name:'コルト・ポケットポジティブ', cat:'拳銃', icon:'🔫', dur:4, note:'古い回転式。丈夫なつくり',
      shoot:gun({ range:NM, best:'near', max:9, dmg:'1D8', shots:3, mag:6, reload:3 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'rev38', name:'S&W M10', cat:'拳銃', icon:'🔫', dur:4, note:'警官の定番',
      shoot:gun({ range:NM, best:'near', max:10, dmg:'1D10', shots:3, mag:6, reload:3 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'auto45', name:'コルトM1911', cat:'拳銃', icon:'🔫', dur:3, note:'軍用。重く強い',
      shoot:gun({ range:NM, best:'near', max:10, dmg:'1D10+2', shots:3, mag:7, sway:1.15 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'magnum', name:'コルト・パイソン', cat:'拳銃', icon:'🔫', dur:4, note:'反動が大きい',
      shoot:gun({ range:NM, best:'near', max:12, dmg:'1D8+1D4', shots:2, mag:6, reload:3, sway:1.3 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'mauser', name:'モーゼルC96', cat:'拳銃', icon:'🔫', dur:3, note:'箱型弾倉の大型拳銃',
      shoot:gun({ range:NM, best:'mid', max:12, dmg:'1D10', shots:3, mag:10 }), melee:FIRE_MELEE, throw:GUN_THROW },

    // ===== ライフル（射撃・長距離。近すぎると撃てない・ブレが少なく強い）=====
    { id:'rifle', name:'スプリングフィールドM1903', cat:'ライフル', icon:'︻', basic:true, dur:3, note:'.30-06 ボルトアクション。遠くまで威力が落ちない',
      shoot:gun({ range:MF, best:'far', min:2, max:30, dmg:'2D6+4', shots:1, mag:5, reload:3, sway:.45, scope:true }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'rifle22', name:'ルガー10/22', cat:'ライフル', icon:'︻', dur:3, note:'狩猟用の小口径',
      shoot:gun({ range:NMF, best:'mid', min:1, max:22, dmg:'1D6+1', shots:1, mag:6, sway:.6 }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'lever3030', name:'ウィンチェスターM1894', cat:'ライフル', icon:'︻', dur:3, note:'.30-30。西部の定番',
      shoot:gun({ range:MF, best:'mid', min:1, max:25, dmg:'2D6', shots:2, mag:6, reload:3, sway:.6 }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'enfield', name:'リー・エンフィールド', cat:'ライフル', icon:'︻', dur:4, note:'.303 軍用。弾が多い',
      shoot:gun({ range:MF, best:'far', min:2, max:30, dmg:'2D6+4', shots:1, mag:10, reload:3, sway:.5 }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'sniper', name:'M1903A4 狙撃銃', cat:'ライフル', icon:'︻', dur:2, note:'高倍率スコープ付き。近くは狙えない',
      shoot:gun({ range:['far'], best:'far', min:4, max:40, dmg:'2D6+4', shots:1, mag:5, reload:5, perTurn:1, sway:.3, scope:true }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'elephant', name:'ホーランド＆ホーランド2連', cat:'ライフル', icon:'︻', dur:3, note:'2連の大口径。反動がすさまじい',
      shoot:gun({ range:NMF, best:'mid', min:1, max:20, dmg:'3D6+4', shots:2, mag:2, reload:3, sway:.9 }), melee:LONG_MELEE, throw:LONG_THROW },

    // ===== ショットガン（射撃・近いほど強い）=====
    { id:'shotgun', name:'ウィンチェスターM21', cat:'ショットガン', icon:'︻', dur:3, note:'12ゲージ2連。散弾は離れると弱い',
      shoot:gun({ range:NM, best:'near', max:10, dmgBand:{ near:'4D6', mid:'2D6', far:'1D3' }, dmg:'4D6', shots:2, mag:2, reload:3, sway:.8 }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'sawedoff', name:'ソードオフ', cat:'ショットガン', icon:'︻', dur:3, note:'銃身を切り詰めた散弾銃。近くだけ',
      shoot:gun({ range:N, best:'near', max:3, dmgBand:{ near:'4D6', mid:'1D6', far:'1' }, dmg:'4D6', shots:2, mag:2, reload:3, sway:1.1 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'gauge20', name:'ブローニングA5（20番）', cat:'ショットガン', icon:'︻', dur:3, note:'軽い散弾銃',
      shoot:gun({ range:NM, best:'near', max:9, dmgBand:{ near:'2D6', mid:'1D6', far:'1' }, dmg:'2D6', shots:2, mag:2, reload:3, sway:.8 }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'pump', name:'イサカM37', cat:'ショットガン', icon:'︻', dur:3, note:'12ゲージ5発',
      shoot:gun({ range:NM, best:'near', max:10, dmgBand:{ near:'4D6', mid:'2D6', far:'1D3' }, dmg:'4D6', shots:1, mag:5, reload:3, sway:.85 }), melee:LONG_MELEE, throw:LONG_THROW },

    // ===== 短機関銃（射撃・中距離。1マス以内は撃てない・3発目から大きく跳ねる）=====
    { id:'machinegun', name:'トンプソンM1928', cat:'短機関銃', icon:'▬', basic:true, dur:3, note:'トンプソン。連射で照準が暴れる',
      shoot:gun({ range:NM, best:'mid', min:1, max:12, dmg:'1D10+2', shots:12, mag:30, reload:3, sway:1.1, kick:3, per1P:2, gap:150 }), melee:HEAVY_MELEE, throw:LONG_THROW },
    { id:'mp40', name:'MP40', cat:'短機関銃', icon:'▬', dur:3, note:'軍用の短機関銃',
      shoot:gun({ range:NM, best:'mid', min:1, max:12, dmg:'1D10', shots:6, mag:32, reload:3, sway:1, kick:3 }), melee:HEAVY_MELEE, throw:LONG_THROW },
    { id:'sten', name:'ステンガン', cat:'短機関銃', icon:'▬', dur:2, note:'安く作られた短機関銃。粗末なつくり',
      shoot:gun({ range:NM, best:'mid', min:1, max:10, dmg:'1D10', shots:6, mag:32, reload:3, sway:1.15, kick:3 }), melee:HEAVY_MELEE, throw:LONG_THROW },

    // ===== 機関銃（射撃・中〜長距離。重い）=====
    { id:'bar', name:'BAR（M1918）', cat:'機関銃', icon:'▬', dur:3, note:'ブローニングM1918。重いが強い',
      shoot:gun({ range:MF, best:'mid', min:1, max:24, dmg:'2D6+4', shots:5, mag:20, reload:3, sway:.9, kick:3 }), melee:HEAVY_MELEE, throw:LONG_THROW },
    { id:'lewis', name:'ルイス軽機関銃', cat:'機関銃', icon:'▬', dur:3, note:'ルイス軽機関銃。円盤の弾倉',
      shoot:gun({ range:MF, best:'mid', min:1, max:24, dmg:'2D6+4', shots:8, mag:47, reload:4, sway:1.2, kick:3 }), melee:HEAVY_MELEE, throw:null },

    // ===== 重火器（射撃・炸裂する。敵も味方も巻き込む）=====
    { id:'rocket', name:'ロケットランチャー', cat:'重火器', icon:'🚀', basic:true, dur:2, note:'着弾した所のまわりも吹き飛ぶ。味方も巻き込む',
      shoot:gun({ range:MF, best:'mid', min:3, max:25, dmg:'6D10', shots:1, mag:1, reload:4, sway:1, burst:{ r:2, fall:.5 } }), melee:HEAVY_MELEE, throw:null },
    { id:'flamer', name:'火炎放射器', cat:'重火器', icon:'🔥', dur:2, note:'炎を吹きつける。近くだけ',
      shoot:gun({ range:N, best:'near', max:3, dmg:'2D6', shots:1, mag:10, reload:4, sway:.7, burst:{ r:1, fall:.5 }, fire:true }), melee:HEAVY_MELEE, throw:null },

    // ===== 爆発物（投擲・炸裂する）=====
    { id:'grenade', name:'手榴弾', cat:'爆発物', icon:'💣', dur:1, note:'投げると炸裂。まわりも巻き込む',
      shoot:null, melee:null, throw:{ dmg:'4D10', max:6, burst:{ r:2, fall:.5 } } },
    { id:'dynamite', name:'ダイナマイト', cat:'爆発物', icon:'🧨', dur:1, note:'導火線に火をつけて投げる',
      shoot:null, melee:null, throw:{ dmg:'4D10', max:5, burst:{ r:2, fall:.5 } } },
    { id:'molotov', name:'火炎瓶', cat:'爆発物', icon:'🍾', dur:1, note:'割れると燃え広がる',
      shoot:null, melee:{ dmg:'1D3', misuse:true }, throw:{ dmg:'2D6', max:5, burst:{ r:1, fall:.5 }, fire:true } },
    { id:'flare', name:'発煙筒', cat:'爆発物', icon:'✹', dur:1, note:'煙で視界を奪う',
      shoot:null, melee:{ dmg:'1D2', misuse:true }, throw:{ dmg:'', max:6, smoke:true } },

    // ===== 近接武器（殴る・斬る）=====
    { id:'knife', name:'ナイフ', cat:'近接武器', icon:'†', basic:true, dur:4, note:'刺さる。投げることもできる',
      shoot:null, melee:{ dmg:'1D4+2' }, throw:{ dmg:'1D4', max:4 } },
    { id:'machete', name:'鉈', cat:'近接武器', icon:'🗡', dur:5, note:'重い刃物',
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D4', max:3, misuse:true } },
    { id:'axe', name:'斧', cat:'近接武器', icon:'🪓', dur:5, note:'薪割りの斧',
      shoot:null, melee:{ dmg:'1D8+2' }, throw:{ dmg:'1D6', max:3, misuse:true } },
    { id:'bat', name:'野球バット', cat:'近接武器', icon:'🏏', dur:4, note:'木のバット',
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'pipe', name:'鉄パイプ', cat:'近接武器', icon:'┃', dur:6, note:'どこにでも落ちている',
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D3', max:3 } },
    { id:'club', name:'こん棒', cat:'近接武器', icon:'┃', dur:4, note:'警棒・杖など',
      shoot:null, melee:{ dmg:'1D6' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'katana', name:'日本刀', cat:'近接武器', icon:'⚔', dur:4, note:'よく切れる',
      shoot:null, melee:{ dmg:'1D10' }, throw:{ dmg:'1D3', max:2, misuse:true } },
    { id:'knuckle', name:'メリケンサック', cat:'近接武器', icon:'✊', dur:6, note:'拳に着ける',
      shoot:null, melee:{ dmg:'1D3+1' }, throw:{ dmg:'1D2', max:3, misuse:true } },
    { id:'chainsaw', name:'チェーンソー', cat:'近接武器', icon:'⚙', dur:3, note:'重くうるさい。ファンブルは自分を切る',
      shoot:null, melee:{ dmg:'2D8' }, throw:null },

    // ===== 日用品（何でも殴れる・投げられる。撃てない）=====
    { id:'stone', name:'石', cat:'日用品', icon:'●', dur:9, note:'ただの石',
      shoot:null, melee:{ dmg:'1D3' }, throw:{ dmg:'1D3', max:5 } },
    { id:'bottle', name:'空き瓶', cat:'日用品', icon:'⚱', dur:1, note:'割れる',
      shoot:null, melee:{ dmg:'1D3', misuse:true }, throw:{ dmg:'1D2', max:5 } },
    { id:'phone', name:'スマホ', cat:'日用品', icon:'📱', dur:2, note:'殴ると画面が割れる',
      shoot:null, melee:{ dmg:'1D2', misuse:true }, throw:{ dmg:'1D2', max:5, misuse:true } },
    { id:'flashlight', name:'懐中電灯', cat:'日用品', icon:'🔦', dur:3, note:'金属の筒',
      shoot:null, melee:{ dmg:'1D4', misuse:true }, throw:{ dmg:'1D2', max:4, misuse:true } },
    { id:'brick', name:'レンガ', cat:'日用品', icon:'▰', dur:4, note:'重い',
      shoot:null, melee:{ dmg:'1D4' }, throw:{ dmg:'1D4', max:3 } },
    { id:'chair', name:'椅子', cat:'日用品', icon:'🪑', dur:2, note:'振り回すと壊れる',
      shoot:null, melee:{ dmg:'1D6', misuse:true }, throw:{ dmg:'1D4', max:2, misuse:true } },
    // ===== 日本の舞台で手に入る銃 =====
    { id:'newnambu', name:'ニューナンブM60', cat:'拳銃', icon:'🔫', dur:4, note:'日本の警察官の回転式拳銃（.38）', obtain:{ how:'job', job:'警察官' },
      shoot:gun({ range:NM, best:'near', max:9, dmg:'1D10', shots:2, mag:5, reload:3 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'p220', name:'SIG P220', cat:'拳銃', icon:'🔫', dur:3, note:'自衛隊の拳銃（SIG P220）', obtain:{ how:'job', job:'自衛官' },
      shoot:gun({ range:NM, best:'near', max:10, dmg:'1D10', shots:3, mag:9 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'tokarev', name:'トカレフ', cat:'拳銃', icon:'🔫', dur:2, note:'裏で出回る安い拳銃。粗末なつくり', obtain:{ how:'steal' },
      shoot:gun({ range:NM, best:'near', max:10, dmg:'1D10', shots:3, mag:8, sway:1.15 }), melee:FIRE_MELEE, throw:GUN_THROW },
    { id:'zipgun', name:'改造銃', cat:'拳銃', icon:'🔫', dur:1, note:'モデルガンを改造した密造品。1発ごとに込める', obtain:{ how:'steal' },
      shoot:gun({ range:N, best:'near', max:5, dmg:'1D8', shots:1, mag:1, reload:2, sway:1.4 }), melee:{ dmg:'1D3', misuse:true }, throw:GUN_THROW },
    { id:'type89', name:'89式小銃', cat:'ライフル', icon:'︻', dur:4, note:'自衛隊の小銃。3点連射ができる', obtain:{ how:'job', job:'自衛官' },
      shoot:gun({ range:NMF, best:'mid', min:1, max:25, dmg:'2D6', shots:3, mag:30, reload:3, sway:.6, kick:3 }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'mp5', name:'MP5', cat:'短機関銃', icon:'▬', dur:4, note:'現代の短機関銃。単発・3点連射・フルオートの切替ができる', obtain:{ how:'rare' },
      shoot:gun({ range:NM, best:'mid', min:1, max:15, dmg:'1D10', shots:3, mag:30, reload:3, sway:.7, kick:2 }), melee:HEAVY_MELEE, throw:LONG_THROW },
    { id:'huntrifle', name:'猟銃（ライフル）', cat:'ライフル', icon:'︻', dur:3, note:'鹿や熊を撃つ猟銃', obtain:{ how:'job', job:'猟師（狩猟免許）' },
      shoot:gun({ range:MF, best:'far', min:2, max:30, dmg:'2D6+4', shots:1, mag:3, reload:3, sway:.5, scope:true }), melee:LONG_MELEE, throw:LONG_THROW },
    { id:'huntshot', name:'猟銃（散弾）', cat:'ショットガン', icon:'︻', dur:3, note:'鳥や猪を撃つ上下2連の散弾銃', obtain:{ how:'job', job:'猟師（狩猟免許）' },
      shoot:gun({ range:NM, best:'near', max:10, dmgBand:{ near:'4D6', mid:'2D6', far:'1D3' }, dmg:'4D6', shots:2, mag:2, reload:3, sway:.8 }), melee:LONG_MELEE, throw:LONG_THROW },

    // ===== 弓（射撃・音がしない）=====
    { id:'bow', name:'弓', cat:'弓', icon:'🏹', dur:3, note:'和弓。音がしない', obtain:{ how:'job', job:'弓道部・弓道家' },
      shoot:gun({ range:NMF, best:'mid', min:1, max:20, dmg:'1D6+2', shots:1, mag:1, reload:1, sway:.8 }), melee:{ dmg:'1D3', misuse:true }, throw:null },
    { id:'crossbow', name:'ボウガン', cat:'弓', icon:'🏹', dur:3, note:'引き金で撃てる弓。込めるのに時間がかかる', obtain:{ how:'anyone' },
      shoot:gun({ range:NM, best:'mid', max:15, dmg:'1D8+2', shots:1, mag:1, reload:3, sway:.6 }), melee:{ dmg:'1D4', misuse:true }, throw:{ dmg:'1D3', max:3, misuse:true } },

    // ===== 日本の身近な武器（だれでも）=====
    { id:'kitchenknife', name:'包丁', cat:'近接武器', icon:'🔪', dur:3, note:'台所にある', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D6' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'cutter', name:'カッターナイフ', cat:'近接武器', icon:'🔪', dur:2, note:'刃が折れやすい', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D3' }, throw:{ dmg:'1D2', max:3, misuse:true } },
    { id:'fruitknife', name:'果物ナイフ', cat:'近接武器', icon:'🔪', dur:3, note:'小さな刃物', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D4' }, throw:{ dmg:'1D3', max:4 } },
    { id:'metalbat', name:'金属バット', cat:'近接武器', icon:'🏏', dur:6, note:'野球部の部室にある', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'golfclub', name:'ゴルフクラブ', cat:'近接武器', icon:'🏌', dur:4, note:'家の物置にある', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'bokuto', name:'木刀', cat:'近接武器', icon:'⚔', dur:5, note:'土産物屋や剣道部にある', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'shinai', name:'竹刀', cat:'近接武器', icon:'⚔', dur:4, note:'当たっても痛いだけ', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D4' }, throw:{ dmg:'1D2', max:3, misuse:true } },
    { id:'crowbar', name:'バール', cat:'近接武器', icon:'┃', dur:8, note:'扉もこじ開けられる', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D4', max:3 } },
    { id:'shovel', name:'スコップ', cat:'近接武器', icon:'⛏', dur:5, note:'穴も掘れる', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D8' }, throw:{ dmg:'1D3', max:2, misuse:true } },
    { id:'sickle', name:'鎌', cat:'近接武器', icon:'☾', dur:3, note:'農家の納屋にある', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D6+1' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'family_katana', name:'家宝の日本刀', cat:'近接武器', icon:'⚔', dur:3, note:'古い屋敷の床の間にある。錆びているかも', obtain:{ how:'job', job:'旧家の人・居合' },
      shoot:null, melee:{ dmg:'1D10' }, throw:{ dmg:'1D3', max:2, misuse:true } },

    // ===== 護身具（だれでも買える）=====
    { id:'baton', name:'特殊警棒', cat:'護身具', icon:'┃', dur:6, note:'伸び縮みする警棒', obtain:{ how:'anyone' },
      shoot:null, melee:{ dmg:'1D6' }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'stungun', name:'スタンガン', cat:'護身具', icon:'⚡', dur:3, note:'当てると気絶させることがある（人間だけ）', obtain:{ how:'anyone' }, effect:'stun',
      shoot:null, melee:{ dmg:'1D3' }, throw:{ dmg:'1D2', max:3, misuse:true } },
    { id:'pepper', name:'催涙スプレー', cat:'護身具', icon:'💨', dur:1, note:'目をくらませる（人間だけ）', obtain:{ how:'anyone' }, effect:'blind',
      shoot:gun({ range:N, best:'near', max:2, dmg:'', shots:1, mag:5, reload:0, sway:.6 }), melee:{ dmg:'1D2', misuse:true }, throw:{ dmg:'1D2', max:4, misuse:true } },
    { id:'extinguisher', name:'消火器', cat:'護身具', icon:'🧯', dur:3, note:'重くて殴れる。噴けば白い粉で目くらまし', obtain:{ how:'anyone' }, effect:'blind',
      shoot:gun({ range:N, best:'near', max:3, dmg:'', shots:1, mag:3, reload:0, sway:.5, burst:{ r:1, fall:1 } }), melee:{ dmg:'1D6', misuse:true }, throw:{ dmg:'1D4', max:2, misuse:true } },

    // ===== 製作で作る武器（完成度で威力が変わる）=====
    { id:'blackjack', sub:'近接', name:'ブラックジャック', cat:'製作', icon:'🧦', dur:3, note:'靴下に小銭や砂を詰めた殴打武器。音がしない', obtain:{ how:'craft' },
      craft:{ skill:'製作', time:10, turns:1, mats:['靴下', '小銭か砂'], fumble:'振った瞬間に破れて中身が散らばる' },
      shoot:null, melee:{ dmg:'1D6', quality:{ best:'1D8', good:'1D6+1', normal:'1D6', poor:'1D4' } }, throw:null },
    { id:'nailgun', sub:'射撃', name:'釘打ち機銃', cat:'製作', icon:'🔩', dur:2, note:'釘打ち機を改造した銃。近くだけ', obtain:{ how:'craft' },
      craft:{ skill:'製作（または機械修理）', time:60, turns:3, mats:['釘打ち機', 'バッテリー', '釘'], fumble:'撃つと暴発して自分の手を撃ち抜く' },
      shoot:gun({ range:N, best:'near', max:4, dmg:'1D6', quality:{ best:'1D8+2', good:'1D8', normal:'1D6', poor:'1D4' }, shots:3, mag:20, reload:2, sway:1.2 }), melee:{ dmg:'1D4', misuse:true }, throw:GUN_THROW },
    { id:'spear', sub:'近接', name:'即席の槍', cat:'製作', icon:'🔱', dur:2, note:'モップの柄に包丁を縛った槍。2マス先まで届く', obtain:{ how:'craft' }, reach:2,
      craft:{ skill:'製作', time:15, turns:2, mats:['モップの柄', '包丁', 'ガムテープ'], fumble:'突いた時に刃が外れる' },
      shoot:null, melee:{ dmg:'1D6+1', quality:{ best:'1D8+1', good:'1D8', normal:'1D6+1', poor:'1D6' } }, throw:{ dmg:'1D4', max:3 } },
    { id:'glassknife', sub:'近接', name:'割れ瓶ナイフ', cat:'製作', icon:'⚱', dur:1, note:'割った瓶の首にテープを巻いた刃', obtain:{ how:'craft' },
      craft:{ skill:'製作', time:5, turns:1, mats:['瓶', 'ガムテープ'], fumble:'持つ手を切る' },
      shoot:null, melee:{ dmg:'1D4', quality:{ best:'1D6', good:'1D4+1', normal:'1D4', poor:'1D3' } }, throw:null },
    { id:'nailbat', sub:'近接', name:'釘バット', cat:'製作', icon:'🏏', dur:4, note:'板やバットに釘を打った物', obtain:{ how:'craft' },
      craft:{ skill:'製作', time:20, turns:2, mats:['板かバット', '釘', '金づち'], fumble:'釘が抜けて自分に刺さる' },
      shoot:null, melee:{ dmg:'1D8', quality:{ best:'1D8+2', good:'1D8+1', normal:'1D8', poor:'1D6' } }, throw:{ dmg:'1D3', max:3, misuse:true } },
    { id:'sling', sub:'射撃', name:'スリングショット', cat:'製作', icon:'Y', dur:2, note:'ゴム管で石を飛ばす。石が弾になる', obtain:{ how:'craft' },
      craft:{ skill:'製作', time:15, turns:2, mats:['Y字の枝', 'ゴム管'], fumble:'ゴムが切れて顔に当たる' },
      shoot:gun({ range:NM, best:'near', max:8, dmg:'1D3', quality:{ best:'1D4+1', good:'1D4', normal:'1D3', poor:'1D2' }, shots:1, mag:1, reload:1, sway:1.1, ammo:'stone' }), melee:null, throw:null },
    { id:'torch_spray', sub:'射撃', name:'即席の火炎放射', cat:'製作', icon:'🔥', dur:1, note:'スプレー缶とライター。よく失敗する', obtain:{ how:'craft' },
      craft:{ skill:'製作', time:5, turns:1, mats:['スプレー缶', 'ライター'], fumble:'缶が破裂して自分が燃える' },
      shoot:gun({ range:N, best:'near', max:2, dmg:'1D6', quality:{ best:'2D6', good:'1D6+2', normal:'1D6', poor:'1D4' }, shots:1, mag:3, reload:0, sway:.7, fire:true }), melee:null, throw:null },
    { id:'wiretrap', sub:'罠', name:'ワイヤーの罠', cat:'製作', icon:'〰', dur:1, note:'足元に張る。踏んだ敵が転ぶ（敵も味方も）', obtain:{ how:'craft' }, effect:'trip',
      craft:{ skill:'製作', time:20, turns:2, mats:['ワイヤーか釣り糸'], fumble:'自分が引っかかる' },
      shoot:null, melee:null, throw:null }
  ];


  // ===== 実銃の撃ち方・撃つ間隔・リロードの秒数・弾の種類（1920年代〜現代の実銃に合わせた仮の値）=====
  //   単発だけの銃が多い。切替つまみのある銃だけ modes が増える（マシンガン＝トンプソン：単発/フルオート、MP40：フルオートのみ、89式：単発/3点バースト/連発）
  var ROF = { semi:350, burst:130, full:150 };
  // 連射の間隔(ms)は実銃の発射速度から：60000÷毎分の発射数。トンプソンM1928 約700発/分、MP40・ステン・BAR・ルイス 約550発/分、MP5 約800発/分、89式 約750発/分
  var GUNFIX = {
    handgun:{ ammoType:'9mm' }, derringer:{ ammoType:'.41', reloadSec:3 }, pistol25:{ ammoType:'.25ACP' },
    rev32:{ ammoType:'.32S&W', reloadSec:4, rof:{ semi:450 } }, rev38:{ ammoType:'.38Spl', reloadSec:4, rof:{ semi:450 } }, auto45:{ ammoType:'.45ACP' },
    magnum:{ ammoType:'.357Mag', reloadSec:4, rof:{ semi:500 } }, mauser:{ ammoType:'7.63mm', reloadSec:3 },
    rifle:{ ammoType:'.30-06', reloadSec:3.5, rof:{ semi:1500 } }, rifle22:{ ammoType:'.22LR', reloadSec:3, rof:{ semi:900 } },
    lever3030:{ ammoType:'.30-30', reloadSec:3.5, rof:{ semi:900 } }, enfield:{ ammoType:'.303', reloadSec:3.5, rof:{ semi:1400 } },
    sniper:{ ammoType:'.30-06', reloadSec:4, rof:{ semi:1800 } }, elephant:{ ammoType:'.577', reloadSec:4, rof:{ semi:600 } },
    shotgun:{ ammoType:'12ga', reloadSec:3.5, rof:{ semi:500 } }, sawedoff:{ ammoType:'12ga', reloadSec:3, rof:{ semi:500 } },
    gauge20:{ ammoType:'20ga', reloadSec:3.5, rof:{ semi:500 } }, pump:{ ammoType:'12ga', reloadSec:4, rof:{ semi:1000 } },
    machinegun:{ modes:['semi', 'full'], ammoType:'.45ACP', reloadSec:2.5, rof:{ full:86 } },
    mp40:{ modes:['full'], ammoType:'9mm', reloadSec:2.5, rof:{ full:109 } },
    sten:{ modes:['semi', 'full'], ammoType:'9mm', reloadSec:2.5, rof:{ full:109 } },
    bar:{ modes:['semi', 'full'], ammoType:'.30-06', reloadSec:3, rof:{ full:109 } },
    lewis:{ modes:['full'], ammoType:'.303', reloadSec:4, rof:{ full:109 } },
    newnambu:{ ammoType:'.38Spl', reloadSec:4, rof:{ semi:450 } }, p220:{ ammoType:'9mm' }, tokarev:{ ammoType:'7.62x25' },
    zipgun:{ ammoType:'.22LR', reloadSec:3 }, mp5:{ modes:['semi', 'burst', 'full'], ammoType:'9mm', reloadSec:2.4, rof:{ burst:75, full:75 } }, type89:{ modes:['semi', 'burst', 'full'], ammoType:'5.56mm', reloadSec:2.2, rof:{ burst:80, full:80 } },
    huntrifle:{ ammoType:'.30-06', reloadSec:3.5, rof:{ semi:1400 } }, huntshot:{ ammoType:'12ga', reloadSec:3.5, rof:{ semi:500 } }
  };
  // リロードの実際の秒数（実銃の動画・射撃の記録からの目安）。load:'mag'＝弾倉・クリップをまとめて（カチャ）、'single'＝1発ずつ込める（perRound 秒×発数＋close 秒で閉じる）
  var RELOAD = {
    handgun:{ s:2.2 }, pistol25:{ s:2.2 }, auto45:{ s:2.3 }, p220:{ s:2 }, tokarev:{ s:2.2 }, mauser:{ s:3.5 },
    derringer:{ load:'single', per:1.5, close:.4 }, zipgun:{ load:'single', per:2, close:.3 },
    rev32:{ load:'single', per:.9, close:.5 }, rev38:{ load:'single', per:.9, close:.5 }, magnum:{ load:'single', per:.9, close:.5 }, newnambu:{ load:'single', per:.9, close:.5 },
    rifle:{ s:4 }, enfield:{ s:4.5 }, rifle22:{ s:2.5 }, huntrifle:{ s:3 },
    lever3030:{ load:'single', per:.9, close:.4 }, sniper:{ load:'single', per:1, close:.5 }, elephant:{ load:'single', per:1.2, close:.5 },
    shotgun:{ load:'single', per:1.2, close:.5 }, sawedoff:{ load:'single', per:1.2, close:.5 }, huntshot:{ load:'single', per:1.2, close:.5 },
    gauge20:{ load:'single', per:1, close:.4 }, pump:{ load:'single', per:1, close:.4 },
    machinegun:{ s:4 }, mp40:{ s:3 }, sten:{ s:3 }, bar:{ s:3 }, lewis:{ s:5 }, mp5:{ s:2.4 }, type89:{ s:2.5 }
  };
  var KIND = { '拳銃':'hand', 'ライフル':'rifle', 'ショットガン':'shot', '短機関銃':'auto', '機関銃':'auto' };   // 撃った時の見た目の種類
  ITEMS.forEach(function(it){ if (!it.shoot) return; var f = GUNFIX[it.id] || {}, sh = it.shoot;
    Object.keys(f).forEach(function(k){ if (k !== 'rof') sh[k] = f[k]; });
    sh.rof = Object.assign({}, ROF, sh.rof || {}, f.rof || {});
    var rl = RELOAD[it.id]; if (rl){ sh.load = rl.load || 'mag'; if (rl.s) sh.reloadSec = rl.s; if (rl.per){ sh.perRound = rl.per; sh.closeSec = rl.close || .4; sh.reloadSec = +(rl.per*sh.mag + sh.closeSec).toFixed(1); } }
    if (!sh.kind) sh.kind = KIND[it.cat] || 'rifle'; });
  var MODES = { semi:{ name:'単発', n:1 }, burst:{ name:'3点バースト', n:3 }, full:{ name:'フルオート', n:0 } };
  function modesOf(it){ return it && it.shoot && it.shoot.modes && it.shoot.modes.length ? it.shoot.modes : ['semi']; }
  function add(list){ (list || []).forEach(function(it){ for (var i=0;i<ITEMS.length;i++) if (ITEMS[i].id === it.id){ ITEMS[i] = it; return; } ITEMS.push(it); }); }
  function get(id){ for (var i=0;i<ITEMS.length;i++) if (ITEMS[i].id === id) return ITEMS[i]; return null; }
  function list(f){
    f = f || {};
    return ITEMS.filter(function(it){
      return Object.keys(f).every(function(k){
        if (k === 'shoot' || k === 'melee' || k === 'throw') return !!it[k] === !!f[k];
        return k === 'basic' ? !!it.basic === !!f.basic : it[k] === f[k]; });
    });
  }
  var GUN_CATS = ['拳銃', 'ライフル', 'ショットガン', '短機関銃', '機関銃', '重火器', '爆発物'];
  function obtainOf(it){ return it.obtain || { how:GUN_CATS.indexOf(it.cat) >= 0 ? 'rare' : 'anyone' }; }
  function obtain(it){ var o = obtainOf(it); return o.how === 'job' ? '職業：' + o.job : OBTAIN[o.how] || ''; }
  function band(d){ return d <= BANDS.near.to ? 'near' : d <= BANDS.mid.to ? 'mid' : 'far'; }
  window.ItemList = { VERSION:VERSION, MODES:MODES, modesOf:modesOf, BANDS:BANDS, cats:CATS, items:ITEMS, add:add, get:get, list:list, band:band, obtain:obtain, obtainOf:obtainOf, OBTAIN:OBTAIN, QUALITY:QUALITY };
})();
