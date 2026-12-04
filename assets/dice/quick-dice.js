/* 簡易ダイスの部品（QuickDice） v1.1.0
   敵の判定などで使う小さなダイス。十の位・一の位の10面ダイス2つが、その場でクルクル回ってパッと止まり、
   下に「🎲 80/？ 成功」を出す。ダイスの見た目はダイス部品（HorrorDice）と同じ面の絵（face2-kite2.webp）。
   すべてフェードで出て、フェードで消える。
   使い方：
     var qd = QuickDice.create({ parent:舞台の要素, THREE:three.js, base:'../assets/dice/' });
     qd.roll({ value:80, x:画面のx, y:画面のy, target:'？', result:'成功', good:true }).then(...)   消え終わったら進む
       value＝出目（1〜100）、target＝目標値の見せ方（'？' など）、result＝結果の文字、good＝成功の色にするか、onStart／onStop＝回り始め・止まった時（音を鳴らすなど）
   数値は DEFAULTS に集約。
*/
(function(){
  'use strict';
  var VERSION = '1.1.0';
  var DEFAULTS = {
    size: [210, 120],   // ダイスを映す枠（px）
    spin: 850,          // 回っている時間（ミリ秒）
    stop: 160,          // 止まるまで（パッと）
    hold: 1100,         // 止まってから消えるまで
    fade: 250,          // 出る・消える
    tilt: [-.32, .22]   // 止まった時の傾き（立体に見えるように）
  };
  var css = '.qd-wrap{position:absolute;z-index:40;pointer-events:none;transform:translate(-50%,-100%);opacity:0;transition:opacity var(--f) ease;text-align:center;}'
    + '.qd-wrap.on{opacity:1;}'
    + '.qd-wrap canvas{display:block;margin:0 auto;filter:drop-shadow(0 4px 6px rgba(0,0,0,.7));}'
    + '.qd-txt{margin-top:-4px;font-family:"Shippori Mincho","Hiragino Mincho ProN",serif;font-size:20px;color:#f1e3bf;letter-spacing:.06em;white-space:nowrap;'
    + 'text-shadow:0 0 4px #000,0 0 2px #000;opacity:0;transform:scale(.8);transition:opacity .18s ease,transform .18s ease;}'
    + '.qd-txt.on{opacity:1;transform:scale(1);}'
    + '.qd-txt b{font-weight:bold;margin-left:.4em;}.qd-txt b.good{color:#9fe3a0;}.qd-txt b.bad{color:#d98a7c;}';
  function inject(){ if (document.getElementById('qd-css')) return; var s = document.createElement('style'); s.id = 'qd-css'; s.textContent = css; document.head.appendChild(s); }
  // 面の絵の角（画像の割合）：上＝とがった頂点、左右、下
  var KITE = { top:[.4992, .0093], right:[.8855, .5844], bottom:[.4983, .9882], left:[.1122, .5849] };

  function create(o){
    inject(); o = o || {};
    var T = o.THREE, parent = o.parent || document.body, base = o.base || '../assets/dice/', D = Object.assign({}, DEFAULTS, o.opt || {});
    var wrap = document.createElement('div'); wrap.className = 'qd-wrap'; wrap.style.setProperty('--f', D.fade + 'ms');
    var txt = document.createElement('div'); txt.className = 'qd-txt';
    parent.appendChild(wrap);
    var renderer = null, scene, cam, dice = [], img = null, raf = 0, ready = null;
    function loadImg(){ if (ready) return ready; ready = new Promise(function(ok){ var im = new Image(); im.onload = function(){ img = im; ok(); }; im.onerror = function(){ ok(); }; im.src = base + 'face2-kite2.webp'; }); return ready; }
    // 面の絵：絵の上に数字（とがった頂点の方を上に）
    function faceTex(label, tens){
      var S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; var g = cv.getContext('2d');
      if (img) g.drawImage(img, 0, 0, S, S); else { g.fillStyle = '#c8b48a'; g.fillRect(0, 0, S, S); }
      if (tens){ g.save(); g.beginPath(); [KITE.top, KITE.right, KITE.bottom, KITE.left].forEach(function(p, i){ if (i) g.lineTo(p[0]*S, p[1]*S); else g.moveTo(p[0]*S, p[1]*S); }); g.closePath(); g.fillStyle = 'rgba(110,10,10,.4)'; g.fill(); g.restore(); }
      var fs = (label.length > 1 ? .2 : .27)*S, y = .42*S;
      g.font = '600 ' + fs + 'px "Shippori Mincho","Hiragino Mincho ProN","Times New Roman",serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,238,200,.5)'; g.fillText(label, S/2 + fs*.03, y + fs*.05);
      var gr = g.createLinearGradient(0, y - fs*.4, 0, y + fs*.4); gr.addColorStop(0, '#070402'); gr.addColorStop(.6, '#1c1007'); gr.addColorStop(1, '#3a2410');
      g.fillStyle = gr; g.fillText(label, S/2, y);
      if (label === '6' || label === '9'){ g.fillStyle = '#1c1007'; g.fillRect(S/2 - fs*.18, y + fs*.46, fs*.36, fs*.05); }
      var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
    }
    // 10面ダイス：上下にとがった頂点、間に上下交互の10個の頂点。面はたこ形
    function makeDie(tens){
      var h = 1, k = h*(1 - Math.cos(Math.PI/5))/(1 + Math.cos(Math.PI/5)), ring = [];
      for (var i=0;i<10;i++){ var a = i*Math.PI/5; ring.push(new T.Vector3(Math.cos(a), i%2 ? -k : k, Math.sin(a))); }
      var top = new T.Vector3(0, h, 0), bot = new T.Vector3(0, -h, 0), group = new T.Group(), faces = [];
      for (var f=0; f<10; f++){
        var j = f>>1, isTop = f%2 === 0, pole = isTop ? top : bot,
          s1 = isTop ? ring[(2*j)%10] : ring[(2*j+1)%10], far = isTop ? ring[(2*j+1)%10] : ring[(2*j+2)%10], s2 = isTop ? ring[(2*j+2)%10] : ring[(2*j+3)%10];
        var c = pole.clone().add(s1).add(far).add(s2).multiplyScalar(.25);
        var n = new T.Vector3().subVectors(s1, pole).cross(new T.Vector3().subVectors(s2, pole)).normalize(); if (n.dot(c) < 0) n.negate();
        // 外から見て、頂点を上にした時の左右を決める
        var up = pole.clone().sub(c), right = new T.Vector3().crossVectors(up, n);
        var L = s1, R = s2; if (s1.clone().sub(c).dot(right) > 0){ L = s2; R = s1; }
        var pos = [pole, L, far, pole, far, R], uv = [KITE.top, KITE.left, KITE.bottom, KITE.top, KITE.bottom, KITE.right];
        var geo = new T.BufferGeometry(), P = [], U = [];
        pos.forEach(function(p, i){ P.push(p.x, p.y, p.z); U.push(uv[i][0], 1 - uv[i][1]); });
        geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); geo.computeVertexNormals();
        var val = isTop ? j*2 : j*2 + 1, label = tens ? (val === 0 ? '00' : String(val*10)) : String(val);
        var m = new T.Mesh(geo, new T.MeshStandardMaterial({ map:faceTex(label, tens), roughness:.55, metalness:.25, side:T.FrontSide }));
        group.add(m); faces.push({ val:val, n:n, up:up.normalize() });
      }
      return { g:group, faces:faces, w:new T.Vector3(), q0:null, q1:null };
    }
    function setup(){
      if (renderer) return;
      renderer = new T.WebGLRenderer({ alpha:true, antialias:true }); renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(D.size[0], D.size[1]);
      renderer.outputColorSpace = T.SRGBColorSpace;
      scene = new T.Scene(); cam = new T.PerspectiveCamera(30, D.size[0]/D.size[1], .1, 50); cam.position.set(0, 0, 5.8);
      scene.add(new T.AmbientLight(0xffffff, 1.1)); var dl = new T.DirectionalLight(0xfff0d8, 2.4); dl.position.set(-2, 3, 4); scene.add(dl);
      dice = [makeDie(true), makeDie(false)]; dice[0].g.position.x = -1.15; dice[1].g.position.x = 1.15;
      dice.forEach(function(d){ scene.add(d.g); });
      wrap.appendChild(renderer.domElement); wrap.appendChild(txt);
    }
    // その面を手前に、とがった頂点を上に向ける向き（少し傾けて立体に）
    function faceQuat(d, val){
      var f = d.faces.filter(function(x){ return x.val === val; })[0], z = f.n.clone(), y = f.up.clone().sub(z.clone().multiplyScalar(f.up.dot(z))).normalize(), x = new T.Vector3().crossVectors(y, z);
      var m = new T.Matrix4().makeBasis(x, y, z).transpose(), q = new T.Quaternion().setFromRotationMatrix(m);
      var tilt = new T.Quaternion().setFromEuler(new T.Euler(D.tilt[0], D.tilt[1]*(d === dice[0] ? 1 : -1), 0));
      return tilt.multiply(q);
    }
    function roll(opt){
      opt = opt || {};
      return loadImg().then(function(){ return new Promise(function(done){
        setup();
        var v = Math.max(1, Math.min(100, opt.value | 0)), tens = Math.floor((v % 100)/10), ones = v % 10;   // 100 は 00＋0
        wrap.style.left = (opt.x != null ? opt.x : parent.clientWidth/2) + 'px'; wrap.style.top = (opt.y != null ? opt.y : parent.clientHeight*.4) + 'px';
        txt.className = 'qd-txt'; txt.innerHTML = '🎲 ' + v + '/' + (opt.target != null ? opt.target : '？') + (opt.result ? '<b class="' + (opt.good ? 'good' : 'bad') + '">' + opt.result + '</b>' : '');
        dice.forEach(function(d){ d.g.quaternion.setFromEuler(new T.Euler(Math.random()*6, Math.random()*6, Math.random()*6)); d.w.set(rnd(), rnd(), rnd()).normalize().multiplyScalar(14 + Math.random()*6); d.q0 = null; });
        dice[0].q1 = faceQuat(dice[0], tens); dice[1].q1 = faceQuat(dice[1], ones);
        void wrap.offsetWidth; wrap.classList.add('on'); if (opt.onStart) opt.onStart();
        var t0 = performance.now(), last = t0, shown = false; cancelAnimationFrame(raf);
        (function frame(now){
          var el = now - t0, dt = Math.min(.05, (now - last)/1000); last = now;
          dice.forEach(function(d){
            if (el < D.spin){ var sp = d.w.length()*(1 - el/D.spin*.5)*dt; if (sp > 0) d.g.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(d.w.clone().normalize(), sp)); d.g.position.y = Math.abs(Math.sin(el/D.spin*Math.PI*2))*.25; }
            else { if (!d.q0) d.q0 = d.g.quaternion.clone(); var k = Math.min(1, (el - D.spin)/D.stop); k = 1 - Math.pow(1 - k, 3); d.g.quaternion.slerpQuaternions(d.q0, d.q1, k); d.g.position.y *= .8; }
          });
          renderer.render(scene, cam);
          if (!shown && el >= D.spin + D.stop){ shown = true; txt.classList.add('on'); if (opt.onStop) opt.onStop(); }
          if (el < D.spin + D.stop + D.hold){ raf = requestAnimationFrame(frame); return; }
          wrap.classList.remove('on'); setTimeout(function(){ txt.classList.remove('on'); done(); }, D.fade);
        })(t0);
      }); });
    }
    function rnd(){ return Math.random()*2 - 1; }
    return { roll:roll };
  }
  window.QuickDice = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
