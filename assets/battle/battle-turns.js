// 手番の流れ（BattleTurns）
// 戦闘の「順番と決まり」だけを受け持つ部品。盤の見た目（2D・3D）は知らない。
// 素早い順（DEX）に手番が回る → 味方は行動の輪で行動を選ぶ → 技能はダイス → ダメージ → 敵は仮の考えで動く。
// 見せ方は全部ページ側（view）に頼む。ページからは「始めて」「このマス（キャラ）が押された」だけを伝える。
//
//   var bt = BattleTurns.create({
//     units: [{ id, name, side:'ally'|'enemy', c, r, hp, hpMax, dex }, ...],   ← 部品が hp・c・r を書きかえる。倒れた敵は外す
//     skills: [{ id, name, rate, cost, dmg:'1D6', shoot:true, ... }],          ← shoot:true は見通しが要る（箱や柱でさえぎられる）
//     actions: [...]（省略可。行動の輪の項目）,  rule: { ... }（省略可。DEFAULTS の一部を上書き）,
//     view: {
//       say(文)                       字幕
//       turn(u, 巡)                   手番が回ってきた（カメラを向けるなど）
//       bar('ring'|'cancel'|null)     下のボタン（行動の輪をもう一度／やめる／隠す）
//       grid(true/false)              マスを見せる（移動・狙う時）
//       turnCutin(u, round, newRound) → Promise  手番のカットイン（消えるまで待つ。null なら文字で「○○の手番」）
//       cam('turn'|'target')          画角（手番のキャラ／狙う時は引いて敵まで見せる）
//       openRing(u, actions, P, pick, close) → { close() }   行動の輪
//       openSkills(u, skills, P, pick(sk, 回数), close)       技能表
//       path(u, c, r) → [[c,r],...] / null    道   blocked(c, r)   unitAt(c, r) → u
//       walk(u, path) → Promise       道にそって動かす（終わったら部品が u.c・u.r を最後のマスにする。飛び降りのダメージで u.hp を減らしてもよい）
//       pathCost(u, path) → 行動P     道の行動P（無ければ 1マス moveCost）
//       confirmMove(u, path, P, 残りP) → { path, cost } / null / Promise   動く前に確かめる（飛び降りるか聞くなど。null でやめる）
//       face(u, 相手)  anim(u, 名前, opt)  canSee(u, 相手) → true/false（見通し）
//       canProne(u) → true/false      伏せられるか（足の側に空いたマスがあるか）。無ければ「伏せる」は暗く
//       stance(u, 構え|null)          構えの見せ方（しゃがむ・印）。構えの決まりは部品 GuardRules
//     view.aim(撃つ人, 相手, 回数) → Promise（狙いの演出）・view.aimEnd()・view.shot(撃つ人, 相手, 何発目) があれば、遠距離（shoot）は
//       狙いの演出 → ダイス → 撃った数だけ shot、当たった弾だけ damage と被弾の動き、の順になる
//     投擲（技能に throw:true）：技能を選ぶと view.openItems(u, 回数, pick(品物), close) で投げる物を選ばせる → 狙う敵を押す（見通しが要る・点線は山なり）
//       → 品物の dmg でダメージ。dmg が無い物（発煙筒など）は品物の msg を出すだけ。view.throwAt(u, t, 品物, 何個目) → Promise（飛ぶ動き）、view.useItem(u, 品物, 回数)（持ち数を減らす）
//     敵に ranged:true, range:マス を付けると撃ってくる（見通しが要る）
//       view.ffRoll(撃つ人, 射線上の仲間, 出目, 当たり) → Promise：外れた弾が射線上の仲間に当たるかの簡易ダイス（DEFAULTS.ffChance）
//       view.enemyAim(敵, 相手, 射線上の仲間[]) → Promise（構える・狙いの演出）・view.enemyRoll(敵, 相手, 出目, 当たり) → Promise（簡易ダイス）・view.enemyAimEnd(敵, 相手) があれば
//       構える → 簡易ダイス → 銃声（view.shot）と同時にダメージか MISS → 演出を消す → 語り、の順になる
//       roll(opt) → Promise           ダイス（HorrorDice の roll と同じ形）
//       damage(u, 数, { crit, i })     頭上に数字・光る   miss(u, { i })   外れた時、数字の所に MISS   defeat(u) → Promise   倒れる演出
//       update()                      HP の表示を直す     end('win'|'lose')     戦闘が終わった
//     }
//   });
//   view.fireButton(u, 技能, 回数, 品物, press) があると、遠距離（shoot）と投擲は、狙う敵を押したあと「射撃×3」などのボタンを出し、押して初めてダイスに進む。view.fireButton(null) で消す
//   view.ammoOf(u, 技能) → 残りの弾（無限なら null）・view.useAmmo(u, 技能, 回数)：技能に ammo があると、残りが回数の上限になり、撃つと減る
//   view.story({ skill, item, actor, target, results, hits }) → { pages:[文…], fumble:{ lead, formula, result(数) } | null }（部品 BattleStory）。無ければ今までの短い文
//   view.tell([文…]) → Promise：文をタップで読み進める窓で出す（部品 StoryBox）。無ければ字幕で出して少し待つ
//   ファンブルは lead を出す → view.roll({ formula }) でダメージロール → 部品が u の HP を減らす → result(出た数) を出す
//   view.fumble(u, 技能, 品物) → ダイスが無い時の自傷ダメージ（数）
// 技能に gap（連射の間・ミリ秒）があると、連射の見た目の速さがそれになる（view.aimGame へ sk を渡す）
// 撃つ技能（shoot:true と per1P がある）の行動P：「狙う P（距離で決まる。DEFAULTS.aimP）」＋「撃つ P（発数 ÷ per1P の切り上げ）」。
//   P が残っていれば何度でも撃てるが、狙う P は撃つたびにかかる。技能の1回（T.used）は使わない。perTurn のある銃（狙撃銃）は1手番にその数まで
//   技能に range:['near','mid','far']（撃てる距離。狙う P の表示に使う）があると、表の行に「狙1〜3P ＋ 撃1P」が出る
// リロード：技能に ammo（装弾数）と reloadP（リロードの行動P。無ければ使い捨て）があり、弾が0になると、技能表の名前が「○○ リロード」に変わる（reload:true）。弾が減っていれば「リロード」の行が別に出る。
//   押すと行動Pを使い（技能の1回は使わない）、弾を装弾数まで戻す（view.useAmmo(u, 技能, −込めた数)）。view.reload(u, 技能, 込めた数) → Promise（ガチャ音など）。そのあと行動の輪へ戻る
// 技能は種類を問わず1手番に1回だけ。skills に multi:true（銃など連射できるもの）を付けると、その1回で回数（発数）を選べる。
//   bt.start()  bt.stop()  bt.tap(c, r, u)  bt.reopen()  bt.cancel()  bt.state() → { round, cur, pts, mode } / null
// 戻す：味方の手番の中で、移動と構えは戻せる。ダイスを振った時（bt.checkpoint()。ページのダイスからも呼ぶ）と手番が移った時が区切りで、それより前には戻れない
//   bt.undo()  bt.canUndo()   view.undoBtn(出すか, 戻せる数)・view.place(u)（その場へ戻す。u.c・u.r は部品が書きかえ済み）
// 移動の下見：view.movePreview(u, 道, P, 残りP, go, { auto }) があると、味方は行き先を押すと下見を出し、go（「移動する」）で歩く。別のマスを押すと出し直す。view.movePreview(null) で消す
//   敵も動く前に { auto:true } で下見を DEFAULTS.previewShow ミリ秒見せる。view.routes(u, P) → [{ c, r, path, cost }]（行動Pで行ける所。一度で調べる）
// 敵の考え：部品 EnemyBrain があれば、敵も味方と同じ行動Pで、Pが残る限り移動と攻撃（1回 enemyAtkP）をくり返す
// 敵の動ける範囲：敵が動く前に view.enemyRange(敵, [[c,r]…]) で1秒（DEFAULTS.rangeShow）見せ、view.enemyRange(null) で消す。bt.reach(敵) → [[c,r]…]
// 攻撃の見通し：狙う敵を押してボタンが出た時に view.forecast({ actor, target, skill, n, rate, notes, dmg }) を呼ぶ（消すのは fireButton(null) の時にページ側で）
// 装甲：敵に armor:数 を付けると、当たったダメージから引く（0 まで）。当たった時 view.armorHit(撃った人, 技能, 敵)、語りに足す手応えの文 view.armorFeel(撃った人, 技能, 敵, 品物) → 文
// 調べる技能（技能に study:true。目星・クトゥルフ神話）：敵を押して判定 → view.study(人, 技能, 敵, 成功) → [文…] を語る
// 調べる広さ（技能に area:true と study:true。目星）：技能を選ぶとマスを押す（view.searchArea(人, 技能, c, r, press(info)) が円とボタンを出す。押し直すと円が動く）
//   「調べる」が押されると info（{ cells:[[c,r]…], mod, rate, label }）で判定（成功率＝info.rate）→ view.studyArea(人, 技能, 円の中の見える敵[], 成功, info) → [文…]
//   view.fireButton(null) が呼ばれた時に、ページは円も消す。bt.back()＝狙い（撃つボタン・円）を出した状態から1つ戻って敵を選び直せる。state().armed＝その状態か
// 敵の手番のあと view.enemyRecap(敵, { from:{c,r}, steps:[[[c,r]…]…], shots:[{from,to}…] }) → Promise（真上で道と軌跡を見せ、タップで解ける。動かず撃たずなら呼ばない）
// 敵が攻撃する時 view.enemyWeapon(敵)（使った武器が分かる）
// 技能は1手番に1回（撃った後も）。使ったあとは、満タンでない銃（view.canReload(u, 技能) が false でない・壊れていない）があれば行動の輪の「技能」が「リロード」に変わり、押すとその銃だけの一覧 → P を使ってリロード
// 射撃シーン：撃ち方のある銃（技能表で P を選ぶ）は view.shootScene(撃つ人, 相手, 技能, 'critical'|'success'|'fail') → Promise<{ shots:[{ unit|null }], reloads }>。
//   出目 95〜98 は弾づまり（view.jam → 語り → 手番終わり）、99〜100 は暴発（view.misfire → 自傷 → view.breakGun）。view.gunBroken(u, 技能) が true の銃は使えない
// 照準のミニゲーム：view.aimGame(撃つ人, 相手, 回数, 技能) → Promise<[{ unit|null }…]> があると、遠距離（shoot）は狙いの演出のあとミニゲームで撃つ。
//   弾ごとに { unit, mod }：mod＝狙いの良さで成功率に足す%。当たったキャラ（null＝相手が照準から外れていた → ダイス無しで外れ）。キャラが決まった弾だけダイス。失敗なら外れ。
//   相手以外のキャラ（味方など）に決まった弾は、成功すると技能のダメージがそのキャラに入る（流れ弾の判定はしない）。銃声はミニゲーム側で済んでいる
//   ダイスのあと、外れた弾ごとに view.shotMiss(撃つ人, そばを通ったキャラ, 何発目)（キャラから大きく離れた所に着弾を見せる）
(function(){
  var VERSION = '1.40.0';

  // 数値はここに集める（仮の数値。あとでルールの部品へ）
  var DEFAULTS = {
    moveCost: 1,        // 1マス動く行動P
    ptsBase: 30, ptsDiv: 10,   // 行動P＝（DEX＋ptsBase）÷ptsDiv（切り捨て）
    allyDex: 50, enemyDex: 40, // DEX が無い時
    enemyStep: 3,       // 敵が1手番に動くマス
    enemyReach: 1,      // 敵が殴れる距離（マス）
    enemyAtkP: 3,       // 敵の攻撃1回の行動P（敵も味方と同じ行動Pで動く。部品 EnemyBrain が使い方を決める）
    previewShow: 1300,  // 敵が動く前に、行き先の下見（view.movePreview）を見せる時間（ミリ秒）
    ffWidth: .75,       // 射線から何マス以内の仲間に流れ弾が当たりうるか
    ffChance: 50,       // 外れた弾が射線上の仲間に当たる確率（%）
    enemyHit: 45,       // 敵の命中（%）
    enemyDmg: 4,        // 敵のダメージ（1〜この数）
    rangeShow: 1000,    // 敵が動く前に、動ける範囲を見せる時間（ミリ秒）
    msPerP: 1000, maxShootP: 6,
    jamFrom: 95, misfireFrom: 99, misfireDmg: '1D6',   // 射撃シーンの銃：出目がこれ以上なら弾づまり（95〜98）・暴発（99〜100）。技能に関係なく。暴発の自傷ダメージ   // 撃つ技能：選んだ1Pで撃てる時間(ms)・1度に選べるPの上限
    aimBands: [3, 8],   // 狙う距離の区分：このマス以内が近距離・中距離、それより先が長距離
    aimP: { near:1, mid:2, far:3 },   // 狙いを定める行動P（距離の区分ごと。技能の aimP で上書き）
    reach: 1,           // 殴る・蹴るの届く距離（マス。技能に reach があればそちら）
    hues: [0, 150, 215, 280, 95, 330],   // 連続の判定のダイスの色
    wait: { ring:900, enemy:1100, next:400, back:350, aim:500, hit:380, shot:300, end:900, enemyEnd:1400, enemyPrep:900, enemyHit:750 }   // enemyPrep＝敵が動いてから攻撃までの間、enemyHit＝攻撃の動きから当たるまで   // 間（ミリ秒）
  };
  var ACTIONS = [
    { id:'move',  label:'移動',   icon:'move',  cost:DEFAULTS.moveCost },
    { id:'skill', label:'技能',   icon:'skill', cost:3 },
    { id:'item',  label:'アイテム', icon:'item' },
    { id:'stance', label:'体勢', icon:'guard' },   // 開くたびに 体勢［防御・庇う・隠密・伏せる］ に置きかわる（部品 GuardRules）
    { id:'end',   label:'ターン終了', icon:'end' }
  ];

  function create(o){
    var units = o.units, skills = o.skills || [], V = o.view || {}, R = Object.assign({}, DEFAULTS, o.rule || {});
    var W = Object.assign({}, DEFAULTS.wait, (o.rule && o.rule.wait) || {}), actions = o.actions || ACTIONS;
    var T = null;
    function call(n){ var f = V[n]; if (!f) return; return f.apply(null, [].slice.call(arguments, 1)); }
    function clampRate(v){ return Math.max(1, Math.min(99, Math.round(v))); }
    function wait(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); }
    function dexOf(u){ return u.dex || (u.side==='ally' ? R.allyDex : R.enemyDex); }
    function ptsOf(u){ if (u.pts != null) return u.pts;   // pts を書いたキャラはその値（動きの確認用など）
      return Math.floor((dexOf(u) + R.ptsBase) / R.ptsDiv); }
    function alive(u){ return u.hp > 0; }
    function sideAlive(sd){ return units.some(function(u){ return u.side===sd && alive(u); }); }
    function dist(a, b){ return Math.max(Math.abs(a.c-b.c), Math.abs(a.r-b.r)); }
    var G = window.GuardRules;
    function aimBand(u, t){ var d = dist(u, t); return d <= R.aimBands[0] ? 'near' : d <= R.aimBands[1] ? 'mid' : 'far'; }
    function pointed(s){ return !!(s && s.shoot && s.per1P != null); }   // 狙うP＋撃つP で数える撃つ技能か
    function aimPOf(s, u, t){ return Object.assign({}, R.aimP, s.aimP)[aimBand(u, t)]; }
    // 撃ち方（modes がある銃）：選んだP＝撃つ時間。モードごとの発数（仮：新しい射撃シーンができるまでの見積り）
    function shotsIn(s, mode, p, have){
      var rof = s.rof || {}, ms = p * R.msPerP, n;
      if (mode==='burst') n = 3 * Math.max(1, Math.floor(ms / (3 * (rof.burst || 130) + 500)));
      else if (mode==='full') n = Math.max(1, Math.floor(ms / (rof.full || 150)));
      else n = Math.max(1, Math.floor(ms / Math.max(600, rof.semi || 350)));
      return Math.max(1, Math.min(n, have == null ? n : have));
    }
    function firePOf(s, n){ return Math.ceil(n / (s.per1P || 1)); }
    function aimRange(s){ var A = Object.assign({}, R.aimP, s.aimP), ls = (s.range && s.range.length ? s.range : ['near', 'mid', 'far']).map(function(k){ return A[k]; }); return [Math.min.apply(null, ls), Math.max.apply(null, ls)]; }
    function hitDist(a, t){ return G ? G.hitDist(a, t) : dist(a, t); }
    function skillCost(){ var c = 99; skills.forEach(function(s){ var v = (s.shoot && s.modes && s.modes.length) ? 1 : (s.cost || 0); if (v < c) c = v; }); return c === 99 ? 3 : c; }   // 技能の中で一番安いP（撃ち方のある銃は1Pから）
    // 技能を使ったあと：弾が満タンでない銃（予備の弾がある）があれば、行動の輪の「技能」は「リロード」に変わる。無ければ押せない
    function reloadRows(u){
      var rows = [];
      if (T && T.reloaded) return rows;   // リロードは1手番に1回
      skills.forEach(function(s){
        if (!(s.ammo && s.reloadP)) return;
        var h = call('ammoOf', u, s); if (h == null || h >= s.ammo) return;
        if (V.canReload && !call('canReload', u, s)) return;
        if (V.gunBroken && call('gunBroken', u, s)) return;
        rows.push(Object.assign({}, s, { name:s.name + ' リロード', fav:true, other:false, reload:true, cost:s.reloadP, max:1, have:h, usable:true, dmg:'' }));
      });
      return rows;
    }
    function actionsFor(u){ return actions.map(function(it){
      if (it.id==='skill' && T && T.used){   // 技能は1手番に1回：使ったら押せない（リロードできる銃があれば「リロード」に変わる）
        var rr = reloadRows(u);
        return rr.length ? Object.assign({}, it, { label:'リロード', cost:Math.min.apply(null, rr.map(function(x){ return x.cost; })), off:false }) : Object.assign({}, it, { off:true }); }
      if (it.id==='skill') it = Object.assign({}, it, { cost:skillCost() });
      return it.id==='stance' && G ? G.items({ prone:V.canProne ? !!call('canProne', u) : false, cur:u.stance || null }) : it; }); }

    function start(){
      if (T || !sideAlive('ally') || !sideAlive('enemy')) return;
      T = { round:0, order:[], i:0, cur:null, pts:0, mode:'', ring:null, pend:null };
      nextTurn();
    }
    function stop(){ if (!T) return; if (T.ring){ try{ T.ring.close(); }catch(_){} } call('fireButton', null); call('movePreview', null); T = null; call('bar', null); call('grid', false); }
    function finish(res){ call('say', res==='win' ? '敵をすべて倒した。' : '全員が倒れた……'); stop(); call('end', res); }
    function nextTurn(){
      if (!T) return;
      if (!sideAlive('enemy')) return finish('win');
      if (!sideAlive('ally')) return finish('lose');
      if (T.i >= T.order.length){   // 新しい巡：素早い順に並べ直す
        T.round++; T.i = 0;
        T.order = units.filter(alive).slice().sort(function(a, b){ return dexOf(b) - dexOf(a); });
      }
      var u = T.order[T.i];
      if (!u || !alive(u) || units.indexOf(u) < 0){ T.i++; nextTurn(); return; }
      T.cur = u; T.pts = ptsOf(u); T.mode = ''; T.pend = null; T.used = false; T.reloaded = false; T.shots = {}; T.undo = []; refreshUndo();
      if (u.stance && G){ G.clear(u); call('stance', u, null); }   // 構えは次の自分の手番まで
      call('cam', 'turn'); call('turn', u, T.round);
      var newRound = T.round>1 && T.i===0;
      var ci = call('turnCutin', u, T.round, newRound);   // 手番のカットイン（ページが出す）。Promise なら消えるまで待つ
      function go(){
        if (!T || T.cur !== u) return;
        if (!ci) call('say', (newRound ? '第'+T.round+'巡\n' : '') + u.name + ' の手番');   // カットインが無い時だけ文字で
        if (u.side==='ally') setTimeout(openRing, ci ? 0 : W.ring);
        else setTimeout(function(){ enemyTurn(u); }, ci ? 0 : W.enemy);
      }
      if (ci && ci.then) ci.then(go); else go();
    }
    function endTurn(){
      if (!T) return;
      if (T.ring){ try{ T.ring.close(); }catch(_){} T.ring = null; }
      call('bar', null); call('grid', false); T.mode = 'busy'; T.undo = []; refreshUndo();
      T.i++; setTimeout(nextTurn, W.next);
    }
    function openRing(){
      if (!T || !T.cur || T.ring || T.cur.side!=='ally') return;
      T.mode = 'ring'; call('bar', null); call('grid', false);
      T.ring = call('openRing', T.cur, actionsFor(T.cur), T.pts,
        function(it){ T.ring = null; doAction(it); },
        function(){ T.ring = null; if (T.mode === 'undo') return; T.mode = 'idle'; call('bar', 'ring'); call('say', ''); /* 案内の文は出さない */ refreshUndo(); });
      refreshUndo();
    }
    function backToRing(msg){
      if (!T) return; call('fireButton', null); call('movePreview', null); T.fireT = null; T.areaC = null; if (T.aimT){ T.aimT = null; call('aimEnd'); } T.mode = ''; T.pend = null; call('bar', null); call('grid', false); call('cam', 'turn'); refreshUndo();
      if (msg) call('say', msg);
      if (T.pts <= 0){ call('say', T.cur.name+' は行動Pを使い切った'); setTimeout(endTurn, W.end); return; }
      setTimeout(openRing, W.back);
    }
    // 技能表に出す行（弾の数・Pで使えるかを付ける）
    function skillList(u){
      var list = [];
      skills.forEach(function(s){
        var h = s.ammo ? call('ammoOf', u, s) : null, o = Object.assign({}, s);
        if (s.shoot && V.gunBroken && call('gunBroken', u, s)){ list.push(Object.assign(o, { name:s.name + '（壊れている）', usable:false })); return; }   // 暴発で壊れた銃
        if (h != null && s.reloadP && h < s.ammo && !T.reloaded && T.pts >= s.reloadP){   // 弾が減っていたら「リロード」の行だけ（射撃の行は込めた後に出る）。リロードは1手番に1回
          list.push(Object.assign({}, s, { name:s.name+' リロード', reload:true, cost:s.reloadP, max:1, have:h, usable:true, dmg:'' }));
          return;
        }
        if (h != null && h < 1) return;   // 弾が無くて込められない
        if (pointed(s)){   // 狙うP＋撃つP
          var ar = aimRange(s), per = s.per1P || 1;
          o.cost = ar[0] + 1; o.have = h; o.costOf = function(c){ return firePOf(s, c); };
          o.costLabel = '狙' + (ar[0] === ar[1] ? ar[0] : ar[0]+'〜'+ar[1]) + 'P＋撃1P' + (per > 1 ? '('+per+'発)' : '');
          o.max = Math.max(1, Math.min(s.max || h, h == null ? 99 : h, per * (T.pts - ar[0])));
          if (s.modes && s.modes.length){   // 撃ち方とPのドラム：選んだP＝撃つ時間（狙うPは別にかけない）
            o.cost = 1; o.maxP = Math.max(1, Math.min(R.maxShootP, T.pts)); o.defP = Math.min(o.maxP, 1);
            o.shotsOf = function(mode, p){ return shotsIn(s, mode, p, h); };
            o.usable = o.usable !== false && T.pts >= 1; o.costLabel = '';
          }
          if (s.perTurn && (T.shots[s.id] || 0) >= s.perTurn) o.usable = false;
          list.push(o); return;
        }
        if (!s.multi) o.max = 1;
        if (T.used) o.usable = false;   // 技能は種類を問わず1手番に1回
        if (h != null){ o.max = Math.min(o.max || h, h); if (h < 1) o.usable = false; }
        list.push(o);
      });
      return list;
    }
    function doAction(it){
      var u = T.cur;
      if (it.id==='move'){ T.mode = 'move'; call('bar', 'cancel'); call('grid', true); call('say', 'どこへ動く？（残り'+T.pts+'P）'); refreshUndo(); return; }
      if (it.id==='skill'){
        T.mode = 'skill';
        var list = [];
        if (T.used){   // 技能は使った：リロードだけ
          list = reloadRows(u);
          call('openSkills', u, list, T.pts, function(sk){ doReload(u, sk); }, function(){ backToRing(); });
          return;
        }
        list = skillList(u);
        call('openSkills', u, list, T.pts,
          function(sk, n, ex){
            if (ex && ex.p){ sk = Object.assign({}, sk, { chosenP:ex.p, mode:ex.mode }); }
            if (sk.reload){ doReload(u, sk); return; }
            if (sk.throw && V.openItems){ T.mode = 'item'; call('openItems', u, n, function(item){ T.mode = 'target'; T.pend = { s:Object.assign({}, sk, { dmg:item.dmg || '', name:sk.name+'（'+item.name+'）' }), n:n, item:item }; call('bar', 'cancel'); call('grid', true); call('cam', 'target'); call('say', item.name+'を投げる：狙う敵を押す'); }, function(){ backToRing(); }); return; }
            if (sk.area && sk.study && V.searchArea){ T.mode = 'area'; T.pend = { s:sk, n:n }; call('bar', 'cancel'); call('grid', true); call('cam', 'target'); call('say', sk.name+'：調べるマスを押す'); return; }
            if (sk.dmg || sk.study){ T.mode = 'target'; T.pend = { s:sk, n:n }; call('bar', 'cancel'); call('grid', true); call('cam', 'target'); call('say', sk.study ? sk.name+'：調べる敵を押す' : sk.name+(n > 1 ? '×'+n : '')+'：狙う敵を押す'); } else useSkill(u, sk, n, null); },
          function(){ backToRing(); },
          function(sk){ return reloadHere(u, sk); });   // 表を開いたまま弾を込める
        return;
      }
      if (it.id==='item'){ backToRing('アイテムはまだ使えない'); return; }
      if (it.id==='hide' || it.id==='prone'){   // 隠密・伏せる：手番は終わらない（移動すると立つ）
        var nd = G.costOf(it.id);
        if (T.pts < nd){ backToRing('行動Pが足りない（'+nd+'P いる）'); return; }
        pushUndo(); T.pts -= nd; G.set(u, it.id); call('stance', u, it.id); call('update'); refreshUndo();
        backToRing(u.name+' は'+(it.id==='hide' ? '身を低くした（隠密）' : '地面に伏せた')); return;
      }
      if (it.id==='defend' || it.id==='cover'){
        var need = G ? G.costOf(it.id) : 2;
        if (T.pts < need){ backToRing('行動Pが足りない（'+need+'P いる）'); return; }
        pushUndo(); T.pts -= need; T.mode = 'busy'; G.set(u, it.id); call('stance', u, it.id); call('update');
        tellPages([u.name+' は'+({ defend:'防御の構えをとった', cover:'仲間を庇う構えをとった（まわり3×3）' })[it.id]+'\n（次の手番まで）']).then(function(){ if (T) setTimeout(endTurn, W.next); }); return;
      }
      if (it.id==='end'){ call('say', u.name+' はターンを終えた'); endTurn(); return; }
    }
    // 移動を決めた：飛び降りなどを確かめてから歩く
    function goMove(u, path, cost){
        T.mode = 'ask';
        Promise.resolve(V.confirmMove ? call('confirmMove', u, path, cost - riseP(u), T.pts - riseP(u)) : { path:path, cost:cost - riseP(u) }).then(function(m){
          if (m) m = { path:m.path, cost:m.cost + riseP(u) };
          if (!T || T.cur!==u) return;
          if (!m){ T.mode = 'move'; call('say', 'どこへ動く？（残り'+T.pts+'P）'); return; }
          if (m.cost > T.pts){ T.mode = 'move'; call('say', '行動Pが足りない（'+m.cost+'P いる・残り'+T.pts+'P）'); return; }
          pushUndo(); T.pts -= m.cost; T.mode = 'busy'; call('bar', null); call('grid', false); refreshUndo();
          if (u.stance === 'hide' || u.stance === 'prone'){ G.clear(u); call('stance', u, null); }   // 動くと立ち上がる
          walk(u, m.path).then(function(){ if (!alive(u)){ fell(u); return; } backToRing(); });
        });
    }
    // マスかキャラが押された（t＝押したキャラ。なければ null）
    function tap(c, r, t){
      if (!T) return; var u = T.cur; if (!u || u.side!=='ally') return;
      if (T.mode==='idle'){ if (t===u) openRing(); return; }
      if (T.mode==='move'){
        if (t===u){ backToRing(); return; }
        if (t || call('blocked', c, r)){ call('say', 'そこへは行けない'); return; }
        var path = call('path', u, c, r);
        if (!path || !path.length){ call('say', 'そこへは行けない'); return; }
        var cost = (V.pathCost ? call('pathCost', u, path) : path.length * R.moveCost) + riseP(u);   // 伏せていたら立つ分も
        if (cost > T.pts){ call('say', '行動Pが足りない（'+cost+'P いる・残り'+T.pts+'P）'); return; }
        if (V.movePreview){   // 下見：半透明のキャラ・道・残りP・射線・攻撃範囲を見せる。「移動する」で歩く。別のマスを押せば出し直す
          call('movePreview', u, path, cost, T.pts, function(){ if (T && T.mode==='move' && T.cur===u) goMove(u, path, cost); });
          return;
        }
        goMove(u, path, cost);
        return;
      }
      if (T.mode==='area'){
        var pa = T.pend;
        if (T.areaC){ T.areaC = [c, r]; call('searchMove', c, r); return; }
        T.areaC = [c, r]; call('face', u, { c:c, r:r });
        call('searchArea', u, pa.s, c, r, function(info){
          if (!T || T.mode!=='area') return;
          call('fireButton', null); T.areaC = null; call('bar', null); call('grid', false); useSkill(u, pa.s, 1, null, null, info); });
        call('say', pa.s.name+'：なぞって広さを決める（円の外を押すとマスを選び直す）'); return;
      }
      if (T.mode==='target'){
        if (t===u){ backToRing(); return; }
        if (!t || t.side!=='enemy' || !alive(t)){ call('say', '狙う敵を押す'); return; }
        var pd = T.pend;
        if ((pd.s.shoot || pd.s.throw || pd.s.study) && V.canSee && !V.canSee(u, t, pd.s)){ call('say', 'あいだに物があって'+(pd.s.study ? 'よく見えない' : '狙えない')); return; }
        if (!pd.s.shoot && !pd.s.throw && !pd.s.study && dist(u, t) > (pd.s.reach || R.reach)){ call('say', '届かない（となりまで近づく）'); return; }
        if (pd.s.chosenP){ pd.cost = pd.s.chosenP + 'P'; }
        else if (pointed(pd.s)){   // 狙うP＋撃つP が足りるか
          var ap = aimPOf(pd.s, u, t), fp = firePOf(pd.s, pd.n);
          if (ap + fp > T.pts){ call('say', '行動Pが足りない（狙う'+ap+'P＋撃つ'+fp+'P いる・残り'+T.pts+'P）'); return; }
          pd.cost = ap + '/' + fp;
        }
        // 撃つボタンがある時：敵を押すと狙い（銃は狙いの演出）とボタンが出る。ボタンを押すとダイスへ。ほかの敵を押すと狙い直し
        if (V.fireButton){
          if (T.fireT === t) return;
          T.fireT = t; call('face', u, t);
          if ((pd.s.shoot || pd.s.throw) && V.aim){ T.aimT = t; call('aim', u, t, pd.n, pd.s); }   // 投擲も狙いの演出（山なりの点線）
          call('fireButton', u, pd.s, pd.s.chosenP ? 1 : pd.n, pd.item, function(){
            if (!T || T.mode!=='target' || T.fireT!==t) return;
            call('fireButton', null); T.fireT = null; call('bar', null); call('grid', false); useSkill(u, pd.s, pd.n, t, pd.item); });
          var md = (pd.s.shoot || pd.s.throw) && V.aimMod ? call('aimMod', u, t, pd.s) : null, mt = md && md.note.length ? '（'+md.note.join('・')+' → '+clampRate(pd.s.rate + md.rate)+'%）' : '';
          if (pd.cost) mt = pd.s.chosenP ? '（'+pd.cost+'）' + mt : '（狙う'+pd.cost.split('/')[0]+'P＋撃つ'+pd.cost.split('/')[1]+'P）' + mt;
          if (V.forecast) call('forecast', { actor:u, target:t, skill:pd.s, n:pd.n, rate:clampRate(pd.s.rate + (md ? md.rate : 0)), notes:md ? md.note : [], dmg:pd.s.dmg ? pd.s.dmg + (md && md.dmg ? '+' + md.dmg : '') : '' });
          var wn = pd.s.shoot ? lineWarn(onLine(u, t)) : '';
          call('say', t.name+(pd.s.study ? ' を調べる' : ' を狙っている')+mt+(wn ? '\n'+wn : '')+(pd.s.throw ? '\nボタンで投げる（ほかの敵を押すと狙い直す）' : pd.s.shoot ? '\n「構える」で射撃へ（ほかの敵を押すと狙い直す）' : '\nボタンで決める（ほかの敵を押すと選び直す）')); if (wn && V.warnLine) call('warnLine', u, onLine(u, t)); return;
        }
        // 狙いで一旦止まる演出（view.aimHold() が true）：1回目は狙うだけ（ほかの敵を押せば狙い直し）、同じ敵をもう一度押すと撃つ
        if (pd.s.shoot && V.aim && V.aimHold && V.aimHold() && T.aimT !== t){ T.aimT = t; call('face', u, t); call('aim', u, t, pd.n); var wn2 = lineWarn(onLine(u, t)); call('say', t.name+' を狙っている'+(wn2 ? '\n'+wn2 : '')+'\nもう一度押すと撃つ（ほかの敵を押すと狙い直す）'); return; }
        call('bar', null); call('grid', false); useSkill(u, pd.s, pd.n, t, pd.item);
      }
    }
    // リロード：行動Pを使って、弾を装弾数まで込める（技能の1回は使わない）
    // 技能表を開いたまま弾を込める（込めたらそのまま撃てる）。新しい行と残りPを返す
    async function reloadHere(u, sk){
      var n = (sk.ammo || 0) - (sk.have || 0);
      T.pts -= (sk.cost || 0); T.reloaded = true; T.undo = []; refreshUndo(); call('update');
      call('useAmmo', u, sk, -n);
      await call('reload', u, sk, n, { quick:true }); if (!T) return null;
      return { skills:skillList(u), points:T.pts };
    }
    async function doReload(u, sk){
      var n = (sk.ammo || 0) - (sk.have || 0);
      T.mode = 'busy'; T.reloaded = true; T.pts -= (sk.cost || 0); T.undo = []; refreshUndo(); call('update');
      call('useAmmo', u, sk, -n);
      call('say', sk.name.replace(' リロード', '') + ' に弾を込める');
      await call('reload', u, sk, n); if (!T) return;
      await tellPages([u.name+' は '+sk.name.replace(' リロード', '')+' に弾を'+n+'発こめた。']); if (!T) return;
      backToRing();
    }
    // 移動中に倒れた（飛び降りのダメージなど）
    function fell(u){
      if (!T) return; call('update');
      defeat(u).then(function(){ if (!T) return; if (!sideAlive('enemy') || !sideAlive('ally')){ nextTurn(); return; } endTurn(); });
    }
    function riseP(u){ return u && u.stance === 'prone' && G ? G.DEFAULTS.rise : 0; }   // 伏せから立つ行動P
    function walk(u, path){
      return Promise.resolve(call('walk', u, path)).then(function(res){ var p = path[path.length-1]; if (p){ u.c = p[0]; u.r = p[1]; }
        if (res && res.refund && T){ T.pts += res.refund; call('update'); } });   // 登攀に成功した分・登れなかった先の分の行動Pを返す
    }
    // 技能を使う：判定を回数ぶん一度に → 成功した分のダメージを一度に → 頭上に数字
    async function useSkill(u, sk, n, target, item, area){
      if (sk.chosenP != null && sk.shoot && target && V.shootScene){ T.pts -= sk.chosenP; T.shots[sk.id] = (T.shots[sk.id] || 0) + 1; return shootTurn(u, sk, target); }   // 新しい射撃シーン
      if (pointed(sk) && target){ T.used = true; T.shots[sk.id] = (T.shots[sk.id] || 0) + n; T.pts -= sk.chosenP != null ? sk.chosenP : aimPOf(sk, u, target) + firePOf(sk, n); }   // 撃つ技能：狙うP＋撃つP。何度でも撃てる
      else { T.used = true; T.pts -= (sk.cost||0) * n; }   // 技能は種類を問わず1手番に1回（連射できる物は、その1回で発数を選ぶ）
      T.mode = 'busy';
      var shoot = !!(target && sk.shoot && V.aim), aimer = !!(target && (sk.shoot || sk.throw) && V.aim);   // 遠距離：狙いの演出 → ダイス → 撃った数だけ銃声、当たった分だけ被弾
      var aimed = T.aimT === target; T.aimT = null;   // 一旦止まる演出で、もう狙い終わっている
      if (sk.ammo) call('useAmmo', u, sk, n);
      if (item) call('useItem', u, item, n);   // 投げる物は使った時点で減る
      refreshUndo();
      if (target){ call('face', u, target); if (!sk.study) call('anim', u, sk.anim || 'slash'); await (aimer ? (aimed ? wait(W.next) : call('aim', u, target, n, sk)) : wait(W.aim)); }
      function aimEnd(){ if (aimer) call('aimEnd', u, target); }
      if (!T) return;
      var ag = shoot && V.aimGame ? await call('aimGame', u, target, n, sk) : null;   // 照準のミニゲーム：弾ごとに当たるキャラ
      if (!T) return;
      // 狙いの補正（view.aimMod）：距離・高さで成功率に ±、投擲は高い所からダメージに ＋
      var md = target && (sk.shoot || sk.throw) && V.aimMod ? call('aimMod', u, target, sk) : null, baseRate = sk.rate;
      if (area){ md = { rate:area.mod, dmg:0, note:[] }; }   // 調べる広さの補正
      if (target && target.stance === 'prone' && !sk.shoot && !sk.throw && sk.dmg && G){ md = md || { rate:0, dmg:0, note:[] }; md = { rate:md.rate + G.DEFAULTS.meleeProne, dmg:md.dmg, note:md.note.concat(['伏せている相手 +'+G.DEFAULTS.meleeProne+'%']) }; }   // 伏せている相手は殴りやすい
      if (md){ sk = Object.assign({}, sk, { rate:clampRate(sk.rate + md.rate) }); if (md.dmg && sk.dmg) sk.dmg = sk.dmg + '+' + md.dmg; }
      var idx = []; for (var i=0;i<n;i++) if (!ag || (ag[i] && ag[i].unit)) idx.push(i);   // ダイスを振る弾（照準から外れた弾は振らない）
      var checks = idx.map(function(i){ return { target:clampRate(sk.rate + (ag && ag[i].mod || 0)), hue:R.hues[i % R.hues.length] }; });   // 照準の真ん中で捉えた弾ほど成功率が上がる
      // ダイスの帯の下：「※補正 40%+10%」（技能の値＋射線の補正）。照準の補正は弾ごとに（照準 +15%／−20%）
      var capNote = '', amods = ag ? idx.map(function(i){ return ag[i].mod || 0; }) : [];
      if (md && md.rate || amods.some(function(m){ return m; })){
        capNote = '※補正 ' + baseRate + '%' + (md && md.rate ? (md.rate > 0 ? '+' : '−') + Math.abs(md.rate) + '%' : '');
        if (amods.some(function(m){ return m; })) capNote += '（照準 ' + amods.map(function(m){ return (m >= 0 ? '+' : '−') + Math.abs(m) + '%'; }).join('／') + '）';
      }
      var r = checks.length ? await call('roll', { skill:sk.name, checks:checks, cutin:target ? 'hit' : true, capNote:capNote }) : { results:[], successes:0 };   // 攻撃は「命中判定」のカットイン
      if (!T) return;
      if (!r){ aimEnd(); backToRing(); return; }
      checkpoint();   // ダイスを振った：ここより前には戻れない
      if (ag){   // 弾ごとの結果に並べ直す。相手以外に決まった弾は、相手から見れば外れ
        var all = [], k = 0;
        for (var bi=0; bi<n; bi++){ var who = ag[bi] && ag[bi].unit || null;
          all.push(who ? Object.assign({ unit:who }, r.results[k++]) : { success:false, outcome:'fail', unit:null, out:true, hue:R.hues[bi % R.hues.length] }); }
        var side = all.filter(function(x){ return x.success && x.unit !== target; });
        r = { results:all.map(function(x){ return x.success && x.unit !== target ? Object.assign({}, x, { success:false, outcome:'fail', side:true }) : x; }),
          successes:all.filter(function(x){ return x.success && x.unit === target; }).length, side:side, all:all };
      }
      if (sk.study && area){   // 調べる広さ：円の中の見える敵を調べる
        var seen = units.filter(function(e){ return e.side==='enemy' && alive(e) && area.cells.some(function(q){ return q[0]===e.c && q[1]===e.r; }) && (!V.canSee || call('canSee', u, e, sk)); });
        var spa = V.studyArea ? call('studyArea', u, sk, seen, r.successes > 0, area) : null;
        await tellPages(spa && spa.length ? spa : [u.name+' の'+sk.name+'：'+(r.successes ? '成功' : '失敗')]); if (!T) return;
        backToRing(); return;
      }
      if (sk.study && target){   // 調べる技能（目星・神話）：分かったことを語る
        var sp = V.study ? call('study', u, sk, target, r.successes > 0) : null;
        await tellPages(sp && sp.length ? sp : [u.name+' の'+sk.name+'：'+(r.successes ? '成功' : '失敗')]); if (!T) return;
        backToRing(); return;
      }
      var hits = r.results.filter(function(x){ return x.success; }).map(function(x){ return { hue:x.hue, crit:x.outcome==='critical' }; });
      var d = null;
      if (target && sk.dmg && hits.length) d = await call('roll', { skill:sk.name, damage:{ formula:sk.dmg, hits:hits }, cutin:'damage' });
      if (!T) return;
      var feel = '';
      if (d && d.hits && d.hits.length && target && target.side==='enemy'){   // 装甲：当たったダメージから引く。図鑑に手応えを覚えさせ、語りに一言足す
        var arm = target.armor || 0; d.hits.forEach(function(h){ h.raw = h.total; h.total = Math.max(0, h.total - arm); });
        call('armorHit', u, sk, target); feel = V.armorFeel ? call('armorFeel', u, sk, target, item) || '' : '';
      }
      if (!target){ backToRing(sk.name+'：'+r.successes+'/'+n+' 成功'); return; }
      if (item && V.throwAt){ for (var ti=0; ti<n; ti++) await call('throwAt', u, target, item, ti); }
      var strays = ag ? await gameShots(u, target, r.all, d ? d.hits : [], sk) : shoot ? await shots(u, target, r.results, d ? d.hits : [], sk) : [];
      if (ag && !r.all.some(function(x){ return x.unit; })) strays.push({ out:true });
      aimEnd();
      if (!T) return;
      if (!shoot && sk.dmg) await showHits(target, r.results, d ? d.hits : []);   // 当たり・外れを判定の順に
      if (!T) return;
      // 行動のあとの語り。ファンブルは「暴発だ。」のあとにダメージロール → 自分にダメージ → 結果の文
      var st = V.story ? call('story', { skill:sk, item:item, actor:u, target:target, results:r.results, hits:d ? d.hits : [] }) : null;
      var text = st && (st.pages.length || st.fumble) ? 'y' : '';
      if (feel && !alive(target)) feel = '';   // 倒れたら手応えの一言は出さない
      if (st && st.pages.length){ await tellPages(feel ? st.pages.concat([feel]) : st.pages); if (!T) return; }
      else if (feel){ await tellPages([feel]); if (!T) return; text = 'y'; }
      if (strays.length){ await tellPages(strays.map(strayText)); if (!T) return; text = 'y'; }   // 流れ弾
      if (ag){ for (var si=0; si<strays.length; si++){ var sx = strays[si].u; if (sx && sx.side==='enemy' && sx !== target && !alive(sx)) await defeat(sx); if (!T) return; } }
      if (!sideAlive('ally')){ nextTurn(); return; }
      if (r.results.some(function(x){ return x.outcome==='fumble'; })){
        var fm = st && st.fumble;
        if (fm && fm.lead){ await tellPages([fm.lead]); if (!T) return; }
        var f = fm ? fm.formula : 1, self = 0;
        if (typeof f === 'number') self = f;
        else { var fr = V.roll ? await call('roll', { formula:String(f), title:'暴発のダメージ', skill:sk.name, cutin:'damage' }) : null; if (!T) return; self = fr ? fr.total : 0; }
        if (!self) self = V.fumble ? (call('fumble', u, sk, item) || 1) : 1;
        u.hp = Math.max(0, u.hp - self); call('damage', u, self, { i:0 }); call('anim', u, u.hp>0 ? 'hit' : 'defeat', { restart:true }); call('update');
        await tellPages([fm ? fm.result(self) : u.name+' は '+self+' のダメージを受けた']); if (!T) return;
      }
      if (!alive(u)){ fell(u); return; }
      if (d && !alive(target)) await defeat(target);
      if (!T) return;
      if (!sideAlive('enemy')){ nextTurn(); return; }
      var msg = '';
      if (!text){ if (item && !item.dmg && r.successes) msg = item.msg || (item.name+'を投げた'); else if (!d) msg = u.name+' の'+sk.name+'は当たらなかった'; }
      backToRing(msg);
    }
    // 射撃シーン（選んだP＝撃てる時間）：狙いの演出 → 命中判定1回（結果でブレが変わる・95〜98弾づまり・99〜100暴発）→ 射撃シーン → 当たった弾ごとにダメージ
    async function shootTurn(u, sk, t){
      T.used = true; T.mode = 'busy'; refreshUndo();   // 技能は1回使った
      var aimed = T.aimT === t; T.aimT = null;
      call('face', u, t); call('anim', u, sk.anim || 'fire');
      await (aimed ? wait(W.next) : call('aim', u, t, 1, sk)); if (!T) return;
      var grade = 'success';   // 命中判定のダイスは無し（弾づまり・暴発も今は無し）。ブレはふつう。技能値が低いほど大きい
      var gun = sk.name.replace(/^射撃\s*/, '');
      var sr = await call('shootScene', u, t, sk, grade); if (!T) return;
      if (!sr){ call('aimEnd', u, t); backToRing(); return; }
      checkpoint();   // 撃った：ここより前には戻れない
      var shots = sr.shots || [], hitList = shots.filter(function(x){ return x.unit; }), fired = sr.fired != null ? sr.fired : shots.length;
      var bd = dist(u, t), fm = sk.dmgBand ? sk.dmgBand[bd <= 3 ? 'near' : bd <= 8 ? 'mid' : 'far'] || sk.dmg : sk.dmg;   // 散弾などは距離でダメージが変わる（遠いと大きく落ちる）
      var d = null;
      if (hitList.length && fm) d = await call('roll', { skill:sk.name, damage:{ formula:fm, hits:hitList.map(function(x, i){ return { hue:R.hues[i % R.hues.length], crit:grade === 'critical' && x.unit === t }; }) }, cutin:'damage',
        shots:shots.map(function(x){ return x.unit ? (x.unit === t ? 'h' : 's') : 'm'; }) });   // カットインに弾の列（当たり・流れ弾・外れ）
      if (!T) return;
      var got = {}, feel = '';
      hitList.forEach(function(x, i){
        var f = x.unit, h = d && d.hits && d.hits[i], dmg = h ? h.total : rollF(fm);
        if (f.side === 'enemy') dmg = Math.max(0, dmg - (f.armor || 0)); else if (G) dmg = G.reduce(f, dmg);
        f.hp = Math.max(0, f.hp - dmg); call('damage', f, dmg, { i:i }); call('anim', f, 'hit', { restart:true });
        got[f.id] = got[f.id] || { u:f, n:0, dmg:0 }; got[f.id].n++; got[f.id].dmg += dmg;
      });
      call('update');
      if (got[t.id] && t.side === 'enemy'){ call('armorHit', u, sk, t); feel = V.armorFeel ? call('armorFeel', u, sk, t, null) || '' : ''; }
      await wait(W.hit); call('aimEnd', u, t); if (!T) return;
      var pages = [];
      if (!fired) pages.push(u.name + ' は、引き金を引けなかった。');
      else {
        var line = u.name + ' は ' + gun + ' を ' + fired + ' 発撃った。' + (sr.reloads ? '（リロード ' + sr.reloads + ' 回）' : '');
        line += '\n' + (got[t.id] ? t.name + ' に ' + got[t.id].n + ' 発命中、' + got[t.id].dmg + ' のダメージ。' + (!alive(t) ? '\n' + t.name + ' を倒した。' : '') : t.name + ' には当たらなかった。');
        pages.push(line);
        Object.keys(got).forEach(function(id){ var x = got[id]; if (x.u === t) return;
          pages.push((x.u.side === 'enemy' ? '弾は ' : '流れ弾が ') + x.u.name + ' に ' + x.n + ' 発当たった！ ' + x.dmg + ' のダメージ' + (!alive(x.u) ? '\n' + x.u.name + (x.u.side === 'enemy' ? ' を倒した' : ' は倒れた') : '')); });
      }
      if (feel && alive(t)) pages.push(feel);
      await tellPages(pages); if (!T) return;
      var ids = Object.keys(got);
      for (var i=0;i<ids.length;i++){ var x = got[ids[i]].u; if (!alive(x) && x !== u){ await defeat(x); if (!T) return; } }
      if (!sideAlive('ally') || !sideAlive('enemy')){ nextTurn(); return; }
      if (!alive(u)){ fell(u); return; }
      backToRing();
    }
    // 語りを出す（語りの窓があればタップで進む。無ければ字幕で少し待つ）
    async function tellPages(pages){
      if (V.tell) return call('tell', pages);
      var t = pages.join('\n'); call('say', t); await wait(Math.min(6000, 1800 + t.length*45));
    }
    // 撃った数だけ銃声（view.shot）。当たった弾の時だけ、相手がダメージの動き＋数字
    async function shots(u, t, results, hits, sk){
      var j = 0, strays = [];
      for (var i=0;i<results.length;i++){
        call('shot', u, t, i);
        if (results[i].success && hits[j]){ var h = hits[j++]; t.hp = Math.max(0, t.hp - h.total);
          call('damage', t, h.total, { crit:h.crit, i:j-1 }); call('anim', t, 'hit', { restart:true }); call('update'); }
        else if (!results[i].success){ call('miss', t, { i:i });   // 外れた弾は銃声と同時に MISS
          if (sk && sk.shoot){ await wait(sk && sk.gap ? Math.min(W.shot, sk.gap) : W.shot); var st = await stray(u, t, sk.dmg); if (!T) return strays; if (st) strays.push(st); } }
        await wait(sk && sk.gap ? Math.min(W.shot, sk.gap) : W.shot);
      }
      await wait(W.hit);
      return strays;
    }
    // 照準のミニゲームのあと：銃声は済んでいるので、弾ごとに当たり（数字）・外れ（MISS）だけ。相手以外に当たった弾はそのキャラにダメージ
    async function gameShots(u, t, all, hits, sk){
      var j = 0, side = [];
      for (var i=0;i<all.length;i++){ var x = all[i];
        if (x.success && x.unit === t && hits[j]){ var h = hits[j++]; t.hp = Math.max(0, t.hp - h.total);
          call('damage', t, h.total, { crit:h.crit, i:j-1 }); call('anim', t, 'hit', { restart:true }); call('update'); }
        else if (x.success && x.unit){ var f = x.unit, dmg = rollF(sk.dmg);
          if (G && f.side==='ally') dmg = G.reduce(f, dmg);
          if (f.side==='enemy' && f.armor) dmg = Math.max(0, dmg - f.armor);
          f.hp = Math.max(0, f.hp - dmg); call('damage', f, dmg, { i:0, from:u, stray:true }); call('anim', f, f.hp>0 ? 'hit' : 'defeat', { restart:true }); call('update');
          side.push({ u:f, dmg:dmg }); }
        else { call('shotMiss', u, x.unit || t, i); call('miss', x.unit || t, { i:i }); }
        await wait(sk && sk.gap ? Math.min(W.shot, sk.gap) : W.shot);
      }
      await wait(W.hit);
      return side;
    }
    async function showHits(t, results, hits){
      var j = 0;
      for (var i=0;i<results.length;i++){
        if (results[i].success && hits[j]){ var h = hits[j++]; t.hp = Math.max(0, t.hp - h.total);
          call('damage', t, h.total, { crit:h.crit, i:i });
          call('anim', t, 'hit', { restart:true }); call('update'); }
        else if (!results[i].success) call('miss', t, { i:i });
        await wait(W.hit);
      }
    }
    async function defeat(t){
      call('say', t.side==='ally' ? t.name+' は倒れた' : t.name+' を倒した');
      await call('defeat', t);
      if (t.side==='enemy'){ var k = units.indexOf(t); if (k>=0) units.splice(k, 1); }
      call('update');
    }
    // 敵の手番：様子見はしない。
    //   銃の敵：動ける範囲で撃てる所（見通し・届く）へ動いて撃つ。物陰の隣を選びやすい。撃った後、残りの歩数で物陰へ寄って隠れる
    //           どこからも撃てなければ、物陰を伝って近づいて隠れる
    //   近接の敵：届く所まで寄って殴る。届かなければ近づく
    //   庇われている味方は庇う人を狙う
    // 敵の手番（部品 EnemyBrain があれば）：味方と同じ行動Pで、Pが残る限り「攻撃できるなら攻撃・できなければ攻撃できる所へ動く」をくり返す
    async function brainTurn(e){
      var range = e.ranged ? (e.range || 8) : R.enemyReach, guard = 0, hits = 0, moved = false;
      var rec = { from:{ c:e.c, r:e.r }, steps:[], shots:[] };   // 振り返り用：どこを通ったか・どこへ撃ったか（view.enemyRecap）
      function sees(p, a){ return hitDist(p, a) <= range && (!e.ranged || !V.canSee || V.canSee(p, a)); }
      function shield(a){ return (G && G.coverOf(units, a)) || a; }   // 庇っている味方がいれば、その味方が受ける
      function cover(p){ return !!(V.nextToCover && call('nextToCover', { c:p.c, r:p.r, side:e.side })); }
      while (T && alive(e) && sideAlive('ally') && guard++ < 10){
        var foes = units.filter(function(a){ return a.side==='ally' && alive(a); });
        var act = EnemyBrain.next({ me:e, pts:T.pts, atkP:R.enemyAtkP, foes:foes, dist:dist,
          cells:function(P){ return cellsP(e, P).filter(function(o){ return o.path.length; }); },
          canHit:function(p, f){ return sees(p, shield(f)); },
          score:e.ranged ? function(p, f){ return (cover(p) ? 0 : 3) + (onLine({ c:p.c, r:p.r, side:e.side, id:e.id }, shield(f)).length ? 6 : 0); } : null });
        if (act.kind === 'end') break;
        if (act.kind === 'move'){
          var cl = act.cell;
          if (V.movePreview){   // 動く前に、行き先の下見と動ける範囲を少し見せる
            if (V.enemyRange) call('enemyRange', e, reachOf(e));
            call('movePreview', e, cl.path, cl.cost, T.pts, null, { auto:true });
            await wait(R.previewShow); if (!T) return;
            if (V.enemyRange) call('enemyRange', null);
          }
          T.pts -= cl.cost; moved = true; rec.steps.push(cl.path.map(function(q){ return [q[0], q[1]]; }));
          await walk(e, cl.path); if (!T) return;   // 見せた道は消さず、その上を歩く
          if (V.movePreview) call('movePreview', null);
          if (!alive(e)){ fell(e); return; }
          continue;
        }
        var t = shield(act.target);
        call('face', e, t); await wait(moved && !hits ? W.enemyPrep : W.next); if (!T) return;
        T.pts -= R.enemyAtkP; hits++; if (e.ranged) rec.shots.push({ from:{ c:e.c, r:e.r }, to:{ c:t.c, r:t.r } });
        await attackGo(e, t); if (!T) return;
      }
      if (!T) return; if (!alive(e)){ fell(e); return; }
      var hm = '';
      if (e.ranged && G && cover(e)){ G.set(e, 'hide'); call('stance', e, 'hide'); hm = e.name + ' は物陰に身を隠した'; }
      if (!hits) call('say', moved ? e.name + ' は距離を詰めた' + (hm ? '\n' + hm : '') : e.name + ' は様子をうかがっている');
      else if (hm) call('say', hm);
      call('update');
      var recap = V.enemyRecap && (rec.steps.length || rec.shots.length) ? call('enemyRecap', e, rec) : null;   // 動いた道・撃った軌跡を真上から見せ、タップで次へ
      if (recap && recap.then){ await recap; if (!T) return; setTimeout(endTurn, W.next); return; }
      setTimeout(endTurn, hits && !hm ? W.next : W.enemyEnd);
    }
    // 行動Pで行ける所（今いる所も含む）：[{ c, r, path, cost }]。ページの view.routes(u, P) があれば一度で調べる
    function cellsP(e, P){
      if (V.routes) return [{ c:e.c, r:e.r, path:[], cost:0 }].concat(call('routes', e, P) || []);
      var out = [{ c:e.c, r:e.r, path:[], cost:0 }];
      for (var dx=-P; dx<=P; dx++) for (var dy=-P; dy<=P; dy++){ if (!dx && !dy) continue;
        var c = e.c+dx, r = e.r+dy; if (call('blocked', c, r) || call('unitAt', c, r)) continue;
        var p = call('path', e, c, r); if (!p || !p.length) continue;
        var cost = V.pathCost ? call('pathCost', e, p) : p.length * R.moveCost; if (cost <= P) out.push({ c:c, r:r, path:p, cost:cost }); }
      return out;
    }
    function enemyTurn(e){
      if (!T) return;
      if (window.EnemyBrain) return brainTurn(e);
      var foes = units.filter(function(a){ return a.side==='ally' && alive(a); });
      if (!foes.length){ endTurn(); return; }
      var range = e.ranged ? (e.range || 8) : R.enemyReach, steps = R.enemyStep;
      function sees(p, a){ return hitDist(p, a) <= range && (!e.ranged || !V.canSee || V.canSee(p, a)); }
      function pick(p){ var b = null, bd = 1e9; foes.forEach(function(a){ var t = (G && G.coverOf(units, a)) || a; if (!sees(p, t)) return; var dd = hitDist(p, t); if (dd < bd){ bd = dd; b = t; } }); return b; }
      function nearFoe(p){ var b = null, bd = 1e9; foes.forEach(function(a){ var dd = dist(p, a); if (dd < bd){ bd = dd; b = a; } }); return b; }
      function cover(p){ return !!(V.nextToCover && call('nextToCover', { c:p.c, r:p.r, side:e.side })); }
      function cells(n){ return cellsOf(e, n); }
      function go(o){ return o.path.length ? walk(e, o.path) : Promise.resolve(); }
      // 物陰に隠れる（隣に物陰が無ければ、残りの歩数で物陰の隣へ寄ってから）
      async function hide(left){
        if (!T || !alive(e) || !e.ranged || !G) return '';
        if (!cover(e) && left > 0){ var cs = cells(left).filter(function(o){ return o.path.length && cover(o); });
          var f = nearFoe(e); cs.sort(function(a, b){ return a.path.length - b.path.length || (f ? dist(b, f) - dist(a, f) : 0); });
          if (cs[0]){ await go(cs[0]); if (!T || !alive(e)) return ''; } }
        if (!cover(e)) return '';
        G.set(e, 'hide'); call('stance', e, 'hide'); return e.name + ' は物陰に身を隠した';
      }
      (async function(){
        if (V.enemyRange){ call('enemyRange', e, reachOf(e)); await wait(R.rangeShow); if (!T) return; call('enemyRange', null); }   // 動く前に、動ける範囲を少し見せる
        var cs = cells(steps), moved = 0, target = null;
        if (e.ranged){
          var opts = cs.map(function(o){ return { o:o, t:pick(o) }; }).filter(function(x){ return x.t; });
          if (opts.length){
            function sc(x){ return (cover(x.o) ? 0 : 3) + x.o.path.length + (onLine({ c:x.o.c, r:x.o.r, side:e.side, id:e.id }, x.t).length ? 6 : 0); }   // 物陰の隣・動きが少ない・仲間が射線に入らない所
            opts.sort(function(a, b){ return sc(a) - sc(b); });
            await go(opts[0].o); moved = opts[0].o.path.length; target = opts[0].t;
          } else {   // 撃てる所が無い：物陰を伝って近づく
            var f = nearFoe(e); cs.sort(function(a, b){ return (dist(a, f)*2 + (cover(a) ? 0 : 3)) - (dist(b, f)*2 + (cover(b) ? 0 : 3)); });
            await go(cs[0]); if (!T) return; if (!alive(e)){ fell(e); return; }
            var hm = await hide(0); if (!T) return;
            call('say', e.name + ' は距離を詰めた' + (hm ? '\n' + hm : '')); call('update'); setTimeout(endTurn, W.enemyEnd); return;
          }
        } else {
          target = pick(e);
          if (!target){   // 届く所まで寄る（届かなければ近づく）
            var f2 = nearFoe(e), reach = cs.filter(function(o){ return pick(o); });
            var list = reach.length ? reach : cs; list.sort(function(a, b){ return (reach.length ? a.path.length - b.path.length : 0) || dist(a, f2) - dist(b, f2); });
            await go(list[0]); moved = list[0].path.length; target = pick(e);
          }
          if (!target){ if (!T) return; if (!alive(e)){ fell(e); return; } call('say', e.name + ' は距離を詰めた'); call('update'); setTimeout(endTurn, W.enemyEnd); return; }
        }
        if (!T) return; if (!alive(e)){ fell(e); return; }
        call('face', e, target); if (moved) await wait(W.enemyPrep); if (!T) return;
        await attackGo(e, target); if (!T) return;
        var hm2 = await hide(steps - moved); if (!T) return;
        if (hm2) call('say', hm2);
        call('update'); setTimeout(endTurn, hm2 ? W.enemyEnd : W.next);
      })();
    }
    // 動ける所（今いる所も含む）：[{ c, r, path }]
    function cellsOf(e, n){ var out = [{ c:e.c, r:e.r, path:[] }];
      for (var dx=-n; dx<=n; dx++) for (var dy=-n; dy<=n; dy++){ if (!dx && !dy) continue;
        var c = e.c+dx, r = e.r+dy; if (call('blocked', c, r) || call('unitAt', c, r)) continue;
        var p = call('path', e, c, r); if (p && p.length && p.length <= n) out.push({ c:c, r:r, path:p }); }
      return out; }
    function reachOf(e){ return (e.side==='enemy' && !window.EnemyBrain ? cellsOf(e, R.enemyStep) : cellsP(e, T && T.cur===e ? T.pts : ptsOf(e))).map(function(o){ return [o.c, o.r]; }); }
    // ===== 戻す =====
    function pushUndo(){ if (!T) return; T.undo.push({ pts:T.pts, used:T.used, shots:Object.assign({}, T.shots), us:units.filter(alive).map(function(u){ return { u:u, c:u.c, r:u.r, hp:u.hp, st:u.stance || null }; }) }); }
    function checkpoint(){ if (!T) return; T.undo = []; refreshUndo(); }
    function canUndo(){ return !!(T && T.cur && T.cur.side==='ally' && T.undo && T.undo.length && ['ring', 'idle', 'move'].indexOf(T.mode) >= 0); }
    function refreshUndo(){ call('undoBtn', canUndo(), T && T.undo ? T.undo.length : 0); }
    function undo(){
      if (!canUndo()) return false;
      var s = T.undo.pop(); T.mode = 'undo';
      if (T.ring){ var rg = T.ring; T.ring = null; try{ rg.close(); }catch(_){} }
      call('bar', null); call('grid', false);
      s.us.forEach(function(o){ var u = o.u; if (units.indexOf(u) < 0) return;
        var moved = u.c !== o.c || u.r !== o.r; u.c = o.c; u.r = o.r; u.hp = o.hp;
        if ((u.stance || null) !== o.st){ if (G){ if (o.st) G.set(u, o.st); else G.clear(u); } else u.stance = o.st; call('stance', u, o.st); }
        if (moved) call('place', u); });
      T.pts = s.pts; T.used = s.used; T.shots = s.shots || {}; call('update'); call('cam', 'turn'); call('say', '一つ前に戻した（残り'+T.pts+'P）');
      T.mode = ''; refreshUndo(); setTimeout(openRing, W.back); return true;
    }
    // 敵の攻撃。遠距離：構える（view.enemyAim：狙いの演出・ひとこと）→ 簡易ダイス（view.enemyRoll）→ 銃声（view.shot）と同時にダメージか MISS
    //   外れた時、射線上に敵の仲間がいれば流れ弾の判定。近接：動きのあと少しして当たり外れ
    async function attackGo(e, best){
      var d = 1 + (Math.random()*100|0), hitOk = d <= R.enemyHit, gun = e.ranged && V.enemyAim, line = e.ranged ? onLine(e, best) : [];
      call('enemyWeapon', e);   // 使った武器は図鑑に残る
      if (gun){
        await call('enemyAim', e, best, line); if (!T) return;
        if (V.enemyRoll){ await call('enemyRoll', e, best, d, hitOk); if (!T) return; }
        call('shot', e, best, 0);
      } else { call('anim', e, e.ranged ? 'fire' : 'slash'); await wait(W.enemyHit); if (!T) return; }
      var fin = function(){ if (gun) call('enemyAimEnd', e, best); };
      var sk = { id:e.ranged ? 'enemyGun' : 'enemy' };
      if (hitOk){
        var raw = 1 + (Math.random()*R.enemyDmg|0), dmg = G ? G.reduce(best, raw) : raw;
        best.hp = Math.max(0, best.hp - dmg);
        call('damage', best, dmg, { i:0, from:e }); call('anim', best, best.hp>0 ? 'hit' : 'defeat', { restart:true });
        var how = best.stance==='cover' ? '（庇って半分）' : best.stance==='defend' ? '（防御で半分）' : '';
        var txt = V.story ? call('story', { skill:sk, actor:e, target:best, results:[{ success:true, outcome:'success' }], hits:[{ total:dmg }] }) : '';
        if (gun) await wait(W.hit); if (!T) return; fin(); call('update');
        if (txt && V.tell){ var pg = txt.pages.slice(); if (how || best.hp<=0) pg[pg.length-1] += how + (best.hp<=0 ? '\n'+best.name+' は倒れた' : ''); await call('tell', pg); return; }
        if (txt) txt = txt.pages.join('\n');
        call('say', txt ? txt + how + (best.hp<=0 ? '\n'+best.name+' は倒れた' : '') : e.name+' の'+(e.ranged ? '射撃' : '攻撃')+'！ '+best.name+' に '+dmg+' のダメージ'+how + (best.hp<=0 ? '\n'+best.name+' は倒れた' : ''));
        await wait(W.enemyEnd);
      } else {
        call('anim', best, 'afraid', { restart:true }); call('miss', best, { i:0 });
        var tx2 = V.story ? call('story', { skill:sk, actor:e, target:best, results:[{ success:false, outcome:'fail' }], hits:[] }) : '';
        if (gun) await wait(W.hit); if (!T) return;
        var st = e.ranged ? await stray(e, best, '1D' + R.enemyDmg) : null; if (!T) return;   // 流れ弾
        fin();
        var pages = tx2 ? tx2.pages.slice() : [e.name+' の'+(e.ranged ? '射撃' : '攻撃')+'は外れた'];
        if (st) pages.push(strayText(st));
        await tellPages(pages);
      }
    }
    // 射線の上にいる、撃つ人の仲間（撃つ人→相手の線から ffWidth マス以内、二人のあいだ。撃つ人に近い順）
    function onLine(a, t){
      var dx = t.c - a.c, dy = t.r - a.r, L2 = dx*dx + dy*dy; if (!L2) return [];
      return units.filter(function(u){ return u!==a && u.id!==a.id && u!==t && alive(u) && u.side===a.side; }).map(function(u){
        var k = ((u.c-a.c)*dx + (u.r-a.r)*dy)/L2, px = a.c + dx*k - u.c, py = a.r + dy*k - u.r; return { u:u, k:k, d:Math.sqrt(px*px + py*py) }; })
        .filter(function(o){ return o.k > 0 && o.k < 1 && o.d <= R.ffWidth; }).sort(function(x, y){ return x.k - y.k; }).map(function(o){ return o.u; });
    }
    function lineWarn(list){ return list.length ? '⚠ 射線上に味方がいます。外れた場合、味方に当たるおそれがあります。' : ''; }
    function rollF(f){ var t = 0; String(f || '1D3').toUpperCase().replace(/\s/g, '').split('+').forEach(function(p){ var m = p.match(/^(\d*)D(\d+)$/); if (m){ for (var i=0;i<(+m[1]||1);i++) t += 1 + (Math.random()*(+m[2])|0); } else if (/^\d+$/.test(p)) t += +p; }); return Math.max(1, t); }
    // 外れた弾が、射線上の仲間に当たるか（view.ffRoll で簡易ダイスを見せる）。当たれば { u, dmg }
    async function stray(a, t, formula){
      var list = onLine(a, t); if (!list.length) return null;
      var f = list[0], d = 1 + (Math.random()*100|0), hit = d <= R.ffChance;
      if (V.ffRoll){ await call('ffRoll', a, f, d, hit); if (!T) return null; }
      if (!hit) return null;
      var dmg = G ? G.reduce(f, rollF(formula)) : rollF(formula); f.hp = Math.max(0, f.hp - dmg);
      call('damage', f, dmg, { i:0, from:a, stray:true }); call('anim', f, f.hp>0 ? 'hit' : 'defeat', { restart:true }); call('update');
      await wait(W.hit);
      return { u:f, dmg:dmg };
    }
    function strayText(st){ if (st.out) return '照準から外れていた。弾はむなしく空を切った。'; return (st.u.side==='enemy' ? '弾は ' : '流れ弾が ') + st.u.name + ' に当たった！ ' + st.dmg + ' のダメージ' + (st.u.hp<=0 ? '\n' + st.u.name + (st.u.side==='enemy' ? ' を倒した' : ' は倒れた') : ''); }

    return { start:start, stop:stop, tap:tap, reopen:function(){ if (T && T.mode==='idle') openRing(); },
      cancel:function(){ if (T && (T.mode==='move' || T.mode==='target' || T.mode==='area')) backToRing(); },
      back:function(){   // 狙い（撃つボタン・円）を出した状態から1つ戻る：敵（マス）を選び直せる。戻したら true
        if (!T) return false;
        if (T.mode==='target' && T.fireT){ call('fireButton', null); T.fireT = null; if (T.aimT){ T.aimT = null; call('aimEnd'); } call('cam', 'target'); call('say', T.pend && T.pend.s.study ? T.pend.s.name+'：調べる敵を押す' : '狙う敵を押す'); return true; }
        if (T.mode==='area' && T.areaC){ call('fireButton', null); T.areaC = null; call('cam', 'target'); call('say', T.pend.s.name+'：調べるマスを押す'); return true; }
        return false; },
      state:function(){ return T ? { round:T.round, cur:T.cur, pts:T.pts, mode:T.mode, armed:!!(T.fireT || T.areaC), shoot:!!(T.pend && T.pend.s.shoot), arc:!!(T.pend && T.pend.s.throw) } : null; },
      alive:alive, ptsOf:ptsOf, undo:undo, canUndo:canUndo, checkpoint:checkpoint, reach:reachOf };
  }

  window.BattleTurns = { VERSION:VERSION, DEFAULTS:DEFAULTS, ACTIONS:ACTIONS, create:create };
})();
