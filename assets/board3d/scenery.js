// 背景の建物部品（Scenery）
// 盤の外に置く大きな建物を、画像ファイルなしで three.js の形を組み合わせて作る。
// 3D盤（Board3D）の addScenery から呼ばれる。ここは「形を作って返す」だけで、盤の中身は触らない。
//
//   build(THREE, { type:'crane' }) → { obj:three.jsの入れ物, lights:[光], tick:function(秒){} }
//   type：
//     crane     … 荷降ろし用の大きなクレーン（脚・高い腕・機械室・赤い灯）。h＝高さ（マス）、arm＝海へ伸びる腕の長さ
//     warehouse … 倉庫（波板の壁・屋根・大きなシャッター・入口の灯）。w,d,h＝幅・奥行き・高さ
//     lamp      … 街灯（ナトリウム灯のだいだい色）。h＝高さ
//     land      … 陸地の床（アスファルト）。w,d＝幅・奥行き
// 数値は DEFAULTS に集約。

export var VERSION = '1.0.0';

export var DEFAULTS = {
  crane: { h:34, arm:46, back:14, span:10, depth:8, color:0x8a2a1e, color2:0xb8b0a0 },
  warehouse: { w:22, d:14, h:9, wall:'#5a5e62', roof:0x3a3c40, door:0x1a1c1e, lamp:0xffc070 },
  lamp: { h:6, color:0xffa850, power:16, dist:16, head:0xffd090 },
  land: { w:40, d:30, color:'#2c2c30' }
};

var texCache = {};
function tex(THREE, name, w, h, draw, rep){
  var k = name + (rep ? rep.join('x') : '');
  if (texCache[k]) return texCache[k];
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (rep) t.repeat.set(rep[0], rep[1]);
  return (texCache[k] = t);
}
function ribs(THREE, base, rep){   // 波板（倉庫の壁）
  return tex(THREE, 'ribs'+base, 64, 64, function(g, w, h){
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (var x=0;x<8;x++){ g.fillStyle = x%2 ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.06)'; g.fillRect(x*8, 0, 8, h); }
    g.fillStyle = 'rgba(60,30,10,.25)'; for (var i=0;i<6;i++) g.fillRect(Math.random()*w, h*.6 + Math.random()*h*.4, 2, 6 + Math.random()*10);
  }, rep);
}
function asphalt(THREE, base, rep){
  return tex(THREE, 'asp'+base, 128, 128, function(g, w, h){
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (var i=0;i<400;i++){ var v = 30 + Math.random()*40; g.fillStyle = 'rgba('+v+','+v+','+(v+4)+',.5)'; g.fillRect(Math.random()*w, Math.random()*h, 2, 2); }
    g.fillStyle = 'rgba(200,180,60,.35)'; g.fillRect(0, h*.48, w, 3);   // 黄色い線
  }, rep);
}
function std(THREE, color, o){ return new THREE.MeshStandardMaterial(Object.assign({ color:color, roughness:.85, metalness:.1 }, o||{})); }
function box(THREE, w, h, d, m, x, y, z){ var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b; }

function crane(THREE, o){
  var P = Object.assign({}, DEFAULTS.crane, o), g = new THREE.Group(), red = std(THREE, P.color, { roughness:.7 }), wh = std(THREE, P.color2);
  var H = P.h, S = P.span/2, D = P.depth/2, t = .8;
  [[-S,-D],[S,-D],[-S,D],[S,D]].forEach(function(p){ g.add(box(THREE, t, H, t, red, p[0], H/2, p[1])); });   // 脚
  [H*.35, H*.7].forEach(function(y){                                                                          // 横の梁
    g.add(box(THREE, P.span, .6, .6, red, 0, y, -D)); g.add(box(THREE, P.span, .6, .6, red, 0, y, D));
    g.add(box(THREE, .6, .6, P.depth, red, -S, y, 0)); g.add(box(THREE, .6, .6, P.depth, red, S, y, 0)); });
  g.add(box(THREE, P.span + 1, 1.4, P.depth + 1, red, 0, H, 0));                                             // 上の枠
  var L = P.arm + P.back + P.depth;                                                                           // 腕（海側＝-z へ伸びる）
  g.add(box(THREE, 2.2, 1.6, L, wh, -S*.45, H + 2.2, -(P.arm - P.back)/2));
  g.add(box(THREE, 2.2, 1.6, L, wh, S*.45, H + 2.2, -(P.arm - P.back)/2));
  for (var i=0;i<L;i+=3) g.add(box(THREE, P.span*.45*2, .3, .3, wh, 0, H + 1.6, P.back + D - i));
  g.add(box(THREE, 5, 4, 5, wh, 0, H + 5, D + P.back*.5));                                                   // 機械室
  g.add(box(THREE, 3, 2.4, 3, std(THREE, 0x2a2a2e), 0, H + .2, -D - P.arm*.55));                           // 吊り荷の台車
  var cable = box(THREE, .08, H*.55, .08, std(THREE, 0x111111), 0, H - H*.27, -D - P.arm*.55); g.add(cable);
  var hook = box(THREE, 1.6, .8, 1.2, std(THREE, 0xc0a020), 0, H*.45, -D - P.arm*.55); g.add(hook);
  var beacon = new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 6), new THREE.MeshBasicMaterial({ color:0xff2020, fog:false }));   // 赤い灯（ゆっくり点滅）
  beacon.position.set(0, H + 7.4, D + P.back*.5); g.add(beacon);
  var tip = beacon.clone(); tip.position.set(0, H + 3.4, -D - P.arm); g.add(tip);
  return { obj:g, lights:[], tick:function(t){ var on = (Math.sin(t*1.6) + 1)/2; beacon.material.color.setRGB(.2 + on*.8, .02, .02); } };
}

