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
//       cam('turn'|'target')          画角（手番のキャラ／狙う時は引いて敵まで見せる）
//       openRing(u, actions, P, pick, close) → { close() }   行動の輪
//       openSkills(u, skills, P, pick(sk, 回数), close)       技能表
//       path(u, c, r) → [[c,r],...] / null    道   blocked(c, r)   unitAt(c, r) → u
//       walk(u, path) → Promise       道にそって動かす（終わったら部品が u.c・u.r を最後のマスにする。飛び降りのダメージで u.hp を減らしてもよい）
//       pathCost(u, path) → 行動P     道の行動P（無ければ 1マス moveCost）
//       confirmMove(u, path, P, 残りP) → { path, cost } / null / Promise   動く前に確かめる（飛び降りるか聞くなど。null でやめる）
//       face(u, 相手)  anim(u, 名前, opt)  canSee(u, 相手) → true/false（見通し）
//       nextToCover(u) → true/false   障害物の隣か（行動の輪が「隠れる」か「防御」かになる）
//       stance(u, 構え|null)          構えの見せ方（しゃがむ・印）。構えの決まりは部品 GuardRules
//     view.aim(撃つ人, 相手, 回数) → Promise（狙いの演出）・view.aimEnd()・view.shot(撃つ人, 相手, 何発目) があれば、遠距離（shoot）は
//       狙いの演出 → ダイス → 撃った数だけ shot、当たった弾だけ damage と被弾の動き、の順になる
//     投擲（技能に throw:true）：技能を選ぶと view.openItems(u, 回数, pick(品物), close) で投げる物を選ばせる → 狙う敵を押す（見通しが要る・点線は山なり）
//       → 品物の dmg でダメージ。dmg が無い物（発煙筒など）は品物の msg を出すだけ。view.throwAt(u, t, 品物, 何個目) → Promise（飛ぶ動き）、view.useItem(u, 品物, 回数)（持ち数を減らす）
//     敵に ranged:true, range:マス を付けると撃ってくる（見通しが要る）
//       view.enemyAim(敵, 相手) → Promise（構える・狙いの演出）・view.enemyRoll(敵, 相手, 出目, 当たり) → Promise（簡易ダイス）・view.enemyAimEnd(敵, 相手) があれば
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
// 技能は種類を問わず1手番に1回だけ。skills に multi:true（銃など連射できるもの）を付けると、その1回で回数（発数）を選べる。
//   bt.start()  bt.stop()  bt.tap(c, r, u)  bt.reopen()  bt.cancel()  bt.state() → { round, cur, pts, mode } / null
(function(){
  var VERSION = '1.19.0';

  // 数値はここに集める（仮の数値。あとでルールの部品へ）
  var DEFAULTS = {
    moveCost: 1,        // 1マス動く行動P
    ptsBase: 30, ptsDiv: 10,   // 行動P＝（DEX＋ptsBase）÷ptsDiv（切り捨て）
    allyDex: 50, enemyDex: 40, // DEX が無い時
    enemyStep: 3,       // 敵が1手番に動くマス
    enemyReach: 1,      // 敵が殴れる距離（マス）
    enemyHit: 45,       // 敵の命中（%）
    enemyDmg: 4,        // 敵のダメージ（1〜この数）
    hues: [0, 150, 215, 280, 95, 330],   // 連続の判定のダイスの色
    wait: { ring:900, enemy:1100, next:400, back:350, aim:500, hit:380, shot:300, end:900, enemyEnd:1400, enemyPrep:900, enemyHit:750 }   // enemyPrep＝敵が動いてから攻撃までの間、enemyHit＝攻撃の動きから当たるまで   // 間（ミリ秒）
  };
  var ACTIONS = [
    { id:'move',  label:'移動',   icon:'move',  cost:DEFAULTS.moveCost },
    { id:'skill', label:'技能',   icon:'skill', cost:3 },
    { id:'item',  label:'アイテム', icon:'item' },
    { id:'stance', label:'防御', icon:'guard' },   // 開くたびに 隠れる／防御［防御・庇う］ に置きかわる（部品 GuardRules）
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
    function ptsOf(u){ return Math.floor((dexOf(u) + R.ptsBase) / R.ptsDiv); }
    function alive(u){ return u.hp > 0; }
    function sideAlive(sd){ return units.some(function(u){ return u.side===sd && alive(u); }); }
    function dist(a, b){ return Math.max(Math.abs(a.c-b.c), Math.abs(a.r-b.r)); }
    var G = window.GuardRules;
    function hitDist(a, t){ return G ? G.hitDist(a, t) : dist(a, t); }
    function actionsFor(u){ return actions.map(function(it){ if (it.id==='skill' && T && T.used) return Object.assign({}, it, { off:true });   // 技能は1手番に1回：使ったら押せない
      return it.id==='stance' && G ? G.items(!!call('nextToCover', u)) : it; }); }

    function start(){
      if (T || !sideAlive('ally') || !sideAlive('enemy')) return;
      T = { round:0, order:[], i:0, cur:null, pts:0, mode:'', ring:null, pend:null };
      nextTurn();
    }
    function stop(){ if (!T) return; if (T.ring){ try{ T.ring.close(); }catch(_){} } call('fireButton', null); T = null; call('bar', null); call('grid', false); }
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
      T.cur = u; T.pts = ptsOf(u); T.mode = ''; T.pend = null; T.used = false;
      if (u.stance && G){ G.clear(u); call('stance', u, null); }   // 構えは次の自分の手番まで
      call('cam', 'turn'); call('turn', u, T.round);
      call('say', (T.round>1 && T.i===0 ? '第'+T.round+'巡\n' : '') + u.name + ' の手番');
      if (u.side==='ally') setTimeout(openRing, W.ring);
      else setTimeout(function(){ enemyTurn(u); }, W.enemy);
    }
    function endTurn(){
      if (!T) return;
      if (T.ring){ try{ T.ring.close(); }catch(_){} T.ring = null; }
      call('bar', null); call('grid', false);
      T.i++; setTimeout(nextTurn, W.next);
    }
    function openRing(){
      if (!T || !T.cur || T.ring || T.cur.side!=='ally') return;
      T.mode = 'ring'; call('bar', null); call('grid', false);
      T.ring = call('openRing', T.cur, actionsFor(T.cur), T.pts,
        function(it){ T.ring = null; doAction(it); },
        function(){ T.ring = null; T.mode = 'idle'; call('bar', 'ring'); call('say', 'キャラを押すか「行動の輪」で、もう一度開く'); });
    }
    function backToRing(msg){
      if (!T) return; call('fireButton', null); T.fireT = null; if (T.aimT){ T.aimT = null; call('aimEnd'); } T.mode = ''; T.pend = null; call('bar', null); call('grid', false); call('cam', 'turn');
      if (msg) call('say', msg);
      if (T.pts <= 0){ call('say', T.cur.name+' は行動Pを使い切った'); setTimeout(endTurn, W.end); return; }
      setTimeout(openRing, W.back);
    }
    function doAction(it){
      var u = T.cur;
      if (it.id==='move'){ T.mode = 'move'; call('bar', 'cancel'); call('grid', true); call('say', 'どこへ動く？（残り'+T.pts+'P）'); return; }
      if (it.id==='skill'){
        T.mode = 'skill';
        call('openSkills', u, skills.map(function(s){ var h = s.ammo ? call('ammoOf', u, s) : null, o = Object.assign({}, s);
            if (!s.multi) o.max = 1;
            if (T.used) o.usable = false;   // 技能は種類を問わず1手番に1回
            if (h != null){ o.max = Math.min(o.max || h, h); if (h < 1) o.usable = false; }
            return o; }), T.pts,
          function(sk, n){
            if (sk.throw && V.openItems){ T.mode = 'item'; call('openItems', u, n, function(item){ T.mode = 'target'; T.pend = { s:Object.assign({}, sk, { dmg:item.dmg || '', name:sk.name+'（'+item.name+'）' }), n:n, item:item }; call('bar', 'cancel'); call('grid', true); call('cam', 'target'); call('say', item.name+'を投げる：狙う敵を押す'); }, function(){ backToRing(); }); return; }
            if (sk.dmg){ T.mode = 'target'; T.pend = { s:sk, n:n }; call('bar', 'cancel'); call('grid', true); call('cam', 'target'); call('say', sk.name+'×'+n+'：狙う敵を押す'); } else useSkill(u, sk, n, null); },
          function(){ backToRing(); });
        return;
      }
      if (it.id==='item'){ backToRing('アイテムはまだ使えない'); return; }
      if (it.id==='hide' || it.id==='defend' || it.id==='cover'){
        var need = G ? G.DEFAULTS.cost : 2;
        if (T.pts < need){ backToRing('行動Pが足りない（'+need+'P いる）'); return; }
        T.pts -= need; T.mode = 'busy'; G.set(u, it.id); call('stance', u, it.id); call('update');
        tellPages([u.name+' は'+({ hide:'物陰にしゃがんだ', defend:'防御の構えをとった', cover:'仲間を庇う構えをとった（まわり3×3）' })[it.id]+'\n（次の手番まで）']).then(function(){ if (T) setTimeout(endTurn, W.next); }); return;
      }
      if (it.id==='end'){ call('say', u.name+' はターンを終えた'); endTurn(); return; }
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
        var cost = V.pathCost ? call('pathCost', u, path) : path.length * R.moveCost;
        if (cost > T.pts){ call('say', '行動Pが足りない（'+cost+'P いる・残り'+T.pts+'P）'); return; }
        T.mode = 'ask';
        Promise.resolve(V.confirmMove ? call('confirmMove', u, path, cost, T.pts) : { path:path, cost:cost }).then(function(m){
          if (!T || T.cur!==u) return;
          if (!m){ T.mode = 'move'; call('say', 'どこへ動く？（残り'+T.pts+'P）'); return; }
          if (m.cost > T.pts){ T.mode = 'move'; call('say', '行動Pが足りない（'+m.cost+'P いる・残り'+T.pts+'P）'); return; }
          T.pts -= m.cost; T.mode = 'busy'; call('bar', null); call('grid', false);
          walk(u, m.path).then(function(){ if (!alive(u)){ fell(u); return; } backToRing(); });
        });
        return;
      }
      if (T.mode==='target'){
        if (t===u){ backToRing(); return; }
        if (!t || t.side!=='enemy' || !alive(t)){ call('say', '狙う敵を押す'); return; }
        var pd = T.pend;
        if ((pd.s.shoot || pd.s.throw) && V.canSee && !V.canSee(u, t, pd.s)){ call('say', 'あいだに物があって狙えない'); return; }
        // 撃つボタンがある時：敵を押すと狙い（銃は狙いの演出）とボタンが出る。ボタンを押すとダイスへ。ほかの敵を押すと狙い直し
        if ((pd.s.shoot || pd.s.throw) && V.fireButton){
          if (T.fireT === t) return;
          T.fireT = t; call('face', u, t);
          if ((pd.s.shoot || pd.s.throw) && V.aim){ T.aimT = t; call('aim', u, t, pd.n, pd.s); }   // 投擲も狙いの演出（山なりの点線）
          call('fireButton', u, pd.s, pd.n, pd.item, function(){
            if (!T || T.mode!=='target' || T.fireT!==t) return;
            call('fireButton', null); T.fireT = null; call('bar', null); call('grid', false); useSkill(u, pd.s, pd.n, t, pd.item); });
          var md = V.aimMod ? call('aimMod', u, t, pd.s) : null, mt = md && md.note.length ? '（'+md.note.join('・')+' → '+clampRate(pd.s.rate + md.rate)+'%）' : '';
          call('say', t.name+' を狙っている'+mt+(pd.s.throw ? '\nボタンで投げる（ほかの敵を押すと狙い直す）' : '\nボタンで撃つ（ほかの敵を押すと狙い直す）')); return;
        }
        // 狙いで一旦止まる演出（view.aimHold() が true）：1回目は狙うだけ（ほかの敵を押せば狙い直し）、同じ敵をもう一度押すと撃つ
        if (pd.s.shoot && V.aim && V.aimHold && V.aimHold() && T.aimT !== t){ T.aimT = t; call('face', u, t); call('aim', u, t, pd.n); call('say', t.name+' を狙っている\nもう一度押すと撃つ（ほかの敵を押すと狙い直す）'); return; }
        call('bar', null); call('grid', false); useSkill(u, pd.s, pd.n, t, pd.item);
      }
    }
    // 移動中に倒れた（飛び降りのダメージなど）
    function fell(u){
      if (!T) return; call('update');
      defeat(u).then(function(){ if (!T) return; if (!sideAlive('enemy') || !sideAlive('ally')){ nextTurn(); return; } endTurn(); });
    }
    function walk(u, path){
      return Promise.resolve(call('walk', u, path)).then(function(){ var p = path[path.length-1]; u.c = p[0]; u.r = p[1]; });
    }
    // 技能を使う：判定を回数ぶん一度に → 成功した分のダメージを一度に → 頭上に数字
    async function useSkill(u, sk, n, target, item){
      T.used = true;   // 技能は種類を問わず1手番に1回（連射できる物は、その1回で発数を選ぶ）
      T.mode = 'busy'; T.pts -= (sk.cost||0) * n;
      var shoot = !!(target && sk.shoot && V.aim), aimer = !!(target && (sk.shoot || sk.throw) && V.aim);   // 遠距離：狙いの演出 → ダイス → 撃った数だけ銃声、当たった分だけ被弾
      var aimed = T.aimT === target; T.aimT = null;   // 一旦止まる演出で、もう狙い終わっている
      if (sk.ammo) call('useAmmo', u, sk, n);
      if (item) call('useItem', u, item, n);   // 投げる物は使った時点で減る
      if (target){ call('face', u, target); call('anim', u, sk.anim || 'slash'); await (aimer ? (aimed ? wait(W.next) : call('aim', u, target, n, sk)) : wait(W.aim)); }
      function aimEnd(){ if (aimer) call('aimEnd', u, target); }
      // 狙いの補正（view.aimMod）：距離・高さで成功率に ±、投擲は高い所からダメージに ＋
      var md = target && (sk.shoot || sk.throw) && V.aimMod ? call('aimMod', u, target, sk) : null;
      if (md){ sk = Object.assign({}, sk, { rate:clampRate(sk.rate + md.rate) }); if (md.dmg && sk.dmg) sk.dmg = sk.dmg + '+' + md.dmg; }
      var checks = []; for (var i=0;i<n;i++) checks.push({ target:sk.rate, hue:R.hues[i % R.hues.length] });
      var r = await call('roll', { skill:sk.name, checks:checks, cutin:target ? 'hit' : true });   // 攻撃は「命中判定」のカットイン
      if (!T) return;
      if (!r){ aimEnd(); backToRing(); return; }
      var hits = r.results.filter(function(x){ return x.success; }).map(function(x){ return { hue:x.hue, crit:x.outcome==='critical' }; });
      var d = null;
      if (target && sk.dmg && hits.length) d = await call('roll', { skill:sk.name, damage:{ formula:sk.dmg, hits:hits }, cutin:'damage' });
      if (!T) return;
      if (!target){ backToRing(sk.name+'：'+r.successes+'/'+n+' 成功'); return; }
      if (item && V.throwAt){ for (var ti=0; ti<n; ti++) await call('throwAt', u, target, item, ti); }
      if (shoot) await shots(u, target, r.results, d ? d.hits : []);
      aimEnd();
      if (!T) return;
      if (!shoot && sk.dmg) await showHits(target, r.results, d ? d.hits : []);   // 当たり・外れを判定の順に
      if (!T) return;
      // 行動のあとの語り。ファンブルは「暴発だ。」のあとにダメージロール → 自分にダメージ → 結果の文
      var st = V.story ? call('story', { skill:sk, item:item, actor:u, target:target, results:r.results, hits:d ? d.hits : [] }) : null;
      var text = st && (st.pages.length || st.fumble) ? 'y' : '';
      if (st && st.pages.length){ await tellPages(st.pages); if (!T) return; }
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
    // 語りを出す（語りの窓があればタップで進む。無ければ字幕で少し待つ）
    async function tellPages(pages){
      if (V.tell) return call('tell', pages);
      var t = pages.join('\n'); call('say', t); await wait(Math.min(6000, 1800 + t.length*45));
    }
    // 撃った数だけ銃声（view.shot）。当たった弾の時だけ、相手がダメージの動き＋数字
    async function shots(u, t, results, hits){
      var j = 0;
      for (var i=0;i<results.length;i++){
        call('shot', u, t, i);
        if (results[i].success && hits[j]){ var h = hits[j++]; t.hp = Math.max(0, t.hp - h.total);
          call('damage', t, h.total, { crit:h.crit, i:j-1 }); call('anim', t, 'hit', { restart:true }); call('update'); }
        else if (!results[i].success) call('miss', t, { i:i });   // 外れた弾は銃声と同時に MISS
        await wait(W.shot);
      }
      await wait(W.hit);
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
    // 敵の手番（仮）：一番近い味方へ近づき、届けば殴る（ranged の敵は見通しがあれば撃つ）。庇われている味方は庇う人を狙う
    function enemyTurn(e){
      if (!T) return;
      var best = null, bd = 1e9;
      units.forEach(function(a){ if (a.side!=='ally' || !alive(a)) return; var dd = hitDist(e, a); if (dd < bd){ bd = dd; best = a; } });
      if (!best){ endTurn(); return; }
      var cov = G && G.coverOf(units, best); if (cov) best = cov;
      var range = e.ranged ? (e.range || 8) : R.enemyReach;
      function can(){ return hitDist(e, best) <= range && (!e.ranged || !V.canSee || V.canSee(e, best)); }
      function attack(){
        if (!T) return;
        if (!can()){ tellPages([e.name+' は様子をうかがっている' + (e.ranged && best.stance==='hide' ? '\n（'+best.name+' は物陰に隠れている）' : '')]).then(function(){ if (T) setTimeout(endTurn, W.next); }); return; }   // 語りの窓（タップで進む）
        attackGo();
      }
      // 遠距離の敵：構える（view.enemyAim：狙いの演出・ひとこと）→ 簡易ダイス（view.enemyRoll）→ 銃声（view.shot）と同時にダメージか MISS
      // 近接の敵：今まで通り、動きのあと少しして当たり外れ
      async function attackGo(){
        call('face', e, best);
        var d = 1 + (Math.random()*100|0), hitOk = d <= R.enemyHit, gun = e.ranged && V.enemyAim;
        if (gun){
          await call('enemyAim', e, best); if (!T) return;
          if (V.enemyRoll){ await call('enemyRoll', e, best, d, hitOk); if (!T) return; }
          call('shot', e, best, 0);
        } else { call('anim', e, e.ranged ? 'fire' : 'slash'); await wait(W.enemyHit); if (!T) return; }
        var fin = function(){ if (gun) call('enemyAimEnd', e, best); };
        if (hitOk){
          var raw = 1 + (Math.random()*R.enemyDmg|0), dmg = G ? G.reduce(best, raw) : raw;
          best.hp = Math.max(0, best.hp - dmg);
          call('damage', best, dmg, { i:0, from:e }); call('anim', best, best.hp>0 ? 'hit' : 'defeat', { restart:true });
          var how = best.stance==='cover' ? '（庇って半分）' : best.stance==='defend' ? '（防御で半分）' : '';
          var txt = V.story ? call('story', { skill:{ id:e.ranged ? 'enemyGun' : 'enemy' }, actor:e, target:best, results:[{ success:true, outcome:'success' }], hits:[{ total:dmg }] }) : '';
          if (gun) await wait(W.hit); if (!T) return; fin();
          if (txt && V.tell){ call('update'); var pg = txt.pages.slice(); if (how || best.hp<=0) pg[pg.length-1] += how + (best.hp<=0 ? '\n'+best.name+' は倒れた' : ''); await call('tell', pg); if (T) setTimeout(endTurn, W.next); return; }
          if (txt) txt = txt.pages.join('\n');
          call('say', txt ? txt + how + (best.hp<=0 ? '\n'+best.name+' は倒れた' : '') : e.name+' の'+(e.ranged ? '射撃' : '攻撃')+'！ '+best.name+' に '+dmg+' のダメージ'+how + (best.hp<=0 ? '\n'+best.name+' は倒れた' : ''));
        } else { call('anim', best, 'afraid', { restart:true }); call('miss', best, { i:0 }); var tx2 = V.story ? call('story', { skill:{ id:e.ranged ? 'enemyGun' : 'enemy' }, actor:e, target:best, results:[{ success:false, outcome:'fail' }], hits:[] }) : '';
          if (gun) await wait(W.hit); if (!T) return; fin();
          if (tx2 && V.tell){ await call('tell', tx2.pages); if (T) setTimeout(endTurn, W.next); return; }
          if (tx2) tx2 = tx2.pages.join('\n');
          call('say', tx2 || e.name+' の'+(e.ranged ? '射撃' : '攻撃')+'は外れた'); }
        call('update'); setTimeout(endTurn, W.enemyEnd);
      }
      if (can()){ attack(); return; }
      // 届く所（殴れる・撃てる）の中で、一番近く行ける所へ
      var goal = null, gl = 1e9, k = Math.min(range, 4) + (G ? G.DEFAULTS.coverRad : 1);
      for (var dx=-k; dx<=k; dx++) for (var dy=-k; dy<=k; dy++){
        var c = best.c+dx, r = best.r+dy;
        if (call('blocked', c, r) || call('unitAt', c, r)) continue;
        if (hitDist({ c:c, r:r }, best) > range) continue;
        var p = call('path', e, c, r); if (p && p.length < gl){ gl = p.length; goal = p; }
      }
      if (!goal){ attack(); return; }
      walk(e, goal.slice(0, R.enemyStep)).then(function(){ if (!alive(e)){ fell(e); return; } if (can()) call('face', e, best); setTimeout(attack, W.enemyPrep); });   // 動いたあと、相手を向いて一呼吸おいてから攻撃
    }

    return { start:start, stop:stop, tap:tap, reopen:function(){ if (T && T.mode==='idle') openRing(); },
      cancel:function(){ if (T && (T.mode==='move' || T.mode==='target')) backToRing(); },
      state:function(){ return T ? { round:T.round, cur:T.cur, pts:T.pts, mode:T.mode, shoot:!!(T.pend && T.pend.s.shoot), arc:!!(T.pend && T.pend.s.throw) } : null; },
      alive:alive, ptsOf:ptsOf };
  }

  window.BattleTurns = { VERSION:VERSION, DEFAULTS:DEFAULTS, ACTIONS:ACTIONS, create:create };
})();
