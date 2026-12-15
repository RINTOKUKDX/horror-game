window.BattleScene={mount:function(){
  var PAGE_VER = 'v' + document.querySelector('meta[name="page-ver"]').content;   // 版は <head> の page-ver に書く（自動更新もこれを見る）
  var $ = function(id){ return document.getElementById(id); };
  var stage = $('stage');
  $('sv').textContent = '3D戦闘 見本 ' + PAGE_VER;

  // 家具の種類（戦闘盤・3D盤 見本と同じ番号）
  var OBS = [null,
    {n:'木箱', cls:'wood', h:.5, w:1, join:1, climb:1}, {n:'岩', cls:'rock', h:1.0, w:1, join:1, climb:1}, {n:'壁', cls:'wall', h:1.7, w:1, join:1},
    {n:'柱', cls:'pillar', h:1.8, w:.5}, {n:'樽', cls:'barrel', h:.7, w:.6, climb:1}, {n:'祭壇', cls:'altar', h:.6, w:.8, climb:1},
    {n:'長机', cls:'wood', h:.65, w:1, fw:2, fh:1, climb:1}, {n:'大岩', cls:'rock', h:1.3, w:1, fw:2, fh:2, climb:1}, {n:'大祭壇', cls:'altar', h:.8, w:1, fw:2, fh:2, climb:1},
    {n:'長い壁', cls:'wall', h:1.7, w:1, fw:4, fh:1}, {n:'石の壇', cls:'rock', h:.9, w:1, fw:3, fh:2, climb:1}, {n:'魔法陣', cls:'circle', h:0, w:1, fw:2, fh:2},
    {n:'大魔法陣', cls:'circle', h:0, w:1, fw:4, fh:4}, {n:'本棚', cls:'shelf', h:1.9, w:1, join:1}, {n:'完全な壁', cls:'solid', h:2.6, w:1, join:1},
    {n:'係船柱', cls:'iron', h:.45, w:.35, climb:1}, {n:'コンテナ', cls:'container', h:2.4, w:1, fw:5, fh:2, climb:1},
    {n:'木箱の山', cls:'wood', h:1.0, w:1, join:1, climb:1}, {n:'荷を積んだパレット', cls:'wood', h:.75, w:1, fw:2, fh:1, climb:1}
  ];
  function sampleRoom(){
    var cells = {}; function put(c, r, t){ cells[r*100+c] = t; }
    for (var c=0;c<10;c++) put(c, 0, 3);
    for (var r=1;r<8;r++) put(0, r, 3);
    for (r=1;r<5;r++) put(5, r, 3);
    put(1,1,14); put(2,1,14); put(3,1,14);
    put(4,1,5);  put(2,3,7);  put(1,5,1);
    put(6,2,12); put(8,2,6);  put(9,6,5); put(7,6,4);
    return { cols:10, rows:8, cells:cells, obs:OBS };
  }
  // 物流の港：手前が陸（荷さばき場・事務所の屋上・コンテナ置き場）、奥が海。高低差で立体感を出す（1段＝0.5マス）
  function dock(){
    var cells = {}, floor = {}, levels = {}, c, r; function put(c, r, t){ cells[r*100+c] = t; } function lv(c, r, n){ levels[r*100+c] = n; }
    for (r=4;r<24;r++) for (c=0;c<28;c++) floor[r*100+c] = 'stone';   // 0〜3行目は海
    for (c=2;c<28;c+=5) put(c, 4, 16);                                  // 岸壁の係船柱
    // 荷さばき場（倉庫の前の高い床、2段）と上がる段
    for (r=18;r<21;r++) for (c=2;c<11;c++) lv(c, r, 2);
    lv(11,19,1); lv(11,20,1); lv(5,17,1); lv(6,17,1);
    // 事務所（屋上まで5段）と外の階段
    for (r=18;r<22;r++) for (c=21;c<26;c++) lv(c, r, 5);
    lv(20,21,1); lv(20,20,2); lv(20,19,3); lv(20,18,4);
    // コンテナ置き場（1つ 5×2マス、高さ5段。よじ登れる）
    put(4,9,17); put(4,11,17); put(17,8,17); put(11,13,17); put(22,12,17);
    // 登る足がかり：木箱（1段）→木箱の山（2段）→コンテナ
    put(9,10,1); put(9,9,18); put(16,9,1); put(16,10,18); put(10,14,18); put(21,13,1);
    // 物陰：木箱・パレット・ドラム缶
    put(13,6,1); put(14,6,1); put(8,15,19); put(24,16,19); put(18,16,1);
    put(12,5,5); put(23,6,5); put(3,15,5); put(19,16,5); put(15,17,5); put(26,9,5);
    return { cols:28, rows:24, cells:cells, obs:OBS, floor:floor, floorDefault:'water', levels:levels, env:{ bg:0x0a1418, fog:[30, 320], moon:.9 } };
  }
  // 高台：0〜5段の地形（1段＝0.5マスの高さ）。登る・飛び降りる・よじ降りるの見本
  function terrace(){
    var cells = {}, levels = {}; function put(c, r, t){ cells[r*100+c] = t; }
    var L = [
      '554430000000',
      '554430000110',
      '443320000110',
      '332210000000',
      '000000002200',
      '000000002200',
      '001000000033',
      '000000000033',
      '000040000000',
      '000000000000' ];
    L.forEach(function(row, r){ for (var c=0;c<row.length;c++){ var n = +row[c]; if (n) levels[r*100+c] = n; } });
    put(6,5,1); put(6,6,1); put(3,7,5); put(9,8,1);   // 木箱（1段ぶん）と樽
    return { cols:12, rows:10, cells:cells, obs:OBS, levels:levels };
  }
  var TACHIE_B = new URL('../assets/tachie/trial_b.png',document.baseURI).href;   // お試しの立ち絵（手番のカットイン）
  var HERO = '../assets/model3d/investigator_purple.glb', FAN = '../assets/model3d/fanatic.glb', GHOUL = '../assets/model3d/ghoul.glb', DEEP = '../assets/model3d/deep_one.glb', STUDENT = '../assets/model3d/student_m.glb', STUDENT_F = '../assets/model3d/student_f.glb', STUDENT_SD = '../assets/model3d/student_m_sd.glb', CHINPIRA = '../assets/model3d/chinpira_sd.glb', MAN1 = '../assets/model3d/man1.glb';   // チンピラは動き入り（登る・乗り越えるも）   // 大学生は骨の種類が違うので探索者の動きを移す（motion）   // グールは動きが無いので狂信者の動きを借りる（clips）
  var MAPS = {
    dock:{ name:'物流の港', make:dock, amb:'港', view:{ tilt:56, yaw:0, dist:14 },   // 戦闘中ずっと同じ画角（寄ったり引いたりしない）
      prop:{ id:'cthulhu', boss:true, url:'../assets/model3d/cthulhu.glb', x:14, z:-130, y:-62, height:180, rotY:0 },
      approach:{ id:'cthulhu', step:12, near:-58, sec:3.5 },   // 巡ごとに1歩近づく（step＝1歩のマス、near＝ここより近づかない）
      scenery:[
        { type:'land', c:14, r:14, w:150, d:20 }, { type:'land', c:14, r:62, w:170, d:76 },
        { type:'crane', c:-9, r:21 }, { type:'crane', c:37, r:21, h:38, arm:52 },
        { type:'warehouse', c:-22, r:44, rotY:180 }, { type:'warehouse', c:4, r:48, rotY:180, w:20 }, { type:'warehouse', c:28, r:46, rotY:180, w:24, h:10 },
        { type:'warehouse', c:52, r:44, rotY:180 },
        { type:'lamp', c:3, r:24.4, rotY:180 }, { type:'lamp', c:25, r:24.4, rotY:180, flicker:true }, { type:'lamp', c:9.5, r:4.6, rotY:0 }, { type:'lamp', c:19.5, r:4.6, rotY:0, flicker:true } ],
      units:[ { id:'a1', side:'ally', pts:99, c:14, r:21, dir:270, name:'探索者A', model:CHINPIRA, body:'human', weapon:'handgun', hp:12, dex:60 },
        { id:'a2', side:'ally', pts:99, c:16, r:21, dir:270, name:'探索者B', tachie:TACHIE_B, model:MAN1, body:'human', weapon:'shotgun', hp:11, dex:50 },
        { id:'e1', side:'enemy', c:12, r:7, dir:90, name:'狂信者A', model:FAN, body:'creature', height:1.55, hp:8, dex:55, kind:'fanatic' },
        { id:'e2', side:'enemy', c:15, r:11, dir:90, name:'深きもの', model:DEEP, body:'creature', clips:FAN, height:1.7, hp:12, dex:45, kind:'deep' },
        { id:'e3', side:'enemy', c:19, r:8, dir:90, name:'狂信者C（銃）', model:FAN, body:'creature', weapon:'handgun', height:1.55, hp:6, dex:45, ranged:true, range:8, kind:'gunner' },
        { id:'e4', side:'enemy', c:10, r:6, dir:90, name:'食屍鬼', model:GHOUL, body:'creature', clips:FAN, height:1.6, hp:13, dex:65, kind:'ghoul' } ] },
    room:{ name:'見本の部屋', make:sampleRoom, amb:'死後の世界', view:{ tilt:56, yaw:0, dist:11 },
      units:[ { id:'a1', side:'ally', pts:99, c:2, r:6, dir:270, name:'探索者A', model:CHINPIRA, body:'human', weapon:'handgun', hp:12, dex:60 },
        { id:'a2', side:'ally', pts:99, c:3, r:6, dir:270, name:'探索者B', tachie:TACHIE_B, model:MAN1, body:'human', weapon:'shotgun', hp:11, dex:50 },
        { id:'e1', side:'enemy', c:8, r:1, dir:180, name:'狂信者A', model:FAN, body:'creature', height:1.55, hp:8, dex:55, kind:'fanatic' },
        { id:'e2', side:'enemy', c:9, r:4, dir:180, name:'深きもの', model:DEEP, body:'creature', clips:FAN, height:1.7, hp:12, dex:45, kind:'deep' },
        { id:'e3', side:'enemy', c:9, r:2, dir:180, name:'狂信者C（銃）', model:FAN, body:'creature', weapon:'handgun', height:1.55, hp:6, dex:45, ranged:true, range:8, kind:'gunner' },
        { id:'e4', side:'enemy', c:8, r:3, dir:180, name:'食屍鬼', model:GHOUL, body:'creature', clips:FAN, height:1.6, hp:13, dex:65, kind:'ghoul' } ] },
    terrace:{ name:'高台（0〜5段）', make:terrace, amb:'死後の世界', view:{ tilt:56, yaw:0, dist:12 },
      units:[ { id:'a1', side:'ally', pts:99, c:3, r:8, dir:270, name:'探索者A', model:CHINPIRA, body:'human', weapon:'handgun', hp:12, dex:60 },
        { id:'a2', side:'ally', pts:99, c:6, r:8, dir:270, name:'探索者B', tachie:TACHIE_B, model:MAN1, body:'human', weapon:'shotgun', hp:11, dex:50 },
        { id:'e1', side:'enemy', c:1, r:0, dir:90, name:'狂信者A', model:FAN, body:'creature', height:1.55, hp:8, dex:55, kind:'fanatic' },
        { id:'e2', side:'enemy', c:10, r:6, dir:90, name:'深きもの', model:DEEP, body:'creature', clips:FAN, height:1.7, hp:12, dex:45, kind:'deep' },
        { id:'e3', side:'enemy', c:6, r:1, dir:90, name:'狂信者C（銃）', model:FAN, body:'creature', weapon:'handgun', height:1.55, hp:6, dex:45, ranged:true, range:8, kind:'gunner' },
        { id:'e4', side:'enemy', c:9, r:2, dir:90, name:'食屍鬼', model:GHOUL, body:'creature', clips:FAN, height:1.6, hp:13, dex:65, kind:'ghoul' } ] } };
  // Resolve available in-memory artwork before starting the scene.
  if(window.AssetStore?.cachedURL)for(const map of Object.values(MAPS)){
    for(const unit of map.units)for(const k of ['model','clips','motion','tachie']){
      if(typeof unit[k]==='string')unit[k]=AssetStore.cachedURL(unit[k]);
    }
    if(map.prop?.url)map.prop.url=AssetStore.cachedURL(map.prop.url);
  }
  var MAP_ORDER = ['dock', 'room', 'terrace'];
  // 仮の技能（本番は探索者シートの技能を渡す）。anim＝3Dキャラの動き、shoot＝見通しが要る
  var SKILLS = [
    { id:'fist',  name:'こぶし',   rate:50, cost:3, cat:'combat', fav:true, icon:'⚔', dmg:'1D3', anim:'slash' },
    { id:'kick',  name:'キック',   rate:25, cost:3, cat:'combat', fav:true, icon:'⚔', dmg:'1D6', anim:'kick' },
    // 射撃の技能は持っている武器ごとに「射撃 ハンドガン」の形（武器の数値は ItemList）。基本の武器以外は「ほかの武器」ボタンの先
    { id:'dodge', name:'回避', rate:45, cost:3, cat:'combat', icon:'↯' },
    { id:'look',  name:'目星',     rate:65, cost:3, cat:'search', fav:true, icon:'👁', study:true, area:true },   // study＝敵を押して調べる（隠し持った武器が分かる）
    { id:'mythos',name:'クトゥルフ神話', rate:20, cost:3, cat:'search', fav:true, icon:'✺', study:true },   // 成功すると敵の説明が分かる（図鑑に残る）
    { id:'listen',name:'聞き耳',   rate:55, cost:3, cat:'search', icon:'👂' },
    { id:'aid',   name:'応急手当', rate:30, cost:3, cat:'other',  fav:true, icon:'✚' },
    { id:'throw', name:'投擲',     rate:50, cost:3, cat:'combat', fav:true, icon:'➶', throw:true, anim:'throw' },
    { id:'wither',name:'萎縮',     rate:45, cost:5, cat:'magic',  icon:'✦', dmg:'1D6', anim:'cast' },
    { id:'occult',name:'オカルト', rate:40, cost:3, cat:'other',  icon:'☉' },
    { id:'ride',  name:'乗馬',     rate:35, cost:3, cat:'other',  icon:'🐎', usable:false }
  ];
  // 持っている武器（ここでは味方全員が同じ物を持つ）。ItemList の撃てる物から技能を作る
  var CARRY = ['handgun', 'magnum', 'rifle', 'shotgun', 'machinegun', 'type89', 'mp5'], SHOOT_RATE = 40;
  CARRY.forEach(function(id){
    var it = ItemList.get(id), sh = it && it.shoot; if (!sh) return;
    SKILLS.push({ id:'shoot_'+id, story:'pistol', name:'射撃 '+it.name, rate:SHOOT_RATE, cost:3, cat:'combat', fav:!!it.basic || id==='type89' || id==='mp5', other:!(it.basic || id==='type89' || id==='mp5'), icon:'⌖', dmg:sh.dmg, anim:'fire', shoot:true, multi:true, ammo:sh.mag, max:sh.shots, reloadP:sh.reload, per1P:sh.per1P, perTurn:sh.perTurn, range:sh.range, gap:sh.gap, modes:ItemList.modesOf(it), rof:sh.rof, ammoType:sh.ammoType || it.id, reloadSec:sh.reloadSec || 2.5, dmgBand:sh.dmgBand || null, kind:sh.kind || 'hand', load:sh.load || 'mag', perRound:sh.perRound || 0, closeSec:sh.closeSec || 0 });
  });

  // ===== 音（部品 SoundBox）。効果音は assets/sfx の素材。BGM は仮の曲（プログラムで作る）=====
  var SND = SoundBox.create({ base:'../assets/' });
  // ボタンの音（音係の ui）：行動の輪＝カチッ（switch）、それ以外＝コッ（knock）。決定は強め
  //   決定：技能表の回数・撃つ／投げるボタン・投げる物を選ぶ。そのほかのボタン（設定・戻す・語りの窓・技能表を開く・閉じる）は弱め
  var UI_SE = { ring:'switch', other:'knock', strong:'.st-chip, .fb-btn, .ib-item', soft:'button, .st-row, .st-back, .st-tab, .sb-back, .sb-next, .sb-text, .ib-back, .ub-btn' };
  document.addEventListener('click', function(e){ var t = e.target; if (!t || !t.closest || t.closest('.ar-wrap')) return;   // 行動の輪は部品から頼まれた時に鳴らす
    if (t.closest(UI_SE.strong)) SND.ui(UI_SE.other, true); else if (t.closest(UI_SE.soft)) SND.ui(UI_SE.other, false); }, true);
  var SWING = { slash:['パンチの素振り1'], kick:['キックの素振り1'], fire:['拳銃を撃つ', { max:1.1, vol:2.2 }], cast:['暗黒魔法', { max:1.6 }], throw:['衣擦れ1', { vol:1.8, max:1.2 }] };   // 攻撃の動き → 振る音
  var HIT = { slash:'打撃3', kick:'重いキック1', fire:'ショット命中', cast:'打撃5', throw:'重いパンチ1' };                                           // 当たった時の音
  var lastSwing = 'slash';
  var THROW = { from:.9, hold:1.75, whoosh:['武器を振り回す', { vol:1.2, max:.7 }], release:150, gap:140, speed:1.6, stop:110, shake:6 };   // 投擲：振りかぶった形（秒）で止めてダイス → 投げる時にブン
  // BGM：曲の棚（部品 BgmShelf）から選ぶ。スマホの曲を取り込める。選んだ曲はこの端末に覚える。無ければ仮の曲
  var bgmKey = ''; try{ bgmKey = localStorage.getItem('battle3dBgmKey') || ''; }catch(_){}
  function playBgm(){ BgmShelf.url(bgmKey).then(function(u){ SND.bgm(u ? { url:u } : 'battle'); }); }
  function bgmLabel(){ BgmShelf.name(bgmKey).then(function(n){ if (!n){ bgmKey = ''; n = '仮の曲'; } if (SP) SP.setLabel('bgm', 'BGM：' + n); }); }
  function swingSE(name){ var w = SWING[name]; if (!w) return false; lastSwing = name; SND.se(w[0], w[1]); return true; }
  // 味方の銃：構えた時は鳴らさず、ダイスがすべて終わってから撃つ音（当たれば当たるたび、外れたら判定のあと1回）
  var AF = null;   // 狙いの演出（部品 AimFocus）
  var AG = null;   // 照準のミニゲーム（部品 AimGame）
  var SPREAD = { near:70, mid:38, far:20 };   // 散弾が散る広さ(px)：近いほど広く当たる
  // リロードの音：弾倉は「外す（カッ）→ 入れる（チャ）→ 締め」。間は銃のリロード秒に合わせる。1発ずつ込める銃は「カチ、カチ…」と数だけ、最後に閉じる音
  var RSND = { hand:{ out:'サブマシンガンの弾倉を外す', in:'サブマシンガンの弾倉をセット', end:'拳銃をチャッと構える', rate:1.15 },
    auto:{ out:'サブマシンガンの弾倉を外す', in:'サブマシンガンの弾倉をセット', end:'サブマシンガンのボルトリリース', rate:1 },
    rifle:{ out:'サブマシンガンの弾倉を外す', in:'大型狙撃銃の弾倉をセット', end:'狙撃銃のボルトアクション', rate:1 },
    shot:{ out:'サブマシンガンの弾倉を外す', in:'弾倉に弾を込める', end:'ショットガンのポンプアクション1', rate:.85 } };
  function reloadSound(sk, info, tm){
    var R = RSND[sk.kind] || RSND.hand, sec = info && info.sec || sk.reloadSec || 2.5;
    function at(t, name, o){ tm.push(setTimeout(function(){ SND.se(name, o); }, t*1000)); }
    if (sk.load === 'single'){
      var n = Math.min(info && info.n || 1, 8), per = sk.perRound || .9;
      for (var i=0;i<n;i++) at(.1 + i*per, '弾倉に弾を込める', { max:.22, vol:.85, rate:R.rate + (i%3)*.04 });
      var close = sk.kind === 'shot' ? (sk.ammo > 2 ? 'ショットガンのポンプアクション1' : '狙撃銃をチャッと構える') : sk.kind === 'rifle' ? '狙撃銃のボルトアクション' : '拳銃をチャッと構える';
      at(Math.max(.15, sec - (sk.closeSec || .4)), close, { vol:.85, max:.5 });
    } else {
      var gap = Math.max(.15, Math.min(1.5, (sec - 2)*.4 + .15)), tIn = Math.max(gap + .1, sec - .45);   // 早い銃は「カチャ」、遅い銃は「カッ…チャ」
      at(tIn - gap, R.out, { vol:.85, max:.4, rate:R.rate });
      at(tIn, R.in, { vol:.85, max:.4, rate:R.rate });
      at(Math.min(sec - .1, tIn + .3), R.end, { vol:.8, max:.4 });
    }
  }
  var SSC = null, SHOOTOPT = {}, trT = [];  // 射撃シーン（部品 ShootScene）。SHOOTOPT＝設定で変える値（狙う感度 drag）
  var SA = null;   // 調べる広さ（部品 SearchArea）：目星で円をなぞって広さを決める
  function aimStyle(){ try{ return localStorage.getItem('battle3dAimStyle') === 'dark' ? 'dark' : 'shoulder'; }catch(_){ return 'shoulder'; } }
  function aimLabel(){ return '狙う時の演出：' + (aimStyle() === 'dark' ? '暗転して二人だけ' : '肩越しの照準'); }
  var shotKind = 'hand', FIRESE = { shot:['ショットガン発射', { max:1.2, vol:1.6 }], rifle:['狙撃銃発射', { max:1.3, vol:1.5 }] };   // 銃の種類で銃声を変える（無い種類は拳銃の音）
  var shotGap = 0;   // 連射の間（ミリ秒）。短い時は1発の音も短く切る（重ならずフェードで消える）
  function shotSE(){ var f = FIRESE[shotKind] || SWING.fire; SND.se(f[0], shotGap ? Object.assign({}, f[1], { max:Math.max(.2, shotGap/1000*1.6) }) : f[1]); }
  SND.preload(['ジャンプ', 'ジャンプの着地', '骨を折る', '戦闘突入音', 'フローリングの上を歩く1', 'パンチの素振り1', 'キックの素振り1', '拳銃を撃つ', '拳銃をチャッと構える', '弾倉に弾を込める', '打撃3', '重いキック1', '衣擦れ1', '武器を振り回す', '重いパンチ1', 'ショット命中', 'バタンと倒れる']);
  // 持ち物（部品 ItemBag）：サンプルの品物。全員に同じ数を持たせる
  var BAG = ItemBag.create({ items:[
    { id:'stone',  name:'石',     icon:'●', dmg:'1D3', throwable:true, color:0x9a9a9a, note:'ただの石' },
    { id:'bottle', name:'空き瓶', icon:'⚱', dmg:'1D2', throwable:true, color:0x6fb38a, note:'割れる' },
    { id:'knife',  name:'ナイフ', icon:'†', dmg:'1D4', throwable:true, color:0xd8d8e0, note:'刺さる' },
    { id:'flare',  name:'発煙筒', icon:'✹', throwable:true, color:0xff5a3c, note:'煙で視界を奪う', msg:'発煙筒の煙が広がった（効果はまだ無い）' } ] });
  var STORY = BattleStory.create(), SB = null;
  var FB = null, AMMO = {}, INIT = { stone:3, bottle:2, knife:2, flare:1 };
  // 敵の種類（同じ種類なら装甲・説明・武器は共通。分かったことは部品 EnemyLore が端末に覚える）
  //   weapons の seen:true＝見て分かる大きな武器（最初から出る）、false＝隠し持っている（目星に成功するか、使われると分かる）。use＝攻撃に使う武器
  var KINDS = {
    fanatic:{ label:'人間・教団の信者', armor:1, use:'鉈',
      desc:'教団に心を売り渡した者たち。痛みを恐れず、儀式を邪魔する者には迷わず刃を向ける。厚手のローブの下に、薄い革の胸当てを着込んでいる。',
      weapons:[ { name:'鉈', range:'近く', seen:true }, { name:'隠しナイフ', range:'近く', seen:false } ] },
    deep:{ label:'人ならざるもの・深きもの', armor:1, use:'水かきの爪',
      desc:'海の底に棲む魚と蛙の混じった姿の種族。ぬめる鱗の皮膚と水かきのある手、瞬きしない大きな目を持つ。人と交わり、港町にひそむという。',
      weapons:[ { name:'水かきの爪', range:'近く', seen:true }, { name:'三叉の銛', range:'近く', seen:false } ] },
    ghoul:{ label:'人ならざるもの・食屍鬼', armor:2, use:'かぎ爪',
      desc:'墓地の地下に巣くい、屍肉を喰らう犬に似た顔の怪物。ゴムのような灰色の皮膚は刃も弾もはじきやすく、鋭いかぎ爪と牙で襲いかかる。',
      weapons:[ { name:'かぎ爪', range:'近く', seen:true }, { name:'牙', range:'近く', seen:true } ] },
    gunner:{ label:'人間・教団の見張り', armor:3, use:'ハンドガン',
      desc:'教団の見張り役。銃の扱いに慣れ、物陰から冷静に狙ってくる。服の下に古い防弾ベストを着ており、弾が通りにくい。',
      weapons:[ { name:'ハンドガン', range:'遠く', seen:false } ] } };
  var LORE = EnemyLore.create(), INFO = null, FC = null, UB = null, infoU = null;
  function kindOf(u){ return KINDS[u.kind] || null; }
  function infoOf(t){
    var K = kindOf(t) || { weapons:[] }, L = LORE.get(t.kind), ws = [];
    K.weapons.forEach(function(w){ if (w.seen || L.weapons.indexOf(w.name) >= 0) ws.push(w); });
    L.weapons.forEach(function(n){ if (!ws.some(function(w){ return w.name===n; })) ws.push({ name:n }); });
    return { name:t.name, label:K.label, state:t.stance ? GuardRules.name(t.stance)+'中' : '', hp:[t.hp, t.hpMax], armor:L.armor, desc:L.desc ? K.desc : null, weapons:ws };
  }
  // 敵を押した：右上に情報、動ける範囲を紫に
  function showInfo(t){
    if (!INFO) INFO = EnemyInfo.create({ parent:stage, onClose:function(){ infoU = null; B.zone('enemyRange', null); } });
    infoU = t; INFO.show(infoOf(t)); if (BT) B.zone('enemyRange', BT.reach(t), RANGE_COLOR);
  }
  function hideInfo(){ if (INFO) INFO.hide(); if (infoU) B.zone('enemyRange', null); infoU = null; }
  function refreshInfo(t){ if (INFO && infoU && (!t || infoU===t)) INFO.show(infoOf(infoU)); }
  var RANGE_COLOR = 0x9a4ad8;   // 敵の動ける範囲（紫）
  function stockAll(){ UNITS.forEach(function(u){ if (u.side==='ally'){ ['stone', 'bottle', 'knife', 'flare'].forEach(function(id){ BAG.add(u.id, id, BAG.qty(u.id, id) ? 0 : ({ stone:3, bottle:2, knife:2, flare:1 })[id]); }); } }); }
  var B = null, BT = null, CAM = null, DICE = null, mapId = 'dock', UNITS = [], S = null, started = false;
  function say(t){ if (LOOK && t) return; FloatText.caption(stage, t); }   // 見渡している間は字幕を出さない
  function unitById(id){ return UNITS.filter(function(u){ return u.id===id; })[0] || null; }
  function unitAt(c, r){ return UNITS.filter(function(u){ return (u.c===c && u.r===r) || (u.stance==='prone' && u.pc===c && u.pr===r && u.hp > 0); })[0] || null; }   // 伏せている人は足のマスもふさぐ
  function inside(c, r){ return c>=0 && r>=0 && c<S.cols && r<S.rows; }
  function blocked(c, r){ return !inside(c, r) || B.isBlocked(c, r); }
  // ===== 移動（数値は部品 MoveRules）=====
  // 降り方：飛び降りる（高い所は確率でダメージ）／よじ降りる（行動Pを使う）。味方はボタンで切り替え、敵はよじ降りる
  // 味方は道を選ぶ時は飛び降りる前提で探し、危ない高さを飛び降りる時だけ「飛び降りる？よじ降りる？」と聞く。敵はいつもよじ降りる
  function modeOf(u){ return u.side==='ally' ? 'jump' : 'climb'; }
  function lv(c, r){ return B.height(c, r); }   // 地面＋登れる置き物（木箱・樽など）の段
  // 1歩ぶん：斜めは段の差が無い時だけ、角はすり抜けない
  function stepOk(x0, y0, x1, y1, u){
    if (!inside(x1, y1) || blocked(x1, y1)) return false;
    var o = unitAt(x1, y1); if (o && o!==u) return false;
    if (GuardRules.blocksMove(UNITS, u, x1, y1)) return false;   // 相手の「庇う」の3×3は通れない
    if (x0!==x1 && y0!==y1){
      if (blocked(x1, y0) || blocked(x0, y1)) return false;
      var h = lv(x0, y0); if (lv(x1, y1)!==h || lv(x1, y0)>h || lv(x0, y1)>h) return false;
    }
    return true;
  }
  // 行動Pの少ない順に広げる（斜めは1P→2P→1P…と交互なので、斜めの回数の偶奇も覚える）
  function search(u, md){
    var mode = md || modeOf(u), best = {}, prev = {}, open = [[0, u.c, u.r, 0]];
    best[(u.r*100+u.c)*2] = 0;
    while (open.length){
      var bi = 0; for (var i=1;i<open.length;i++) if (open[i][0] < open[bi][0]) bi = i;
      var p = open.splice(bi, 1)[0], pk = (p[2]*100+p[1])*2 + p[3];
      if (p[0] > best[pk]) continue;
      for (var dy=-1;dy<=1;dy++) for (var dx=-1;dx<=1;dx++){ if (!dx && !dy) continue;
        var x = p[1]+dx, y = p[2]+dy; if (!stepOk(p[1], p[2], x, y, u)) continue;
        var dg = dx && dy, par = dg ? 1 - p[3] : p[3];
        var st = MoveRules.stepCost(dg ? p[3] + 1 : 0, lv(p[1], p[2]), lv(x, y), mode);
        var g = p[0] + st.cost + st.fall*.01, k = (y*100+x)*2 + par;   // 同じPなら飛び降りない道を選ぶ
        if (best[k]==null || g < best[k] - 1e-9){ best[k] = g; prev[k] = pk; open.push([g, x, y, par]); }
      } }
    return { best:best, prev:prev, k0:(u.r*100+u.c)*2 };
  }
  function cellBest(S0, c, r){ var a = S0.best[(r*100+c)*2], b = S0.best[(r*100+c)*2+1];
    if (a==null) return b==null ? null : { k:(r*100+c)*2+1, g:b }; if (b==null || a<=b) return { k:(r*100+c)*2, g:a }; return { k:(r*100+c)*2+1, g:b }; }
  function findPath(u, tc, tr, md){
    var occ = unitAt(tc, tr); if (occ && occ !== u) return null;
    var S0 = search(u, md), t = cellBest(S0, tc, tr); if (!t) return null;
    var path = []; for (var k=t.k; k!==S0.k0; k=S0.prev[k]){ var cr = k>>1; path.unshift([cr%100, Math.floor(cr/100)]); }
    return path;
  }
  // 道の行動Pと、どこで飛び降りるか
  function walkInfo(u, path, md){
    var mode = md || modeOf(u), c = u.c, r = u.r, par = 0, cost = 0, falls = [], climbs = [], ups = [], costs = [];
    path.forEach(function(p, i){ var dg = p[0]!==c && p[1]!==r, st = MoveRules.stepCost(dg ? par + 1 : 0, lv(c, r), lv(p[0], p[1]), mode);
      if (dg) par = 1 - par; cost += st.cost; falls[i] = st.fall; climbs[i] = st.climb; ups[i] = st.up; costs[i] = st.cost; c = p[0]; r = p[1]; });
    return { cost:cost, falls:falls, climbs:climbs, ups:ups, costs:costs };
  }
  function pathCost(u, path){ return walkInfo(u, path).cost; }
  // 危ない高さを飛び降りる道なら、降りる前に聞く → { path, cost } か null（やめる）
  function confirmMove(u, path, cost, pts){
    var info = walkInfo(u, path, 'jump'), h = Math.max.apply(null, info.falls.map(function(x){ return x || 0; }));
    if (u.side!=='ally' || !h){ u.down = 'jump'; return { path:path, cost:cost }; }
    var e = path[path.length-1], cp = findPath(u, e[0], e[1], 'climb'), cc = cp ? walkInfo(u, cp, 'climb').cost : 0, F = MoveRules.fallOf(h);
    return askBox(h+'段の高さを飛び降りますか？', '※ダイスロールが発生します（'+F.chance+'%で '+F.dmg+' のダメージ）', [
      { label:'飛び降りる（'+cost+'P）', value:'jump' },
      { label:'よじ降りる（'+(cp ? cc+'P' : '道がない')+'）', value:'climb', off:!cp || cc > pts },
      { label:'やめる', value:'' } ]).then(function(v){
        if (v==='jump'){ u.down = 'jump'; return { path:path, cost:cost }; }
        if (v==='climb'){ u.down = 'climb'; return { path:cp, cost:cc }; }
        return null; });
  }
  // 聞く窓（フェードで出入り）
  function askBox(title, note, btns){
    return new Promise(function(ok){
      var w = document.createElement('div'); w.className = 'ask';
      w.innerHTML = '<div class="askIn"><b></b><span></span><div class="askB"></div></div>';
      w.querySelector('b').textContent = title; w.querySelector('span').textContent = note;
      btns.forEach(function(b){ var el = document.createElement('button'); el.textContent = b.label; if (b.off) el.disabled = true;
        el.onclick = function(ev){ ev.stopPropagation(); w.classList.remove('on'); setTimeout(function(){ w.remove(); }, 300); ok(b.value); };
        w.querySelector('.askB').appendChild(el); });
      w.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); });
      stage.appendChild(w); requestAnimationFrame(function(){ w.classList.add('on'); });
    });
  }
  // 行動Pで行ける所と道・P（一度の探索で）：[{ c, r, path, cost }]（今いる所は含めない）
  function routes(u, pts){
    var S0 = search(u), out = [];
    for (var r=0;r<S.rows;r++) for (var c=0;c<S.cols;c++){ if (c===u.c && r===u.r) continue;
      var t = cellBest(S0, c, r); if (!t || Math.floor(t.g + 1e-6) > pts || unitAt(c, r)) continue;
      var path = []; for (var k=t.k; k!==S0.k0; k=S0.prev[k]){ var cr = k>>1; path.unshift([cr%100, Math.floor(cr/100)]); }
      out.push({ c:c, r:r, path:path, cost:Math.floor(t.g + 1e-6) }); }
    return out;
  }
  // 移動の下見（部品 MovePreview）：行き先に半透明のキャラ・道・残りP・射線・攻撃範囲。射線は行き先から見た当たる確率
  var MP = null, MPU = null, THROW_IDS = ['stone', 'bottle', 'knife', 'flare'];
  function hasThrow(u){ return THROW_IDS.some(function(id){ return BAG.qty(u.id, id) > 0; }); }
  function rateOf(id){ var s = SKILLS.filter(function(x){ return x.id === id; })[0]; return s ? s.rate : 50; }
  function previewTarget(at, e, arc, base, plain){
    var t = aimTarget(at, e, arc); t.sight = false; t.label = '';
    if (t.ok && !plain){ var L = lof(at, e, arc); t.label = Math.max(1, Math.min(99, Math.round(base + (arc ? L.rate : shootMod(L).rate)))) + '%'; }
    return t;
  }
  function movePreview(u, path, cost, pts, go, opt){
    if (!B || !window.MovePreview) return;
    if (!MP) MP = MovePreview.create({ board:B, parent:stage, sound:function(k){ SND.ui(k === 'mode' ? 'switch' : UI_SE.ring, k === 'go'); if (window.Haptic) Haptic[k === 'go' ? 'click' : 'tick'](); } });
    if (!u){ MP.hide(); MPU = null; return; }   // 敵の下見（道）は歩き終わってから消す。カメラはそのまま
    var end = path[path.length-1], at = { c:end[0], r:end[1], side:u.side, id:u.id }, prev = path.length > 1 ? path[path.length-2] : [u.c, u.r];
    var foes = UNITS.filter(function(e){ return e.side !== u.side && e.hp > 0; }), aims = { shoot:null, throw:null };
    if (u.side === 'ally'){ aims.shoot = foes.map(function(e){ return previewTarget(at, e, false, SHOOT_RATE); }); if (hasThrow(u)) aims.throw = foes.map(function(e){ return previewTarget(at, e, true, rateOf('throw')); }); }
    else if (u.ranged) aims.shoot = foes.map(function(e){ return previewTarget(at, e, false, 0, true); });
    if (opt && opt.auto){ MPU = u; if (CAM.fit) CAM.fit([u].concat(path.map(function(p){ return { c:p[0], r:p[1] }; }))); else CAM.show([u, at], true); }   // 敵の下見：角度はそのまま、道が全部入る大きさに
    var auto = !!(opt && opt.auto);
    if (!auto) camGo('ghost', { u:u, at:at });   // 味方の下見（画面「移動の下見」。基準は選べる）
    MP.show({ unit:u, to:at, path:path, left:pts - cost, melee:1, reach:u.reach || 1, aims:aims, buttons:!auto,
      dir:Math.atan2(end[1] - prev[1], end[0] - prev[0])*180/Math.PI,
      go:go && function(){ if (CAM) CAM.top(u); go(); },   // 歩く間は本物のキャラを追う   // 移動する：本物のキャラへカメラを戻して歩く
      cancel:function(){ camGo('move', { u:u }); say('どこへ動く？（残り'+pts+'P）'); } });
    say('');
  }
  // 行動Pで行けるマス
  function reach(u, pts){
    var S0 = search(u), out = [];
    for (var r=0;r<S.rows;r++) for (var c=0;c<S.cols;c++){ if (c===u.c && r===u.r) continue;
      var t = cellBest(S0, c, r); if (t && Math.floor(t.g + 1e-6) <= pts && !unitAt(c, r)) out.push([c, r]); }
    return out;
  }
  // 見通し：あいだのマスの高さ（段＋置き物の段）が、撃つ人と狙う人の低い方より2段以上高ければさえぎられる（1段なら通る）
  //   狙う人がしゃがんでいる（隠れる）時は1段でもさえぎる（部品 GuardRules）
  function objLv(c, r){
    var n = 0;
    Object.keys(S.cells).forEach(function(k){ var t = S.cells[k], o = OBS[t]; if (!o || !(o.h>0) || o.climb) return;   // 登れる物は段（lv）に入っている
      var oc = k%100, or = Math.floor(k/100); if (c>=oc && c<oc+(o.fw||1) && r>=or && r<or+(o.fh||1)) n = Math.max(n, Math.max(1, Math.round(o.h / Board3D.DEFAULTS.lv))); });
    return n;
  }
  // 射線の目印（部品 AimMarks）：狙える敵は赤い二重の輪＋弧の点線＋照準、狙えない敵はさえぎる所まで灰色の点線と×
  var AIM = null;
  // 狙いの画角（敵を押した時の画角）。撃つボタンを押した時もこの画角にする
  var AIMCAM = null;
  function aimCam(){ var a = AIMCAM; if (!a) return; if (a.st === 'shoulder') CAM.shoulder(a.u, a.t); else CAM.show([a.u, a.t], true); }
  // 狙う敵の切り替え（部品 TargetCycle）：狙える敵だけを当たりやすい順（射線の±が大きい→近い）に並べる
  var TC = null, tcList = [], tcCurId = null;
  function tcShow(u, st){
    if (!window.TargetCycle) return; if (!TC) TC = TargetCycle.create({ parent:stage, bottom:'56px', sound:function(){ SND.ui('switch'); if (window.Haptic) Haptic.tick(); },
      onPick:function(it){ tcCurId = it.id; var e = unitById(it.id), s2 = BT && BT.state(); if (!e || !s2 || s2.mode !== 'target') return; hideInfo(); BT.tap(e.c, e.r, e); } });
    var far = function(e){ return Math.max(Math.abs(e.c - u.c), Math.abs(e.r - u.r)); };
    tcList = UNITS.filter(function(e){ return e.side==='enemy' && e.hp > 0; }).map(function(e){
      var ok = true, rate = 0, L;
      if (st.shoot || st.arc){ L = lof(u, e, st.arc); ok = L.ok; if (ok && st.shoot) rate = shootMod(L).rate || 0; }
      else ok = far(e) <= 1;
      return { e:e, ok:ok, rate:rate };
    }).filter(function(x){ return x.ok; }).sort(function(a, b){ return (b.rate - a.rate) || (far(a.e) - far(b.e)); })
      .map(function(x){ return { id:x.e.id, name:x.e.name, note:x.rate ? (x.rate > 0 ? '+' : '−') + Math.abs(x.rate) + '%' : '' }; });
    var ci = -1; tcList.forEach(function(x, i){ if (x.id === tcCurId && st.armed) ci = i; }); if (ci < 0) tcCurId = null; TC.show(tcList, ci);
  }
  function tcHide(){ if (TC) TC.hide(); }
  function tcMark(t){ if (!TC || !t) return; var was = tcCurId; tcCurId = t.id; for (var i = 0; i < tcList.length; i++) if (tcList[i].id === t.id){ TC.set(i); return; } }
  // 押せる所を広く：狙う時は、敵の足元から頭の上（HPバー・％の文字）までの線に指が近ければ、その敵を押したことにする
  var tapXY = null;
  function nearEnemy(px, py){
    var cv = B.renderer.domElement.getBoundingClientRect(), best = null, bd = 44;
    UNITS.forEach(function(e){ if (e.side!=='enemy' || !(e.hp > 0)) return;
      var a = B.screenPos(e.id, 0), b = B.screenPos(e.id, 2.4); if (!a || !b) return;
      var ax = a.x + cv.left, ay = a.y + cv.top, bx = b.x + cv.left, by = b.y + cv.top, vx = bx - ax, vy = by - ay, L2 = vx*vx + vy*vy || 1;
      var k = Math.max(0, Math.min(1, ((px - ax)*vx + (py - ay)*vy) / L2)), d = Math.hypot(px - ax - vx*k, py - ay - vy*k);
      if (d < bd){ bd = d; best = e; } });
    return best;
  }
  function showAim(u, arc){
    if (!window.AimMarks || !B) return; if (!AIM) AIM = AimMarks.create({ board:B });
    AIM.show(u, UNITS.filter(function(e){ return e.side==='enemy' && e.hp > 0; }).map(function(e){ return aimTarget(u, e, arc); }), { arc:!!arc });   // 投擲だけ山なり、銃は直線
  }
  // 射線の判定（部品 LineOfFire）の結果を、目印（AimMarks）に渡す形へ
  function aimTarget(u, e, arc){
    var L = lof(u, e, arc), h = L.aimH;   // しゃがむ相手は見えている所へ
    if (!arc){ var sm = shootMod(L); L.label = sm.rate ? (sm.rate > 0 ? '+' : '−')+Math.abs(sm.rate)+'%' : ''; }
    return L.ok ? { c:e.c, r:e.r, ok:true, color:L.color, lift:L.lift, h:h, label:L.label } : { c:e.c, r:e.r, ok:false, cut:L.cut, lift:L.lift, h:h };
  }
  // 射線（部品 LineOfFire）：撃つ人の胸→相手の胸の線が、壁・箱にぶつかるか。投擲（arc）は山なりの線
  //   高さは3Dの高さ（マス）：立つ所＝段×1段の高さ、さえぎる物＝段＋登れない置き物の高さ
  function objH(c, r){
    var n = 0;
    Object.keys(S.cells).forEach(function(k){ var t = S.cells[k], o = OBS[t]; if (!o || !(o.h>0) || o.climb) return;   // 登れる物は段（lv）に入っている
      var oc = k%100, or = Math.floor(k/100); if (c>=oc && c<oc+(o.fw||1) && r>=or && r<or+(o.fh||1)) n = Math.max(n, o.h); });
    return n;
  }
  var LOF = LineOfFire.create({ stand:function(c, r){ return B.stand ? B.stand(c, r) : lv(c, r)*Board3D.DEFAULTS.lv; },   // 立つ本当の高さ（樽は .7）
    solid:function(c, r){ return inside(c, r) ? lv(c, r)*Board3D.DEFAULTS.lv + objH(c, r) : 0; } });
  // 射撃は照準のミニゲームで遠さが効くので、距離の成功率の ± は外す（投擲はそのまま）
  function shootMod(L){ var b = window.AimGame && LineOfFire.DEFAULTS.bands[L.band], rate = L.rate, note = L.note;
    if (b && b.rate){ rate -= b.rate; note = note.filter(function(x){ return x.indexOf(b.name+' ') !== 0; }); } return { rate:rate, note:note }; }
  function lof(a, b, arc){ return LOF.check({ c:a.c, r:a.r }, { c:b.c, r:b.r, hide:b.stance==='hide' || b.stance==='prone' }, { arc:!!arc }); }
  function canSee(a, b, sk){ return lof(a, b, sk && sk.throw).ok; }
  function nearestFoe(u){ var best = null, bd = 1e9; UNITS.forEach(function(e){ if (e.side===u.side || e.hp<=0) return;
    var d = Math.max(Math.abs(e.c-u.c), Math.abs(e.r-u.r)); if (d < bd){ bd = d; best = e; } }); return best; }
  function chara(u){ return B && B.chara(u.id); }
  // 武器を手に持たせる（部品 WeaponHold）。キャラの用意ができるまで待つ。what＝ItemList の id（撃つ銃に持ち替える時も）
  function arm(u, what, n){ if (!window.WeaponHold){ if ((n|0) < 50) setTimeout(function(){ arm(u, what, (n|0)+1); }, 300); return; }
    var k = chara(u); if (!k){ if ((n|0) < 50) setTimeout(function(){ arm(u, what, (n|0)+1); }, 300); return; }
    u.weapon = what; WeaponHold.hold(k, what); }
  function faceProne(u){ var f = nearestFoe(u); if (f) B.faceUnit(u.id, dirTo(u, f)); else if (u.pc != null) B.faceUnit(u.id, Math.atan2(u.r - u.pr, u.c - u.pc)*180/Math.PI); }   // 伏せた人の頭を一番近い相手へ
  function dirTo(a, b){ return Math.atan2(b.r-a.r, b.c-a.c)*180/Math.PI; }
  // 銃を構えるのは撃つ時だけ：技能表で銃を選んだ時に構え、撃ち終えるか戻ったら下ろす。ふだんは銃を持ったまま下ろしている（戦闘の構えにしない）
  function raiseGun(u, sk){ if (sk.id.indexOf('shoot_') === 0 && u.weapon !== sk.id.slice(6)) arm(u, sk.id.slice(6)); var k = chara(u); if (k && k.curName !== 'fire') k.play('fire', { holdAt:GUN.aim }); }
  function lowerGun(u){ var k = chara(u); if (k && k.curName === 'fire') k.play('idle', { fade:.4 }); }
  function idleMode(u){ return u.weapon ? 'normal' : 'battle'; }   // 銃を持つキャラは、こぶしを上げた構えにしない（銃を向けているように見えるので）

  // 障害物の隣か：まわり8マスに、置き物か自分より1段以上高い地面がある
  function nextToCover(u){
    var h = lv(u.c, u.r);
    for (var dy=-1;dy<=1;dy++) for (var dx=-1;dx<=1;dx++){ if (!dx && !dy) continue;
      var c = u.c+dx, r = u.r+dy; if (!inside(c, r)) continue;
      if (B.isBlocked(c, r) || objLv(c, r) > 0 || lv(c, r) > h) return true; }
    return false;
  }
  // 構えの印（頭上に小さく。フェードで出入り）
  var BADGE = { hide:'隠密', prone:'伏せ', defend:'防御', cover:'庇う' }, badgeEls = {};
  // 照準で当たる体の四角（画面上）。伏せている時は頭のマスと足のマスにまたがる低い四角
  function bodyBox(e){
    if (e.stance==='prone' && e.pc != null){
      var pts = [B.cellScreen(e.c, e.r, 0), B.cellScreen(e.pc, e.pr, 0), B.cellScreen(e.c, e.r, AIMGAME.prone), B.cellScreen(e.pc, e.pr, AIMGAME.prone)];
      if (pts.some(function(q){ return !q; })) return null;
      var xs = pts.map(function(q){ return q.x; }), ys = pts.map(function(q){ return q.y; });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      return { id:e.id, x:x0, y:y0, w:Math.max(4, x1 - x0), h:Math.max(4, y1 - y0) };
    }
    var f = B.screenPos(e.id, 0), h = B.screenPos(e.id, e.stance==='hide' ? AIMGAME.crouch : AIMGAME.stand); if (!f || !h) return null;
    var hh = f.y - h.y; if (hh < 2) return null; var w = hh*AIMGAME.width;
    return { id:e.id, x:(f.x + h.x)/2 - w/2, y:h.y, w:w, h:hh };
  }
  // 伏せる：足を置くマス（相手と反対側を先に。空いていて同じ高さ・縦横だけ）。無ければ null
  function feetCell(u){
    var f = nearestFoe(u), dc = f ? Math.sign(u.c - f.c) : 0, dr = f ? Math.sign(u.r - f.r) : 1, h = lv(u.c, u.r);
    var list = Math.abs(f ? u.c - f.c : 0) >= Math.abs(f ? u.r - f.r : 1) ? [[dc, 0], [0, dr]] : [[0, dr], [dc, 0]];
    list = list.concat([[1,0], [-1,0], [0,1], [0,-1]]);
    for (var i=0;i<list.length;i++){ var x = u.c + list[i][0], y = u.r + list[i][1]; if (!list[i][0] && !list[i][1]) continue;
      if (!inside(x, y) || blocked(x, y) || lv(x, y) !== h || objLv(x, y) > 0) continue;
      var o = unitAt(x, y); if (o && o !== u) continue;
      return [x, y]; }
    return null;
  }
  function badges(){
    UNITS.forEach(function(u){ var el = badgeEls[u.id];
      if (!el){ el = badgeEls[u.id] = document.createElement('div'); el.className = 'badge'; stage.appendChild(el); }
      if (u.stance && u.hp > 0){ el.textContent = BADGE[u.stance]; el.classList.add('on'); } else el.classList.remove('on'); });
  }
  (function placeBadges(){
    if (B) UNITS.forEach(function(u){ var el = badgeEls[u.id]; if (!el || !el.classList.contains('on')) return;
      var p = B.screenPos(u.id, u.stance==='hide' ? 1.35 : 1.95); if (p){ el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; } });
    requestAnimationFrame(placeBadges);
  })();
  function clearBadges(){ Object.keys(badgeEls).forEach(function(k){ badgeEls[k].remove(); }); badgeEls = {}; }

  // ===== 手番の目印（設定で選ぶ。A足元の輪・B頭の上の▼・Cスポットライト・D足元のマス＋HP欄）=====
  var marks = { ring:true };   // 手番の目印は足元の光る輪に決めた（切り替えは無し）
  var markUnit = null, UM = null, RC = null;
  function marksAlways(){ try{ return localStorage.getItem('battle3dMarks') === 'always'; }catch(_){ return false; } }
  function marksLabel(){ return 'キャラの目印：' + (marksAlways() ? 'いつも出す' : '見渡す時だけ') + '（押すと切り替え）'; }
  function marksApply(){ if (UM) UM.show(LOOK || marksAlways()); }
  function showMark(u){
    markUnit = u || null; if (!B) return;
    B.turnMark(u ? u.id : null, { ring:!!marks.ring, arrow:!!marks.arrow, beam:!!marks.spot, tile:!!marks.tile, color:u ? (u.side === 'enemy' ? 'enemy' : 'ally') : null });   // 敵の手番は赤い目印
    $('spotDim').classList.toggle('on', !!(u && marks.spot));
    renderHP();
  }
  (function placeSpot(){   // スポットライトの時は、手番のキャラのまわりを少し暗く
    var el = $('spotDim');
    if (B && markUnit && el.classList.contains('on')){ var p = B.screenPos(markUnit.id, .9);
      if (p) el.style.background = 'radial-gradient(circle at '+p.x+'px '+p.y+'px, rgba(0,0,0,0) 0, rgba(0,0,0,0) 70px, rgba(0,0,0,.5) 210px)'; }
    requestAnimationFrame(placeSpot);
  })();

  // ===== HP の表示 =====
  function renderHP(){
    var box = $('hp'); box.innerHTML = ''; var st = BT && BT.state(), cur = st && st.cur;
    if (!HB && window.HpBars && B) HB = HpBars.create({ parent:stage, pos:function(id, h){ return B.screenPos(id, h); }, head:function(u){ return u.stance === 'prone' ? AIMGAME.prone : u.stance === 'hide' ? AIMGAME.crouch : AIMGAME.stand; } });
    if (UM) UM.set(UNITS, cur);   // 敵・味方・今のターンの目印（部品 UnitMarks）
    if (HB) HB.sync(UNITS);   // 敵のHPは頭の上のバー（部品 HpBars）
    UNITS.forEach(function(u){
      if (u.side === 'enemy') return;   // 左の列は味方だけ
      var d = document.createElement('div'); d.className = 'hpRow ' + u.side + (u.hp<=0 ? ' dead' : '') + (cur===u ? ' cur' : '');
      d.innerHTML = '<span class="nm"></span><span class="bar"><i></i></span><span class="v"></span>';
      d.querySelector('.nm').textContent = (cur===u && marks.tile ? '▶ ' : '') + u.name; d.querySelector('i').style.width = Math.max(0, u.hp/u.hpMax*100) + '%';
      d.querySelector('.v').textContent = u.hp + '/' + u.hpMax; box.appendChild(d);
    });
    $('pts').classList.remove('on');   // 残りPは輪の真ん中の砂時計に一本化
  }

  // ===== 手番の流れ（部品 BattleTurns）に渡す見せ方 =====
  var ringOpen = null, HB = null;
  function ringPos(){ var rad = Math.min(100, stage.clientHeight*.24); return { x:rad + 30, y:stage.clientHeight - rad - 16, rad:rad }; }   // 行動の輪は左下に固定
  // 技能表を開いている時のマップ：画面は全体のまま、カメラが引いて横にずれ、マップが左に小さく映る（なめらかに動く）
  //   大きさ＝画面の幅に対する割合（設定「技能表の時のマップの大きさ」）。技能表にはかぶらない大きさまで
  var SKILL_MAP = .45;
  function miniMap(on){
    if (!on){ if (CSW) CSW.place(null); camGo('ring'); return; }
    var W = stage.clientWidth, D = SkillTable.DEFAULTS || {}, panel = Math.min(D.width || 420, W - (D.margin || 12)*2) + (D.margin || 12)*2, m = 12;
    var size = SKILL_MAP, fit = Math.min(size, (W - panel - m*2) / W);   // 横位置の基準は技能表にかぶらない大きさで決める
    var ox = 0, oy = 0;
    if (CSW) CSW.place((panel + 6) + 'px');   // 切り替えボタンは技能表の左へ
    var xc = (m + fit*W/2) / W + ox;
    SKILLCAM = { follow:(W - panel)/2/W + ox, size:size, xc:xc, yc:.5 + oy };
    camGo('skill');
  }
  var SKILLCAM = null;
  // カメラの切り替え（部品 CamSwitch）：手番 → 全体 → 真上。リングと技能表の時に効く。全体・真上は何もしていない時にも効く
  var CSW = null, camU = null;
  function ringZoom(){ return RING_ZOOM; }   // 寄り具合の調整はカメラの調整（部品 CameraTuner）で
  var RING_ZOOM = 2.2, RING_SPIN = 6;   // リングの回る速さ（度/秒。⚙カメラで変える）
  // 全体の時に画面の飾り（左のHPの列・行動の輪、右上のボタン）をよける枠（px）
  function camFrame(){
    var sr = stage.getBoundingClientRect(), hp = $('hp').getBoundingClientRect(), rp = ringPos();
    var l = Math.max(hp.width ? hp.right - sr.left : 0, rp.x + rp.rad*1.3), t = CSW && CSW.el ? CSW.el.getBoundingClientRect().bottom - sr.top : 0;
    return { l:l, r:0, t:Math.max(0, t), b:0 };
  }
  // 画面ごとのカメラ：画面（SCREEN）ごとに基準（マップ／キャラ／半透明のキャラ／なし）を選べる。位置・大きさ・角度はカメラの調整（部品 CameraTuner）で
  var SCREEN = 'idle', SCREEN_O = null, CAMSC = null, LOOK = false;
  var SCREEN_BASES = {
    idle:{ list:['map', 'none'], def:'map' }, turnStart:{ list:['chara', 'map', 'none'], def:'chara' }, ring:{ list:['chara', 'map', 'none'], def:'chara' },
    skill:{ list:['chara', 'map', 'none'], def:'chara' }, move:{ list:['chara', 'map', 'none'], def:'chara' }, ghost:{ list:['ghost', 'chara', 'map', 'none'], def:'ghost' },
    target:{ list:['map', 'chara', 'none'], def:'map' }, enemy:{ list:['chara', 'map', 'none'], def:'chara' } };
  function camBase(sc){ var b = CT && CT.base(sc); return b || (SCREEN_BASES[sc] || {}).def || 'map'; }
  function camGo(sc, o){
    SCREEN = sc; SCREEN_O = o || null; if (!CAM || LOOK) return;
    var b = camBase(sc), u = (o && o.u) || camU, at = o && o.at; CAMSC = sc;
    if (sc === 'cutin' && u) CAM.center(u);   // 手番のカットイン：寄りも角度もそのまま、キャラを真ん中へ
    else if (b === 'chara' && u){ if (sc === 'move' || sc === 'ghost') CAM.top(u); else if (sc === 'skill') CAM.follow(u, RING_ZOOM, SKILLCAM ? SKILLCAM.follow : .5); else if (sc === 'ring') CAM.ring(u, RING_ZOOM, CT && CT.editing() ? 0 : RING_SPIN, ringStyle()); else CAM.follow(u, RING_ZOOM, .5); }   // リングはキャラの向きから見てゆっくり回る（調整している間は止める）
    else if (b === 'ghost' && at) CAM.ghost(at);
    else if (b === 'none') CAM.fixed();
    else if (sc === 'skill' && SKILLCAM) CAM.aside(SKILLCAM.size, SKILLCAM.xc, SKILLCAM.yc, 0);
    else CAM.overview();
    CAMSC = null;
  }
  function camNow(){ camGo(SCREEN, SCREEN_O); }
  function camHome(){ camGo('idle'); }
  // 見渡す（部品 CamSwitch の 🎥）：一時的に真上からマップ全体。アイコンを全部消して、1本指で動かす・2本指で寄る。もう一度押すか次の手番で戻る
  var lookHidden = [];
  function setLook(on){
    on = !!on; if (on === LOOK) return; LOOK = on; if (CSW) CSW.set(on); marksApply();
    var gear = document.querySelector('.spBtn');
    if (on){ var cv = B.renderer.domElement, keep = [CSW && CSW.el, gear, document.querySelector('.spWrap'), LF && LF.el]; lookHidden = [];   // ⚙設定（今は調整に要る）と幕は残す
      for (var n = cv; n && n !== document.body; n = n.parentElement){ var par = n.parentElement; if (!par) break;
        Array.prototype.forEach.call(par.children, function(c){ if (c === n || keep.indexOf(c) >= 0 || c.tagName === 'SCRIPT' || c.tagName === 'STYLE') return; c.classList.add('lookHide'); lookHidden.push(c); });
        lookObs.observe(par, { childList:true }); }   // 見渡している間に増えたアイコンも消す
      if (CAM) CAM.lookAround(true); say('');
    } else { lookObs.disconnect(); lookHidden.forEach(function(c){ c.classList.remove('lookHide'); }); lookHidden = []; if (CAM) CAM.lookAround(false); }
    if (LF) LF.show(on);   // 監視カメラ風の見た目・ときどきザザッ（部品 LookFrame）
    SND.muffle(on);        // BGM を籠った音に（音係）
    gearPlace();
  }
  // 🎥 はいつも右上の角、⚙設定はその左（「🎥 もどる」で幅が変わるたびに合わせる）
  function gearPlace(){ var gear = document.querySelector('.spBtn'); if (!CSW || !gear) return; gear.style.transition = 'right .3s ease';
    gear.style.right = Math.round(8 + CSW.el.getBoundingClientRect().width + 6) + 'px'; }
  var LF = null, spActAt = -1e9;
  var lookObs = new MutationObserver(function(ms){ if (!LOOK) return; var cv = B.renderer.domElement;
    ms.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes, function(c){
      if (c.nodeType !== 1 || c.contains(cv) || c.tagName === 'SCRIPT' || c.tagName === 'STYLE' || c.classList.contains('ctCover') || c.classList.contains('ctBar') || c === (LF && LF.el)) return;
      if (/^(sp|csw|ct|ft-cap)/.test(c.className || '') || performance.now() - spActAt < 1500) return;   // 設定から開いた画面・字幕は消さない
      c.classList.add('lookHide'); lookHidden.push(c); }); }); });
  // 飛び降りた：確率でダメージ（部品 MoveRules）。倒れたら true
  // 飛び降りる：溜めて跳ぶ → 空中でゆっくり止まってダイス → 続きを落ちて着地。失敗はグキッと赤く、成功はスタッ。倒れたら true
  var JUMP_ZOOM = 1.9;   // 飛び降りる時にキャラへ寄る倍率（大きいほど寄る）
  async function jumpDown(u, c, r, h){
    var F = MoveRules.fallOf(h), k = chara(u), res = null;
    // 跳ぶ瞬間にキャラへ寄る（着地したら元の距離へ）
    var v0 = B.getView(); B.follow(u.id); B.view(Object.assign({}, v0, { dist:v0.dist / JUMP_ZOOM }));
    await B.jumpUnit(u.id, c, r, {
      onJump:function(){ SND.se('ジャンプ', { vol:.8 }); },
      onPeak:async function(){
        var dmg = 0, safe;
        var rr = await view.roll({ skill:'着地（'+h+'段）', checks:[{ target:100 - F.chance, hue:40 }] });   // 成功＝うまく着地
        if (rr){ safe = rr.results[0].success;
          if (!safe){ var d = await view.roll({ skill:'落下ダメージ', damage:{ formula:F.dmg, hits:[{ hue:0 }] } }); dmg = d ? d.hits[0].total : MoveRules.roll(F.dmg); } }
        else { var R0 = MoveRules.fallRoll(h); safe = !R0.hit; dmg = R0.dmg; }   // ダイスが使えない時
        res = { safe:safe, dmg:dmg };
      },
      onLand:function(){
        if (!res || res.safe){ SND.se('ジャンプの着地', { vol:.9 }); return; }
        SND.se('骨を折る', { vol:1, max:1 }); hurtFlash();
        u.hp = Math.max(0, u.hp - res.dmg); renderHP();
        var p = B.screenPos(u.id, 1.75); if (p) FloatText.pop(stage, p.x, p.y, res.dmg, { note:'落下' });
        if (u.hp > 0 && k) k.play('hit', { restart:true });
      } });
    B.follow(null); B.view(v0);
    // 語りの窓で出す（タップで進む）
    if (res && res.safe){ await view.tell([u.name+' は'+h+'段を飛び降りた\nうまく着地した']); return false; }
    await view.tell([u.name+' は'+h+'段を飛び降りた\n着地に失敗！ '+F.dmg+' → '+(res ? res.dmg : 0)+' のダメージ']);
    return u.hp <= 0;
  }
  // 登攀：高い所（MoveRules の climbRoll 段以上）を登る前に振る。成功なら true（語りの窓で結果を出す）
  var CLIMB_RATE = 40;   // 登攀の技能値（キャラに climb が無い時）
  async function climbRoll(u, h){
    var rate = u.climb || CLIMB_RATE, ok;
    if (u.side!=='ally'){ ok = Math.random()*100 < rate; if (!ok) say(u.name+' は登れなかった'); return ok; }   // 敵はダイスを出さない
    var rr = await view.roll({ skill:'登攀（'+h+'段）', checks:[{ target:rate, hue:30 }] });
    ok = rr ? rr.results[0].success : Math.random()*100 < rate;
    await view.tell([ok ? u.name+' は'+h+'段の高さをよじ登った\n（登る分の行動Pが半分）' : u.name+' は'+h+'段の高さを登ろうとしたが、手が滑った\n登れなかった']);
    return ok;
  }
  // ダメージを受けた時：画面が一瞬赤くなる（フェードで消える）
  function hurtFlash(){ var el = $('hurt'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }


  var curRing = null, turnMaxP = null;   // 開いている行動の輪・その手番の最初の行動P（砂時計の砂の量）
  var backFn = null;   // 丸い「戻る」を押した時にすること（null＝出さない）
  function backBtn(fn){
    if (!window.RingBack) return;
    var was = backFn; backFn = fn;
    if (fn && !was){ var p = ringPos(); RingBack.show({ parent:stage, x:p.x, y:p.y, radius:p.rad, sound:function(){ SND.ui(UI_SE.ring, false); if (window.Haptic) Haptic.tick(); },
      tap:function(){ var f = backFn; backFn = null; if (f) f(); } }); }
    else if (!fn && was){ RingBack.hide(); RingBack.veil(false); }
  }
  // 表や欄で選んだあと：次の場面が「戻る」を出し直さなければ消す
  function backLater(){ backFn = null; setTimeout(function(){ if (!backFn && window.RingBack) RingBack.hide(); }, 0); }
  var view = {
    say: say,
    // カメラは部品 BattleCamera：見えていれば動かさない。動かす時は関わる人をまとめて1つの画面に
    // カメラは部品 BattleCamera：何も選んでいない時は全体、選んでいる時は寄って回る、移動は真上
    turn: function(u, round){ turnMaxP = null; hideInfo(); if (HF) HF.clear(); if (BF) BF.clear(); camU = u; setLook(false); if (cutinStyle() === 'off' || !window.TurnCutin) camGo(u.side === 'enemy' ? 'enemy' : 'turnStart', { u:u });   // カットインがある時はカットインがキャラを真ん中へ showMark(u); renderHP();   // 手番の時は敵も含めて行動中のキャラを真ん中に
      var A = MAPS[mapId].approach; if (A && round > 1 && round !== lastRound){ approachZ = Math.min(A.near, approachZ + A.step); B.moveProp(A.id, MAPS[mapId].prop.x, approachZ, A.sec); }   // 新しい巡になったら巨体が1歩
      lastRound = round; },
    bar: function(m){ var st = BT && BT.state(); $('turnBar').classList.remove('on'); $('bCancel').style.display = 'none';
      // 輪が消えている間は、輪の所に丸い「戻る」（部品 RingBack）。何もしていない時は押すと輪を開き直す
      if (m==='cancel') backBtn(function(){ BT && BT.cancel(); });
      else if (m==='ring') backBtn(function(){ BT && BT.reopen(); });
      else backBtn(null);
      renderHP(); },
    grid: function(on){
      if (!on) tcHide();
      var st = BT && BT.state(), u = st && st.cur;
      if (on && st.mode==='move'){ B.markCells(reach(u, st.pts - (u.stance==='prone' ? GuardRules.DEFAULTS.rise : 0))); camGo('move', { u:u }); }   // 動けるマスを光らせ、全体の画角のままキャラを中心に少し寄る
      else { B.markCells(null); B.showGrid(on); }
      if (!on && AIM) AIM.hide();   // 狙い終わったら射線の目印を消す
    },
    // 狙う時は、手番のキャラと敵が全員入るように（入っていれば動かさない）
    cam: function(m){ var st = BT && BT.state(), u = st && st.cur; if (!u) return;
      if (m==='turn') lowerGun(u);   // 技能表や狙いから戻った・撃ち終えた：銃を下ろす
      if (m==='target'){ camGo('target', { u:u }); if (st.shoot || st.arc) showAim(u, st.arc); tcShow(u, st); } else tcHide(); },
    openRing: function(u, items, pts, pick, close){
      renderHP(); var p = ringPos();
      camU = u; camGo('ring', { u:u });   // 行動の輪
      if (turnMaxP == null || pts > turnMaxP) turnMaxP = pts;
      return (curRing = ActionRing.open({ parent:stage, x:p.x, y:p.y, items:items, points:pts, max:turnMaxP, opt:{ radius:p.rad }, sound:function(k){ SND.ui(UI_SE.ring, k === 'pick'); if (window.Haptic) Haptic[k === 'pick' ? 'click' : k === 'off' ? 'warn' : 'tick'](); }, pick:function(){ curRing = null;  return pick.apply(this, arguments); }, close:function(){ curRing = null;  camHome(); close(); } }));
    },
    openSkills: function(u, skills, pts, pick, close, reload){
      camU = u; miniMap(true);   // 全体の画角のままカメラを引いて、マップを左に小さく（技能表にかぶらない）
      var tb = SkillTable.open({ parent:stage, who:u.id, skills:skills, points:pts, sound:function(k){ if (k==='mode') SND.ui('switch', true); },
        reload:reload ? function(sk){ return Promise.resolve(reload(sk)); } : null,   // リロードの行：表を開いたまま込める
        pick:function(sk){ miniMap(false); backLater(); if (sk && sk.shoot) raiseGun(u, sk); return pick.apply(this, arguments); }, close:function(){ miniMap(false); backLater(); return close.apply(this, arguments); } });
      backBtn(function(){ tb.close(); }); },
    path: findPath, pathCost: pathCost, confirmMove: confirmMove, movePreview: movePreview, routes: routes, blocked: blocked, unitAt: unitAt, canSee: canSee,
    nextToCover: nextToCover, canProne: function(u){ return !!feetCell(u); },
    // 構えの見せ方：隠れる＝しゃがむ、庇う＝まわり3×3に青い板、頭上に印
    stance: function(u, k){
      var c3 = chara(u); if (c3 && c3.crouch) c3.crouch(k==='hide');
      if (k==='prone'){ var fc = feetCell(u); if (fc){ u.pc = fc[0]; u.pr = fc[1]; faceProne(u); } }   // 頭は一番近い相手の方へ（足はその反対のマス）
      else { u.pc = u.pr = null; }
      if (c3 && c3.prone) c3.prone(k==='prone');
      if (k==='cover'){ var z = []; for (var dy=-1;dy<=1;dy++) for (var dx=-1;dx<=1;dx++) z.push([u.c+dx, u.r+dy]); B.zone('cover_'+u.id, z, 0x5a9cff); }
      else B.zone('cover_'+u.id, null);
      badges();
    },
    walk: async function(u, path){
      var end = path[path.length-1]; if (CAM.mode()==='show') CAM.show([u, { c:end[0], r:end[1] }]);   // 真上・全体の時はそのまま。いつもの画角なら行き先まで入るように
      SND.se('フローリングの上を歩く1', { max:path.length*Board3D.DEFAULTS.walk + .15, rate:u.side==='ally' ? 1.35 : 1, vol:.7 });   // 足音（着いたらフェードで消える）
      var info = walkInfo(u, path, u.down);   // 降り方は confirmMove で決めた u.down
      var refund = 0;
      for (var i=0;i<path.length;i++){
        if (info.climbs[i]){   // 高い所を登る：登攀を振る。成功＝登る分のPが半分（返す）、失敗＝登れずそこで止まる（このマスのPは使ったまま、先の分は返す）
          var cr = await climbRoll(u, info.climbs[i]);
          if (!cr){ for (var j=i+1;j<path.length;j++) refund += info.costs[j]; path.length = i; break; }
          refund += Math.floor(info.ups[i]/2);
        }
        if (info.falls[i]){ var dead = await jumpDown(u, path[i][0], path[i][1], info.falls[i]); u.c = path[i][0]; u.r = path[i][1];
          if (dead){ path.length = i + 1; return; } continue; }   // 倒れたらそこで止まる
        var drop = lv(u.c, u.r) - lv(path[i][0], path[i][1]), climbDown = (u.down || modeOf(u)) === 'climb' && drop > MoveRules.get().jumpFree;   // 高い所はよじ降りる、低い所は小さく跳んで降りる
        await B.moveUnit(u.id, path[i][0], path[i][1], null, u.side==='ally' ? 'run' : 'walk', { climbDown:climbDown }); u.c = path[i][0]; u.r = path[i][1];
      }
      var k = chara(u); if (k) k.play('idle');
      var f = nearestFoe(u); if (f) B.faceUnit(u.id, dirTo(u, f));   // 止まったら一番近い相手の方を向く
      UNITS.forEach(function(o){ if (o.side !== u.side && o.stance === 'prone' && o.hp > 0) faceProne(o); });   // 伏せている相手側は、頭を一番近い相手へ向け直す
      return { refund:refund };
    },
    face: function(u, t){ B.faceUnit(u.id, dirTo(u, t));
      if (AIMCAM && AIMCAM.u===u && AIMCAM.t===t) return;   // 狙っている最中は狙いの画角のまま（指で少し変えた角度もそのまま射撃へ）
      CAM.show([u, t]); },   // 攻撃は同じ画面のまま、二人が入るように
    anim: function(u, name, opt){ var k = chara(u);
      if (k){ if (name==='fire' && u.side==='ally') k.play('fire', { holdAt:GUN.aim }); else if (name==='throw') k.play('slash', { from:THROW.from, holdAt:THROW.hold }); else k.play(name, opt); }   // 投擲は振りかぶったまま止めてダイスへ   // 味方の銃は構えたまま止めてダイスへ
      if (name==='fire' && u.side==='ally'){ lastSwing = 'fire'; } else swingSE(name);   /* 味方の銃は構えるだけ（音は撃つ時に view.shot で） */ if (name==='defeat') SND.se('バタンと倒れる', { delay:.6 }); },
    roll: async function(opt){
      diceBox();   // カットインあり（攻撃は命中判定・ダメージ判定の帯）
      if (!DICE) return null;
      $('diceBox').style.display = 'block';
      var r = await DICE.roll(opt);
      $('diceBox').style.display = 'none';
      if (r && BT) BT.checkpoint();   // ダイスを振ったら、ここより前には戻せない
      return r;
    },
    damage: function(u, n, o){
      // ダメージの量で演出を重ねる（部品 HurtFX）：1 動きだけ → 2 揺れ → 3 キャラが赤く → 4 画面が赤く → 5 血 → 6 血が倍 → 倒れる時 画面全体が血まみれ
      var lv = HF ? HF.hit({ dmg:n, dead:u.hp <= 0, ally:u.side==='ally' }) : 1;
      if (lastSwing === 'throw' && u.side === 'enemy'){ if (window.Chara3D && Chara3D.freeze){ Chara3D.freeze(true); setTimeout(function(){ Chara3D.freeze(false); }, THROW.stop); } if (HF && lv < 2) HF.shake(THROW.shake); }   // 投げた物が当たった：一瞬止める（ヒットストップ）＋小さく揺らす
      if (lv >= 3){ var kc = chara(u); if (kc && kc.flash) kc.flash(0xff2a2a, .5); }
      var gunHit = (o.from && (o.from.ranged || o.stray)) || (u.side==='enemy' && lastSwing==='fire');
      if (BF && gunHit) BF.world(B, u, o.i);   // 銃で撃たれた：敵も味方も体に小さな着弾の光（画面には血だけ）
      SND.se(HIT[lastSwing] || '打撃3', { vol:o.crit ? 1 : .85 });
      var p = B.screenPos(u.id, 1.75); if (!p) return;
      FloatText.pop(stage, p.x + (o.i%2 ? 14 : -14), p.y - (o.i||0)*6, n, { crit:o.crit, note:o.crit ? '大成功' : '' });
    },
    miss: function(u, o){   // 外れた時：数字と同じ所に MISS
      var p = B.screenPos(u.id, 1.75); if (!p) return; o = o || {};
      FloatText.pop(stage, p.x + (o.i%2 ? 14 : -14), p.y - (o.i||0)*6, 'MISS', { miss:true });
    },
    // 遠距離の狙い：設定「狙う時の演出」（肩越し／暗転）でワンクッション
    aimHold: function(){ return aimStyle() === 'dark'; },   // 暗転の時は、狙った所で一旦止まる（もう一度押すと撃つ）
    // 狙いの補正（部品 LineOfFire）：距離で −、高い所から ＋、投擲は高い所からダメージ ＋
    aimMod: function(u, t, sk){ var L = lof(u, t, sk && sk.throw); if (sk && sk.shoot){ var sm = shootMod(L); return { rate:sm.rate, dmg:L.dmg, note:sm.note }; } return { rate:L.rate, dmg:L.dmg, note:L.note }; },
    // 照準のミニゲーム（部品 AimGame）：照準は真ん中に固定、なぞると景色が動く。バーが満タンで撃つ。弾ごとに当たるキャラを返す
    aimGame: function(u, t, n, sk){
      if (!window.AimGame) return null;
      if (!AG) AG = AimGame.create({ parent:stage });
      if (AF) AF.end(); say('');
      var cv = B.renderer.domElement;
      shotGap = sk.gap || 0;
      return AG.play({ n:n, rate:sk.rate, gap:sk.gap, target:t.id,
        look: function(x, y){ if (x == null){ B.aimLook(null); return; } var k = B.camera.fov / (cv.clientHeight || 1); B.aimLook(x*k, -y*k); },
        shapes: function(){ return UNITS.filter(function(e){ return e !== u && e.hp > 0; }).map(function(e){
            var f = B.screenPos(e.id, 0), h = B.screenPos(e.id, e.stance==='hide' ? AIMGAME.crouch : AIMGAME.stand); if (!f || !h) return null;
            var hh = f.y - h.y; if (hh < 2) return null; var w = hh*AIMGAME.width;
            return { id:e.id, x:(f.x + h.x)/2 - w/2, y:h.y, w:w, h:hh, foe:e.side !== u.side }; })
          .filter(Boolean).sort(function(a, b){ return b.h - a.h; }); },   // 大きく映るほど手前
        fire: function(i){ view.shot(u, t, i); }
      }).then(function(list){ return list ? list.map(function(x){ return { unit:x.id ? UNITS.find(function(e){ return e.id === x.id; }) || null : null, mod:x.mod || 0 }; }) : null; });
    },
    aim: function(u, t, n, sk){
      if (!AF) AF = AimFocus.create({ parent:stage, pos:function(w, h){ return B.screenPos(w.id, h); } });
      var thr = !!(sk && sk.throw);
      if (AIM){ if (thr) AIM.show(u, [aimTarget(u, t, true)], { arc:true }); else AIM.hide(); }   // 投擲は狙う相手への山なりの点線を残す
      var st = aimStyle(); AIMCAM = { u:u, t:t, st:st }; aimCam();
      if (B.focusSee) B.focusSee(UNITS.filter(function(e){ return e.side === 'enemy' && e.hp > 0; }).map(function(e){ return e.id; }), u.id);   // 狙う間は敵をしっかり見せる（撃つ本人は透かさない）：隠す味方・障害物を透かす
      if (!thr) setTimeout(function(){ SND.se('拳銃をチャッと構える', { vol:.9 }); }, 900);   // 照準がロックする時（銃だけ）
      return AF.play(st, u, t);
    },
    // 持ち物（部品 ItemBag）：投擲で投げる物を選ぶ。サンプルの品物
    // 行動のあとの文章（部品 BattleStory）：判定とダメージで文が変わる。ファンブルの自傷も技能ごと
    story: function(i){ return STORY.compose(i); },
    // 語りの窓（部品 StoryBox）：ど真ん中に出し、後ろをぼかして盤とキャラを止める。タップで次の文へ
    tell: function(text){ if (!SB) SB = StoryBox.create({ parent:stage, freeze:function(on){ if (B && B.pause) B.pause(on); if (window.Chara3D && Chara3D.freeze) Chara3D.freeze(on); } }); say(''); return SB.show(text).then(function(v){ if (HF) HF.clear(); if (BF) BF.clear(); return v; }); },   // 語りが終わったら血をすっと消す
    fumble: function(u, sk, item){ return STORY.fumbleDamage({ skill:sk, item:item }); },
    // 撃つボタン（部品 FireButton）：射撃＝弾、投擲＝投げる物の残りを下に並べる。残弾は見本の仮データ（map を読み直すと満タン）
    fireButton: function(u, sk, n, item, press){
      if (!FB) FB = FireButton.create({ parent:stage });
      if (!u){ FB.hide(); if (FC) FC.hide(); if (SA) SA.hide(); if (window.RingBack) RingBack.veil(false); return; }
      if (window.RingBack) RingBack.veil(true);   // 見通しの札と重なるので、撃つボタンが出ている間は「戻る」を隠す
      hideInfo();   // 右側はボタンを出すので、敵の情報は閉じる
      if (!sk.throw && !sk.shoot){ FB.show({ label:sk.name, count:n, tone:sk.study ? 'amber' : 'red', press:press }); return; }   // 殴る・蹴る・調べる：見通しを見てから決める
      if (sk.throw) FB.show({ label:'投擲', count:n, tone:'amber', kind:item.id, have:BAG.qty(u.id, item.id), max:INIT[item.id] || 3, press:press });
      else { var gh = window.AmmoBox ? AmmoBox.inGun(u.id, sk.id, sk.ammo) : AMMO[u.id+sk.id], gr = window.AmmoBox ? AmmoBox.reserve(u.id, sk.ammoType, sk.ammo*AmmoBox.DEFAULTS.reserveMags) : null;
        FB.show({ label:sk.chosenP ? '構える' : '射撃', count:sk.chosenP ? 1 : n, tone:'red', kind:'bullet', have:gh, max:sk.ammo || 6, loaded:gh, mag:sk.ammo, reserve:gr, press:press }); }
    },
    // 調べる広さ（部品 SearchArea）：マスを押すと円が出て、なぞると大きさが変わる。「調べる」で判定へ
    searchArea: function(u, sk, c, r, press){
      hideInfo(); if (FC) FC.hide();
      if (!SA) SA = SearchArea.create({ parent:stage });
      SA.show({ name:sk.name, rate:sk.rate, c:c, r:r, cols:S.cols, rows:S.rows, press:press,
        place:function(cc, rr){ var a = B.cellScreen(cc, rr, 0), b = B.cellScreen(cc + 1, rr, 0); if (!a || !b) return null; return { x:a.x, y:a.y, px:Math.max(8, Math.hypot(b.x - a.x, b.y - a.y)) }; },
        tap:function(x, y){ var h = B.pick(x, y); if (h) BT.tap(h.c, h.r, null); },
        change:function(info){ B.zone('searchArea', info.cells, 0xf0d27a); } });
    },
    searchMove: function(c, r){ if (SA) SA.setCenter(c, r); },
    // 円の中の見える敵：成功なら武器（隠し持った物も）と装甲の見当が分かる（図鑑に残る）
    studyArea: function(u, sk, list, ok){
      B.zone('searchArea', null);
      if (!list.length) return [ok ? u.name+' は辺りをくまなく調べた。\n気になるものは見つからなかった。' : u.name+' は辺りに目を凝らしたが、よく分からなかった。'];
      if (!ok) return [u.name+' は辺りに目を凝らしたが、何も見分けられなかった。'];
      var pg = [];
      list.forEach(function(t){ var K = kindOf(t); if (!K) return;
        var found = []; K.weapons.forEach(function(w){ if (LORE.weapon(t.kind, w.name) && !w.seen) found.push(w.name); });
        var had = LORE.get(t.kind).armor; var a = LORE.hit(t.kind, t.armor || 0);
        pg.push(u.name+' は '+t.name+' をよく観察した。\n'+(found.length ? '――'+found.join('と')+'を隠し持っている。' : '隠し持った武器は見当たらない。')+'\n装甲は '+a[0]+'〜'+a[1]+' くらいか'+(had ? '（見当がしぼれた）' : '')+'。');
        refreshInfo(t); });
      return pg.length ? pg : [u.name+' は辺りを調べたが、何も見つからなかった。'];
    },
    // 攻撃の見通し（部品 AttackForecast）：装甲の見当（図鑑）が分かっていれば引いた幅
    forecast: function(d){ if (!FC) FC = AttackForecast.create({ parent:stage });
      FC.show({ actor:d.actor.name, target:d.target.name, skill:d.skill.name, n:d.skill.chosenP ? 1 : d.n, each:!!d.skill.chosenP, rate:d.rate, notes:d.notes, dmg:d.dmg, armor:LORE.get(d.target.kind).armor, study:!!d.skill.study }); },
    // 戻す（部品 UndoButton）
    // やり直すは行動の輪の真ん中の砂時計（押すと逆さに回って1手前へ）。左下の「↶ 戻す」は使わない
    undoBtn: function(on, n){ if (curRing && curRing.setUndo) curRing.setUndo(on ? function(){ if (BT) BT.undo(); } : null); },
    place: function(u){ B.moveUnit(u.id, u.c, u.r, .3, 'walk').then(function(){ var k = chara(u); if (k) k.play('idle'); var f = nearestFoe(u); if (f) B.faceUnit(u.id, dirTo(u, f)); badges(); }); },
    // 敵が動く前に、動ける範囲を紫で
    turnCutin: function(u, round, newRound){   // 手番のカットイン（部品 TurnCutin）：立ち絵と名前をそっと出す。HPなどの飾りは薄く／消す。カメラは場面「手番のカットイン」
      var st = cutinStyle(); if (st === 'off' || !window.TurnCutin || !B) return null;
      return cutinShow(u, { style:st, sub:newRound ? '第' + round + '巡' : '' });
    },
    enemyRecap: function(e, rec){   // 敵の手番のあと：真上から動いた道・撃った軌跡を見せ、タップするまで進まない（部品 EnemyRecap）
      if (!window.EnemyRecap || !B) return null; hideInfo(); if (HF) HF.clear(); if (BF) BF.clear(); B.markCells(null);
      if (!RC) RC = EnemyRecap.create({ board:B, parent:stage });
      var wasLook = LOOK; if (CAM && !LOOK) CAM.lookView(); if (UM) UM.show(true); say('');
      return RC.play(e.name, rec).then(function(){ if (UM) marksApply(); });   // 次の手番のカメラは view.turn が決める
    },
    enemyRange: function(e, list){ hideInfo(); B.zone('enemyRange', e ? list : null, RANGE_COLOR); },
    // 装甲：当たるたびに図鑑の見当が絞れる。語りに手応えの一言
    armorHit: function(u, sk, t){ if (t.kind) LORE.hit(t.kind, t.armor || 0); refreshInfo(t); },
    armorFeel: function(u, sk, t){ return STORY.feel(t.armor || 0, sk.throw ? 'throw' : sk.shoot ? 'gun' : 'melee', t.name); },
    enemyWeapon: function(e){ var K = kindOf(e); if (K && K.use) LORE.weapon(e.kind, K.use); refreshInfo(e); },
    // 調べる技能：神話＝説明が分かる、目星＝隠し持った武器が分かる（どちらも図鑑に残る）
    study: function(u, sk, t, ok){
      var K = kindOf(t); if (!K) return [ok ? u.name+' は '+t.name+' をよく観察した。' : u.name+' は目を凝らしたが、よく分からなかった。'];
      var pg;
      if (sk.id === 'mythos'){
        if (!ok) pg = [u.name+' は '+t.name+' を見据え、記憶をたどった。\nだが、何も思い当たらなかった。'];
        else { var had = LORE.get(t.kind).desc; LORE.reveal(t.kind);
          pg = had ? [u.name+' は、あれが何者かをすでに知っている。'] : [u.name+' の脳裏に、忌まわしい知識がよみがえる。', K.desc]; }
      } else {
        if (!ok) pg = [u.name+' は目を凝らしたが、'+t.name+' の様子はよく分からなかった。'];
        else { var found = []; K.weapons.forEach(function(w){ if (LORE.weapon(t.kind, w.name) && !w.seen) found.push(w.name); });
          pg = found.length ? [u.name+' は '+t.name+' の懐に目をとめた。\n――'+found.join('と')+'を隠し持っている。'] : [u.name+' は '+t.name+' の身なりを確かめた。\nほかに武器は持っていないようだ。']; }
      }
      refreshInfo(t); return pg;
    },
    // 弾：銃は部品 AmmoBox（銃の中の弾・予備の弾を人ごとに覚える。戦闘が終わっても残る）。ほかは見本の仮データ
    ammoOf: function(u, s){ if (s.shoot && window.AmmoBox) return AmmoBox.inGun(u.id, s.id, s.ammo); var k = u.id+s.id; if (AMMO[k] == null) AMMO[k] = s.ammo; return AMMO[k]; },
    // リロード：込める数だけ「ガチャ」（弾倉に弾を込める音を短く切って、数だけ間をあけて鳴らす。最後はフェードで消える）
    reload: function(u, s, n, o){ var q = o && o.quick, gap = q ? .12 : .26; n = Math.min(n, q ? 4 : 5);   // 音と待ちは5発ぶんまで（実際は満タンまで込める）。技能表の中で込める時は素早く
      for (var i=0;i<n;i++){ SND.se('弾倉に弾を込める', { delay:i*gap, max:.22, vol:.8, rate:1 + (i%3)*.04 }); if (q && window.Haptic) setTimeout(function(){ Haptic.tick(); }, i*gap*1000); }
      return new Promise(function(ok){ setTimeout(ok, n*gap*1000 + (q ? 120 : 300)); }); },
    useAmmo: function(u, s, n){
      if (s.shoot && window.AmmoBox){ var h = AmmoBox.inGun(u.id, s.id, s.ammo);
        if (n < 0){ var rs = AmmoBox.reserve(u.id, s.ammoType, s.ammo*AmmoBox.DEFAULTS.reserveMags), add = Math.min(-n, rs); AmmoBox.setReserve(u.id, s.ammoType, rs - add); AmmoBox.setGun(u.id, s.id, h + add); }   // 込める分は予備から
        else AmmoBox.setGun(u.id, s.id, h - n); return; }
      var k = u.id+s.id; AMMO[k] = Math.max(0, (AMMO[k] == null ? s.ammo : AMMO[k]) - n); },
    canReload: function(u, s){ return !(s.shoot && window.AmmoBox) || AmmoBox.reserve(u.id, s.ammoType, s.ammo*AmmoBox.DEFAULTS.reserveMags) > 0; },   // 予備の弾が無ければリロードできない
    gunBroken: function(u, s){ return !!(window.AmmoBox && AmmoBox.broken(u.id, s.id)); },
    breakGun: function(u, s){ if (window.AmmoBox) AmmoBox.setBroken(u.id, s.id, true); },
    // 射撃シーン（部品 ShootScene）：選んだP＝時間。左で狙い、右のボタンで撃つ。当たりは照準の真ん中の点だけ
    shootScene: function(u, t, sk, grade){
      if (!window.ShootScene) return null;
      if (!SSC) SSC = ShootScene.create({ parent:stage, opt:SHOOTOPT });
      if (AF) AF.end(); say('');
      var cv = B.renderer.domElement, k3 = chara(u), rlT = [];
      if (sk.id.indexOf('shoot_') === 0 && u.weapon !== sk.id.slice(6)) arm(u, sk.id.slice(6));   // 撃つ銃に持ち替える
      shotGap = (sk.rof && sk.rof[sk.mode]) || 0; shotKind = sk.kind || 'hand';
      var dd = Math.max(Math.abs(u.c - t.c), Math.abs(u.r - t.r)), spread = sk.kind === 'shot' ? SPREAD[dd <= 3 ? 'near' : dd <= 8 ? 'mid' : 'far'] : 0;
      var have = AmmoBox.inGun(u.id, sk.id, sk.ammo), res = AmmoBox.reserve(u.id, sk.ammoType, sk.ammo*AmmoBox.DEFAULTS.reserveMags);
      return SSC.play({ time:sk.chosenP*BattleTurns.DEFAULTS.msPerP, mode:sk.mode || 'semi', rof:sk.rof, have:have, mag:sk.ammo, reserve:res, reloadSec:sk.reloadSec || 2.5, perRound:sk.perRound, closeSec:sk.closeSec, kind:sk.kind, spread:spread, pose:u.stance || null, tick:function(n){ SND.ui('knock', n === 0); if (window.Haptic) Haptic[n === 0 ? 'click' : 'tick'](); },
        rate:sk.rate, grade:grade, target:t.id,
        look: function(x, y){ if (x == null){ B.aimLook(null); return; } var kk = B.camera.fov / (cv.clientHeight || 1); B.aimLook(x*kk, -y*kk); },
        shapes: function(){ return UNITS.filter(function(e){ return e !== u && e.hp > 0; }).map(function(e){
            return bodyBox(e); })
          .filter(Boolean).sort(function(a, b){ return b.h - a.h; }); },
        fire: function(i){ view.shot(u, t, i); },
        reload: function(on, info){   // リロードの動きと音。銃ごとの秒数に合わせて「カッ…チャ」の間が伸び縮み。1発ずつ込める銃は込めた数だけ鳴らす
          rlT.forEach(clearTimeout); rlT = [];
          if (on){ if (k3) k3.play('idle', { fade:.25 }); reloadSound(sk, info, rlT); }
          else if (k3) k3.play('fire', { holdAt:GUN.aim });
        }
      }).then(function(r){ if (!r) return null; AmmoBox.setGun(u.id, sk.id, r.have); AmmoBox.setReserve(u.id, sk.ammoType, r.reserve);
        return { shots:r.shots.map(function(x){ return { unit:x.id ? UNITS.find(function(e){ return e.id === x.id; }) || null : null }; }), reloads:r.reloads }; });
    },
    // 弾づまり：リロードしようとしてガチャガチャ……銃を覗き込む（そのあと語りの窓で止まる）
    jam: function(u, sk){ var k = chara(u); if (k) k.play('idle', { fade:.3 });
      for (var i=0;i<4;i++) SND.se('拳銃の弾切れ', { delay:.15 + i*.22 + (i>1 ? .25 : 0), vol:.8, max:.25, rate:.95 + i*.05 });
      return new Promise(function(ok){ setTimeout(ok, 1400); }); },
    // 暴発：手元で小さな爆発（光がふわっと広がった所で語りの窓が止める）
    misfire: function(u, sk){ var p = B.screenPos(u.id, 1.2); SND.se('爆発1', { vol:.6, max:1.2 });
      var fl = document.createElement('div'); fl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:30;opacity:0;transition:opacity .25s ease;background:radial-gradient(circle at '+(p ? p.x+'px '+p.y+'px' : '50% 60%')+',rgba(255,240,200,.95),rgba(255,140,40,.6) 8%,rgba(120,30,0,.25) 22%,transparent 40%)';
      stage.appendChild(fl); requestAnimationFrame(function(){ fl.style.opacity = '1'; });
      setTimeout(function(){ fl.style.transition = 'opacity 1.2s ease'; fl.style.opacity = '0'; setTimeout(function(){ fl.remove(); }, 1300); }, 450);
      var k = chara(u); if (k) k.play('hit', { restart:true });
      return new Promise(function(ok){ setTimeout(ok, 380); }); },
    openItems: function(u, n, pick, close){ var bg = BAG.open({ parent:stage, who:u.id, title:'何を投げる？', filter:{ throwable:true }, need:n, pick:function(){ backLater(); return pick.apply(this, arguments); }, close:function(){ backLater(); return close.apply(this, arguments); } }); backBtn(function(){ bg.close(); }); },
    useItem: function(u, item, n){ BAG.use(u.id, item.id, n); },
    // 投げた物が山なりに飛ぶ（小さな球。着いたら消える）
    throwAt: function(u, t, item, i){
      if (!i){ var k = chara(u); if (k) k.play('slash', { from:THROW.hold, speed:THROW.speed }); SND.se(THROW.whoosh[0], THROW.whoosh[1]); }   // 判定が終わってから動き出して投げる（ブン）
      if (!TF) TF = ThrowFX.create({ board:B });
      var L = lof(u, t, true);   // 狙いの点線と同じ山なり（部品 ThrowFX：速い光の軌跡だけ。着いた所に破片と土ぼこり）
      return new Promise(function(ok){ setTimeout(ok, THROW.release + i*THROW.gap); }).then(function(){ return TF.fly({ c:u.c, r:u.r, h:1.2 }, { c:t.c, r:t.r, h:L.aimH }, L.lift); })
        .then(function(){ TF.impact({ c:t.c, r:t.r, h:L.aimH }); });
    },
    // 敵の射撃：構える（カチャ）→ 撃つ人と相手だけ照らす（少し明るめ）・点線・照準・二人の足元に輪 → ひとこと
    enemyAim: function(e, t, line){
      if (!AF) AF = AimFocus.create({ parent:stage, pos:function(w, h){ return B.screenPos(w.id, h); } });
      if (!AIM && window.AimMarks) AIM = AimMarks.create({ board:B });
      lastSwing = 'fire'; var k = chara(e); if (k) k.play('fire', { holdAt:GUN.aim });   // 構えたまま止める（撃つのは view.shot）
      SND.se('拳銃をチャッと構える', { vol:.9 });
      CAM.show([e, t], true);
      if (AIM) AIM.show(e, [{ c:t.c, r:t.r, ok:true, line:false, sight:false }], { fromRing:true });   // 点線と照準は画面側（暗くしても見える）
      say(e.name.replace(/（.*?）/g, '') + ' は' + (e.weapon || 'ハンドガン') + 'を構えた' + (line && line.length ? '\n⚠ 射線上に ' + line.map(function(x){ return x.name; }).join('・') + ' がいる' : ''));
      return AF.play('dark', e, t, { dark:ENEMY_AIM.dark }).then(function(){ return new Promise(function(ok){ setTimeout(ok, ENEMY_AIM.pause); }); });
    },
    // 敵の簡易ダイス（部品 QuickDice）：撃つ人の頭の上でクルクル回ってパッと止まる → 「🎲 80/？ 成功」
    enemyRoll: function(e, t, d, ok){
      if (!QD) QD = QuickDice.create({ parent:stage, THREE:B.THREE, base:'../assets/dice/' });
      return QD.roll(diceOpt({ value:d, target:'？', result:ok ? '成功' : '失敗', good:ok }));
    },
    // 流れ弾の判定（射線上の仲間に当たるか）：同じ簡易ダイスを真ん中に
    ffRoll: function(a, f, d, hit){
      if (!QD) QD = QuickDice.create({ parent:stage, THREE:B.THREE, base:'../assets/dice/' });
      say('流れ弾… ' + f.name + ' に当たるか');
      return QD.roll(diceOpt({ value:d, target:BattleTurns.DEFAULTS.ffChance, result:hit ? '命中' : '外れ', good:!hit }));
    },
    enemyAimEnd: function(e){ var k = chara(e); if (k) setTimeout(function(){ if (k.curName === 'fire') k.play('idle', { fade:.4 }); }, GUN.lower);
      if (AF) AF.end(); if (AIM) AIM.hide(); say(''); },
    aimEnd: function(){ shotKind = 'hand'; var su = AIMCAM && AIMCAM.u, sk = su && chara(su); if (sk) setTimeout(function(){ if (sk.curName === 'fire') sk.play('idle', { fade:.4 }); }, GUN.lower);
      if (sk && sk.curName === 'slash' && sk.holdAt != null) sk.play('idle', { fade:.4 });   // 投擲をやめた時は振りかぶったままにしない   // 撃ち終わって少ししてから銃を下ろす
      AIMCAM = null; shotGap = 0; if (AF) AF.end(); if (AIM) AIM.hide(); if (B.focusSee) B.focusSee(null); camHome(); },
    shot: function(u, t, i){ shotSE(); var k = chara(u); if (k) k.play('fire', { restart:true, from:GUN.aim, stay:true });   // 構えた形から撃つ（反動）→ 構えたまま。下ろすのは aimEnd
      if (BF && BF.muzzle){ var hp = k && k.handPos ? k.handPos() : null;   // 手元（銃口）に光と硝煙
        if (!hp){ var w = B.cellWorld(u.c, u.r, 1.2); hp = { x:w.x, y:w.y, z:w.z }; }
        if (t){ var a = B.cellWorld(u.c, u.r, 0), b = B.cellWorld(t.c, t.r, 0), dl = Math.hypot(b.x - a.x, b.z - a.z) || 1; hp.x += (b.x - a.x)/dl*MUZZLE.ahead; hp.z += (b.z - a.z)/dl*MUZZLE.ahead; hp.y += MUZZLE.up; }
        BF.muzzle(B, hp); } },
    // 外れた弾：そばを通ったキャラから大きく離れた床に着弾（土ぼこりと破片）。体に当たったように見えないよう、横と奥へ大きく逸らす
    shotMiss: function(u, w){ if (!TF) TF = ThrowFX.create({ board:B }); var M = MUZZLE.miss;
      var dc = w.c - u.c, dr = w.r - u.r, d = Math.hypot(dc, dr) || 1, px = -dr/d, pz = dc/d, sd = Math.random() < .5 ? -1 : 1;
      var side = M.side[0] + Math.random()*(M.side[1] - M.side[0]), back = M.back[0] + Math.random()*(M.back[1] - M.back[0]);
      var c = Math.max(0, Math.min(S.cols - 1, w.c + px*side*sd + dc/d*back)), r = Math.max(0, Math.min(S.rows - 1, w.r + pz*side*sd + dr/d*back));
      TF.impact({ c:c, r:r, h:.05 }); },   // 構えた形から撃つ（反動）→ 構えたまま。下ろすのは aimEnd
    defeat: async function(u){
      if (u.stance){ GuardRules.clear(u); view.stance(u, null); }
      var k = chara(u); if (k) k.play('defeat');
      await new Promise(function(ok){ setTimeout(ok, 1100); });
      if (u.side==='enemy') await B.fadeOutUnit(u.id, .9);
    },
    update: renderHP,
    end: function(res){ showMark(null); renderHP(); camHome(); SND.bgm(null, { out:3 }); setTimeout(function(){ say(res==='win' ? '戦闘に勝った\n「最初から」でもう一度' : '戦闘に負けた\n「最初から」でもう一度'); }, 2600); }
  };

  function loadMap(id){
    var M = MAPS[id]; mapId = id;
    if (BT) BT.stop();
    UNITS.forEach(function(u){ B.removeUnit(u.id); B.zone('cover_'+u.id, null); }); hideInfo(); if (FC) FC.hide(); if (UB) UB.set(false);
    clearBadges(); showMark(null);
    AMMO = {}; UNITS = M.units.map(function(u){ var o = Object.assign({}, u); o.hpMax = o.hp; var K = kindOf(o); if (K) o.armor = K.armor; return o; });   // 装甲は種類で決まる
    lastRound = 0; approachZ = M.prop ? M.prop.z : 0;
    S = M.make(); B.setStage(S); if (started) SND.amb(M.amb, { vol:.6 }); if (M.prop) B.addProp(M.prop); (M.scenery || []).forEach(function(o){ B.addScenery(o); });
    UNITS.forEach(function(u){ B.addUnit(Object.assign({ light:'none' }, u)); });
    UNITS.forEach(function(u){ if (u.weapon) arm(u, u.weapon); });   // 武器を手に持つ（部品 WeaponHold）
    // カメラの調整はマップごと（自分の値が無い場面はデフォルトの値）
    if (!CT) CT = CameraTuner.create({ key:'battle3dCamAdj', names:CAM_NAMES, bases:function(sc){ return SCREEN_BASES[sc] || null; } }); CT.setMap(id);
    setLook(false);
    if (RC){ RC.dispose(); RC = null; } if (UM) UM.dispose(); UM = window.UnitMarks ? UnitMarks.create({ board:B }) : null; marksApply();
    if (CAM) CAM.stop(); CAM = BattleCamera.create({ board:B, cols:S.cols, rows:S.rows, frame:camFrame, adjust:function(sc){ return CT && CT.get(sc); }, screen:function(){ return CAMSC; } }); CAM.ghostStyle(ghostCam()); camHome();   // 最初はマップ全体
    stockAll();
    BT = BattleTurns.create({ units:UNITS, skills:SKILLS, view:view });
    window.battleTurns = BT; window.battleUnits = UNITS; window.board3d = B;   // 確認用
    if (SP) SP.setLabel('map', 'マップ：' + M.name + '（押すと切り替え）');
    renderHP();
    if (started) begin();
  }
  // 戦闘の構えにしてから手番を始める（キャラの読み込みを少し待つ）
  // 読み込みが終わるまで「戦闘開始の幕」で待つ（部品 LoadCurtain）。そろったら幕がフェードで開いて始まる
  var LC = null, beginSeq = 0, INTRO = { sec:5, dis:1.8, deg:-40, wide:1 };   // 始まりの見せ場：1カットの秒・ディゾルブの秒・マップを回る角度（－で反対回り）・広さ（⚙カメラ）
  function loadedRate(){   // キャラの読み込みがどこまで進んだか（0〜1）
    if (!B || !UNITS.length) return 0;
    var n = 0; UNITS.forEach(function(u){ var k = chara(u); if (!u.model || (k && k.ready)) n++; });
    return n / UNITS.length;
  }
  function begin(){
    if (!window.LoadCurtain){ begin2(); return; }
    if (!LC) LC = LoadCurtain.create({ parent:document.body });
    var my = ++beginSeq; LC.show({ title:MAPS[mapId].name, style:curtainStyle() });
    LC.ready(loadedRate, { min:1.4 }).then(function(){ if (my === beginSeq) openingCuts(my); });   // 文字が出たら、読み込みがそろい次第すぐ背景を映す
  }
  // 幕が開く時の見せ場：場所の名前を残したまま マップ → 雑魚 → ボス（いる時だけ）とカットを替え、文字がフェードで消えて戦闘へ
  function openingCuts(my){
    if (!CAM || !LC.reveal){ LC.open().then(function(){ if (my === beginSeq) begin2(); }); return; }
    var foes = UNITS.filter(function(e){ return e.side === 'enemy' && e.hp > 0; }), boss = foes.filter(function(e){ return e.boss; }), mobs = foes.filter(function(e){ return !e.boss; });
    // 動きは毎回止めず定速で流し（linear）、最後のカットだけじわっと止める（out）。ディゾルブの重なりの分だけ少し長めに動かす
    var cuts = [ function(ez){ CAM.intro(cutSec + INTRO.dis, INTRO.deg, INTRO.wide, true, ez); } ];   // 1カット目：マップ全体を斜めから回す
    if (mobs.length) cuts.push(function(ez){ CAM.showcase(mobs, { sec:cutSec + INTRO.dis, deg:-14, tilt:40, push:.12, ease:ez }); });   // 2カット目：雑魚たち
    if (boss.length) cuts.push(function(ez){ CAM.showcase(boss, { sec:cutSec + INTRO.dis, deg:10, tilt:18, push:.2, near:3.2, ease:ez, lookY:Math.max.apply(null, boss.map(function(b){ return b.height || 1.6; }))*.7 }); });   // 3カット目：ボスを低い所から見上げる
    var P = MAPS[mapId].prop;
    if (P && P.boss) cuts.push(function(){   // 最後：遠くの巨体（クトゥルフ）を、マップの端の低い所から下から上へ見上げる
      var fc = Math.max(0, Math.min(S.cols - 1, P.x)), fr = 0, dx = fc - P.x, dz = fr - approachZ, yaw = Math.atan2(dx, dz)*180/Math.PI;
      CAM.gaze(fc, fr, { sec:cutSec + INTRO.dis, yaw:yaw, tilt:4, dist:4, pitch0:2, pitch1:34, ease:arguments[0] });
    });
    function ez(n){ return n === cuts.length - 1 ? 'out' : 'linear'; }
    var cutSec = INTRO.sec;   // 今のカットの秒（最後のカットだけ INTRO.sec、それ以外は3秒）
    function secOf(n){ return n === cuts.length - 1 ? INTRO.sec : 3; }
    if (B.crossfadePrep) B.crossfadePrep();   // 重ねる下準備を先に済ませる（切り替えの瞬間のカクつき防止）
    cutSec = secOf(0); cuts[0](ez(0)); LC.reveal(REVEAL); boardBlur(REVEAL); begin2(true); ciFade(0);   // 背景をフェードとぼかしで同時にじわっと映す   // 背景が消えて盤が見える。音もここから。HPなどの飾りは見せ場の間は消す
    var i = 1;
    (function next(){
      setTimeout(function(){
        if (my !== beginSeq) return;
        if (i < cuts.length){ var n = i, f = cuts[i++]; cutSec = secOf(n); if (!CAM.handoff(INTRO.dis)) LC.dissolve(boardShot(), INTRO.dis); f(ez(n)); next(); return; }   // ディゾルブで次のカットへ
        camHome(); ciFade(null); LC.close().then(function(){ if (my === beginSeq) begin2(); });   // 文字がフェードで消える間に全体へ戻して、最初の手番へ
      }, (i < cuts.length ? secOf(i - 1) : INTRO.sec + INTRO.dis + 1)*1000);   // 最後のカットは、じわっと止まりきってから1秒止めて見せる
    })();
  }
  function curtainStyle(){ try{ var v = localStorage.getItem('battle3dCurtain'); return LoadCurtain.STYLES[v] ? v : 'line'; }catch(_){ return 'line'; } }
  function curtainLabel(){ return '始まりの幕の文字の出方：' + (window.LoadCurtain ? LoadCurtain.STYLES[curtainStyle()] : '') + '（押すと切り替え）'; }
  var REVEAL = 1.8;   // 幕の背景が消える秒（ぼかしも同じ秒で消える）
  function boardBlur(sec){   // 盤をぼかした所から、sec 秒でピントを合わせる
    var cv = $('cv'); cv.style.transition = 'none'; cv.style.filter = 'blur(14px)'; void cv.offsetWidth;
    cv.style.transition = 'filter ' + sec + 's ease'; cv.style.filter = 'blur(0px)';
    setTimeout(function(){ cv.style.transition = ''; cv.style.filter = ''; }, sec*1000 + 100);
  }
  function boardShot(){   // 今の盤の絵を写し取る（ディゾルブ用）
    try{ var cv = B.renderer.domElement; B.renderer.render(B.scene, B.camera); var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; }catch(_){ return null; }
  }
  function begin2(soundOnly){   // soundOnly＝音と構えだけ（見せ場の最初）。省くと最初の手番を始める
    if (soundOnly || !begin2.snd){ SND.amb(MAPS[mapId].amb, { vol:.6 }); SND.se('戦闘突入音'); playBgm(); }
    begin2.snd = !!soundOnly;
    UNITS.forEach(function(u){ var k = chara(u); if (k) k.setMode(idleMode(u)); });
    if (soundOnly) return;
    setTimeout(function(){ UNITS.forEach(function(u){ var k = chara(u); if (k) k.setMode(idleMode(u)); }); BT.start(); }, 300);
  }

  // 押した所：移動を選んでいる時は床のマスを優先（キャラの頭の向こうのマスも選べる）、それ以外は体に重なったキャラを優先
  function tapped(c, r, id){
    if (!BT || LOOK || (CT && CT.editing())) return;   // 画角を決めている間・見渡している間は戦闘の操作をしない
    var st = BT.state(), gu = unitAt(c, r), hu = id ? unitById(id) : null;
    var t = (st && st.mode==='move') ? (gu || (blocked(c, r) ? hu : null)) : (hu || gu);
    if (t && (t.c!==c || t.r!==r)){ c = t.c; r = t.r; }
    var my = st && st.cur && st.cur.side==='ally';
    if (st && st.mode==='target' && my && !(t && t.side==='enemy') && tapXY){ var ne = nearEnemy(tapXY[0], tapXY[1]); if (ne){ t = ne; c = t.c; r = t.r; } }
    var wasId = tcCurId; if (st && st.mode==='target' && t && t.side==='enemy') tcMark(t);
    if (st && st.mode==='target' && st.armed && t && t.side==='enemy' && t.id !== wasId && TC && tcList.some(function(x){ return x.id===t.id; })){ hideInfo(); BT.tap(c, r, t); return; }   // 撃つボタンが出ていても、狙える別の敵を押したら狙い直す
    if (st && st.mode==='target' && st.armed){   // 撃つボタンが出ている間：敵を押すと情報だけ。それ以外を押すと1つ戻る（敵を選び直せる）
      if (t && t.side==='enemy'){ showInfo(t); return; }
      hideInfo(); BT.back(); return; }
    if (t && t.side==='enemy' && my && st.mode!=='target' && st.mode!=='area'){ showInfo(t); return; }   // 敵を押した：情報と動ける範囲（狙っている時は狙いも進める）
    hideInfo();
    BT.tap(c, r, t);
  }
  function boot(){
    if (B || !window.Board3D || !window.Chara3D) return;
    $('ver').textContent = '3D戦闘 見本 ' + PAGE_VER + ' ／ Board3D v' + Board3D.VERSION + ' ／ BattleTurns v' + BattleTurns.VERSION + ' ／ BattleCamera v' + BattleCamera.VERSION + ' ／ MoveRules v' + MoveRules.VERSION + ' ／ GuardRules v' + GuardRules.VERSION + ' ／ SearchArea v' + SearchArea.VERSION;
    B = Board3D.create({ canvas:$('cv'), onTap:tapped });
    $('cv').addEventListener('pointerdown', function(e){ tapXY = [e.clientX, e.clientY]; }, true);
    window.board3d = B;   // 確認用
    loadMap(mapId); setupSettings();
    (function(){
      CSW = CamSwitch.create({ parent:document.body, right:'8px', top:'8px', sound:function(){ SND.ui('switch', true); if (window.Haptic) Haptic.tick(); }, onChange:setLook }); gearPlace(); })();
    LF = LookFrame.create({ canvas:B.renderer.domElement, parent:stage, onStatic:function(sec, vol){ SND.static(sec, vol); } }); LF.level(SP.get('lookFrame'));
    // 見た目（「見た目の見本」で選んだ空と天気・質感・フィルムノイズ）。部品 LookSettings が当てる
    $('vig').style.display = 'none';   // 四隅の暗さは画面効果の方で出す
    FX = ScreenFX.create({ root:stage }); FX.el.style.zIndex = '2';
    HF = HurtFX.create({ parent:stage, se:function(n, o){ SND.se(n, o); } });
    BF = BulletFX.create({ parent:stage });   // 着弾の光と弾痕   // ダメージの量で揺れ・赤・血
    LookSettings.apply(B, FX, { fade:0 });
    setTimeout(function(){ $('cv').classList.add('on'); }, 50);
  }
  window.addEventListener('board3d-ready', boot); window.addEventListener('chara3d-ready', boot); boot();

  $('bRing').onclick = function(e){ e.stopPropagation(); BT && BT.reopen(); };
  $('bCancel').onclick = function(e){ e.stopPropagation(); BT && BT.cancel(); };
  // 動けるマスを今の数値・降り方で光らせ直す
  function refreshMove(){ var st = BT && BT.state(); if (st && st.mode==='move' && st.cur) B.markCells(reach(st.cur, st.pts)); }
  bgmLabel();
  function openShelf(){
    SND.unlock();
    BgmShelf.open({ parent:stage, title:'戦闘のBGM', current:bgmKey,
      onPick:function(key){ bgmKey = key; try{ localStorage.setItem('battle3dBgmKey', key); }catch(_){} bgmLabel(); if (started) playBgm(); } });
  };

  // ===== 設定（部品 SettingsPanel）：見本の操作・場面ごとの画角・カメラの動き =====
  var GUN = { aim:.14, lower:500 };
  var MUZZLE = { ahead:.35, up:.05, miss:{ side:[1.0, 1.6], back:[.4, 1.8] } };   // 銃口の光：手から相手の方へ出す（マス）・上へ。外れた弾：横へ・奥へ逸らす幅（マス）
  var AIMGAME = { stand:1.75, crouch:1.05, prone:.45, width:.34 };   // 照準のミニゲームで当たる体の四角：立った時・しゃがんだ時の高さ（マス）、幅＝高さの何倍
  var ENEMY_AIM = { dark:.5, pause:450 };
  // 簡易ダイスは画面の真ん中。回る音（ジャラッ）と止まる音（コトッ）
  var QD_HALF = 72;   // 簡易ダイスの高さの半分(px)
  function diceBox(){ if (!DICE && window.HorrorDice) DICE = HorrorDice.create({ root:$('diceBox'), tapToClose:true, cutin:true }); return DICE; }
  var DICE_SE = { spin:['碁石を碁笥から取り出す', { vol:.8, max:.85 }], stop:['将棋の駒を打つ', { vol:.9, max:.45 }] };
  function diceOpt(o){ return Object.assign({ x:stage.clientWidth/2, y:stage.clientHeight/2 + QD_HALF,   // 画面のど真ん中（簡易ダイスは指定の点の上に出るので、高さの半分だけ下げる）
    onStart:function(){ var D = diceBox(); if (D && D.rattle) D.rattle(QuickDice.DEFAULTS.spin); else SND.se(DICE_SE.spin[0], DICE_SE.spin[1]); },   // 転がる音は味方のダイスと同じ
    onStop:function(){ SND.se(DICE_SE.stop[0], DICE_SE.stop[1]); } }, o); }   // 敵が構えた時の暗さ（味方の狙いより明るめ）・照準が絞れてからダイスまでの間（ミリ秒）   // 銃の動き：aim＝構え終わる秒（ここで止めてダイス）、lower＝撃ち終わって下ろすまでのミリ秒
  var lastRound = 0, approachZ = 0, FX = null, HF = null, BF = null, QD = null, TF = null, SP = null, CT = null;
  var CAM_NAMES = { idle:'何もしていない時', turnStart:'出番が来た時', ring:'リング', skill:'技能表', move:'移動を押した時', ghost:'移動の下見（半透明）', target:'相手を選ぶ時', enemy:'敵の手番', 
    all:'全体', above:'真上', look:'見渡す', turn:'手番', aside:'技能表', show:'攻撃・敵の動き', aim:'肩越しの狙い' };
  // 手番のカットイン（部品 TurnCutin）：型は ⚙カメラで切り替え・端末に覚える
  var CI_ST = { off:'なし', name:'名前を大きく', sepia:'セピア・縦書き', face:'顔を大きく' }, CI_ORDER = ['name', 'sepia', 'face', 'off'], CIN = null, ciHud = [], ciTick = 0;
  function cutinStyle(){ try{ var v = localStorage.getItem('battle3dCutin'); return CI_ST[v] ? v : 'name'; }catch(_){ return 'name'; } }
  function cutinLabel(){ return '手番のカットイン：' + CI_ST[cutinStyle()] + '（押すと切り替え）'; }
  function ciFade(op){   // 盤の上の飾り（HP・ボタン・頭上のバーなど）を薄く／消す。null で戻す
    var keep = [$('cv'), CIN && CIN.el, $('diceBox')];
    if (op == null){ ciHud.forEach(function(c){ c.style.filter = c._ciOp || ''; setTimeout(function(){ if (!CIN || !CIN.active()) c.style.transition = c._ciTr || ''; }, 500); }); ciHud = []; return; }
    Array.prototype.forEach.call(stage.children, function(c){ if (keep.indexOf(c) >= 0 || c.tagName === 'SCRIPT' || c.tagName === 'STYLE') return;
      if (ciHud.indexOf(c) < 0){ c._ciOp = c.style.filter; c._ciTr = c.style.transition; ciHud.push(c); }
      c.style.transition = 'filter .35s ease'; c.style.filter = 'opacity(' + op + ')'; });   // 元の見え方（opacity）に掛け合わせる
  }
  function spOpen(){ if(window!==window.top)return false; var w = document.querySelector('.spWrap'); return !!(w && w.classList.contains('on')); }
  function cutinShow(u, o){
    if (!CIN) CIN = TurnCutin.create({ parent:stage, scene:$('cv') });
    var prev = { sc:SCREEN, o:SCREEN_O };
    camGo('cutin', { u:u }); hideInfo();
    ciFade(o.style === 'name' ? .22 : 0);
    clearInterval(ciTick); ciTick = setInterval(function(){ if (CIN) CIN.pause(spOpen() || (CT && CT.editing())); }, 120);   // 設定・カメラの調整の間は止める
    return CIN.play({ name:u.name, side:u.side, img:u.tachie || null, style:o.style, sub:o.sub || '', hold:!!o.hold, wait:o.wait !== false,   // 押すまで止める（敵も味方も）
      onKeep:function(){ ciFade(o.style === 'name' ? .22 : 0); camGo('cutin', { u:u }); },   // 消えかけを出したままに戻した時
      onOut:function(){ ciFade(null); if (o.back !== false && SCREEN === 'cutin') camGo(o.back ? o.back.sc : (u.side === 'enemy' ? 'enemy' : 'turnStart'), o.back ? o.back.o : { u:u }); } })
      .then(function(){ clearInterval(ciTick); });
  }
  // カメラの調整：設定を閉じて、今の画面のまま指で位置・大きさ・角度を決める（部品 CameraTuner）
  function adjustCam(){
    if (!CAM || !CT || CT.editing()) return;
    if (CIN && CIN.active()){ CIN.skip(); }   // カットインは消してから
    var st = BT && BT.state(), sc = CAM.scene() || 'idle';
    if (LOOK){   // 見渡す画面の調整：その間は指で動かすのを止める
      B.pan(false); function lre(){ CAM.lookAround(true); }
      CT.edit('look', { refresh:lre, view:function(){ return B.getView(); },
        done:function(v, on){ lre(); FloatText.caption(stage, '「見渡す」のカメラを' + (on ? 'デフォルトに設定した' : 'このマップに覚えた')); },
        cancel:function(){ lre(); } });
      return; }
    if (st && st.cur && (st.cur.side === 'enemy' || st.mode === 'busy')){ say('キャラが動いている間は調整できない'); return; }   // 自動で動いている時以外はいつでも
    if (sc === 'aim'){ say('狙っている間は、なぞると角度だけ変えられる'); return; }
    var mine = !!SCREEN_BASES[sc];   // 画面ごとの場面なら、基準を変えたら撮り直す
    function re(){ if (mine) camNow(); else CAM.refresh(); }
    CT.edit(sc, { refresh:re, view:function(){ return B.getView(); },
      done:function(v, on){ re(); say('「' + (CAM_NAMES[sc] || sc) + '」のカメラを' + (on ? 'デフォルトに設定した' : 'このマップに覚えた')); },
      cancel:function(){ re(); } });
  }
  // 移動の下見のカメラ：回る（キャラの位置で回り込む）／回らない（角度そのまま・はみ出さない）。端末に覚える
  function ghostCam(){ try{ return localStorage.getItem('battle3dGhostCam') === 'fixed' ? 'fixed' : 'turn'; }catch(_){ return 'turn'; } }
  var RING_ST = { right:'右回り', left:'左回り', sway:'左右にゆれる' };
  function ringStyle(){ try{ var v = localStorage.getItem('battle3dRingStyle'); return RING_ST[v] ? v : 'right'; }catch(_){ return 'right'; } }
  function ringLabel(){ return 'リングのカメラの回り方：' + RING_ST[ringStyle()] + '（押すと切り替え）'; }
  function ghostLabel(){ return '移動の下見のカメラ：' + (ghostCam() === 'turn' ? '回る' : '回らない') + '（押すと切り替え）'; }
  function setupSettings(){
    var D = Board3D.DEFAULTS;
    SP = SettingsPanel.create({ key:GameParts.key('battle','battle3dSettings'), part:'battle', button:{ right:'8px', top:'8px' },
      sections:[
        { id:'play', title:'遊ぶ', items:[
          { type:'button', key:'map', label:'マップ' }, { type:'button', key:'again', label:'最初から' },
          { type:'button', key:'snd', label:'音：あり' }, { type:'button', key:'bgm', label:'BGM：仮の曲' },
          { key:'moveSpeed', label:'キャラの移動の速さ（倍）', min:.5, max:3, step:.1, value:1 } ] },
        { id:'cam', title:'カメラ', items:[
          { type:'button', key:'camAdjust', label:'今の画面のカメラを調整する' },
          { type:'button', key:'ghostCam', label:ghostLabel() },
          { type:'button', key:'ringStyle', label:ringLabel() },
          { type:'button', key:'cutin', label:cutinLabel() },
          { key:'introWide', label:'始まりにマップを回して見せる広さ（倍・大きいほど引く）', min:.5, max:2, step:.05, value:1 },
          { type:'button', key:'unitMarks', label:marksLabel() },
          { key:'ringSpin', label:'リングの時にキャラの周りを回る速さ（0で止まる）', min:0, max:30, step:1, value:6 },
          { type:'button', key:'camReset', label:'このマップのカメラの調整を消す' } ] },
        { id:'battle', title:'戦闘', items:[ { type:'button', key:'aimStyle', label:aimLabel() },
          { key:'shootSens', label:'狙う感度（左手でなぞる速さ）', min:.3, max:2.5, step:.05, value:.9 }, { type:'button', key:'aimTune', label:'照準・反動の調整' },
          { type:'button', key:'moveRules', label:'移動時のダメージ計算' } ] },
        { id:'look', title:'見た目', items:[ { type:'button', key:'curtain', label:curtainLabel() }, { type:'button', key:'curtainTry', label:'始まりの幕を試す（最初から）' }, { type:'button', key:'look', label:'見た目を変える（見た目の見本へ）' },
          { key:'film',label:'縦線ノイズ',min:0,max:1,step:.05,value:.25,source:LookSettings.get().film },
          { key:'vignette',label:'四隅の暗さ',min:0,max:1,step:.05,value:.5,source:LookSettings.get().vignette },
          { key:'lookFrame', label:'🎥見渡す画面の濃さ（監視カメラ風・0でなし）', min:0, max:1, step:.05, value:.7 } ] },
        { id:'chara', title:'キャラ', items:[ { type:'button', key:'motionLab', label:'モーション確認（動きを見る・追加する）' } ] },
        { id:'store', title:'素材', items:[ { type:'button', key:'assetStore', label:'素材の倉庫（端末にしまった素材を入れる・消す・バックアップ）' } ] }
      ],
      onChange:function(k, v){
        if(k==='film'||k==='vignette'){LookSettings.preview({[k]:v});LookSettings.screen(FX);return}
        if (k==='shootSens'){ SHOOTOPT.drag = v; return; } if (k==='lookFrame'){ if (LF) LF.level(v); return; } if (k==='ringSpin'){ RING_SPIN = v; if (CAM && SCREEN === 'ring' && !LOOK) camNow(); return; } if (k==='introWide'){ INTRO.wide = v; return; } if (k==='moveSpeed'){ B.tune('walk', .32 / Math.max(.1, v)); return; } B.tune(k, v); },
      onAction:function(k){
        spActAt = performance.now();
        if (k==='map'){ loadMap(MAP_ORDER[(MAP_ORDER.indexOf(mapId) + 1) % MAP_ORDER.length]); return; }
        if (k==='motionLab'){ var seen = {}, ms = [];   // 今のマップのキャラ（同じモデルは1つ）
          MAPS[mapId].units.forEach(function(u){ if (!u.model || seen[u.model]) return; seen[u.model] = 1; ms.push({ name:u.side==='ally' ? u.name : u.name.replace(/[A-Z]$|[A-Z]（.*$/, ''), url:u.model, motionFrom:u.motion, clipsFrom:u.clips, height:u.height }); });
          MotionLab.open({ parent:stage, models:ms }); return true; }
        if (k==='aimTune'){ AimTunePanel.open({ parent:stage, trial:{ opt:SHOOTOPT, onFire:function(i, gap, kind){ shotGap = gap || 0; shotKind = kind || 'hand'; shotSE(); }, onReload:function(on, info, sh){ trT.forEach(clearTimeout); trT = []; if (on) reloadSound({ kind:sh.kind, load:sh.load, perRound:sh.perRound, closeSec:sh.closeSec, reloadSec:sh.reloadSec, ammo:sh.mag }, info, trT); } } }); return true; }
        if (k==='assetStore'){ AssetStorePanel.open({ parent:stage }); return true; }
        if (k==='moveRules'){ MoveRulesPanel.open({ parent:stage, onChange:refreshMove }); return true; }
        if (k==='again'){ loadMap(mapId); return true; }
        if (k==='aimStyle'){ try{ localStorage.setItem('battle3dAimStyle', aimStyle() === 'dark' ? 'shoulder' : 'dark'); }catch(_){} SP.setLabel('aimStyle', aimLabel()); return; }
        if (k==='snd'){ var m = !SND.muted(); SND.mute(m); SP.setLabel('snd', '音：' + (m ? 'なし' : 'あり')); return; }
        if (k==='bgm'){ openShelf(); return true; }
        if (k==='look'){ location.href = 'look-sample.html?v=' + PAGE_VER.slice(1); return true; }
        if (k==='unitMarks'){ try{ localStorage.setItem('battle3dMarks', marksAlways() ? 'look' : 'always'); }catch(_){} SP.setLabel('unitMarks', marksLabel()); marksApply(); return; }
        if (k==='ringStyle'){ var o = ['right','left','sway'], n = o[(o.indexOf(ringStyle()) + 1) % 3]; try{ localStorage.setItem('battle3dRingStyle', n); }catch(_){} SP.setLabel('ringStyle', ringLabel()); if (CAM && SCREEN === 'ring' && !LOOK) camNow(); return; }
        if (k==='ghostCam'){ try{ localStorage.setItem('battle3dGhostCam', ghostCam() === 'turn' ? 'fixed' : 'turn'); }catch(_){} SP.setLabel('ghostCam', ghostLabel()); if (CAM){ CAM.ghostStyle(ghostCam()); CAM.refresh(); } return; }
        if (k==='camReset'){ CT.resetMap(); CAM.refresh(); say('このマップのカメラの調整を消した'); return; }
        if (k==='curtain'){ var cs = Object.keys(LoadCurtain.STYLES), nx = cs[(cs.indexOf(curtainStyle()) + 1) % cs.length]; try{ localStorage.setItem('battle3dCurtain', nx); }catch(_){} SP.setLabel('curtain', curtainLabel()); return; }
        if (k==='curtainTry'){ loadMap(mapId); return true; }
        if (k==='camAdjust'){ setTimeout(adjustCam, 300); return true; }
        if (k==='cutin'){ var n2 = CI_ORDER[(CI_ORDER.indexOf(cutinStyle()) + 1) % CI_ORDER.length]; try{ localStorage.setItem('battle3dCutin', n2); }catch(_){} SP.setLabel('cutin', cutinLabel()); return; }
      } });
    SP.setLabel('map', 'マップ：' + MAPS[mapId].name + '（押すと切り替え）'); bgmLabel();
    GameParts.decorate('battle',stage,'#stage');
    INTRO.wide = SP.get('introWide') || 1;   // 覚えている広さ
  }

  // 全画面・横向き
  function isFull(){ return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  async function goFull(){
    var el = document.documentElement;
    try { if (window===window.top&&!isFull()){ if (el.requestFullscreen) await el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen(); } } catch(_){}
    try { if (window===window.top&&screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch(_){}
  }
  // 曲を選ぶ画面などで全画面が外れたら、次に画面を触った時に全画面・横向きへ戻す（スマホは触った時しか全画面にできない）
  document.addEventListener('pointerup', function(){ if (started && !isFull()) goFull(); }, true);
  $('start').onclick = async function(){
    var el = document.documentElement;
    try { if (window===window.top&&!isFull()){ if (el.requestFullscreen) await el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen(); } } catch(_){}
    try { if (window===window.top&&screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch(_){}
    var s = $('start'); s.style.opacity = '0'; setTimeout(function(){ s.style.display = 'none'; }, 600);
    SND.unlock(); started = true; if (B) begin();
  };
}};
