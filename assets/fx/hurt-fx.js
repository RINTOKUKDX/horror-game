/* ダメージ演出の部品（HurtFX） v1.1.0
   ダメージの量で演出を段階的に重ねる。画面の揺れ・画面が赤くなる・画面に血が付く（べちゃっ）。
   キャラが赤くなる・やられの動きはページ側（段階 level を返すので、それを見て頼む）。
   使い方：
     var H = HurtFX.create({ base:'../assets/fx/blood/'（血の形の絵の場所）, parent:舞台の要素, shake:揺らす要素（省略で parent）, se:function(名前, 設定){ 音係へ } });
     var lv = H.hit({ dmg:5, dead:false, ally:true })   段階を返す（1〜6、死ぬ時 7）。ally:false の時は揺れだけ（画面の赤と血は味方が受けた時）
     H.level(dmg, dead)    段階だけ計算
     H.shake(強さ) / H.red() / H.blood(量 1|2|'dead')   一つずつ出す
     H.clear(秒)           血をすっと消す（語りの窓が閉じた後に呼ぶ）
   段階（DEFAULTS.steps のダメージ以上で上がる）：
     1 動きだけ → 2 ＋画面が一瞬揺れる → 3 ＋キャラが一瞬赤く → 4 ＋画面も一瞬赤く → 5 ＋血が付く（血の音） → 6 血が倍 → 7 死ぬ：画面全体が血まみれ
*/
(function(){
  'use strict';
  var VERSION = '1.1.0';
  var DEFAULTS = {
    steps: [1, 2, 3, 4, 5, 7],   // この数以上のダメージで段階1〜6
    shake: { time:.38, px:[0, 0, 7, 9, 11, 14, 16, 22] },   // 段階ごとの揺れ幅（px）
    red: { time:.75, alpha:.55 },
    blood: { pop:.12, clear:.9, se:'血がたれる1', seBig:'ゾンビに体をえぐられる', images:9 },   // images＝血の形の絵の数（assets/fx/blood/splat1〜.webp）
    z: 46   // 語りの窓（45）より上。真ん中は空けて置く
  };
  var css = '.hf-red{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(150,0,0,.2),rgba(150,0,0,.75));}'
    + '.hf-red.on{animation:hf-red var(--t) ease-out;}'
    + '@keyframes hf-red{0%{opacity:0}10%{opacity:var(--a)}100%{opacity:0}}'
    + '.hf-blood{position:absolute;inset:0;pointer-events:none;opacity:0;transform:scale(1.04);transition:opacity var(--p) ease-out,transform var(--p) ease-out;}'
    + '.hf-blood.on{opacity:1;transform:scale(1);}'
    + '.hf-blood.off{opacity:0;transform:scale(1);transition:opacity var(--c) ease-in;}'
    + '@keyframes hf-shake{0%{translate:0 0}15%{translate:calc(var(--s)*-1) calc(var(--s)*.4)}30%{translate:var(--s) calc(var(--s)*-.5)}45%{translate:calc(var(--s)*-.7) calc(var(--s)*.3)}60%{translate:calc(var(--s)*.5) calc(var(--s)*-.2)}80%{translate:calc(var(--s)*-.2) 0}100%{translate:0 0}}';
  function inject(){ if (document.getElementById('hf-css')) return; var s = document.createElement('style'); s.id = 'hf-css'; s.textContent = css; document.head.appendChild(s); }

  // ---- 血の絵（その場で描く） ----
  // 描き方：①ぼかした丸をたくさん重ねて「血の量の地図」を作る → ②ある濃さで切る（丸どうしがとろっとつながり、縁が自然になる）
  //         ③地図をぼかして厚みにし、厚い所は暗い赤・薄い縁は明るく透ける赤、厚みの傾きで左上から光が当たったつや
  function rnd(a, b){ return a + Math.random()*(b-a); }
  function dot(c, x, y, r){ var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); }
  // 一つの血しぶき（地図の上に描く）
  function splatMask(c, x, y, r, dr){
    var i, j;
    for (i=0;i<10;i++) dot(c, x + rnd(-.45, .45)*r, y + rnd(-.45, .45)*r, r*rnd(.35, .7));   // 本体
    var rays = 9 + (Math.random()*9|0);
    for (i=0;i<rays;i++){   // とげ：外へ行くほど細く、先に少し大きな玉
      var a = rnd(0, 6.283), L = r*rnd(.9, 2.2), n = 6 + (Math.random()*5|0), w0 = r*rnd(.12, .22);
      for (j=0;j<=n;j++){ var t = j/n, d = r*.4 + (L - r*.4)*t; dot(c, x + Math.cos(a)*d, y + Math.sin(a)*d, w0*(1 - t*.75)); }
      if (Math.random() < .7){ var d2 = L + r*rnd(.1, .35); dot(c, x + Math.cos(a)*d2, y + Math.sin(a)*d2, w0*rnd(.45, .8)); }
    }
    var sp = 40 + (Math.random()*50|0);
    for (i=0;i<sp;i++){   // 飛び散った粒（遠いほど小さく、外向きに少し細長い）
      var a2 = rnd(0, 6.283), L2 = r*(1.1 + Math.pow(Math.random(), 1.4)*2.8), s = r*rnd(.03, .09)*(1.5 - L2/(r*4.2));
      var px = x + Math.cos(a2)*L2, py = y + Math.sin(a2)*L2; dot(c, px, py, Math.max(1.5, s));
      if (Math.random() < .4) dot(c, px + Math.cos(a2)*s*1.4, py + Math.sin(a2)*s*1.4, Math.max(1, s*.6));
    }
    if (dr){ var nd = 1 + (Math.random()*3|0);   // 垂れ：下へ流れて、先に玉
      for (i=0;i<nd;i++){ var dx = x + rnd(-.55, .55)*r, w = r*rnd(.07, .13), len = r*rnd(.9, 3.2), yy = y + r*.25, wob = rnd(-1, 1)*w*.6;
        for (var k=0; k<len; k+=w*.45){ var tt = k/len; dot(c, dx + Math.sin(tt*5)*wob, yy + k, w*(1.05 - tt*.35)); }
        dot(c, dx + Math.sin(5)*wob, yy + len + w*.3, w*1.25); } }
  }
  function streakMask(c, x, y, len, w){   // 上から垂れる細い筋（死ぬ時）
    var wob = rnd(-1, 1)*w; for (var k=0; k<len; k+=w*.4){ var t = k/len; dot(c, x + Math.sin(t*4)*wob, y + k, w*(1 - t*.3)); } dot(c, x + Math.sin(4)*wob, y + len, w*1.3);
  }
  // 地図 → 血の色（しきい値で縁を作り、厚みと傾きで色とつや）
  function render(mask, out){
    var W = mask.width, H = mask.height, mc = mask.getContext('2d');
    var bl = document.createElement('canvas'); bl.width = W; bl.height = H; var bc = bl.getContext('2d');
    bc.filter = 'blur(' + Math.max(2, W/260).toFixed(1) + 'px)'; bc.drawImage(mask, 0, 0);
    var m = mc.getImageData(0, 0, W, H).data, b = bc.getImageData(0, 0, W, H).data;
    var oc = out.getContext('2d'), img = oc.createImageData(W, H), o = img.data, lo = 60, hi = 110;
    for (var y=1; y<H-1; y++) for (var x=1; x<W-1; x++){
      var i = (y*W + x)*4, a = m[i+3]; if (a < lo) continue;
      var cut = a >= hi ? 1 : (a - lo)/(hi - lo);   // 縁をなめらかに
      var th = b[i+3]/255;   // 厚み
      var gx = (b[i+7] - b[i-1])/255, gy = (b[i+W*4+3] - b[i-W*4+3])/255;   // 厚みの傾き
      var lit = Math.max(0, -(gx*.7 + gy*.7))*5, spec = Math.pow(Math.min(1, lit), 2.5)*.9, edge = Math.max(0, 1 - th*1.6);
      var R = 70 + 95*edge - 30*th, G = 2 + 8*edge, B = 4 + 8*edge;
      o[i] = Math.min(255, R + spec*200); o[i+1] = Math.min(255, G + spec*150); o[i+2] = Math.min(255, B + spec*140);
      o[i+3] = 255*cut*Math.min(.97, .55 + th*.45 + (a/255)*.15 + spec*.3);
    }
    oc.putImageData(img, 0, 0);
  }
  // 画面の縁のどこか（真ん中の文字の所は避ける）
  function edgePos(W, H){
    for (var i=0;i<20;i++){ var x = rnd(.02, .98)*W, y = rnd(.04, .96)*H, ex = (x/W - .5)/.36, ey = (y/H - .5)/.26;
      if (ex*ex + ey*ey > 1) return [x, y]; }
    return [rnd(0, .15)*W, rnd(0, 1)*H];
  }
  // 血の形の絵（墨のしぶきを取り込んだもの。白は透明、濃さ＝血の量）。読み込めるまでは手で描いた形を使う
  var IMGS = [], imgBase = null;
  function loadImgs(base){
    if (imgBase === base) return; imgBase = base;
    for (var i=1;i<=DEFAULTS.blood.images;i++){ (function(im){ im.onload = function(){ IMGS.push(im); }; im.src = base + 'splat' + i + '.webp'; })(new Image()); }
  }
  // 絵を一つ、回して・裏返して・大きさを変えて地図に置く
  function stamp(c, x, y, size){
    var im = IMGS[Math.random()*IMGS.length|0], k = size / Math.max(im.width, im.height);
    c.save(); c.translate(x, y); c.rotate(rnd(0, 6.283)); c.scale(k*(Math.random() < .5 ? -1 : 1), k*rnd(.85, 1.15));
    c.drawImage(im, -im.width/2, -im.height/2); c.restore();
  }
  function blob(c, x, y, size, dr){ if (IMGS.length) stamp(c, x, y, size); else splatMask(c, x, y, size*.12, dr); }
  // cv（表示する画面）に重ねて描く。計算は小さめの絵で行い、引き伸ばして貼る
  function paint(cv, amount){
    var S = .6, W = Math.max(1, cv.width*S|0), H = Math.max(1, cv.height*S|0), u = Math.min(W, H);
    var mask = document.createElement('canvas'); mask.width = W; mask.height = H; var c = mask.getContext('2d');
    if (amount === 'dead'){
      for (var i=0;i<12;i++){ var p = edgePos(W, H); blob(c, p[0], p[1], u*rnd(.6, 1.1), true); }
      for (var j=0;j<12;j++) streakMask(c, rnd(0, W), -4, H*rnd(.08, .45), u*rnd(.006, .015));
      for (var k=0;k<3;k++) blob(c, rnd(.3, .7)*W, rnd(.3, .7)*H, u*rnd(.15, .25), false);   // 真ん中は小さく
    } else {
      var n = amount === 2 ? 5 : 1 + (Math.random()*2|0), side = Math.random() < .5;
      for (var m=0; m<n; m++){ var q = edgePos(W, H);
        if (amount !== 2) q = m === 0 ? [(side ? rnd(.05, .2) : rnd(.8, .95))*W, rnd(.2, .8)*H] : [q[0]*.22 + (side ? 0 : W*.78), q[1]];   // 少ない時は片側にまとめる
        blob(c, q[0], q[1], u*(m === 0 ? rnd(.75, 1) : rnd(.35, .6)), Math.random() < .7); }
    }
    var out = document.createElement('canvas'); out.width = W; out.height = H; render(mask, out);
    var g = cv.getContext('2d');
    if (amount === 'dead'){   // 画面の縁から血に染まる
      var vg = g.createRadialGradient(cv.width/2, cv.height/2, Math.min(cv.width, cv.height)*.2, cv.width/2, cv.height/2, Math.max(cv.width, cv.height)*.75);
      vg.addColorStop(0, 'rgba(60,0,0,.25)'); vg.addColorStop(.5, 'rgba(55,0,0,.6)'); vg.addColorStop(1, 'rgba(20,0,0,.95)'); g.fillStyle = vg; g.fillRect(0, 0, cv.width, cv.height);
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(out, 0, 0, cv.width, cv.height);
  }

  function create(o){
    inject(); o = o || {};
    loadImgs(o.base || '../assets/fx/blood/');
    var parent = o.parent || document.body, shakeEl = o.shake || parent, se = o.se || function(){};
    var red = document.createElement('div'); red.className = 'hf-red'; red.style.zIndex = DEFAULTS.z; parent.appendChild(red);
    var cv = null, bloodOn = false, tOff = 0;
    function level(dmg, dead){ if (dead) return 7; var lv = 0; DEFAULTS.steps.forEach(function(s, i){ if (dmg >= s) lv = i + 1; }); return Math.max(1, lv); }
    function shake(px){
      shakeEl.style.setProperty('--s', (px || 10) + 'px'); shakeEl.style.animation = 'none'; void shakeEl.offsetWidth;
      shakeEl.style.animation = 'hf-shake ' + DEFAULTS.shake.time + 's ease-out';
    }
    function flashRed(){ red.style.setProperty('--t', DEFAULTS.red.time + 's'); red.style.setProperty('--a', DEFAULTS.red.alpha); red.classList.remove('on'); void red.offsetWidth; red.classList.add('on'); }
    function blood(amount){
      clearTimeout(tOff);
      if (!cv){ cv = document.createElement('canvas'); cv.className = 'hf-blood'; cv.style.zIndex = DEFAULTS.z; parent.appendChild(cv); }
      var dpr = Math.min(2, window.devicePixelRatio || 1), r = parent.getBoundingClientRect();
      if (!bloodOn){ cv.width = Math.max(1, r.width*dpr|0); cv.height = Math.max(1, r.height*dpr|0); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); }
      cv.style.width = '100%'; cv.style.height = '100%';
      cv.style.setProperty('--p', DEFAULTS.blood.pop + 's'); cv.style.setProperty('--c', DEFAULTS.blood.clear + 's');
      paint(cv, amount);   // 付いている血に重ねる
      cv.classList.remove('off'); if (!bloodOn){ cv.classList.remove('on'); void cv.offsetWidth; } cv.classList.add('on'); bloodOn = true;
      se(amount === 1 ? DEFAULTS.blood.se : DEFAULTS.blood.seBig, { vol:amount === 'dead' ? 1 : .85 });
    }
    function clear(sec){
      if (!cv || !bloodOn) return; if (sec != null) cv.style.setProperty('--c', sec + 's');
      cv.classList.add('off'); bloodOn = false;
      tOff = setTimeout(function(){ if (!bloodOn){ cv.classList.remove('on', 'off'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); } }, ((sec != null ? sec : DEFAULTS.blood.clear))*1000 + 50);
    }
    function hit(i){
      i = i || {}; var lv = level(i.dmg || 0, i.dead);
      if (lv >= 2) shake(DEFAULTS.shake.px[lv]);
      if (i.ally === false) return lv;
      if (lv >= 4) flashRed();
      if (lv === 5) blood(1); else if (lv === 6) blood(2); else if (lv >= 7) blood('dead');
      return lv;
    }
    return { hit:hit, level:level, shake:shake, red:flashRed, blood:blood, clear:clear, has:function(){ return bloodOn; } };
  }
  window.HurtFX = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
