// 3D盤部品（Board3D）
// 盤（床・壁・家具）を three.js の本物の3Dで描く。懐中電灯は本物の光と影、カメラはなめらかに追いかける。
// ページ側からは「この部屋を描いて」「このキャラをここへ」「この光にして」「このキャラを追って」だけを頼む。中身は触らない。
//
// 使い方（ページ側）
//   <script type="importmap">{"imports":{"three":"../assets/lib/three/build/three.module.min.js"}}</script>
//   <script type="module" src="../assets/board3d/board3d.js"></script>
//   用意ができると window.Board3D ができて、'board3d-ready' の合図が出る。
//
//   var b = Board3D.create({ canvas:cv, onTap:function(c, r){ ... } });
//   b.setStage({ cols:10, rows:8, cells:{ key:種類番号 }, obs:OBS })   key＝r*100+c（戦闘盤と同じ）
//   b.addUnit({ id:'a1', side:'ally', c:2, r:6, dir:270, light:'torch' })   dir＝向き（度、0＝右、90＝下）
//   b.moveUnit('a1', c, r, 秒)  → Promise（着いたら終わる）。向きも進む方へなめらかに回る
//   addUnit に model:'GLBのURL', height:背の高さ を付けると、3Dキャラ（Chara3D）を盤の中に立たせる（歩くと歩きの動き）
//   b.chara('a1') → そのキャラの Chara3D（setMode('battle') や play('slash') を頼める）
//   b.faceUnit('a1', 度)  b.setLight('a1', 'torch'|'broken'|'lamp'|'none')  b.removeUnit('a1')
//   b.follow('a1')  カメラが追う   b.view({ tilt, yaw, dist })  画角（なめらかに変わる）
//   b.setShadows(true/false)  影のオン・オフ（重い時用）   b.dispose()
//
// 1マス＝長さ1。数値はすべて DEFAULTS に集約。

import * as THREE from 'three';

var VERSION = '0.3.0';

var DEFAULTS = {
  bg: 0x050407,          // 盤の外の色
  exposure: 1.35,        // 全体の明るさ
  hemi: [0x6a7a9a, 0x2a1c10, 1.1],   // 周りのうす明かり（暗い所も家具や床がうっすら見える）
  torch: { color:0xffe2b0, power:65, dist:8.5, angle:38, penumbra:0.55, height:1.15, sway:1.6 },   // 懐中電灯（angle＝片側の角度）
  broken:{ color:0xffd29a, power:38, dist:5.5, angle:34, penumbra:0.6 },                          // 壊れかけ（チカチカ）
  lamp:  { color:0xfff0d0, power:14, dist:12, height:2.4 },                                         // 電気（周り全部）
  self:  { color:0xffd8a0, power:3, dist:2.8 },   // 自分の足元のほのかな明かり
  face:  { color:0xfff1e0, power:1.2, dist:2.2, toCam:1.1, height:1.6 },   // キャラをきれいに見せる光（カメラ側の斜め上から。届く範囲は狭い）
  shadow: 1024,          // 影の細かさ（大きいほどきれい・重い）
  cam: { tilt:52, yaw:0, dist:8.5, fov:40, minDist:3.5, maxDist:18, minTilt:20, maxTilt:85, ease:4.5, follow:5 },
  walk: 0.32,            // 1マス歩く秒数
  turn: 9,               // 振り向きの速さ（大きいほど速い）
  dragYaw: 0.35, dragTilt: 0.25,   // 指でなぞった時の回る量
  maxRatio: 1.5          // 画面の細かさの上限（重さ対策）
};

// 家具の見た目（戦闘盤の cls と同じ名前）
var LOOK = {
  wood:   { top:'#9a7a50', side:'#5e4630', pat:'plank' },
  rock:   { top:'#7c7c86', side:'#4c4c54', pat:'stone' },
  wall:   { top:'#6e5e56', side:'#5e4034', pat:'brick' },
  pillar: { top:'#b0aa9c', side:'#9a9486', shape:'cyl' },
  barrel: { top:'#6a4c2e', side:'#6a4a2c', shape:'cyl', pat:'plankV' },
  altar:  { top:'#2e2238', side:'#221a2c', glow:0x7a1a1a },
  shelf:  { top:'#4e3220', side:'#4a2e1a', pat:'books' },
  solid:  { top:'#121014', side:'#18161c', pat:'brick' },
  circle: { flat:1 }
};