function warehouse(THREE, o){
  var P = Object.assign({}, DEFAULTS.warehouse, o), g = new THREE.Group();
  var wallM = std(THREE, 0xffffff, { map:ribs(THREE, P.wall, [P.w/3, 1]) }), sideM = std(THREE, 0xffffff, { map:ribs(THREE, P.wall, [P.d/3, 1]) });
  var body = new THREE.Mesh(new THREE.BoxGeometry(P.w, P.h, P.d), [sideM, sideM, std(THREE, P.roof), std(THREE, P.roof), wallM, wallM]);
  body.position.y = P.h/2; body.castShadow = body.receiveShadow = true; g.add(body);
  var rh = P.h*.22, shape = new THREE.Shape(); shape.moveTo(-P.w/2 - .4, 0); shape.lineTo(0, rh); shape.lineTo(P.w/2 + .4, 0); shape.lineTo(-P.w/2 - .4, 0);   // 三角屋根
  var roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth:P.d + .8, bevelEnabled:false }), std(THREE, P.roof));
  roof.position.set(0, P.h, -P.d/2 - .4); roof.castShadow = true; g.add(roof);
  var dw = Math.min(P.w*.4, 8), dh = P.h*.6;                                                                 // シャッター（手前＝+z が正面。盤の方を向けるのは rotY で）
  g.add(box(THREE, dw, dh, .2, std(THREE, P.door), 0, dh/2, P.d/2 + .05));
  for (var i=1;i<8;i++) g.add(box(THREE, dw, .05, .25, std(THREE, 0x2e3032), 0, dh*i/8, P.d/2 + .06));
  var bulb = new THREE.Mesh(new THREE.SphereGeometry(.25, 8, 6), new THREE.MeshBasicMaterial({ color:P.lamp })); bulb.position.set(0, dh + .9, P.d/2 + .5); g.add(bulb);
  var l = new THREE.PointLight(P.lamp, 6, 9, 2); l.position.set(0, dh + .6, P.d/2 + 1.2); g.add(l);
  return { obj:g, lights:[l], tick:null };
}

function lamp(THREE, o){
  var P = Object.assign({}, DEFAULTS.lamp, o), g = new THREE.Group(), m = std(THREE, 0x2a2a2e, { metalness:.5, roughness:.5 });
  var pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, P.h, 8), m); pole.position.y = P.h/2; pole.castShadow = true; g.add(pole);
  g.add(box(THREE, .1, .1, 1.2, m, 0, P.h, .5));
  var head = new THREE.Mesh(new THREE.BoxGeometry(.5, .18, .8), new THREE.MeshBasicMaterial({ color:P.head })); head.position.set(0, P.h - .12, 1.05); g.add(head);
  var l = new THREE.PointLight(P.color, P.power, P.dist, 2); l.position.set(0, P.h - .5, 1.05); g.add(l);
  var t0 = Math.random()*10;
  return { obj:g, lights:[l], tick:o.flicker ? function(t){ l.intensity = ((t + t0) % 4.3 < .12) ? P.power*.15 : P.power; } : null };
}

function land(THREE, o){
  var P = Object.assign({}, DEFAULTS.land, o);
  var m = new THREE.Mesh(new THREE.BoxGeometry(P.w, 1.2, P.d), std(THREE, 0xffffff, { map:asphalt(THREE, P.color, [P.w/8, P.d/8]), roughness:.95 }));
  m.position.y = -.6 - .005; m.receiveShadow = true;
  var g = new THREE.Group(); g.add(m); return { obj:g, lights:[], tick:null };
}

export function build(THREE, o){
  var f = { crane:crane, warehouse:warehouse, lamp:lamp, land:land }[o.type];
  return f ? f(THREE, o) : null;
}
