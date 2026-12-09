// 戦闘のカメラ（BattleCamera）
// ターン制の戦闘で「カメラをどう動かすか」だけを決める部品。描くのは3D盤（Board3D）。
// 場面ごとの基準の画角は、ページから preset(場面) で受け取る（画角を決める部品 CameraTuner で登録した値）。
//   overview  何も選んでいない時：マップ全体。マップの四隅を実際に映して測り、ページの飾り（create の frame()＝{ l, r, t, b } px）をよけ、余白をそろえて収める
//   follow・top  行動中のキャラを追う（Board3D の follow：立つ高さも含めて画面の真ん中。登る・飛び降りる間も）
//   ring      行動の輪を開いている時：キャラに寄って、ゆっくり回る（side＝キャラの横位置、spin＝回る速さ）
//   skill     技能表を開いている時：同上
//   move      移動を選んでいる時：全体の画角のまま、手番のキャラを中心にして少し寄る（zoom＝寄る倍率だけ）
//             キャラが端にいてマップの外が大きく映る時は、マップの内側へ寄せる（マップより画面が広ければ真ん中）
//   attack    攻撃などの動き：関わる人が見えていれば動かさない。見えなければまとめて映す
//
//   var cam = BattleCamera.create({ board:b, cols, rows, preset:function(id){ return {…}; } });
//   cam.overview()  cam.closeUp(u, 'ring'|'skill')  cam.top(u)  cam.show([{ c, r }, ...])
//   cam.overview(tilt)  tilt を渡すとその角度で全体（真上は DEFAULTS.above）
//   cam.follow(u, 寄る倍率, 横位置, tilt)  全体の画角のまま手番のキャラへ寄る。キャラを画面の横位置（0＝左端〜1＝右端）に映す
//   cam.shoulder(撃つ人, 相手)  撃つ人の肩越しに相手を見る（遠距離攻撃の狙い）。伏せていれば少し上から。この間は指で角度だけ少し変えられる（aimFree・ズームなし）
//   cam.aside(大きさ, 横位置, 縦位置)  全体の画角のまま引いてずらし、マップを画面の横位置（0＝左端〜1＝右端）・縦位置（0＝上〜1＝下）に映す（技能表を開いている時など）
//   cam.preview(id, u, 値)   その場面の画角を、渡した値ですぐ見せる（画角を決めている時）
//   cam.hold(true/false)     決めている間は、戦闘の流れからのカメラの指示を止める（false で最後の指示に戻る）
//   調整（部品 CameraTuner）：create の adjust(場面) が返す { x, y, k, tilt, yaw } を、どの場面にも上乗せする
//     場面：all＝全体 above＝真上（マップの真ん中が基準） turn＝手番 skill＝技能表（手番） aside＝技能表（全体・真上） move＝移動 show＝攻撃・敵の動き aim＝肩越し（キャラが基準）
//   場面 ghost＝移動の下見（半透明のキャラが基準）   cam.ghost({ c, r })   cam.ghostStyle('turn'|'fixed')  下見のカメラ：キャラの位置で回り込む／角度はそのままマップからはみ出さない
//   create の screen() があれば、場面の名前はそれを使う（ページの今の画面：出番・リング・移動…）
//   cam.fixed()  基準なし：マップの真ん中から決まった距離で映す（飾りに合わせない）   cam.lookAround(true/false)  見渡す（真上・指で動かす）
//   cam.ring(u, zoom, 回る速さ 度/秒)  リング：キャラの後ろ寄りから見て、キャラを中心にゆっくり回る
//   cam.scene()   今映している場面    cam.refresh()   最後の指示を今の調整でもう一度（調整している間も動く）
(function(){
  var VERSION = '3.24.0';

  // 数値はここに集める（場面ごとの画角の初めの値。登録すると上書きされる）
  var DEFAULTS = {
    safe: { l:.28, r:.16, t:.16, b:.22 },   // attack：画面の内側とみなす範囲（端からの割合）
    head: 1.6,                              // 頭の高さ（マス）
    fit: 1.0,                               // overview の自動の距離の余白（frame が無い時）
    margin: 14,                             // overview：マップのまわりの余白（px。上下左右そろえる）
    shoulder: { tilt:14, ahead:.55, side:.9, back:2.2, lookY:1 },
    shoulderProne: { tilt:24, side:1.1, back:3, lookY:.6 },   // 撃つ人が伏せている時の肩越し（低いと床や体にめり込むので、少し上から）
    aimFree: { yaw:20, up:22, down:4 },   // 構えるボタンが出ている間に指で変えてよい角度（左右・上へ・下へ。度）   // 肩越し：見下ろす角度・相手までの何割の所を見るか・横へずらす（撃つ人が左に）・後ろへ引く・見る高さ
    ghostTurn: { dead:.22, full:.5, max:180, step:20, toCenter:.3 },   // 下見「回る」：中心からこの割合（マップの半分の広さ比）までは回らない・full で回りきる・最大の回る角度・これより小さい変化は回らない（あそび）・見る所を中心へ寄せる割合
    ghostFixed: { back:.18 },
    swayAmp: 35,                            // リング「ゆれる」：左右に振れる幅（度）
    ringHold: 4,                            // リング：指でなぞって角度を変えたあと、回るのを止めておく秒数
    ringYaw: 25,                            // リング：キャラの真後ろからこの角度だけ斜めから見始める（度）               // 下見「回らない」：キャラが端に行くほど引く割合
    above: 89.5, aboveYaw: 0,               // 真上から見る時の角度・向き（マップがまっすぐ映る向き）
    keep: .55,                              // move：寄せてもキャラが画面の内側（真ん中からこの割合まで）に残るように
    edge: .8,                               // move：マップの端をどこまで画面の端に近づけてよいか（小さいほどマップの外が少し映る）
    presets: {
      overview: { tilt:62, yaw:0, dist:0, lookY:0, pitch:0 },
      ring:     { tilt:16, yaw:0, dist:4.6, lookY:.55, pitch:0, side:-1.25, spin:5 },
      skill:    { tilt:16, yaw:0, dist:4.6, lookY:.55, pitch:0, side:1.25, spin:5 },
      move:     { zoom:1.6 },
      attack:   { tilt:56, dist:14, lookY:0, pitch:0 }
    }
  };

  var AX = { up:-1 };   // 画面の上下とマップの奥行きの向きの合わせ（確かめて決めた値）
  function create(o){
    var B = o.board, D = DEFAULTS, S = Object.assign({}, D.safe, o.safe || {}), H = o.head || D.head;
    var cols = o.cols || 10, rows = o.rows || 10, mode = '', orbit = null, raf = 0, held = false, last = null;
    function P(id){ return Object.assign({}, D.presets[id] || {}, (o.preset && o.preset(id)) || {}); }
    function up(v, tilt){ v.tilt = tilt; v.yaw = D.aboveYaw; v.lookY = 0; v.pitch = 0; return v; }   // 真上：向きもまっすぐ
    function easeOf(k, mode){ return mode === 'linear' ? k : mode === 'out' ? 1 - (1 - k)*(1 - k)*(1 - k) : (k < .5 ? 2*k*k : 1 - Math.pow(-2*k + 2, 2)/2); }   // 動き方：linear 定速／out じわっと止まる／省くと ゆっくり出てゆっくり止まる
    function stopOrbit(){ orbit = null; cancelAnimationFrame(raf); }
    function aspect(){ var cv = B.renderer.domElement; return (cv.clientWidth || 1) / (cv.clientHeight || 1); }
    // 調整：角度（角度タブで決めた時だけ）を上書き
    var cur = '';
    var scr = null;   // 指示を受けた時の、ページの今の画面
    function A(sc){ cur = scr || sc; return (o.adjust && o.adjust(cur)) || {}; }   // 場面の名前はページの今の画面（screen）が優先
    function ang(v, a){ if (a.tilt != null) v.tilt = a.tilt; if (a.yaw != null) v.yaw = a.yaw; return v; }
    // 調整：寄る（d を k で割る）・ずらす（基準の点が画面の x・y の割合だけ右・上に映るように、見る所を動かす）
    function shift(a, d, v){
      d = d / (a.k || 1);
      var y = (v.yaw != null ? v.yaw : B.yaw())*Math.PI/180, t = Math.max(10, v.tilt || 60)*Math.PI/180, tan = Math.tan(B.camera.fov*Math.PI/360);
      var W = 2*d*tan*aspect(), H = 2*d*tan/Math.sin(t), sx = (a.x || 0)*W, sy = (a.y || 0)*H;
      return { d:d, dc:-Math.cos(y)*sx + Math.sin(y)*sy, dr:Math.sin(y)*sx + Math.cos(y)*sy };   // 画面の右＝(cos y, -sin y)、奥＝(-sin y, -cos y)
    }
    function look(v, extra, to){ (to || B.view)(Object.assign({ tilt:v.tilt, dist:v.dist, lookY:v.lookY || 0, pitch:v.pitch || 0 }, v.yaw != null ? { yaw:v.yaw } : {}, extra || {})); }

    function doOverview(v, sc, fixed){
      stopOrbit(); mode = 'overview';
      var a = A(sc || 'all'); ang(v, a);
      var f = fixed ? { c:(cols-1)/2, r:(rows-1)/2, d:overDist(Object.assign({}, v, { dist:0 })) } : fitMap(v), s = shift(a, f.d, v);   // fixed＝基準なし：飾りに合わせて収めず、決まった距離から
      B.focus(f.c + s.dc, f.r + s.dr, 0); look(Object.assign({}, v, { dist:s.d }));
    }
    // 始まりの見せ場：マップ全体を斜めから映し、sec 秒かけて deg 度ゆっくり回る（wide＝広さの倍率。1でぴったり、大きいほど引く）（ゆっくり動き出し、ゆっくり止まる）
    function doIntro(sec, deg, wide, snap, ease){
      stopOrbit(); mode = 'intro'; var me = {}; orbit = me;
      var v = P('overview'), a = A('all'); ang(v, a);
      var f = fitMap(v), s = shift(a, f.d, v), yaw0 = v.yaw || 0, t0 = performance.now();
      B.focus(f.c + s.dc, f.r + s.dr, 0);
      (function g(){
        if (orbit !== me && !me.old) return; var to = orbit === me ? B.view : B.viewOld;
        var k = Math.min(1, (performance.now() - t0)/(Math.max(.1, sec)*1000)), e = easeOf(k, ease);
        look(Object.assign({}, v, { dist:s.d*1.04*(wide || 1), yaw:yaw0 + (deg || 0)*e }), null, to);   // 回っても端が切れないように少しだけ引く
        if (snap && orbit === me){ snap = false; if (B.snapView) B.snapView(); }   // カット：最初のこまで今すぐ切り替える
        if (k < 1){ var id = requestAnimationFrame(g); if (orbit === me) raf = id; }
      })();
    }
    // 見上げるカット：（c, r）の低い所から yaw の向きを見て、sec 秒かけて pitch0→pitch1 度へ見上げる（遠くの巨体など）
    function doGaze(c, r, o){
      stopOrbit(); mode = 'gaze'; var me = {}; orbit = me; o = o || {};
      var t0 = performance.now(), first = true;
      B.focus(c, r, o.h || 0);
      (function g(){
        if (orbit !== me && !me.old) return; var to = orbit === me ? B.view : B.viewOld;
        var k = Math.min(1, (performance.now() - t0)/(Math.max(.1, o.sec || 2.6)*1000)), e = easeOf(k, o.ease);
        var p0 = o.pitch0 != null ? o.pitch0 : 4, p1 = o.pitch1 != null ? o.pitch1 : 30;
        look({ tilt:o.tilt != null ? o.tilt : 6, dist:o.dist || 5, yaw:o.yaw || 0, lookY:o.lookY || 0, pitch:p0 + (p1 - p0)*e }, null, to);
        if (first && orbit === me){ first = false; if (B.snapView) B.snapView(); }
        if (k < 1){ var id = requestAnimationFrame(g); if (orbit === me) raf = id; }
      })();
    }
    // 見る所（c, r・段 h）からカメラの方へ数マス見て、高い物が少ない向きを選ぶ（前→斜め→横→後ろの順に試す）
    function clearYaw(c, r, yaw, h){
      var best = yaw, bestN = 1e9;
      [0, 40, -40, 80, -80, 130, -130, 180].forEach(function(dy){
        var y = (yaw + dy)*Math.PI/180, n = 0;
        for (var k = 1; k <= 4; k++){ var cc = Math.round(c + Math.sin(y)*k), rr = Math.round(r + Math.cos(y)*k);
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) break;
          var hh = B.height(cc, rr) - h; if (hh > 0 || (B.isBlocked && B.isBlocked(cc, rr))) n += (5 - k) + Math.max(0, hh); }
        n += Math.abs(dy)/400;   // 同じなら前に近い向き
        if (n < bestN){ bestN = n; best = yaw + dy; } });
      return best;
    }
    // 見せ場のカット：キャラたち（list）を少し低めから映し、sec 秒かけて deg 度回りながら push の割合だけ寄る。切り替えた瞬間に今すぐその画角へ
    //   o：{ sec, deg, tilt, push, near（最小の距離）, lookY（見る高さ）, yaw（向き。省くと見せる相手の前から） }
    function doShowcase(list, o){
      stopOrbit(); mode = 'showcase'; var me = {}; orbit = me; o = o || {};
      if (!list || !list.length) return;
      var c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9, dsum = 0, hmax = 0;
      list.forEach(function(q){ c0 = Math.min(c0, q.c); c1 = Math.max(c1, q.c); r0 = Math.min(r0, q.r); r1 = Math.max(r1, q.r); var inf = B.unit ? B.unit(q.id) : null; dsum += inf && inf.dir != null ? inf.dir : 90; hmax = Math.max(hmax, q.height || 1.6); });
      var cc = (c0 + c1)/2, cr = (r0 + r1)/2, spread = Math.max(c1 - c0, r1 - r0, 1);
      var v = P('overview'); ang(v, A('all'));
      var dir = (dsum/list.length)*Math.PI/180, yaw0 = o.yaw != null ? o.yaw : Math.atan2(Math.cos(dir), Math.sin(dir))*180/Math.PI;   // 見せる相手の向いている前から（3D盤：カメラ＝見る所＋(sin y, cos y)、向き＝(cos dir, sin dir)）
      if (o.yaw == null && B.height) yaw0 = clearYaw(cc, cr, yaw0, h0());   // 物にさえぎられない向きを選ぶ
      function h0(){ return B.height(Math.round(cc), Math.round(cr)); }
      var tilt = o.tilt != null ? o.tilt : 32, dist = Math.max(o.near || 4.5, spread*1.25 + 3.5), lookY = o.lookY != null ? o.lookY : hmax*.45, t0 = performance.now(), first = true;
      var lv = (window.Board3D && Board3D.DEFAULTS.lv) || .5, h = B.height ? B.height(Math.round(cc), Math.round(cr))*lv : 0;
      B.focus(cc, cr, h);
      (function g(){
        if (orbit !== me && !me.old) return; var to = orbit === me ? B.view : B.viewOld;
        var k = Math.min(1, (performance.now() - t0)/(Math.max(.1, o.sec || 2.5)*1000)), e = easeOf(k, o.ease);
        look({ tilt:tilt, dist:dist*(1 - (o.push != null ? o.push : .12)*e), yaw:yaw0 + (o.deg != null ? o.deg : 12)*e, lookY:lookY, pitch:0 }, null, to);
        if (first && orbit === me){ first = false; if (B.snapView) B.snapView(); }
        if (k < 1){ var id = requestAnimationFrame(g); if (orbit === me) raf = id; }
      })();
    }
    // 全体：マップの見える範囲（各マスの上面の四隅）を実際に映して測り、ページの飾り（o.frame の px）をよけた枠に、上下左右の余白をそろえて収める
    function fitMap(v){
      var c = (cols-1)/2, r = (rows-1)/2, d = overDist(Object.assign({}, v, { dist:0 }));
      if (!B.mapBounds) return { c:c, r:r, d:overDist(v) };
      var cv = B.renderer.domElement, w = cv.clientWidth || 1, h = cv.clientHeight || 1, m = D.margin, fr = Object.assign({ l:0, r:0, t:0, b:0 }, (o.frame && o.frame()) || {});
      var X0 = -1 + 2*(fr.l + m)/w, X1 = 1 - 2*(fr.r + m)/w, Y0 = -1 + 2*(fr.b + m)/h, Y1 = 1 - 2*(fr.t + m)/h;
      if (X1 - X0 < .2 || Y1 - Y0 < .2){ X0 = -1; X1 = 1; Y0 = -1; Y1 = 1; }
      var yaw = v.yaw != null ? v.yaw : B.yaw(), y = yaw*Math.PI/180, t = Math.max(10, v.tilt || 60)*Math.PI/180, tan = Math.tan(B.camera.fov*Math.PI/360), a = aspect();
      var Rx = Math.cos(y), Rz = -Math.sin(y), Fx = -Math.sin(y), Fz = -Math.cos(y);   // 画面の右向き・奥向き（マス）
      function pose(){ return { c:c, r:r, tilt:v.tilt, yaw:yaw, dist:d, lookY:v.lookY || 0 }; }
      for (var i=0;i<8;i++){
        var b = B.mapBounds(pose());
        d *= Math.max((b.x1 - b.x0)/(X1 - X0), (b.y1 - b.y0)/(Y1 - Y0));   // 大きさを枠に合わせる
        b = B.mapBounds(pose());
        var dx = (X0 + X1)/2 - (b.x0 + b.x1)/2, dy = (Y0 + Y1)/2 - (b.y0 + b.y1)/2;   // 枠の真ん中へずらす
        var sa = -dx*d*tan*a, sb = -dy*d*tan/Math.sin(t);
        c += sa*Rx + sb*Fx; r += sa*Rz + sb*Fz;
      }
      return { c:c, r:r, d:d };
    }
    function overDist(v){
      if (v.dist) return v.dist;
      var fov = B.camera.fov*Math.PI/180, t = v.tilt*Math.PI/180, tan = Math.tan(fov/2);
      return Math.max(rows*Math.sin(t)/2 / tan, cols/2 / (tan*aspect())) * D.fit;
    }
    // 寄って、ゆっくり回る。side が＋ならキャラは画面の左、－なら右
    // editing＝画角を決めている間：回さず、指で動かした角度・距離はそのまま（横位置だけ合わせ続ける）
    function doCloseUp(u, v, editing){
      stopOrbit(); mode = 'closeUp';
      var yaw = v.yaw || 0, t0 = performance.now(), me = {}; orbit = me;
      if (editing) look(v);
      (function f(){
        if (orbit !== me && !me.old) return; var to = orbit === me ? B.view : B.viewOld;
        var now = performance.now(), dt = Math.min(.05, (now - t0)/1000); t0 = now;
        if (editing) yaw = B.yaw(); else yaw += (v.spin || 0)*dt;
        var y = yaw*Math.PI/180, sd = v.side || 0;
        B.focus(u.c + Math.cos(y)*sd, u.r - Math.sin(y)*sd);   // 画面の右向き＝(cos y, -sin y)
        if (!editing) look(v, { yaw:yaw });
        raf = requestAnimationFrame(f);
      })();
    }
    // 横に寄せる：全体の画角（角度・向き）のまま、カメラを引いて横にずらし、マップが画面の xc（左端0〜右端1）あたりに size 倍の大きさで映るように
    function doAside(size, xc, yc, tilt){ stopOrbit(); mode = 'aside'; if (yc == null) yc = .5;
      var v = P('overview'); if (tilt) up(v, tilt); var a = A('aside'); ang(v, a); var s = shift(a, overDist(v) / Math.max(.1, size), v), d = s.d, yaw = (v.yaw != null ? v.yaw : B.yaw())*Math.PI/180;
      var tanH = Math.tan(B.camera.fov*Math.PI/360), visW = 2*d*tanH*aspect(), visH = 2*d*tanH / Math.max(.2, Math.sin((v.tilt || 50)*Math.PI/180));
      var sh = (.5 - xc)*visW, sv = (yc - .5)*visH;   // 画面の真ん中から xc・yc までの距離（マス）。sv は奥行き方向（画面の上＝奥）
      B.focus((cols-1)/2 + Math.cos(yaw)*sh + Math.sin(yaw)*sv*AX.up + s.dc, (rows-1)/2 - Math.sin(yaw)*sh + Math.cos(yaw)*sv*AX.up + s.dr); look(Object.assign({}, v, { dist:d })); }
    // 手番のキャラへ寄る：全体の画角のまま zoom 倍。キャラが画面の xc に来るように横へずらす（技能表などをよける）
    function doFollow(u, zoom, xc, tilt){ stopOrbit(); mode = 'follow'; var ov = P('overview'); if (tilt) up(ov, tilt);
      var a = A(xc != null && Math.abs(xc - .5) > .01 ? 'skill' : 'turn'); ang(ov, a);
      var s = shift(a, overDist(ov) / Math.max(1, zoom || 1), ov), d = s.d,   // 手番はキャラを必ず真ん中へ（マップの端でも寄せる）
      yaw = (ov.yaw || 0)*Math.PI/180;
      var sh = (.5 - (xc == null ? .5 : xc))*2*d*Math.tan(B.camera.fov*Math.PI/360)*aspect();
      B.follow(u.id, Math.cos(yaw)*sh + s.dc, -Math.sin(yaw)*sh + s.dr); look(Object.assign({}, ov, { dist:d })); }   // 行動中のキャラを追う（登る・飛び降りるも、立つ高さまで画面の真ん中に）
    // リング：キャラの向きを見て、真後ろより少し斜め（ringYaw）から見始め、spin 度/秒でキャラを中心にゆっくり回る（0で止まる）。寄り・角度（上下）・位置は場面の調整のまま
    function doRing(u, zoom, spin, style){
      stopOrbit(); mode = 'ring'; var me = {}, t0 = performance.now(); orbit = me;
      var ov0 = P('overview'), a = A('turn'); ang(ov0, a);
      var info = B.unit ? B.unit(u.id) : null, dir = info && info.dir != null ? info.dir : 90, dr = dir*Math.PI/180;
      var yaw0 = Math.atan2(-Math.cos(dr), -Math.sin(dr))*180/Math.PI + D.ringYaw, ph = 0, holdUntil = 0, set = null;   // カメラ＝キャラの後ろ（3D盤：カメラの位置＝見る所＋(sin y, cos y)、キャラの向き＝(cos dir, sin dir)）
      function swing(){ return style === 'sway' ? Math.sin(ph/D.swayAmp)*D.swayAmp : ph*(style === 'left' ? -1 : 1); }
      (function f(){
        if (orbit !== me && !me.old) return; var to = orbit === me ? B.view : B.viewOld;
        var now = performance.now(), dt = Math.min(.05, (now - t0)/1000); t0 = now;
        // 指でなぞって角度が変わっていたら、その角度を採用して ringHold 秒だけ回るのを止める（なぞっている間は止め続ける）
        var gv = B.getView ? B.getView() : null;
        if (set && gv && (Math.abs(gv.yaw - set.yaw) > .01 || Math.abs(gv.tilt - set.tilt) > .01 || Math.abs(gv.pitch - set.pitch) > .01)){
          holdUntil = now + D.ringHold*1000; yaw0 = gv.yaw - swing(); ov0.tilt = gv.tilt; ov0.pitch = gv.pitch; }
        if (now >= holdUntil) ph += (spin || 0)*dt;
        var ov = Object.assign({}, ov0, { yaw:yaw0 + swing() }), s = shift(a, overDist(ov) / Math.max(1, zoom || 1), ov);
        B.follow(u.id, s.dc, s.dr); look(Object.assign({}, ov, { dist:s.d }));
        set = { yaw:ov.yaw, tilt:ov.tilt, pitch:ov.pitch || 0 };
        if (spin) raf = requestAnimationFrame(f);
      })();
    }
    // 肩越し：撃つ人の後ろの低い所から相手を見る（撃つ人は画面の左寄り）
    function doShoulder(a, t){ stopOrbit(); mode = 'shoulder'; var S2 = a.stance === 'prone' ? Object.assign({}, D.shoulder, D.shoulderProne) : D.shoulder;
      var dc = t.c - a.c, dr = t.r - a.r, d = Math.hypot(dc, dr) || 1, yaw = Math.atan2(dc, dr)*180/Math.PI + 180, y = yaw*Math.PI/180;
      A('aim');   // 肩越しは敵が画面から外れないように、カメラの調整（位置・大きさ）は使わない
      var lv = (window.Board3D && Board3D.DEFAULTS.lv) || .5, h = B.height ? B.height(t.c, t.r)*lv : 0;
      B.focus(t.c + Math.cos(y)*S2.side, t.r - Math.sin(y)*S2.side, h);   // 見る所は相手（指で角度を変えても相手を中心に回る）。撃つ人は左手前
      var s = { d:d + S2.back };
      B.view({ tilt:S2.tilt, yaw:yaw, dist:s.d, lookY:S2.lookY, pitch:0 });
      var F = D.aimFree; if (B.limit) B.limit({ yaw:[yaw - F.yaw, yaw + F.yaw], tilt:[S2.tilt - F.down, S2.tilt + F.up] }); }   // 狙いの間は角度だけ少し変えられる（ズームなし）
    // 移動の下見：半透明のキャラ（行き先）を基準に、移動と同じ寄りで映す
    // 移動の下見（半透明のキャラ基準）。ghostStyle：'turn'＝キャラの位置でカメラが回り込む（マップの中心から見てキャラの後ろへ）／'fixed'＝角度はそのまま、マップの中心とキャラの間を見てはみ出さない
    var gStyle = 'turn', gYaw = null;
    function angDiff(a, b){ return ((a - b + 540) % 360) - 180; }
    function doGhost(at){ stopOrbit(); mode = 'ghost'; var ov = P('overview'), a = A('ghost'); ang(ov, a);
      var lv = (window.Board3D && Board3D.DEFAULTS.lv) || .5, h = (B.height ? B.height(at.c, at.r) : 0)*lv;
      var mc = (cols-1)/2, mr = (rows-1)/2, dx = at.c - mc, dz = at.r - mr, half = Math.max(1, Math.min(cols, rows)/2), far = Math.hypot(dx, dz) / half;
      var base = ov.yaw != null ? ov.yaw : B.yaw(), d0 = overDist(ov) / Math.max(1, P('move').zoom || 1), fc = at.c, fr = at.r;
      if (gStyle === 'turn'){
        var G = D.ghostTurn, w = Math.max(0, Math.min(1, (far - G.dead) / Math.max(.01, G.full - G.dead)));
        var want = Math.atan2(dx, dz)*180/Math.PI;   // 画面の奥が「キャラ→マップの中心」になる向き
        var y = base + Math.max(-G.max, Math.min(G.max, angDiff(want, base)))*w*w*(3 - 2*w);
        if (gYaw != null && Math.abs(angDiff(y, gYaw)) < G.step) y = gYaw;   // 少しの動きでは回らない（酔わないように）
        gYaw = y; ov.yaw = y;
        fc = at.c - dx*G.toCenter*w; fr = at.r - dz*G.toCenter*w;   // キャラを少し手前に、奥にマップが広がるように
      } else {
        gYaw = null; ov.yaw = base;
        d0 *= 1 + D.ghostFixed.back*Math.min(1, far);
        var f = clampFocus(at.c, at.r, d0 / (a.k || 1), ov); fc = f.c; fr = f.r;
      }
      var s = shift(a, d0, ov);
      B.focus(fc + s.dc, fr + s.dr, h); look(Object.assign({}, ov, { dist:s.d })); }
    // 移動：全体の画角（角度・向き・高さ）のまま、キャラを中心に zoom 倍だけ寄る
    function doTop(u, v){ stopOrbit(); mode = 'top'; var ov = P('overview'), a = A('move'); ang(ov, a);
      var s = shift(a, overDist(ov) / Math.max(1, v.zoom || 1), ov), d = s.d;   // 移動もキャラを真ん中へ（マップの端でも寄せる）
      B.follow(u.id, s.dc, s.dr); look(Object.assign({}, ov, { dist:d })); }   // 歩く間も追う（高さも）
    // 見る所をマップの内側へ寄せる：画面の右向き・奥向きのそれぞれで、映る幅の半分がマップの端からはみ出さないように
    function clampFocus(c, r, d, v){
      var y = (v.yaw || 0)*Math.PI/180, t = Math.max(10, v.tilt || 60)*Math.PI/180, tan = Math.tan(B.camera.fov*Math.PI/360);
      var Rx = Math.cos(y), Rz = -Math.sin(y), Fx = -Math.sin(y), Fz = -Math.cos(y);   // 画面の右向き・奥向き（マスの c・r 方向）
      var mc = (cols-1)/2, mr = (rows-1)/2, dc = c - mc, dr = r - mr;
      var a = dc*Rx + dr*Rz, b = dc*Fx + dr*Fz;                       // キャラの位置（マップの真ん中から、右・奥へ）
      var ea = (Math.abs(Rx)*cols + Math.abs(Rz)*rows)/2, eb = (Math.abs(Fx)*cols + Math.abs(Fz)*rows)/2;   // マップの広がり
      var va = d*tan*aspect()*D.edge, vb = d*tan/Math.sin(t)*D.edge;   // 映る広さの半分
      function lim(p, e, w){ var m = Math.max(0, e - w); return Math.max(-m, Math.min(m, p)); }
      var a0 = a, b0 = b; a = lim(a, ea, va); b = lim(b, eb, vb);
      a = Math.max(a0 - va*D.keep, Math.min(a0 + va*D.keep, a)); b = Math.max(b0 - vb*D.keep, Math.min(b0 + vb*D.keep, b));   // キャラは画面の内側に残す
      return { c:mc + a*Rx + b*Fx, r:mr + a*Rz + b*Fz };
    }

    function inside(p, w, h){ return p && p.x >= w*S.l && p.x <= w*(1-S.r) && p.y >= h*S.t && p.y <= h*(1-S.b); }
    function seen(list){
      var cv = B.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight;
      return list.every(function(q){ return inside(B.cellScreen(q.c, q.r, 0), w, h) && inside(B.cellScreen(q.c, q.r, H), w, h); });
    }
    function doShow(list, force){
      list = list.filter(Boolean); if (!list.length) return;
      var a = A('show'), v = ang(P('attack'), a), s = shift(a, v.dist, v);
      if (mode !== 'show'){ stopOrbit(); look(Object.assign({}, v, { dist:s.d })); mode = 'show'; force = true; }
      if (!force && seen(list)) return;
      var c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9;
      list.forEach(function(q){ c0 = Math.min(c0, q.c); c1 = Math.max(c1, q.c); r0 = Math.min(r0, q.r); r1 = Math.max(r1, q.r); });
      B.focus((c0 + c1)/2 + s.dc, (r0 + r1)/2 + s.dr);
    }
    // 角度はそのまま、list のマス（キャラ・道）が全部入る大きさにする（敵の移動の道を見せる）。pad＝画面の端に残す割合
    function doFit(list, pad){
      list = list.filter(Boolean); if (!list.length || !B.cellWorld) return;
      stopOrbit(); mode = 'fit'; pad = pad != null ? pad : .3;   // 足元の「残りP」なども入るように余白は広め
      var c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9;
      list.forEach(function(q){ c0 = Math.min(c0, q.c); c1 = Math.max(c1, q.c); r0 = Math.min(r0, q.r); r1 = Math.max(r1, q.r); });
      var cam = B.camera, V = cam.position.constructor;
      var gv = B.getView ? B.getView() : { tilt:50, yaw:0 }, tr = gv.tilt*Math.PI/180, yr = gv.yaw*Math.PI/180;   // 向きは今のカメラの目標の角度から（見上げ・見る高さは無しになる）
      var fw = new V(-Math.sin(yr)*Math.cos(tr), -Math.sin(tr), -Math.cos(yr)*Math.cos(tr)), rt = fw.clone().cross(new V(0, 1, 0)).normalize(), upv = rt.clone().cross(fw).normalize();
      var tv = Math.tan(cam.fov*Math.PI/360), th = tv*aspect();
      var w00 = B.cellWorld(0, 0, 0), w11 = B.cellWorld(1, 1, 0), ax = w11.x - w00.x || 1, az = w11.z - w00.z || 1;   // 世界の位置 → マス
      var pts = []; list.forEach(function(q){ [0, 1.7].forEach(function(h){ var w = B.cellWorld(q.c, q.r, h); pts.push(new V(w.x, w.y, w.z)); }); });
      var lk = B.cellWorld((c0 + c1)/2, (r0 + r1)/2, .4), ctr = new V(lk.x, lk.y, lk.z), D = 4;   // 見る所（カメラが見る高さ）
      for (var it = 0; it < 3; it++){
        // 1) この見る所で、全部が枠（端に pad を残す）に入る距離
        D = 4; pts.forEach(function(w){ var d = w.clone().sub(ctr), z = d.dot(fw);
          D = Math.max(D, Math.abs(d.dot(rt))/(th*(1 - pad)) - z, Math.abs(d.dot(upv))/(tv*(1 - pad)) - z); });
        // 2) 画面の上での広がりの真ん中が、画面の真ん中に来るように見る所をずらす
        var hx0 = 1e9, hx1 = -1e9, vy0 = 1e9, vy1 = -1e9;
        pts.forEach(function(w){ var d = w.clone().sub(ctr), z = D + d.dot(fw), hx = d.dot(rt)/z, vy = d.dot(upv)/z; hx0 = Math.min(hx0, hx); hx1 = Math.max(hx1, hx); vy0 = Math.min(vy0, vy); vy1 = Math.max(vy1, vy); });
        var cp = ctr.clone().addScaledVector(fw, -D), dir = fw.clone().addScaledVector(rt, (hx0 + hx1)/2).addScaledVector(upv, (vy0 + vy1)/2);
        if (Math.abs(dir.y) < 1e-4) break; var t = (ctr.y - cp.y)/dir.y; if (t <= 0) break;
        ctr = cp.addScaledVector(dir, t);
      }
      B.focus((ctr.x - w00.x)/ax, (ctr.z - w00.z)/az, ctr.y - .4); B.view({ dist:D });   // 角度（tilt・yaw）は渡さないので、そのまま
    }
    // 戦闘の流れからの指示（決めている間は覚えておくだけ）
    function cmd(fn){ var sv = (o.screen && o.screen()) || null; last = function(){ scr = sv; fn(); }; if (B.limit) B.limit(null); if (!held) last(); }

    return {
      overview:function(tilt){ cmd(function(){ var v = P('overview'); if (tilt) up(v, tilt); doOverview(v, tilt ? 'above' : 'all'); }); },
      lookView:function(){ cmd(function(){ var v = up(P('overview'), D.above); doOverview(v, 'look', false); }); },   // 🎥と同じ全体の画角（指で動かす／止めるはしない）。敵の動きの見せ場などで使う
      fixed:function(){ cmd(function(){ doOverview(P('overview'), 'all', true); }); },
      // 見渡す：戦闘の流れからの指示を止めて真上からマップ全体。1本指で動かす・2本指で寄る（3D盤の pan）。false で最後の指示に戻る
      lookAround:function(on){
        if (on){ held = true; stopOrbit(); if (B.limit) B.limit(null); var v = up(P('overview'), D.above); scr = 'look'; doOverview(v, 'look', false); if (B.pan) B.pan(true); mode = 'look'; }
        else { if (B.pan) B.pan(false); held = false; mode = ''; if (last) last(); }
      },
      intro:function(sec, deg, wide, snap, ease){ cmd(function(){ doIntro(sec, deg, wide, snap, ease); }); },
      handoff:function(sec){   // 重ねて切り替え：今のカットの動きは止めず「前のカメラ」で続け、sec 秒かけて次のカットへ溶かす（次のカットをすぐ後に呼ぶ）
        if (!B.crossfade) return false; B.crossfade(sec); var o0 = orbit;
        if (o0){ o0.old = true; raf = 0; setTimeout(function(){ o0.old = false; }, (sec || 1)*1000 + 100); }
        return true; },
      gaze:function(c, r, o){ cmd(function(){ doGaze(c, r, o); }); },   // 低い所から見上げるカット（巨体のボス）
      showcase:function(list, o){ cmd(function(){ doShowcase(list, o); }); },   // 見せ場のカット（敵・ボス）   // 始まりの見せ場：マップ全体を斜めからゆっくり回す
      fit:function(list, pad){ cmd(function(){ doFit(list, pad); }); },   // 角度はそのまま、全部入る大きさに
      center:function(u){ cmd(function(){ stopOrbit(); mode = 'center'; B.follow(u.id, 0, 0); }); },   // 寄りも角度もそのまま、キャラを画面の真ん中へ（手番のカットイン）
      follow:function(u, zoom, xc, tilt){ cmd(function(){ doFollow(u, zoom, xc, tilt); }); },
      ring:function(u, zoom, spin, style){ cmd(function(){ doRing(u, zoom, spin, style); }); },   // リング：キャラの向きから見て、ゆっくり回る
      closeUp:function(u, id){ cmd(function(){ doCloseUp(u, P(id || 'ring')); }); },
      top:function(u){ cmd(function(){ doTop(u, P('move')); }); },
      ghost:function(at){ cmd(function(){ doGhost(at); }); },
      ghostStyle:function(st){ gStyle = st === 'fixed' ? 'fixed' : 'turn'; gYaw = null; },   // 下見のカメラ：'turn' 回る／'fixed' 回らない
      shoulder:function(a, t){ cmd(function(){ doShoulder(a, t); }); },
      aside:function(size, xc, yc, tilt){ cmd(function(){ doAside(size, xc, yc, tilt); }); },
      show:function(list, force){ cmd(function(){ doShow(list, force); }); },
      scene:function(){ return cur; },
      refresh:function(){ mode = ''; if (last) last(); },
      preview:function(id, u, v){
        v = Object.assign({}, D.presets[id] || {}, v || {});
        if (id === 'overview') doOverview(v);
        else if (id === 'ring' || id === 'skill') doCloseUp(u, v, true);
        else if (id === 'move') doTop(u, v);
        else { stopOrbit(); mode = 'preview'; B.focus(u.c, u.r); look(v); }
      },
      hold:function(on){ held = !!on; if (!held){ mode = ''; if (last) last(); } else stopOrbit(); },
      setMap:function(c, r){ cols = c; rows = r; },
      seen:seen, mode:function(){ return mode; }, stop:stopOrbit
    };
  }

  window.BattleCamera = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