// ===== 手描きの模様（画像ファイルを使わず、その場で作る）=====
var texCache = {};
function canvasTex(name, w, h, draw, rep){
  if (texCache[name]) return texCache[name];
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var g = cv.getContext('2d'); draw(g, w, h);
  var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]);
  return (texCache[name] = t);
}
function rnd(s){ return function(){ s = (s*16807) % 2147483647; return (s-1)/2147483646; }; }
function shade(hex, k){ var n = parseInt(hex.slice(1),16), r = n>>16, g = n>>8&255, b = n&255;
  function f(v){ return Math.max(0, Math.min(255, Math.round(v*k))); } return 'rgb('+f(r)+','+f(g)+','+f(b)+')'; }
function pattern(kind, base){
  return canvasTex(kind+base, 128, 128, function(g, w, h){
    var R = rnd(kind.length*97 + base.length*13 + 7), i, y, x;
    g.fillStyle = base; g.fillRect(0,0,w,h);
    if (kind==='plank' || kind==='plankV'){
      for (i=0;i<6;i++){ g.fillStyle = shade(base, .8 + R()*.4); if (kind==='plank') g.fillRect(0, i*h/6, w, h/6-2); else g.fillRect(i*w/6, 0, w/6-2, h); }
      g.fillStyle = 'rgba(0,0,0,.45)'; for (i=0;i<6;i++){ if (kind==='plank') g.fillRect(0, i*h/6+h/6-2, w, 2); else g.fillRect(i*w/6+w/6-2, 0, 2, h); }
      if (kind==='plankV'){ g.fillStyle = '#34343a'; g.fillRect(0, 14, w, 9); g.fillRect(0, h-23, w, 9); }
    } else if (kind==='brick'){
      for (y=0;y<8;y++) for (x=-1;x<4;x++){ g.fillStyle = shade(base, .75 + R()*.45); g.fillRect(x*32 + (y%2)*16 + 1, y*16 + 1, 30, 14); }
    } else if (kind==='stone'){
      for (i=0;i<40;i++){ g.fillStyle = shade(base, .7 + R()*.5); g.beginPath(); g.arc(R()*w, R()*h, 6 + R()*16, 0, 7); g.fill(); }
    } else if (kind==='books'){
      var cols = ['#7a2a22','#2a3a5a','#6a5a2a','#3a5a3a','#5a2a4a','#1e1410'];
      for (y=0;y<4;y++){ for (x=0;x<w;){ var bw = 5 + R()*8; g.fillStyle = cols[Math.floor(R()*cols.length)]; g.fillRect(x, y*32+4, bw-1, 26); x += bw; }
        g.fillStyle = '#2a180c'; g.fillRect(0, y*32+29, w, 4); }
    }
  });
}
function floorTex(cols, rows){
  return canvasTex('floor'+cols+'x'+rows, 64*cols > 1024 ? 1024 : 64*cols, 64*rows > 1024 ? 1024 : 64*rows, function(g, w, h){
    var R = rnd(11), cw = w/cols, ch = h/rows;
    for (var y=0;y<rows*2;y++){ g.fillStyle = shade('#3a2c22', .75 + R()*.4); g.fillRect(0, y*ch/2, w, ch/2-1); }
    g.strokeStyle = 'rgba(232,226,218,.13)'; g.lineWidth = 1;   // マスの線（うっすら）
    for (var c=0;c<=cols;c++){ g.beginPath(); g.moveTo(c*cw, 0); g.lineTo(c*cw, h); g.stroke(); }
    for (var r=0;r<=rows;r++){ g.beginPath(); g.moveTo(0, r*ch); g.lineTo(w, r*ch); g.stroke(); }
  });
}
function circleTex(){
  return canvasTex('circle', 256, 256, function(g, w){
    var c = w/2; g.strokeStyle = 'rgba(220,40,50,.95)'; g.shadowColor = '#ff2030'; g.shadowBlur = 8;
    [.95,.6,.22].forEach(function(k){ g.lineWidth = k>.9 ? 5 : 3; g.beginPath(); g.arc(c, c, c*k-4, 0, 7); g.stroke(); });
    g.lineWidth = 2; for (var i=0;i<8;i++){ var a = i*Math.PI/4; g.beginPath(); g.moveTo(c+Math.cos(a)*c*.22, c+Math.sin(a)*c*.22); g.lineTo(c+Math.cos(a)*c*.91, c+Math.sin(a)*c*.91); g.stroke(); }
    g.beginPath(); for (i=0;i<6;i++){ var b = i*Math.PI*2/6*2 - Math.PI/2; g[i?'lineTo':'moveTo'](c+Math.cos(b)*c*.58, c+Math.sin(b)*c*.58); } g.closePath(); g.stroke();
  });
}

