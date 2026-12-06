// 待機の動き（IdleMoves）
// 動きのファイルを使わず、骨の曲げ具合を時間の式で作る待機の動き。計算と記憶だけ（骨を実際に曲げるのは 3Dキャラ部品 Chara3D）。
//   ふだんの待機（ずっと続く）7種 ＋ ときどき出るクセ（数秒）5種。
//   ゲームの待機の基本：呼吸は止めない・左右対称にしない・同じ動きを同じ間隔でくり返さない（ゆらぎを混ぜる）・
//   クセは数秒〜十数秒おきにランダムで入れ、出入りはなめらかに（出だしは速く、戻りはゆっくり）。
//
//   <script src="../assets/model3d/idle-moves.js"></script>   （chara3d.js より前に読む）
//   IdleMoves.list                 → [{ id, name, kind:'base'|'quirk', len }]
//   IdleMoves.pose(id, t, seed)    → 形の数値 { armF_L, fore_R, lean, head, turn, drop, … }（度。drop は背の高さに対する割合）
//                                    クセは t＝始まってからの秒（0〜len）、ふだんの待機は通しの秒
//   IdleMoves.quirksOf(id)         → そのふだんの待機の時に出してよいクセの id
//   IdleMoves.choose(modelUrl, id) / IdleMoves.chosen(modelUrl)   モデルごとに選んだふだんの待機を端末に覚える（null で外す）
//
// 形の数値（キャラから見た向き。Chara3D の伏せる・跳ぶの形と同じ決まり）
//   lean＝前かがみ  side＝横に傾く（＋で右へ）  twist＝上半身のひねり（＋で左を向く）  chest＝胸を丸める（－で胸を張る）
//   head＝うつむく（－で見上げる）  turn＝首を回す（＋で左）  tilt＝首をかしげる（＋で右へ）
//   armF_L/R＝腕を前へ上げる（－で後ろへ）  armO_L/R＝腕を横へ上げる（－で体に寄せる）  roll_L/R＝上腕を内へねじる（ひじを曲げた手が体の前へ来る）
//   fore_L/R＝ひじを曲げる（0〜145。逆へは曲がらない）  shrug_L/R＝肩をすくめる
//   腕は「まっすぐ立った形（腕を下ろし、ひじを少し曲げた形）」からの差。体へのめり込みは Chara3D が外へ開いて直す
//   thigh_L/R＝太ももを前へ  knee_L/R＝ひざを曲げる  drop＝腰を下げる
(function(){
  var VERSION = '1.1.0';
  var LS = 'idleMovesChosen';
  var S = Math.sin, PI = Math.PI;
  function clamp(x, a, b){ return x < a ? a : x > b ? b : x; }
  function ease(x){ x = clamp(x, 0, 1); return x*x*(3 - 2*x); }
  function hash(n){ var x = S(n*127.1 + 311.7)*43758.5453; return x - Math.floor(x); }   // 0〜1 の決まった乱数
  // ゆらぎ：周期のそろわない波を重ねる（同じ形のくり返しに見えないように）
  function wob(t, seed){ return (S(t*.71 + seed*3.1) + S(t*1.13 + seed*7.7)*.6 + S(t*1.97 + seed*1.3)*.3)/1.9; }
  // 呼吸：吸うのは少し速く、吐くのはゆっくり（0〜1）
  function breath(t, per){ var p = (t/per) % 1; return p < .4 ? ease(p/.4) : 1 - ease((p - .4)/.6); }
  // 目を配る：一定の間隔で次の向きへ素早く首を回し、しばらく止まる（-1〜1）
  function scan(t, every, seed){
    var i = Math.floor(t/every), f = (t - i*every)/every;
    var a = hash(i + seed*31)*2 - 1, b = hash(i - 1 + seed*31)*2 - 1;
    return b + (a - b)*ease(f/.25);
  }
  // クセの出入り：in 秒で入り、out 秒で戻る（0〜1）
  function env(t, len, ins, outs){ return Math.min(ease(t/ins), ease((len - t)/outs)); }
  function add(o, k, v){ o[k] = (o[k] || 0) + v; return o; }
  function both(o, k, v){ add(o, k+'_L', v); add(o, k+'_R', v); return o; }

  // ===== ふだんの待機 =====
  var BASE = {
    // 1. 呼吸：胸と肩が静かに上下（1分に15回ほど）
    breath: function(t, sd){
      var b = breath(t, 4), o = { chest:-1.8*b, head:.8*b + wob(t*.4, sd)*1.2, tilt:wob(t*.3, sd+2)*2, side:wob(t*.25, sd+4)*.8 };
      both(o, 'shrug', 1.6*b); both(o, 'armO', -2 + b*1); both(o, 'fore', 6); return o;
    },
    // 2. 重心移動：左右の足に体重を移し替える（片ひざがゆるむ・上半身は逆に傾けて釣り合う）
    weight: function(t, sd){
      var c = (t/9) % 1, s = c < .45 ? 1 : -1, k = c < .45 ? ease(c/.12) - ease((c - .4)/.08) : ease((c - .45)/.12) - ease((c - .93)/.07);
      var w = s*clamp(k, 0, 1), b = breath(t, 4.2), o = { side:3.5*w, chest:-1.4*b, head:wob(t*.3, sd)*1.5, tilt:-2.5*w + wob(t*.4, sd+1)*1.5, drop:.012*Math.abs(w) };
      add(o, 'knee_L', 12*Math.max(0, w)); add(o, 'thigh_L', 5*Math.max(0, w));
      add(o, 'knee_R', 12*Math.max(0, -w)); add(o, 'thigh_R', 5*Math.max(0, -w));
      both(o, 'shrug', 1.2*b); both(o, 'fore', 8); add(o, 'armO_L', -3 + 2*w); add(o, 'armO_R', -3 - 2*w);
      return o;
    },
    // 3. 戦闘の構え：腰を落とし、拳を前に。小さく弾む
    stance: function(t, sd){
      var a = S(t*3.4), b = breath(t, 2.6), o = { lean:16 + a*1.2, twist:12, chest:2 - b, head:-8 - a*.6, side:wob(t*.5, sd)*1.2, drop:.045 + a*.006 };
      add(o, 'armF_L', 42); add(o, 'armF_R', 32); both(o, 'armO', -4); add(o, 'roll_L', 30); add(o, 'roll_R', 26); add(o, 'fore_L', 100 + a*3); add(o, 'fore_R', 108 - a*3);
      add(o, 'thigh_L', 14); add(o, 'knee_L', 24); add(o, 'thigh_R', 10); add(o, 'knee_R', 20); both(o, 'shrug', 2 + b);
      return o;
    },
    // 4. 警戒：少し前かがみで、小刻みに左右へ目を配る
    alert: function(t, sd){
      var sc = scan(t, 1.7, sd), b = breath(t, 3), o = { lean:12, turn:38*sc, twist:9*sc, head:3 + wob(t, sd)*2, chest:-b, drop:.03, side:wob(t*.4, sd+3) };
      both(o, 'armF', 24); both(o, 'fore', 70); both(o, 'armO', -2); both(o, 'roll', 22); both(o, 'thigh', 8); both(o, 'knee', 14); both(o, 'shrug', 3 + b);
      return o;
    },
    // 5. 怯え：肩をすくめ、両腕で体を抱えて震える。息が浅く速い
    scared: function(t, sd){
      var tr = S(t*31)*.7 + S(t*23 + 1)*.5, b = breath(t, 1.6), sc = scan(t, 2.6, sd + 5);
      var o = { lean:12 + tr*.4, chest:6 - b*1.5, head:14 + tr*.6, turn:18*sc, tilt:wob(t, sd)*2, side:tr*.4, drop:.04 };
      both(o, 'shrug', 9 + b*2 + tr*.5); both(o, 'armF', 26); both(o, 'armO', -4); both(o, 'roll', 88); both(o, 'fore', 110 + tr);
      both(o, 'thigh', 6); both(o, 'knee', 12); add(o, 'knee_L', 4);
      return o;
    },
    // 6. 負傷：右手で脇腹を押さえて前かがみ。荒い息、ときどき顔を上げる
    hurt: function(t, sd){
      var b = breath(t, 1.5), up = ease((S(t*.5 + sd) - .6)/.4), o = { lean:22 + b*2, side:7, twist:-6, chest:4 - b*3, head:12 - up*14 + b*1.5, tilt:5, drop:.06 };
      add(o, 'armF_R', 16); add(o, 'roll_R', 72); add(o, 'fore_R', 98); add(o, 'armF_L', -4); add(o, 'armO_L', 4); add(o, 'fore_L', 6);
      add(o, 'thigh_R', 10); add(o, 'knee_R', 22); add(o, 'thigh_L', 4); add(o, 'knee_L', 8); both(o, 'shrug', 3 + b*3);
      return o;
    },
    // 7. 疲れ：ひざに手をついて、肩で大きく息をする
    tired: function(t, sd){
      var b = breath(t, 1.9), o = { lean:42 + b*3, chest:6 - b*4, head:-22 + b*2, tilt:wob(t*.5, sd)*2, drop:.085 };
      both(o, 'armF', 8); both(o, 'armO', -2); both(o, 'roll', 15); both(o, 'fore', 6); both(o, 'shrug', 4 + b*5);
      both(o, 'thigh', 26); both(o, 'knee', 40);
      return o;
    }
  };

  // ===== ときどき出るクセ（t＝始まってからの秒） =====
  var QUIRK = {
    // 8. 周りを見回す：左→右→前
    look: function(t, sd){
      var L = QL.look, d = hash(sd)*2 > 1 ? 1 : -1, e = env(t, L, .4, .6);
      var p = t < 1.2 ? d*ease(t/.5) : t < 2.6 ? d*(1 - 2*ease((t - 1.2)/.6)) : -d*(1 - ease((t - 2.6)/.8));
      return { turn:50*p*e, twist:14*p*e, head:-4*e };
    },
    // 9. 後ろを振り返る：ハッと素早く振り向き、少し止まって、ゆっくり戻る
    behind: function(t, sd){
      var L = QL.behind, d = hash(sd + 3)*2 > 1 ? 1 : -1, e = env(t, L, .3, 1.1);
      var o = { turn:72*d*e, twist:32*d*e, head:4*e, side:-2*d*e, drop:.015*e };
      both(o, 'shrug', 5*e); both(o, 'fore', 15*e); add(o, 'thigh_' + (d > 0 ? 'L' : 'R'), 6*e); return o;
    },
    // 10. 首や肩を回す：首をぐるりと回し、肩を交互にすくめる
    neck: function(t, sd){
      var L = QL.neck, e = env(t, L, .5, .5), a = t/L*PI*2;
      var o = { tilt:13*S(a)*e, head:9*Math.cos(a)*e - 2*e };
      add(o, 'shrug_L', 9*Math.max(0, S(a*2))*e); add(o, 'shrug_R', 9*Math.max(0, -S(a*2))*e); return o;
    },
    // 11. 手元を確かめる：うつむいて両手を胸の前へ。手の中の物を確かめる
    hands: function(t, sd){
      var L = QL.hands, e = env(t, L, .6, .7), w = S(t*2.4)*e;
      var o = { lean:6*e, head:28*e + w*2, turn:6*w, tilt:-4*e };
      add(o, 'armF_R', 26*e); add(o, 'roll_R', 50*e); add(o, 'fore_R', 82*e + w*6); add(o, 'armF_L', 22*e); add(o, 'roll_L', 58*e); add(o, 'fore_L', 86*e - w*4);
      return o;
    },
    // 12. 身震い：ぶるっと肩をすくめ、体を抱く
    shiver: function(t, sd){
      var L = QL.shiver, e = env(t, L, .15, .8), tr = (S(t*38) + S(t*27 + 1)*.6)*ease((1.2 - t)/1.2);
      var o = { lean:6*e, head:10*e + tr*1.5, side:tr*1.2, chest:5*e };
      both(o, 'shrug', 12*e + tr*1.5); both(o, 'armF', 34*e); both(o, 'roll', 55*e); both(o, 'fore', 95*e + tr*2); return o;
    }
  };
  var QL = { look:3.6, behind:3.2, neck:2.6, hands:3.2, shiver:2.0 };   // クセの長さ（秒）
  // ふだんの待機ごとに出してよいクセ（多く書いたものほど出やすい）
  var ALLOW = {
    breath:['look', 'neck', 'hands', 'behind', 'look'], weight:['look', 'neck', 'hands', 'behind'],
    stance:['look', 'behind'], alert:['behind', 'behind', 'hands', 'look'], scared:['behind', 'shiver', 'shiver', 'look'],
    hurt:['behind', 'look'], tired:['neck', 'look']
  };
  var LIST = [
    { id:'breath', name:'呼吸', kind:'base' }, { id:'weight', name:'重心移動', kind:'base' }, { id:'stance', name:'戦闘の構え', kind:'base' },
    { id:'alert', name:'警戒', kind:'base' }, { id:'scared', name:'怯え', kind:'base' }, { id:'hurt', name:'負傷', kind:'base' }, { id:'tired', name:'疲れ', kind:'base' },
    { id:'look', name:'周りを見回す', kind:'quirk' }, { id:'behind', name:'後ろを振り返る', kind:'quirk' }, { id:'neck', name:'首や肩を回す', kind:'quirk' },
    { id:'hands', name:'手元を確かめる', kind:'quirk' }, { id:'shiver', name:'身震い', kind:'quirk' } ];
  LIST.forEach(function(x){ if (x.kind === 'quirk') x.len = QL[x.id]; });

  function keyOf(url){ return String(url || '').split('?')[0].split('/').pop(); }
  function readAll(){ try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch(_){ return {}; } }

  window.IdleMoves = {
    VERSION: VERSION,
    DEFAULTS: { gapMin:5, gapMax:11 },   // クセとクセの間（秒）
    list: LIST,
    isBase: function(id){ return !!BASE[id]; },
    isQuirk: function(id){ return !!QUIRK[id]; },
    pose: function(id, t, seed){ var f = BASE[id] || QUIRK[id]; return f ? f(t, seed || 0) : {}; },
    quirksOf: function(id){ return (ALLOW[id] || []).slice(); },
    lenOf: function(id){ return QL[id] || 0; },
    choose: function(url, id){ var a = readAll(), k = keyOf(url); if (id) a[k] = id; else delete a[k]; try { localStorage.setItem(LS, JSON.stringify(a)); } catch(_){} },
    chosen: function(url){ return readAll()[keyOf(url)] || null; }
  };
})();
