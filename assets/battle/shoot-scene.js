// 射撃シーン（ShootScene）
// 始まる前に「3・2・1」と数える（そのあいだは狙えるが、時間は減らず撃てない）。
// 技能表で選んだP＝撃てる時間。上のバーが減っていく間、画面の左をなぞって狙い（景色が動く）、右の撃つボタンで引き金を引く。
//   単発：押すたびに1発（離してもう一度押すと次の1発）
//   3点バースト：押している間だけ撃つが3発で止まる。離して押し直すとまた3発
//   フルオート：押している間ずっと（弾が尽きるまで）
// 当たるかどうかは照準の真ん中の点だけで決まる（真ん中に一番手前に映っているキャラ）。撃ち始めてから視点を動かせば、ほかの敵や味方にも当たる。
// 弾が0になると、指を離した時に自動でリロード（動きと音はページ側）。リロード中も時間は進み、撃てない。時間切れの時にリロード中なら、込め終わった扱いですぐ閉じる。
// 散弾（kind:'shot'）は1発で spread(px) の円に粒が散り、円に入った全員に当たる（同じ相手は1回）。
// 予備の弾が無ければ弾切れ（撃てない）。
// ブレ：命中判定の結果で変わる（critical＝ほとんど無い・success＝ふつう・fail＝大きい）。技能（rate）が低いほど少し大きい。連射は反動で跳ね上がる（半分は手で下げる）。
// 部品は計算と見せ方だけ。カメラ・キャラの画面上の形・音・動きはページ側。
//
//   var ss = ShootScene.create({ parent:stage });
//   ss.play({
//     time: ミリ秒, mode:'semi'|'burst'|'full', rof:{ semi, burst, full }（撃つ間隔ms）,
//     have: 銃の中の弾, mag: 装弾数, reserve: 予備の弾, reloadSec: リロードの秒（perRound があれば 1発の秒×込める数＋closeSec）,
//     kind: 'hand'|'rifle'|'shot'|'auto'（撃った時の見た目）, spread: 散弾の広がり(px), pose: 'hide'（隠密）|'prone'（伏せ）＝ブレと反動が小さい,
//     rate: 技能の値, grade: 'critical'|'success'|'fail', target: 狙う相手の id,
//     look(x, y)                     景色の向き（px。null で戻す）
//     shapes() → [{ id, x, y, w, h }]  キャラの画面上の四角（手前の順。撃つ人は入れない）
//     fire(i)                        i 発目（銃声・反動の動き）
//     tick(n)                        数え（3・2・1）の時に n、始まった時に 0（音・振動）
//     reload(on, info)               リロードの始まり true（info { sec, n }）・終わり false（info { cut:true }＝時間切れで打ち切り）
//   }).then(function(r){ r.shots＝[{ id|null }…]（撃った順。散弾は当たった相手ごと）, r.fired＝撃った数, r.have, r.reserve, r.reloads })
//   ss.stop()
(function(){
  var VERSION = '1.5.0';
  var DEFAULTS = {
    msPerP: 1000,        // 1Pの時間（技能表と同じ）
    drag: .9,            // 指の動き → 景色の動き
    ret: 26,             // 照準の円の半径(px)
    sway: { critical:.12, success:1, fail:2.3 },   // ブレの大きさの倍率（命中判定の結果で）
    skill: [20, 90],     // 技能の値の基準：これ以下＝ど素人（初期値20）、これ以上＝達人
    swayAmp: [50, 0],    // ブレの大きさ(px)：ど素人→達人（倍率をかける）
    swayWait: [450, 1300], swaySpeed: 2.6,
    kick: { up:[36, 6], side:.25, auto:.5, back:4, drift:[22, 3] },   // 反動(px)：1発で跳ねる量（ど素人→達人）・横・自然に戻る割合・戻る速さ・撃ち始めてから空へ流れる速さ(px/秒)
    pose: { hide:{ sway:.7, kick:.8 }, prone:{ sway:.4, kick:.5 } },   // 体勢で撃つ時のブレ・反動の倍率（隠密＝しゃがむ、伏せる）
    curve: .45,          // 技能の効き方：1＝まっすぐ、2＝技能が高くならないと楽にならない、0.5以下＝前半ほど早く上手くなる（60%でプロらしく）
    after: 500,          // 時間切れから閉じるまで
    count: 3, countMs: 550,   // 始まる前の数え（3・2・1）と1つの長さ(ms)。0で数えない
    pellets: 9,          // 散弾の粒の数（当たりの判定と見た目）
    flash: { hand:{ r:38, ms:80, a:.45 }, auto:{ r:52, ms:70, a:.5 }, rifle:{ r:95, ms:140, a:.7 }, shot:{ r:80, ms:120, a:.6 } },   // 撃った時の光：半径・長さ(ms)・濃さ
    color: '#e8e2d0', hot: '#ff4a40'
  };
  var css = '.ssc{position:absolute;inset:0;z-index:31;touch-action:none;opacity:0;pointer-events:none;transition:opacity .3s ease;-webkit-user-select:none;user-select:none}.ssc.on{opacity:1;pointer-events:auto}'
    + '.ssc canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}'
    + '.ssc-pad{position:absolute;left:0;top:0;bottom:0;width:62%;touch-action:none}'
    + '.ssc-bar{position:absolute;left:50%;top:6%;width:40%;height:10px;transform:translateX(-50%);border:1px solid rgba(232,226,208,.7);border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden;pointer-events:none}'
    + '.ssc-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff5a40,#c9a34a);transform-origin:left;}'
    + '.ssc-tm{position:absolute;left:50%;top:calc(6% + 14px);transform:translateX(-50%);color:#e8e2d0;font:bold 14px/1.4 sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;white-space:nowrap}'
    + '.ssc-tip{position:absolute;left:4%;bottom:7%;color:rgba(232,226,208,.8);font:13px/1.4 sans-serif;text-shadow:0 1px 3px #000;pointer-events:none;transition:opacity .4s}'
    + '.ssc-fire{position:absolute;right:5%;top:50%;width:120px;height:120px;margin-top:-60px;border-radius:50%;touch-action:none;cursor:pointer;'
    + 'background:radial-gradient(circle at 40% 35%,#9a2a1e,#5a120c 70%,#2a0705);box-shadow:0 0 0 3px #2a0705,0 0 0 5px #b8964f,0 6px 18px rgba(0,0,0,.7);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ffe6c0;transition:transform .06s,filter .2s}'
    + '.ssc-fire b{font:bold 22px/1 "Noto Serif JP",serif;letter-spacing:2px}.ssc-fire span{font:12px/1.2 sans-serif;margin-top:6px;opacity:.9}'
    + '.ssc-fire.down{transform:scale(.93);filter:brightness(1.25)}.ssc-fire.off{filter:grayscale(.85) brightness(.6)}'
    + '.ssc-ring{position:absolute;inset:-8px;border-radius:50%;pointer-events:none;opacity:0;transition:opacity .2s}.ssc-fire.rl .ssc-ring{opacity:1}'
    + '.ssc-am{position:absolute;right:5%;top:calc(50% + 72px);width:120px;text-align:center;color:#e8e2d0;font:bold 14px/1.4 sans-serif;text-shadow:0 1px 3px #000;pointer-events:none}'
    + '.ssc-cd{position:absolute;left:50%;top:32%;transform:translate(-50%,-50%) scale(1);color:#ffe2a0;font:bold 64px/1 "Noto Serif JP",serif;text-shadow:0 0 18px rgba(255,170,60,.8),0 2px 6px #000;pointer-events:none;opacity:0;transition:opacity .15s,transform .45s ease-out}'
    + '.ssc-cd.on{opacity:1}.ssc-cd.go{font-size:44px;letter-spacing:6px}'
    + '.ssc-am small{display:block;font-weight:normal;font-size:11px;opacity:.8}';

  // 調整できる数値（設定の「照準・反動の調整」から −／＋ で変える。端末に覚える）
  var TKEY = 'shootTune2', saved = {};
  try{ saved = JSON.parse(localStorage.getItem(TKEY) || '{}') || {}; }catch(_){ saved = {}; }
  var LIST = [
    { key:'skillLo', group:'技能とブレ', name:'ど素人の技能値', ex:'これ以下は一番ブレる（初期値20）', min:0, max:60, step:5, unit:'%', get:function(d){ return d.skill[0]; }, put:function(d, v){ d.skill = [v, Math.max(v + 5, d.skill[1])]; } },
    { key:'skillHi', group:'技能とブレ', name:'達人の技能値', ex:'これ以上はほぼブレない', min:40, max:100, step:5, unit:'%', get:function(d){ return d.skill[1]; }, put:function(d, v){ d.skill = [Math.min(d.skill[0], v - 5), v]; } },
    { key:'swayLo', group:'技能とブレ', name:'ど素人のブレ', ex:'ど素人の時に照準がゆれる幅', min:0, max:80, step:2, unit:'px', get:function(d){ return d.swayAmp[0]; }, put:function(d, v){ d.swayAmp = [v, d.swayAmp[1]]; } },
    { key:'swayHi', group:'技能とブレ', name:'達人のブレ', ex:'達人の時のゆれ幅', min:0, max:60, step:2, unit:'px', get:function(d){ return d.swayAmp[1]; }, put:function(d, v){ d.swayAmp = [d.swayAmp[0], v]; } },
    { key:'curve', group:'技能とブレ', name:'技能の効き方', ex:'小さいほど前半で早く上手くなる・大きいほど達人近くまで難しい', min:.2, max:3, step:.1, unit:'', get:function(d){ return d.curve; }, put:function(d, v){ d.curve = v; } },
    { key:'poseHide', group:'体勢', name:'隠密で撃つ時のブレ', ex:'1＝立っている時と同じ。小さいほどブレない', min:.1, max:1.5, step:.05, unit:'倍', get:function(d){ return d.pose.hide.sway; }, put:function(d, v){ d.pose.hide.sway = v; } },
    { key:'poseProne', group:'体勢', name:'伏せて撃つ時のブレ', ex:'スナイパーのように。小さいほどブレない', min:.1, max:1.5, step:.05, unit:'倍', get:function(d){ return d.pose.prone.sway; }, put:function(d, v){ d.pose.prone.sway = v; } },
    { key:'poseProneKick', group:'体勢', name:'伏せて撃つ時の反動', ex:'小さいほど跳ね上がらない', min:.1, max:1.5, step:.05, unit:'倍', get:function(d){ return d.pose.prone.kick; }, put:function(d, v){ d.pose.prone.kick = v; } },
    { key:'swaySpeed', group:'技能とブレ', name:'ゆれる速さ', ex:'大きいほど、すばやくゆれる', min:.5, max:8, step:.2, unit:'', get:function(d){ return d.swaySpeed; }, put:function(d, v){ d.swaySpeed = v; } },
    { key:'swayWait', group:'技能とブレ', name:'ゆれ向きが変わる間', ex:'短いほど落ち着かない', min:150, max:2000, step:50, unit:'ms', get:function(d){ return d.swayWait[1]; }, put:function(d, v){ d.swayWait = [Math.round(v*.35), v]; } },
    { key:'kickLo', group:'技能と反動', name:'ど素人の反動', ex:'ど素人が1発ごとに上へ跳ねる量', min:0, max:80, step:2, unit:'px', get:function(d){ return d.kick.up[0]; }, put:function(d, v){ d.kick = Object.assign({}, d.kick, { up:[v, d.kick.up[1]] }); } },
    { key:'kickHi', group:'技能と反動', name:'達人の反動', ex:'達人が跳ねる量', min:0, max:60, step:2, unit:'px', get:function(d){ return d.kick.up[1]; }, put:function(d, v){ d.kick = Object.assign({}, d.kick, { up:[d.kick.up[0], v] }); } },
    { key:'kickSide', group:'技能と反動', name:'横へのぶれ', ex:'反動で左右に散る割合', min:0, max:1, step:.05, unit:'', get:function(d){ return d.kick.side; }, put:function(d, v){ d.kick = Object.assign({}, d.kick, { side:v }); } },
    { key:'kickBack', group:'技能と反動', name:'反動の戻る速さ', ex:'大きいほど、すぐ元の位置へ戻る', min:.5, max:12, step:.5, unit:'', get:function(d){ return d.kick.back; }, put:function(d, v){ d.kick = Object.assign({}, d.kick, { back:v }); } },
    { key:'driftLo', group:'技能と反動', name:'撃ち続けると上へ流れる（ど素人）', ex:'押さえないと空へ向かう速さ', min:0, max:60, step:2, unit:'px/秒', get:function(d){ return d.kick.drift[0]; }, put:function(d, v){ d.kick = Object.assign({}, d.kick, { drift:[v, d.kick.drift[1]] }); } },
    { key:'driftHi', group:'技能と反動', name:'撃ち続けると上へ流れる（達人）', ex:'', min:0, max:40, step:2, unit:'px/秒', get:function(d){ return d.kick.drift[1]; }, put:function(d, v){ d.kick = Object.assign({}, d.kick, { drift:[d.kick.drift[0], v] }); } },
    { key:'ret', group:'見た目', name:'照準の円の大きさ', ex:'当たるのは真ん中の点だけ（見た目のみ）', min:10, max:60, step:2, unit:'px', get:function(d){ return d.ret; }, put:function(d, v){ d.ret = v; } }
  ];
  LIST.forEach(function(it){ it.scale = 1; });
  function base(){ return JSON.parse(JSON.stringify(DEFAULTS)); }
  function applied(){ var d = base(); LIST.forEach(function(it){ if (saved[it.key] != null) it.put(d, saved[it.key]); }); return d; }
  function find(k){ for (var i=0;i<LIST.length;i++) if (LIST[i].key === k) return LIST[i]; return null; }
  var tune = {
    list: LIST,
    get: function(k){ var it = find(k); return it ? it.get(applied()) : null; },
    set: function(k, v){ var it = find(k); if (!it) return; v = Math.round(Math.max(it.min, Math.min(it.max, v))*1000)/1000; saved[k] = v; try{ localStorage.setItem(TKEY, JSON.stringify(saved)); }catch(_){} },
    changed: function(k){ var it = find(k); return !!it && saved[k] != null && Math.abs(saved[k] - it.get(base())) > 1e-9; },
    reset: function(){ saved = {}; try{ localStorage.removeItem(TKEY); }catch(_){} }
  };
  function lerp(a, b, k){ return a + (b - a)*k; }
  function create(o){
    if (!document.getElementById('sscCss')){ var st = document.createElement('style'); st.id = 'sscCss'; st.textContent = css; document.head.appendChild(st); }
    var D = Object.assign(applied(), o.opt || {});
    var el = null, cd = null, cv, g, pad, bar, tm, tip, btn, btnB, btnS, ring, am, raf = 0, cur = null;
    function build(){
      el = document.createElement('div'); el.className = 'ssc';
      el.innerHTML = '<canvas></canvas><div class="ssc-pad"></div><div class="ssc-bar"><i></i></div><div class="ssc-tm"></div><div class="ssc-tip">左をなぞって狙う・右のボタンで撃つ</div><div class="ssc-cd"></div>'
        + '<div class="ssc-fire"><svg class="ssc-ring" viewBox="0 0 136 136"><circle cx="68" cy="68" r="64" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="6"/><circle class="ssc-rp" cx="68" cy="68" r="64" fill="none" stroke="#f0c060" stroke-width="6" stroke-dasharray="402" stroke-dashoffset="402" transform="rotate(-90 68 68)"/></svg><b>撃つ</b><span></span></div><div class="ssc-am"></div>';
      o.parent.appendChild(el); cv = el.querySelector('canvas'); g = cv.getContext('2d');
      pad = el.querySelector('.ssc-pad'); bar = el.querySelector('.ssc-bar i'); tm = el.querySelector('.ssc-tm'); tip = el.querySelector('.ssc-tip');
      btn = el.querySelector('.ssc-fire'); btnB = btn.querySelector('b'); btnS = btn.querySelector('span'); ring = btn.querySelector('.ssc-rp'); am = el.querySelector('.ssc-am'); cd = el.querySelector('.ssc-cd');
    }
    function hitAt(x, y, list){ for (var j=0;j<list.length;j++){ var s = list[j]; if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return s.id; } return null; }   // 手前から順に、真ん中の点を含むキャラ
    function play(p){
      D = Object.assign(applied(), o.opt || {});
      stop(); if (!el) build();
      var W = o.parent.clientWidth || innerWidth, H = o.parent.clientHeight || innerHeight, dpr = devicePixelRatio || 1;
      cv.width = W*dpr; cv.height = H*dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var sk = D.skill || [0, 100], k = Math.pow(Math.max(0, Math.min(1, ((p.rate||0) - sk[0])/Math.max(1, sk[1] - sk[0]))), D.curve || 1), gm = D.sway[p.grade] != null ? D.sway[p.grade] : 1;
      var po = (D.pose && D.pose[p.pose]) || { sway:1, kick:1 };
      var amp = lerp(D.swayAmp[0], D.swayAmp[1], k)*gm*po.sway, kup = lerp(D.kick.up[0], D.kick.up[1], k)*(p.grade==='critical' ? .6 : p.grade==='fail' ? 1.3 : 1)*po.kick;
      var rof = Object.assign({ semi:350, burst:130, full:150 }, p.rof || {}), mode = p.mode || 'semi', gap = Math.max(60, rof[mode] || 300);
      var now0 = performance.now();
      var wait = (D.count || 0)*(D.countMs || 0), st0 = now0 + wait;   // 数え終わってから時間が減り始める
      var c = { p:p, t0:now0, start:st0, cdN:-1, end:st0 + (p.time || D.msPerP), dx:0, dy:0, sx:0, sy:0, gx:0, gy:0, kx:0, ky:0, qx:0, qy:0, next:0, last:now0,
        have:Math.max(0, p.have|0), reserve:Math.max(0, p.reserve|0), mag:p.mag || p.have || 1, shots:[], reloads:0,
        fired:0, pel:null, held:false, burstN:0, pressNew:false, nextShot:0, rl:0, rlEnd:0, over:false, closeAt:0, flash:0 };
      cur = c; tip.style.opacity = '1';
      // 左：なぞって狙う（マルチタッチ：撃つボタンを押しながらでも動かせる）
      var down = null;
      pad.onpointerdown = function(e){ down = { x:e.clientX, y:e.clientY, id:e.pointerId }; try{ pad.setPointerCapture(e.pointerId); }catch(_){} };
      pad.onpointermove = function(e){ if (!down || e.pointerId !== down.id || c.over) return; c.dx += (e.clientX - down.x)*D.drag; c.dy += (e.clientY - down.y)*D.drag; down.x = e.clientX; down.y = e.clientY; };
      pad.onpointerup = pad.onpointercancel = function(e){ if (down && e.pointerId === down.id) down = null; };
      // 右：撃つボタン（押している間 held）
      btn.onpointerdown = function(e){ e.preventDefault(); if (c.over) return; c.held = true; c.pressNew = true; c.burstN = 0; btn.classList.add('down'); try{ btn.setPointerCapture(e.pointerId); }catch(_){} };
      btn.onpointerup = btn.onpointercancel = function(){ c.held = false; btn.classList.remove('down'); };
      function label(){
        if (c.rl){ btnB.textContent = 'リロード'; btnS.textContent = ''; }
        else if (!c.have && !c.reserve){ btnB.textContent = '弾切れ'; btnS.textContent = ''; }
        else { btnB.textContent = '撃つ'; btnS.textContent = ({ semi:'単発', burst:'3点', full:'連射' })[mode]; }
        btn.classList.toggle('off', !!c.rl || !c.have || c.over); btn.classList.toggle('rl', !!c.rl);
        am.innerHTML = '弾 ' + c.have + ' / ' + c.mag + '<small>予備 ' + c.reserve + '</small>';
      }
      function startReload(now){
        if (c.rl || !c.reserve || c.have >= c.mag) return;
        var n = Math.min(c.mag - c.have, c.reserve), sec = p.perRound ? n*p.perRound + (p.closeSec || .4) : (p.reloadSec || 2.5);
        c.rl = now; c.rlEnd = now + sec*1000; c.reloads++; if (p.reload) p.reload(true, { sec:sec, n:n }); label();
      }
      function endReload(cut){
        var n = Math.min(c.mag - c.have, c.reserve); c.have += n; c.reserve -= n; c.rl = 0; if (p.reload) p.reload(false, { cut:!!cut }); label();
      }
      label();
      requestAnimationFrame(function(){ el.classList.add('on'); });
      return new Promise(function(ok){
        c.ok = ok;
        function frame(now){
          if (cur !== c) return;
          var dt = Math.min(.05, (now - c.last)/1000); c.last = now;
          // ゆらっと流れる（命中判定の結果と技能で大きさが変わる）
          if (now >= c.next){ c.next = now + lerp(D.swayWait[0], D.swayWait[1], Math.random()); var a = Math.random()*Math.PI*2, m = amp*(.4 + .6*Math.random()); c.gx = Math.cos(a)*m; c.gy = Math.sin(a)*m; }
          var e = 1 - Math.exp(-D.swaySpeed*dt); c.sx += (c.gx - c.sx)*e; c.sy += (c.gy - c.sy)*e;
          var eb = 1 - Math.exp(-D.kick.back*dt); c.qx -= c.qx*eb; c.qy -= c.qy*eb;
          if (c.shots.length && !c.over) c.ky -= lerp(D.kick.drift[0], D.kick.drift[1], k)*dt;   // 撃ち始めたら放っておくと空へ
          var ox = c.dx + c.sx + c.kx + c.qx, oy = c.dy + c.sy + c.ky + c.qy;
          if (p.look) p.look(ox, oy);
          if (now < c.start){   // 3・2・1
            var n = Math.min(D.count, Math.ceil((c.start - now)/D.countMs)); if (n !== c.cdN){ c.cdN = n; cd.textContent = n; cd.className = 'ssc-cd on'; cd.style.transform = 'translate(-50%,-50%) scale(1.25)'; requestAnimationFrame(function(){ cd.style.transform = 'translate(-50%,-50%) scale(1)'; }); if (p.tick) p.tick(n); }
          } else if (c.cdN > 0){ c.cdN = 0; cd.textContent = '撃て'; cd.className = 'ssc-cd on go'; if (p.tick) p.tick(0); setTimeout(function(){ if (cd) cd.classList.remove('on'); }, 450); }
          var left = Math.max(0, Math.min(p.time || D.msPerP, c.end - now));
          bar.style.transform = 'scaleX(' + (left/(p.time || 1)) + ')'; tm.textContent = c.over ? '' : '残り ' + (left/1000).toFixed(1) + '秒';
          if (!left && !c.over){ c.over = true; c.held = false; btn.classList.remove('down'); tip.style.opacity = '0'; if (c.rl) endReload(true); label(); }   // 時間切れ：リロード中なら込め終わった扱い
          // リロード
          if (c.rl){ var rk = Math.min(1, (now - c.rl)/(c.rlEnd - c.rl)); ring.setAttribute('stroke-dashoffset', String(402*(1 - rk))); if (now >= c.rlEnd) endReload(); }
          else if (!c.have && !c.held && c.reserve && !c.over) startReload(now);   // 弾が0で指を離したら自動でリロード
          // 撃つ
          if (c.held && !c.rl && c.have > 0 && !c.over && now >= c.start && now >= c.nextShot){
            var go = mode === 'full' ? true : mode === 'burst' ? c.burstN < 3 : c.pressNew;
            if (go){
              var list = p.shapes ? p.shapes() || [] : [];
              var id = hitAt(W/2, H/2, list);
              if (p.kind === 'shot' && p.spread){   // 散弾：円の中に粒を散らし、入った全員に当たる（真ん中の相手を先に）
                var got = id ? [id] : [], R2 = p.spread; c.pel = [];
                for (var q=0;q<D.pellets;q++){ var pa = Math.random()*Math.PI*2, pr = R2*Math.sqrt(Math.random()), px = W/2 + Math.cos(pa)*pr, py = H/2 + Math.sin(pa)*pr, pid = hitAt(px, py, list);
                  c.pel.push({ x:pa, r:pr }); if (pid && got.indexOf(pid) < 0) got.push(pid); }
                if (!got.length) c.shots.push({ id:null }); else got.forEach(function(x){ c.shots.push({ id:x }); });
              } else c.shots.push({ id:id });
              c.fired++; c.have--; c.burstN++; c.pressNew = false; c.flash = now;
              c.ky -= kup*(1 - D.kick.auto); c.qy -= kup*D.kick.auto; c.kx += (Math.random()*2 - 1)*kup*D.kick.side;   // 反動
              if (p.fire) p.fire(c.fired - 1);
              c.nextShot = now + gap; label();
            }
          }
          var onFoe = false; if (!c.over){ var l2 = p.shapes ? p.shapes() || [] : []; onFoe = hitAt(W/2, H/2, l2) === p.target; }
          draw(W, H, onFoe, now, c, p);
          if (c.over && !c.rl){ if (!c.closeAt) c.closeAt = now + D.after; if (now >= c.closeAt){ var res = { shots:c.shots, fired:c.fired, have:c.have, reserve:c.reserve, reloads:c.reloads }; close(); ok(res); return; } }
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
      });
    }
    function draw(W, H, hot, now, c, p){
      g.clearRect(0, 0, W, H);
      var cx = W/2, cy = H/2, R = D.ret;
      var vg = g.createRadialGradient(cx, cy, H*.25, cx, cy, Math.max(W, H)*.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
      var col = hot ? D.hot : D.color;
      g.save(); g.strokeStyle = col; g.lineWidth = 1.6; g.shadowColor = col; g.shadowBlur = hot ? 10 : 5;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI*2); g.stroke();
      for (var i=0;i<4;i++){ var a = i*Math.PI/2; g.beginPath(); g.moveTo(cx + Math.cos(a)*(R*.45), cy + Math.sin(a)*(R*.45)); g.lineTo(cx + Math.cos(a)*(R+10), cy + Math.sin(a)*(R+10)); g.stroke(); }
      g.fillStyle = col; g.beginPath(); g.arc(cx, cy, 2.2, 0, Math.PI*2); g.fill(); g.restore();   // 当たるのはこの真ん中の点だけ
      var kind = p.kind || 'hand', F = D.flash[kind] || D.flash.hand;
      if (kind === 'shot' && p.spread && !c.over){ g.save(); g.strokeStyle = col; g.globalAlpha = .35; g.setLineDash([4, 6]); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, p.spread, 0, Math.PI*2); g.stroke(); g.restore(); }   // 散弾が散る広さ
      var fk = (now - c.flash)/F.ms; if (c.flash && fk < 1){
        g.save(); g.globalAlpha = 1 - fk; var fr = F.r*(kind === 'rifle' ? 1 + fk*.4 : 1);
        var fg = g.createRadialGradient(cx, cy, 0, cx, cy, fr); fg.addColorStop(0, 'rgba(255,230,170,' + F.a + ')'); fg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = fg; g.fillRect(cx - fr, cy - fr, fr*2, fr*2);
        if (kind === 'rifle'){   // ライフル：右下（銃口）から真ん中へ一直線の筋
          var lg = g.createLinearGradient(W*.78, H*.92, cx, cy); lg.addColorStop(0, 'rgba(255,220,150,0)'); lg.addColorStop(1, 'rgba(255,240,200,.9)');
          g.strokeStyle = lg; g.lineWidth = 3*(1 - fk) + .5; g.beginPath(); g.moveTo(W*.78, H*.92); g.lineTo(cx, cy); g.stroke(); }
        if (kind === 'shot' && c.pel){   // 散弾：粒がパッと広がる
          g.fillStyle = 'rgba(255,225,160,.95)'; var ex = .55 + fk*.45;
          c.pel.forEach(function(q){ var x = cx + Math.cos(q.x)*q.r*ex, y = cy + Math.sin(q.x)*q.r*ex; g.beginPath(); g.arc(x, y, 2.2*(1 - fk) + .6, 0, Math.PI*2); g.fill(); }); }
        g.restore(); }
    }
    function close(){
      cancelAnimationFrame(raf); var c = cur; cur = null; if (!el) return;
      el.classList.remove('on'); pad.onpointerdown = pad.onpointermove = pad.onpointerup = pad.onpointercancel = null; btn.onpointerdown = btn.onpointerup = btn.onpointercancel = null;
      if (c && c.p.look) c.p.look(null);
      var e2 = el; setTimeout(function(){ if (!cur && e2 === el) g.clearRect(0, 0, cv.width, cv.height); }, 320);
    }
    function stop(){ if (!cur) return; var c = cur; close(); if (c.ok) c.ok(null); }
    return { play:play, stop:stop };
  }
  window.ShootScene = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create, tune:tune };
})();