// ===== 盤 =====
function create(opt){
  var cv = opt.canvas, onTap = opt.onTap || function(){};
  var R = new THREE.WebGLRenderer({ canvas:cv, antialias:true });
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, DEFAULTS.maxRatio));
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = DEFAULTS.exposure;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.setClearColor(DEFAULTS.bg, 1);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(DEFAULTS.bg, 14, 30);
  var H = DEFAULTS.hemi, hemi = new THREE.HemisphereLight(H[0], H[1], H[2]); scene.add(hemi);
  var C = DEFAULTS.cam;
  var camera = new THREE.PerspectiveCamera(C.fov, 1, 0.1, 100);

  var world = new THREE.Group(); scene.add(world);
  var stage = { cols:1, rows:1, cells:{}, obs:[] }, blocked = {};
  var units = {}, followId = null;
  var cam = { tilt:C.tilt, yaw:C.yaw, dist:C.dist, gt:C.tilt, gy:C.yaw, gd:C.dist, tx:0, tz:0, gx:0, gz:0 };
  var shadows = true;

  function cx(c){ return c + .5 - stage.cols/2; }
  function cz(r){ return r + .5 - stage.rows/2; }

  function clearWorld(){
    while (world.children.length){ var o = world.children.pop(); o.traverse(function(m){ if (m.geometry) m.geometry.dispose(); }); }
  }
  function mat(color, map, extra){
    var m = new THREE.MeshStandardMaterial(Object.assign({ color:color, roughness:.9, metalness:0 }, extra||{}));
    if (map){ m.map = map; m.color.set(0xffffff); }
    return m;
  }
  function addBlock(c, r, t){
    var o = stage.obs[t]; if (!o) return;
    var L = LOOK[o.cls] || LOOK.wood, fw = o.fw||1, fh = o.fh||1;
    var x = cx(c) + (fw-1)/2, z = cz(r) + (fh-1)/2, mesh;
    if (L.flat){
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(fw*.98, fh*.98),
        new THREE.MeshBasicMaterial({ map:circleTex(), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false }));
      mesh.rotation.x = -Math.PI/2; mesh.position.set(x, .012, z); mesh.renderOrder = 1;
      world.add(mesh);
      var glow = new THREE.PointLight(0xff2a3a, 1.2, 2.2*Math.max(fw,fh), 2); glow.position.set(x, .4, z); world.add(glow);
      return;
    }
    var w = (o.w||1) * (o.join ? 1 : .92), h = Math.max(.05, o.h);
    var sideMap = L.pat ? pattern(L.pat, L.side) : null, topMap = (L.pat==='plank' || L.pat==='stone') ? pattern(L.pat, L.top) : null;
    if (L.shape==='cyl'){
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(w/2, w/2, h, 20), [mat(L.side, sideMap), mat(L.top), mat(L.top)]);
    } else {
      var sm = mat(L.side, sideMap), tm = mat(L.top, topMap, L.glow ? { emissive:L.glow, emissiveIntensity:.5 } : null);
      mesh = new THREE.Mesh(new THREE.BoxGeometry(w*fw - (o.join?0:.08), h, w*fh - (o.join?0:.08)), [sm, sm, tm, sm, sm, sm]);
    }
    mesh.position.set(x, h/2, z); mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
  }

  function setStage(s){
    stage = { cols:s.cols, rows:s.rows, cells:s.cells||{}, obs:s.obs||[] };
    clearWorld(); blocked = {};
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(stage.cols, stage.rows), mat('#3a2c22', floorTex(stage.cols, stage.rows), { roughness:.85 }));
    floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; world.add(floor);
    var under = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color:0x0a0806, roughness:1 }));
    under.rotation.x = -Math.PI/2; under.position.y = -.02; under.receiveShadow = true; world.add(under);
    Object.keys(stage.cells).forEach(function(k){
      var t = stage.cells[k], c = k%100, r = Math.floor(k/100), o = stage.obs[t]; if (!o) return;
      addBlock(c, r, t);
      for (var y=r;y<r+(o.fh||1);y++) for (var x=c;x<c+(o.fw||1);x++) if (o.h>0) blocked[y*100+x] = o.h;
    });
    cam.gx = cam.tx = 0; cam.gz = cam.tz = 0;
  }

  // ===== キャラ（model があれば3Dキャラ、なければ仮の駒）=====
  function makeLight(kind){
    if (kind==='torch' || kind==='broken'){
      var P = DEFAULTS[kind], s = new THREE.SpotLight(P.color, P.power, P.dist, P.angle*Math.PI/180, P.penumbra, 2);
      s.castShadow = shadows; s.shadow.mapSize.set(DEFAULTS.shadow, DEFAULTS.shadow); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03; s.shadow.camera.near = .2;
      return s;
    }
    if (kind==='lamp'){ var p = new THREE.PointLight(DEFAULTS.lamp.color, DEFAULTS.lamp.power, DEFAULTS.lamp.dist, 2);
      p.castShadow = shadows; p.shadow.mapSize.set(DEFAULTS.shadow/2, DEFAULTS.shadow/2); p.shadow.bias = -0.002; return p; }
    return null;
  }
  function addUnit(u){
    removeUnit(u.id);
    var g = new THREE.Group(), col = u.side==='enemy' ? 0x8a2a24 : 0xc7b07c;
    var body = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .7, 4, 12), mat(col, null, { roughness:.6 }));
    body.position.y = .6; body.castShadow = true; g.add(body);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(.09, .22, 10), mat(0x222222));
    nose.rotation.x = Math.PI/2; nose.position.set(0, .95, .26); g.add(nose);
    var ring = new THREE.Mesh(new THREE.RingGeometry(.34, .42, 28), new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:.55, depthWrite:false }));
    ring.rotation.x = -Math.PI/2; ring.position.y = .015; g.add(ring);
    var foot = new THREE.PointLight(DEFAULTS.self.color, u.side==='ally' ? DEFAULTS.self.power : 0, DEFAULTS.self.dist, 2); foot.position.y = .9; g.add(foot);
    var k3 = null;
    if (u.model && window.Chara3D){ var hold = new THREE.Group(); g.add(hold);
      k3 = window.Chara3D.create({ url:u.model, parent:hold, height:u.height || window.Chara3D.DEFAULTS.height }); }
    var fl = new THREE.PointLight(DEFAULTS.face.color, DEFAULTS.face.power, DEFAULTS.face.dist, 2); scene.add(fl);
    var U = { id:u.id, k3:k3, fl:fl, foot:foot, body:body, nose:nose, side:u.side, g:g, c:u.c, r:u.r, x:cx(u.c), z:cz(u.r), dir:(u.dir!=null ? u.dir : 0), face:(u.dir!=null ? u.dir : 0),
      mv:null, light:null, lkind:'none', target:new THREE.Object3D(), t:Math.random()*10 };
    g.position.set(U.x, 0, U.z); scene.add(g); scene.add(U.target);
    units[u.id] = U; setLight(u.id, u.light || (u.side==='ally' ? 'torch' : 'none'));
    return U;
  }
  function removeUnit(id){ var U = units[id]; if (!U) return; if (U.k3) U.k3.dispose(); scene.remove(U.fl); if (U.light) scene.remove(U.light); scene.remove(U.g); scene.remove(U.target); delete units[id]; }
  function setLight(id, kind){
    var U = units[id]; if (!U) return; if (U.light){ scene.remove(U.light); U.light.dispose && U.light.dispose(); }
    U.lkind = kind; U.light = makeLight(kind);
    if (U.light){ if (U.light.isSpotLight) U.light.target = U.target; scene.add(U.light); }
  }
  function faceUnit(id, deg){ var U = units[id]; if (U) U.dir = deg; }
  function moveUnit(id, c, r, sec){
    var U = units[id]; if (!U) return Promise.resolve();
    var dx = c - U.c, dz = r - U.r; if (dx || dz) U.dir = Math.atan2(dz, dx)*180/Math.PI;
    var n = Math.max(1, Math.max(Math.abs(dx), Math.abs(dz)));
    if (U.k3) U.k3.play('walk');
    return new Promise(function(ok){
      U.mv = { x0:U.x, z0:U.z, x1:cx(c), z1:cz(r), t:0, d:(sec!=null ? sec : DEFAULTS.walk*n), ok:ok };
      U.c = c; U.r = r;
    });
  }
  function follow(id){ followId = id; }
  function view(v){ if (v.tilt!=null) cam.gt = v.tilt; if (v.yaw!=null) cam.gy = v.yaw; if (v.dist!=null) cam.gd = v.dist; }
  function setShadows(on){
    shadows = !!on; R.shadowMap.enabled = shadows;
    Object.keys(units).forEach(function(id){ setLight(id, units[id].lkind); });
    scene.traverse(function(o){ if (o.material){ [].concat(o.material).forEach(function(m){ m.needsUpdate = true; }); } });
  }

  // ===== 毎コマ =====
  function ease(a, b, k, dt){ return a + (b - a) * (1 - Math.exp(-k*dt)); }
  function angDiff(a, b){ return ((b - a) % 360 + 540) % 360 - 180; }
  var clock = new THREE.Clock(), alive = true, raf = 0;
  function tick(){
    if (!alive) return; raf = requestAnimationFrame(tick);
    var dt = Math.min(clock.getDelta(), .05), now = clock.elapsedTime;
    Object.keys(units).forEach(function(id){
      var U = units[id];
      if (U.mv){ var m = U.mv; m.t += dt; var k = Math.min(1, m.t/m.d), s = k*k*(3-2*k);
        U.x = m.x0 + (m.x1-m.x0)*s; U.z = m.z0 + (m.z1-m.z0)*s;
        U.g.position.y = Math.abs(Math.sin(k*Math.PI*Math.max(1, Math.round(m.d/DEFAULTS.walk))))*.05;
        if (U.k3) U.g.position.y = 0;   // 3Dキャラは歩きの動きがあるので弾ませない
        if (k>=1){ U.mv = null; U.g.position.y = 0; if (U.k3) setTimeout(function(){ if (!U.mv) U.k3.play('idle'); }, 60); m.ok(); } }
      if (U.k3 && U.k3.ready && U.body.visible){ U.body.visible = U.nose.visible = false; }
      U.face += angDiff(U.face, U.dir) * (1 - Math.exp(-DEFAULTS.turn*dt));
      U.g.position.x = U.x; U.g.position.z = U.z;
      var a = U.face*Math.PI/180; U.g.rotation.y = Math.PI/2 - a;
      var FL = DEFAULTS.face, ca = Math.atan2(camera.position.x - U.x, camera.position.z - U.z);
      U.fl.position.set(U.x + Math.sin(ca)*FL.toCam, FL.height, U.z + Math.cos(ca)*FL.toCam);
      if (U.light){
        var P = DEFAULTS[U.lkind] || {}, h = (P.height || DEFAULTS.torch.height);
        U.light.position.set(U.x + Math.cos(a)*.15, h, U.z + Math.sin(a)*.15);
        if (U.light.isSpotLight){
          var sw = Math.sin(now*1.85 + U.t) * DEFAULTS.torch.sway * Math.PI/180, b = a + sw;
          U.target.position.set(U.x + Math.cos(b)*3, .05, U.z + Math.sin(b)*3);
          if (U.lkind==='broken'){ var f = (Math.sin(now*23 + U.t)*Math.sin(now*7.3) > .55 || ((now*1.7 + U.t) % 3.1) < .12) ? .08 : 1;
            U.light.intensity = ease(U.light.intensity, P.power * f, 30, dt); }
        }
      }
    });
    var F = followId && units[followId];
    if (F){ cam.gx = F.x; cam.gz = F.z; }
    cam.tx = ease(cam.tx, cam.gx, C.follow, dt); cam.tz = ease(cam.tz, cam.gz, C.follow, dt);
    cam.tilt = ease(cam.tilt, cam.gt, C.ease, dt); cam.dist = ease(cam.dist, cam.gd, C.ease, dt);
    cam.yaw += angDiff(cam.yaw, cam.gy) * (1 - Math.exp(-C.ease*dt));
    var tr = cam.tilt*Math.PI/180, yr = cam.yaw*Math.PI/180, hd = Math.cos(tr)*cam.dist;
    camera.position.set(cam.tx + Math.sin(yr)*hd, Math.sin(tr)*cam.dist, cam.tz + Math.cos(yr)*hd);
    camera.lookAt(cam.tx, .4, cam.tz);
    R.render(scene, camera);
  }
  function resize(){
    var w = cv.clientWidth || cv.parentNode.clientWidth, h = cv.clientHeight || cv.parentNode.clientHeight; if (!w || !h) return;
    R.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix();
  }
  var ro = new ResizeObserver(resize); ro.observe(cv); resize(); tick();

  // ===== 指の操作：なぞる＝回す／2本指＝寄る・引く／軽く押す＝マスを選ぶ =====
  var ray = new THREE.Raycaster(), nd = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0,1,0), 0), hit = new THREE.Vector3();
  function pick(px, py){
    var b = cv.getBoundingClientRect(); nd.set((px-b.left)/b.width*2-1, -(py-b.top)/b.height*2+1);
    ray.setFromCamera(nd, camera); if (!ray.ray.intersectPlane(plane, hit)) return null;
    var c = Math.floor(hit.x + stage.cols/2), r = Math.floor(hit.z + stage.rows/2);
    return (c>=0 && r>=0 && c<stage.cols && r<stage.rows) ? { c:c, r:r } : null;
  }
  var P = {}, moved = 0, pinch0 = 0, dist0 = 0;
  function pts(){ return Object.keys(P).map(function(k){ return P[k]; }); }
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', function(e){
    P[e.pointerId] = { x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY }; cv.setPointerCapture(e.pointerId);
    var a = pts(); if (a.length===1) moved = 0; if (a.length===2){ pinch0 = Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y); dist0 = cam.gd; moved = 99; }
  });
  cv.addEventListener('pointermove', function(e){
    var p = P[e.pointerId]; if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    var a = pts();
    if (a.length===1){ moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 8){ cam.gy -= dx*DEFAULTS.dragYaw; cam.gt = Math.max(C.minTilt, Math.min(C.maxTilt, cam.gt + dy*DEFAULTS.dragTilt)); } }
    else if (a.length===2 && pinch0){ var d = Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y);
      cam.gd = Math.max(C.minDist, Math.min(C.maxDist, dist0 * pinch0 / Math.max(20, d))); }
  });
  function up(e){
    var p = P[e.pointerId]; if (!p) return; delete P[e.pointerId];
    if (moved <= 8 && !pts().length){ var h = pick(e.clientX, e.clientY); if (h) onTap(h.c, h.r); }
    if (pts().length < 2) pinch0 = 0;
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', function(e){ delete P[e.pointerId]; pinch0 = 0; moved = 99; });
  cv.addEventListener('wheel', function(e){ e.preventDefault(); cam.gd = Math.max(C.minDist, Math.min(C.maxDist, cam.gd * (e.deltaY>0 ? 1.1 : .9))); }, { passive:false });

  function dispose(){ alive = false; cancelAnimationFrame(raf); ro.disconnect(); clearWorld(); R.dispose(); }

  // 設定パネルなどから数値を変える。key：exposure（全体の明るさ）hemi（周りの明かり）torch/broken/lamp/face/self（各光の強さ）
  //   walk（1マスの秒数）turn（振り向き）follow（カメラの追いかけ）sway（懐中電灯の揺れ）
  function tune(key, v){
    var D = DEFAULTS;
    if (key==='exposure'){ D.exposure = v; R.toneMappingExposure = v; }
    else if (key==='hemi'){ D.hemi[2] = v; hemi.intensity = v; }
    else if (key==='torch' || key==='broken' || key==='lamp'){ D[key].power = v;
      Object.keys(units).forEach(function(id){ var U = units[id]; if (U.lkind===key && U.light) U.light.intensity = v; }); }
    else if (key==='face' || key==='self'){ D[key].power = v;
      Object.keys(units).forEach(function(id){ var U = units[id]; if (key==='face') U.fl.intensity = v; else if (U.side==='ally') U.foot.intensity = v; }); }
    else if (key==='walk' || key==='turn') D[key] = v;
    else if (key==='follow'){ D.cam.follow = v; }
    else if (key==='sway'){ D.torch.sway = v; }
  }

  return { tune:tune, setStage:setStage, addUnit:addUnit, removeUnit:removeUnit, moveUnit:moveUnit, faceUnit:faceUnit, setLight:setLight,
    follow:follow, view:view, setShadows:setShadows, pick:pick, dispose:dispose,
    isBlocked:function(c, r){ return !!blocked[r*100+c]; }, chara:function(id){ var U = units[id]; return U ? U.k3 : null; }, unit:function(id){ var U = units[id]; return U ? { c:U.c, r:U.r, dir:U.dir } : null; },
    scene:scene, camera:camera, THREE:THREE };
}

window.Board3D = { VERSION:VERSION, DEFAULTS:DEFAULTS, LOOK:LOOK, create:create };
window.dispatchEvent(new Event('board3d-ready'));
