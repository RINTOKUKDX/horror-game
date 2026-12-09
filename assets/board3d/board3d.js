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
//   b.follow('a1')  カメラが追う   b.view({ tilt, yaw, dist, lookY, pitch })  画角（lookY＝見る高さを上げる、pitch＝その場で見上げる角度）
//   b.setLighting('normal'|'dark')  場面の明るさ（通常＝懐中電灯なし／夜の探索＝暗闇と懐中電灯）。最初は通常
//   b.showGrid(true/false)  歩けるマスの線をフェードで出す・消す（移動や攻撃を選んでいる時だけ出す）
//   b.lookUp(度)  その場で見上げる（0で戻す）   b.addScenery({ type:'crane'|'warehouse'|'lamp'|'land', c, r, ... })  背景の建物（部品 scenery.js）（なめらかに変わる）
//   setStage に floor:{ key:'water'|'plank'|'stone' }（マスごとの床。water は海＝通れない）、floorDefault、
//     env:{ bg, fog:[近,遠], water:true, moon:強さ } を付けると屋外（埠頭など）になる
//   b.addProp({ id, url, x, z, y, height, rotY, sway })  盤の外の大きな置き物（クトゥルフなど）。x,z はマス、height は背の高さ（マス）
//   b.moveProp(id, x, z, 秒)  その置き物をゆっくり歩かせる（沈んで持ち上がる1歩）
//   b.setShadows(true/false)  影のオン・オフ（重い時用）   b.dispose()
//   onTap は (c, r, id) で呼ばれる。c, r は押した所の床のマス。キャラの体に重なっていれば id にそのキャラが入る
//   b.screenPos('a1', 高さ)  キャラの頭上などの画面上の位置 {x, y}（canvas の中の px）。頭上の数字に使う
//   b.moveUnit(id, c, r, 秒, 'run')  5つ目で歩き方を変えられる（既定は walk）
//   b.jumpUnit(id, c, r, { onJump, onSlow, onPeak, onLand }) → Promise  飛び降りる：少ししゃがんで溜め → 腕を振り上げて跳ぶ（空中はバンザイ）→ 頂点から少し落ちた所で止まる
//     onPeak() が Promise を返すと、それが終わるまで空中で止まる（ダイスなど）→ 続きを落ちて忍者のように着地（Chara3D の pose を使う）
//   b.moveUnit(id, c, r, 秒, 動き, { climbDown })  1段以上の段差を登る時はよじ登る（時間は段の数で長くなる）。climbDown:true なら降りる時もよじ降りる（無ければ小さく跳んで降りる）
//   b.fadeOutUnit('e1', 秒)  キャラをフェードで消してから外す → Promise
//   b.pause(true/false) → 盤の動きと描くのを止める／再開（語りの窓の間など）
//   b.cellWorld(c, r, 高さ) → そのマス（その段の上から 高さ）の3Dの位置 {x, y, z}（目印の部品が使う）
//   b.cellScreen(c, r, 高さ)  マス（小数も可）の画面上の位置 {x, y}（canvas の中の px。カメラの後ろなら null）
//   b.markCells([[c,r],...])  そのマスをほんのり光らせ、それ以外を少し暗くする（フェード）。null で消す（移動できるマスを見せる時）
//   setStage に levels:{ key:段 } を付けると、段の地形になる（1段の高さは DEFAULTS.lv マス）。キャラは段の上に立ち、登り降りする
//   b.level(c, r) → そのマスの段（地面だけ）
//   置き物に climb:1 を付けると、通れない物ではなく登れる物になる（高さ÷lv を四捨五入した段、最低1）。キャラはその上に立つ
//   b.pan(true/false)  見渡す：1本指で見る所を動かす（回さない）
//   b.limit({ yaw:[左,右], tilt:[低,高] })  指で動かせる角度をしぼる（ズームもしない）。b.limit(null) で元どおり
//   b.height(c, r) → そのマスに立った時の段（地面＋登れる置き物）
//   b.aimLook(横の角度, 縦の角度)  今の画角のまま、カメラをその場で右・上へ向ける（度。照準のミニゲーム用。すぐ効く）。b.aimLook(null) でゆっくり戻す
//   b.focusSee([id…], 透かさないキャラのid)  狙う時：このキャラたち（敵）をしっかり見せる。隠す物は低くても透かし、隠すキャラ（味方など）も透かす（3Dキャラの ghost）。b.focusSee(null) で戻す
//   b.snapView()  なめらかに追わず、決めた画角へ今すぐ切り替える（カット割り）
//   b.crossfade(秒)  今の画角を「前のカメラ」として残し、秒をかけて新しい画角へ溶かす（前のカメラも b.viewOld(v) で動かし続けられる）
//   b.getView() → 今の画角 { tilt, yaw, dist, lookY, pitch }（指で動かした後の値。画角を登録する時に使う）
//   b.focus(c, r, h)  そのマス（小数も可）・高さ h を画面の中心へなめらかに（追うのはやめる。follow で戻る）
//   b.follow(id, ox, oz)  キャラを追う（立つ高さも含めて画面の中心へ）。ox・oz＝見る所をキャラからずらす（マス）。null でやめる
//   b.mapBounds({ c, r, tilt, yaw, dist, lookY }) → その画角でマップ全体が映る範囲 { x0, x1, y0, y1 }（-1〜1）
//   b.zone(名前, [[c,r],...], 色)  そのマスに色の板をうっすら敷く（庇う範囲など）。フェードで出る。zone(名前, null) でフェードで消す
//   b.ghost(id, c, r, { dir })  そのキャラの今の姿を、そのマスに半透明で立たせる（移動の下見）。b.ghost(null) でフェードで消す。dir＝向き（度。省略は今の向き）
//   b.turnMark(id|null, { ring, arrow, beam, tile, color })  手番の目印（足元の光る輪・頭の上の▼・上からの光・足元のマス）。color＝'ally'（金）／'enemy'（赤）。フェードで出入り。null で消す
//
//   b.setSky({ top, horizon, fog:[近,遠], hemi:[空,地面,強さ], sun:[色,強さ], el, az, exposure, water, mist, mistH, glow })
//     mist＝地を這う霧の濃さ、mistH＝その厚み、glow＝日の方の霧が光る強さ（霧は部品 mist-fog.js）  空と天気の上書き（通常の明るさの時だけ効く）。null で元へ（部品 SkyWeather が渡す）
//   b.setSurface({ floor:{ id, color:canvas, normal:canvas, bump, scale }, wall:{...} })  床と壁の質感（部品 SurfaceLook が描く）。null の所は元のまま
//     floor＝部屋の床・屋外の石の床、wall＝壁・完全な壁・岩・段の地形
//
// 1マス＝長さ1。数値はすべて DEFAULTS に集約。

import * as THREE from 'three';
import { GLTFLoader } from '../lib/three/jsm/loaders/GLTFLoader.js';
import * as Scenery from './scenery.js';
import * as MistFog from './mist-fog.js';
import { mergeGeometries } from '../lib/three/jsm/utils/BufferGeometryUtils.js';
import * as XrayOutline from './xray-outline.js';
import { clone as skClone } from '../lib/three/jsm/utils/SkeletonUtils.js';   // 半透明の分身（移動の下見）を作る   // 物の向こうのキャラの輪郭を光らせる

var VERSION = '0.47.0';
var WALK0 = .32;   // 歩きの動きが合う、もとの1マスの秒数

var DEFAULTS = {
  bg: 0x050407,          // 盤の外の色
  exposure: 1.35,        // 全体の明るさ（夜の探索）
  // 通常の明るさ（懐中電灯なし・真っ暗ではない場面）。setLighting('normal') で切り替え
  //   ゲームエンジン（Unreal・Unity・Filament）の目安に合わせた値：
  //   ・影の中の明るさ＝日なたの2〜3割（空の光で影を真っ黒にしない）
  //   ・下からの照り返し＝地面の色×日差し（影側の顔や服が沈まない）
  //   ・足元は丸い影を濃く置かず、接地の影として薄く（本物の影と二重にしない）
  //   ・色の整え方は AgX（白飛びしにくく、色が転びにくい標準）
  normal: { hemi:[0xc4d2e2, 0x8a7a66, 1.6], sun:[0xfff1dc, 3.2], exposure:1.25, bg:0x8a98a4, fog:[50, 300], water:0x2e4a56, blob:.28, tone:'agx' },
  hemi: [0x6a7a9a, 0x2a1c10, 1.1],   // 周りのうす明かり（暗い所も家具や床がうっすら見える）
  torch: { color:0xffe2b0, power:65, dist:8.5, angle:38, penumbra:0.55, height:1.15, sway:1.6 },   // 懐中電灯（angle＝片側の角度）
  broken:{ color:0xffd29a, power:38, dist:5.5, angle:34, penumbra:0.6 },                          // 壊れかけ（チカチカ）
  lamp:  { color:0xfff0d0, power:14, dist:12, height:2.4 },                                         // 電気（周り全部）
  self:  { color:0xffd8a0, power:.8, dist:3.2, height:2.4 },   // 自分のまわりのほのかな明かり（頭の上から。体に近いと白飛びするので離す）
  face:  { color:0xfff1e0, power:.35, dist:2.2, toCam:1.1, height:1.6 },   // キャラをきれいに見せる光（カメラ側の斜め上から。届く範囲は狭い）
  shadow: 1024,          // 影の細かさ（大きいほどきれい・重い）
  cam: { tilt:52, yaw:0, dist:8.5, fov:40, minDist:3.5, maxDist:50, minTilt:3, maxLook:40, maxPitch:55, maxTilt:85, ease:4.5, follow:5 },
  walk: 0.32,            // 1マス歩く秒数（tune('walk') で変わる）
  turn: 9,               // 振り向きの速さ（大きいほど速い）
  dragYaw: 0.35, dragTilt: 0.25, dragLook: 0.6, dragPitch: 0.3,   // 指でなぞった時の回る量
  maxRatio: 1.5,         // 画面の細かさの上限（重さ対策）
  // 性能が低めのスマホ（CPUが4つ以下かメモリ4GB以下）は自動で軽くする：画面の細かさ・影の細かさを下げる
  lite: { maxRatio: 1, shadow: 512, sunShadow: 1024 },
  jump: { wind:.38, g:14, high:.25, land:.55, stop:.45, slowAt:.05, slow:1, resume:.08 },   // 飛び降り：溜め（秒）、重力（マス/秒²・大きいほど速く落ちる）、跳び上がる高さ（マス）、着地の形のまま待つ（秒）。横は同じ速さで進む（本物の放物線）
                         // stop＝頂点から落ち始めて、落ちる時間のこの割合の所で止まってダイス、slowAt＝止まる何秒手前（動きの時間）からスローにするか、slow＝スローの速さ（1＝スローなし）、resume＝動き出して元の速さに戻るまで（秒）
  focus: { alpha:.12, pts:[.15, .8, 1.3, 1.7], r:.38, h:1.85 },   // 狙う時（focusSee）：味方などを透かす濃さ・敵のどこへ線を引くか（高さ）・キャラの当たりの太さと高さ
  see: { fade:false, alpha:.1, speed:5, every:.15, step:2, hold:7, low:.6, cells:false },   // 手前の物がキャラや動けるマスを隠したら薄くする（alpha＝薄さ、every＝調べる間隔（秒）、step＝調べるマスの間隔、hold＝隠さなくなってから戻すまでの回数＝ちらつき防止、low＝見たい点よりこれ以上高い物だけ透かす＝低い木箱などは透かさない、cells＝動けるマスを隠す物も透かすか（false＝キャラを隠す物だけ）、fade＝手前の物を薄くするか（false＝消さずに、隠れたキャラの輪郭を光らせる））
  grid: { color:0xf0e2c0, opacity:.42, glow:.45, base:.15, fade:5 },   // 歩けるマスの線（色・濃さ）と歩ける床のほのかな明るさ。base＝線が無い時も床をうっすら明るく（海と見分ける）。線は showGrid(true) の時だけフェードで出る
  rim: { color:0xc8d6f0, power:.12, pow:4 },
  blob: { size:1.15, opacity:.75 },  // 足元の影（地面に立っているように見せる）   ※上の rim はキャラの輪郭の光（色・強さ・細さ）
  tapUnit: { w:.42, h:1.6, pad:14 },  // キャラを押したとみなす範囲（幅の半分・背の高さ（マス）・余白px）
  lv: .5,              // 1段の高さ（マス）
  climb: { base:.5, per:.4, edge:.4, rise:[.3, .82] },   // よじ登る・よじ降りる：かかる秒＝base＋per×段の数。edge＝縁まで寄る横の割合、rise＝体が上下する時間の範囲（全体を1として）
  ghost: { alpha:.6, fade:6, tint:0xbfefff, tintK:.35, glow:0x16323c },   // 半透明の分身：濃さ・フェードの速さ・色を寄せる先と割合・ほのかな光
  mark: { glowColor:0x3a3020, glow:1, topGlow:.35, dark:.38, fade:5 }   // markCells：光らせるマスの色（足す光）・その濃さ・それ以外の暗さ・フェードの速さ（topGlow＝登れる置き物の上の光の強さ。明るい木箱が白く飛ばないように）  // キャラを押したとみなす範囲（幅の半分・背の高さ（マス）・余白px）
};

// 屋外の決まり（海・月明かり）
var WALL_CLS = { wall:1, solid:1, rock:1 };   // 「壁」の質感を貼る家具
var OUTDOOR = { water:0x0c1c22, waterY:-0.45, wave:0.035, moon:0x7a9ab4, posts:0x2a2018 };

// 家具の見た目（戦闘盤の cls と同じ名前）
var LOOK = {
  iron:   { top:'#2c2c30', side:'#3a3a40', shape:'cyl' },
  container:{ top:'#5a2a22', side:'#6e3328', pat:'ribs' },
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
    } else if (kind==='ribs'){
      for (x=0;x<16;x++){ g.fillStyle = shade(base, x%2 ? .7 : 1.05); g.fillRect(x*8, 0, 8, h); }
      g.fillStyle = 'rgba(30,15,10,.35)'; for (i=0;i<30;i++){ g.fillRect(R()*w, R()*h, 2+R()*10, 2+R()*14); }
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
function cellTex(kind){   // 1マス分の床（板・石）。マスの線は入れない（線は showGrid の時だけ）
  return canvasTex('cell'+kind, 64, 64, function(g, w, h){
    var R = rnd(kind==='plank' ? 5 : 9), i;
    if (kind==='plank'){ for (i=0;i<4;i++){ g.fillStyle = shade('#4a3a2a', .75 + R()*.4); g.fillRect(i*16, 0, 15, h); }
      g.fillStyle = 'rgba(0,0,0,.5)'; for (i=0;i<4;i++) g.fillRect(i*16+15, 0, 1, h); }
    else { g.fillStyle = '#3a3a3e'; g.fillRect(0,0,w,h); for (i=0;i<60;i++){ g.fillStyle = shade('#3e3e44', .85 + R()*.25); g.fillRect(R()*w, R()*h, 2+R()*4, 2+R()*3); } }
  });
}
function blobTex(){   // 足元の影（まん中が濃く、外へぼける丸）
  return canvasTex('blob', 64, 64, function(g, w){
    var gr = g.createRadialGradient(w/2, w/2, 0, w/2, w/2, w/2); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(.55, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}
function waveTex(){   // 海のさざ波（法線の模様）
  return canvasTex('wave', 128, 128, function(g, w, h){
    var img = g.createImageData(w, h), d = img.data;
    for (var y=0;y<h;y++) for (var x=0;x<w;x++){
      var a = Math.sin(x/w*Math.PI*6 + Math.sin(y/h*Math.PI*4)*1.5), b = Math.cos(y/h*Math.PI*8 + Math.sin(x/w*Math.PI*2)*2), i = (y*w+x)*4;
      d[i] = 128 + a*50; d[i+1] = 128 + b*50; d[i+2] = 255; d[i+3] = 255; }
    g.putImageData(img, 0, 0);
  }, [24, 24]);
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
  var lite = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  if (lite){ DEFAULTS.maxRatio = DEFAULTS.lite.maxRatio; DEFAULTS.shadow = DEFAULTS.lite.shadow; }
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, DEFAULTS.maxRatio));
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = DEFAULTS.exposure;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.setClearColor(DEFAULTS.bg, 1);

  MistFog.install(THREE);   // 霧の描き方を差し替える（地を這う霧・流れるむら・日の方が光る）
  var scene = new THREE.Scene();
  var dome = MistFog.skyDome(THREE); dome.visible = false; scene.add(dome);   // 空（霧と同じ色の式）
  scene.fog = new THREE.Fog(DEFAULTS.bg, 14, 30);
  var H = DEFAULTS.hemi, hemi = new THREE.HemisphereLight(H[0], H[1], H[2]); scene.add(hemi);
  var sun = new THREE.DirectionalLight(0xffffff, 0); sun.castShadow = true; var ss = lite ? DEFAULTS.lite.sunShadow : 2048; sun.shadow.mapSize.set(ss, ss); sun.shadow.bias = -0.0005; sun.shadow.normalBias = .03;
  sun.visible = false; scene.add(sun); scene.add(sun.target);
  var mode = 'normal', curEnv = {}, moonLight = null;
  var C = DEFAULTS.cam;
  var camera = new THREE.PerspectiveCamera(C.fov, 1, 0.1, 400);

  var world = new THREE.Group(); scene.add(world);
  var stage = { cols:1, rows:1, cells:{}, obs:[] }, blocked = {};
  var units = {}, followId = null;
  var cam = { tilt:C.tilt, yaw:C.yaw, dist:C.dist, gt:C.tilt, gy:C.yaw, gd:C.dist, ly:0, gly:0, pi:0, gpi:0, tx:0, tz:0, gx:0, gz:0, fy:0, gfy:0, ox:0, oz:0 };   // fy＝見る所の高さ（追うキャラの立つ高さ）、ox・oz＝追う時のずらし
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
    var x = cx(c) + (fw-1)/2, z = cz(r) + (fh-1)/2, mesh, gy = ground(c, r);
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
    mesh.position.set(x, gy + h/2, z); mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh); seeThrough(mesh);
    if (L.shape!=='cyl' && WALL_CLS[o.cls]) lookBox(mesh, w*fw, h, w*fh);
  }

  var waterMat = null, props = [], scen = [], fades = [], gridLine = null, gridMats = [], gridK = 0, gridGoal = 0;
  // 隠すと薄くなる物として登録（倉庫・家具など）。中の材質は自分専用にしておく
  function seeThrough(root, bg){   // bg＝背景の建物：隠したら薄くではなく完全に消す（手前を薄くする設定に関係なく）
    var mats = [];
    root.traverse(function(o){ if (!o.isMesh || !o.material) return;
      o.material = Array.isArray(o.material) ? o.material.map(function(m){ return m.clone(); }) : o.material.clone();
      [].concat(o.material).forEach(function(m){ m.userData.op = m.opacity; m.userData.tr = m.transparent; mats.push(m); }); });
    root.updateMatrixWorld(true);
    fades.push({ root:root, box:new THREE.Box3().setFromObject(root), mats:mats, cur:1, goal:1, bg:!!bg });
  }
  // ===== 段の地形 =====
  function level(c, r){ return stage.levels[r*100+c] || 0; }
  function ground(c, r){ return level(c, r) * DEFAULTS.lv; }
  var tops = {}, topH = {};   // 登れる置き物の段（ルール用の段数）・本当の高さ（立つ高さ用）
  function height(c, r){ return level(c, r) + (tops[r*100+c] || 0); }
  function stand(c, r){ var k = r*100+c; return topH[k] != null ? ground(c, r) + topH[k] : height(c, r) * DEFAULTS.lv; }   // 置き物の上は本当の高さに立つ（樽 .7 を1段 .5 に丸めるとめり込むため）
  function terrain(){   // 段の地形：マスごとに作ると重いので、まとめて少ない形にする（高い段はつながった塊ごとに透ける）
    var L = stage.levels, keys = Object.keys(L).filter(function(k){ return L[k] > 0; }); if (!keys.length) return;
    var top = mat('#888', pattern('stone', '#8a8478')), side = mat('#888', pattern('stone', '#6a6458'));
    var low = [], seen = {}, groups = [];
    keys.forEach(function(k){ if (L[k] < 3){ low.push(+k); return; } if (seen[k]) return;
      var g = [], st = [+k]; seen[k] = 1;
      while (st.length){ var q = st.pop(); g.push(q); [1, -1, 100, -100].forEach(function(d){ var n = q + d; if (L[n] >= 3 && !seen[n] && Math.abs((n%100) - (q%100)) <= 1){ seen[n] = 1; st.push(n); } }); }
      groups.push(g); });
    function build(list, fade){
      var sg = [], tg = [];
      list.forEach(function(k){ var c = k%100, r = Math.floor(k/100), H = L[k]*DEFAULTS.lv;
        var bx = new THREE.BoxGeometry(1, H, 1), uv = bx.attributes.uv;
        for (var i=0;i<24;i++) if (i < 8 || i >= 16) uv.setY(i, uv.getY(i)*H);   // 横の面は高さの分だけ模様をくり返す
        bx.translate(cx(c), H/2, cz(r)); sg.push(bx);
        var pl = new THREE.PlaneGeometry(1, 1); pl.rotateX(-Math.PI/2); pl.translate(cx(c), H + .002, cz(r)); tg.push(pl); });
      var sm = side.clone(), tm = top.clone(), root = new THREE.Group();
      var sd = new THREE.Mesh(mergeGeometries(sg), sm), tp = new THREE.Mesh(mergeGeometries(tg), tm);
      sd.castShadow = sd.receiveShadow = true; tp.receiveShadow = true; root.add(sd); root.add(tp); world.add(root);
      lookReg(sm, 'wall', 1, 1); lookReg(tm, 'wall', 1, 1);
      if (fade) seeThrough(root);
    }
    if (low.length) build(low, false);
    groups.forEach(function(g){ build(g, true); });
  }
  function setStage(s){
    stage = { cols:s.cols, rows:s.rows, cells:s.cells||{}, obs:s.obs||[], levels:s.levels||{} };
    markGoal = 0;
    clearWorld(); looked = []; blocked = {}; tops = {}; topH = {}; waterMat = null; props = []; scen = []; fades = []; gridLine = null; gridMats = []; gridK = 0;
    var env = curEnv = s.env || {};
    moonLight = null; if (env.moon){ moonLight = new THREE.DirectionalLight(OUTDOOR.moon, env.moon); moonLight.position.set(-8, 14, -12); world.add(moonLight); }
    var sz = Math.max(stage.cols, stage.rows)/2 + 6, sc = sun.shadow.camera; sc.left = sc.bottom = -sz; sc.right = sc.top = sz; sc.near = 1; sc.far = 90; sc.updateProjectionMatrix();
    sun.position.set(-14, 30, 12); sun.target.position.set(0, 0, 0);
    if (s.floor){ outdoorFloor(s, env); }
    else indoorFloor();
    Object.keys(stage.cells).forEach(function(k){
      var t = stage.cells[k], c = k%100, r = Math.floor(k/100), o = stage.obs[t]; if (!o) return;
      addBlock(c, r, t);
      for (var y=r;y<r+(o.fh||1);y++) for (var x=c;x<c+(o.fw||1);x++) if (o.h>0){
        if (o.climb){ tops[y*100+x] = Math.max(1, Math.round(o.h / DEFAULTS.lv)); topH[y*100+x] = o.h; } else blocked[y*100+x] = o.h; }
    });
    terrain();
    if (s.floor) walkGrid();
    looked.forEach(lookApply);
    applyLighting();
    cam.gx = cam.tx = 0; cam.gz = cam.tz = 0;
  }
  // 屋外：マスごとの床（板・石）と海
  function outdoorFloor(s, env){
    var F = s.floor, def = s.floorDefault || 'water', mats = {}, posts = {}, geos = {}, postGeos = [];
    function at(c, r){ if (c<0 || r<0 || c>=stage.cols || r>=stage.rows) return 'water'; var v = F[r*100+c]; return v || def; }
    for (var r=0;r<stage.rows;r++) for (var c=0;c<stage.cols;c++){
      var t = at(c, r);
      if (t==='water'){ blocked[r*100+c] = 'water'; continue; }
      var th = t==='plank' ? .18 : 1.2;
      if (!mats[t]){ var side = mat(t==='plank' ? '#3a2c1e' : '#38383c'); mats[t] = [side, side, mat('#888', cellTex(t), { roughness:.9, emissive:0xffffff, emissiveMap:cellTex(t), emissiveIntensity:DEFAULTS.grid.base }), side, side, side]; gridMats.push(mats[t][2]); if (t==='stone') lookReg(mats[t][2], 'floor', 1, 1); }
      // 後でまとめて1つにする（軽くするため）。上の面（模様）と横・下（無地）を別々にまとめる
      var tg = new THREE.PlaneGeometry(1.004, 1.004); tg.rotateX(-Math.PI/2); tg.translate(cx(c), 0, cz(r));   // 少し大きくして隣と重ね、すき間（下の箱が線に見える）を消す
      var uv = tg.attributes.uv, ps = tg.attributes.position; for (var q=0;q<4;q++) uv.setXY(q, ps.getX(q) + stage.cols/2, -(ps.getZ(q) + stage.rows/2));   // 模様は世界の位置で（マスごとに切れない）
      var bg = new THREE.BoxGeometry(1, th, 1); bg.translate(cx(c), -th/2 - .03, cz(r));
      (geos[t] = geos[t] || { top:[], side:[] }); geos[t].top.push(tg); geos[t].side.push(bg);
      if (t==='plank') [[0,0],[1,0],[0,1],[1,1]].forEach(function(o){   // 海に面した角に杭
        var px = c+o[0], pz = r+o[1], k = pz*1000+px; if (posts[k]) return;
        if (at(px-1,pz-1)==='water' || at(px,pz-1)==='water' || at(px-1,pz)==='water' || at(px,pz)==='water'){ posts[k] = 1;
          var pg = new THREE.CylinderGeometry(.09, .1, 2.2, 8); pg.translate(px - stage.cols/2, -1.05, pz - stage.rows/2); postGeos.push(pg); } });
    }
    Object.keys(geos).forEach(function(t){
      var top = new THREE.Mesh(mergeGeometries(geos[t].top), mats[t][2]); top.receiveShadow = true; world.add(top);
      var sd = new THREE.Mesh(mergeGeometries(geos[t].side), mats[t][0]); sd.receiveShadow = true; sd.castShadow = t==='plank'; world.add(sd); });
    if (postGeos.length){ var pm = new THREE.Mesh(mergeGeometries(postGeos), mat(OUTDOOR.posts)); pm.castShadow = true; world.add(pm); }
    if (env.water !== false){
      var n = waveTex(); n.colorSpace = THREE.NoColorSpace;
      waterMat = new THREE.MeshStandardMaterial({ color:OUTDOOR.water, roughness:.42, metalness:.15, normalMap:n, normalScale:new THREE.Vector2(.35,.35) });
      var w = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), waterMat); w.rotation.x = -Math.PI/2; w.position.y = OUTDOOR.waterY; w.receiveShadow = true; world.add(w);
    }
  }
  // 歩けるマスの線（はっきり見えるように、床の上にうっすら光る線を引く）
  function walkGrid(){
    var seg = {}, v = [], G = DEFAULTS.grid;
    function ok(c, r){ return c>=0 && r>=0 && c<stage.cols && r<stage.rows && !blocked[r*100+c]; }
    function add(x0, z0, x1, z1){ var k = x0+','+z0+','+x1+','+z1; if (seg[k]) return; seg[k] = 1;
      v.push(x0 - stage.cols/2, .012, z0 - stage.rows/2, x1 - stage.cols/2, .012, z1 - stage.rows/2); }
    for (var r=0;r<stage.rows;r++) for (var c=0;c<stage.cols;c++){ if (!ok(c, r)) continue;
      add(c, r, c+1, r); add(c, r+1, c+1, r+1); add(c, r, c, r+1); add(c+1, r, c+1, r+1); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    gridLine = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color:G.color, transparent:true, opacity:0, depthWrite:false })); gridLine.visible = false; world.add(gridLine);
  }
  function indoorFloor(){
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(stage.cols, stage.rows), mat('#3a2c22', floorTex(stage.cols, stage.rows), { roughness:.85 }));
    lookReg(floor.material, 'floor', stage.cols, stage.rows);
    floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; world.add(floor);
    var under = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color:0x0a0806, roughness:1 }));
    under.rotation.x = -Math.PI/2; under.position.y = -.02; under.receiveShadow = true; world.add(under);
  }
  // 背景の建物（部品 Scenery）。c, r＝マスの位置（盤の外でもよい、小数も可）、rotY＝向き（度）
  function addScenery(o){
    var b = Scenery.build(THREE, o); if (!b) return;
    b.obj.position.set((o.c||0) - stage.cols/2, o.y || 0, (o.r||0) - stage.rows/2); b.obj.rotation.y = (o.rotY||0)*Math.PI/180;
    world.add(b.obj); if (b.tick) scen.push(b.tick); if (o.type!=='land') seeThrough(b.obj, true);
  }
  // 盤の外の大きな置き物（骨のないモデル）。ゆっくり揺れる（sway＝揺れの大きさ）
  var gl = new GLTFLoader();
  function addProp(o){
    gl.load(o.url, function(g){
      var m = g.scene, box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3());
      var k = (o.height || 10) / Math.max(.01, sz.y); m.scale.setScalar(k);
      m.traverse(function(x){ if (x.isMesh){ x.castShadow = true; x.receiveShadow = true; if (x.material){ x.material.metalness = 0; } } });
      var holder = new THREE.Group(); m.position.y = -box.min.y*k; holder.add(m);
      holder.position.set(cx(o.x||0) - .5, o.y || 0, cz(o.z||0) - .5); holder.rotation.y = (o.rotY||0)*Math.PI/180;
      var P = { id:o.id, g:holder, y:o.y||0, sway:o.sway==null ? 1 : o.sway, t:Math.random()*10, walk:null }; props.push(P);
      if (o.id && propGoal[o.id]){ var q = propGoal[o.id]; delete propGoal[o.id]; moveProp(o.id, q[0], q[1], 0); }
      world.add(holder);
      if (o.onLoad) o.onLoad();
    });
  }

  // 置き物を動かす（巨体が1歩進む：ゆっくり進みながら一度沈んで持ち上がる）。x, z はマス、sec＝かかる秒（0で即）
  var propGoal = {};
  function moveProp(id, x, z, sec){
    var P = props.filter(function(p){ return p.id === id; })[0];
    if (!P){ propGoal[id] = [x, z]; return; }
    var tx = cx(x) - .5, tz = cz(z) - .5;
    if (!sec){ P.g.position.x = tx; P.g.position.z = tz; P.walk = null; return; }
    P.walk = { x0:P.g.position.x, z0:P.g.position.z, x1:tx, z1:tz, t:0, d:sec };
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
    var BL = DEFAULTS.blob, blob = new THREE.Mesh(new THREE.PlaneGeometry(BL.size, BL.size), new THREE.MeshBasicMaterial({ map:blobTex(), transparent:true, opacity:BL.opacity, depthWrite:false }));
    blob.rotation.x = -Math.PI/2; blob.position.y = .008; g.add(blob);
    var foot = new THREE.PointLight(DEFAULTS.self.color, u.side==='ally' ? DEFAULTS.self.power : 0, DEFAULTS.self.dist, 2); foot.position.y = DEFAULTS.self.height; g.add(foot);
    var k3 = null;
    if (u.model && window.Chara3D){ var hold = new THREE.Group(); g.add(hold);
      k3 = window.Chara3D.create({ url:u.model, clipsFrom:u.clips, motionFrom:u.motion, body:u.body, parent:hold, height:u.height || window.Chara3D.DEFAULTS.height, rim:DEFAULTS.rim }); }
    var fl = new THREE.PointLight(DEFAULTS.face.color, DEFAULTS.face.power, DEFAULTS.face.dist, 2); scene.add(fl);
    var U = { id:u.id, k3:k3, fl:fl, foot:foot, blob:blob, body:body, nose:nose, side:u.side, g:g, c:u.c, r:u.r, x:cx(u.c), z:cz(u.r), dir:(u.dir!=null ? u.dir : 0), face:(u.dir!=null ? u.dir : 0),
      mv:null, light:null, lkind:'none', target:new THREE.Object3D(), t:Math.random()*10 };
    U.y = stand(u.c, u.r); g.position.set(U.x, U.y, U.z); scene.add(g); scene.add(U.target);
    units[u.id] = U; setLight(u.id, u.light || (u.side==='ally' ? 'torch' : 'none'));
    return U;
  }
  function removeUnit(id){ var U = units[id]; if (!U) return; if (U.k3) U.k3.dispose(); scene.remove(U.fl); if (U.light) scene.remove(U.light); scene.remove(U.g); scene.remove(U.target); delete units[id]; }
  // 場面の明るさ：'normal'＝通常（太陽・空の光、キャラの光なし）、'dark'＝夜の探索（暗闇と懐中電灯）
  // ===== 空と天気・床と壁の質感の上書き =====
  var skyO = null, skyCv = null, skyT = null, skyKey = '';
  function setSky(s){ skyO = s || null; applyLighting(); }
  function skyTex(top, hor){   // 上（空の色）→ 下（地平線＝霧の色）のグラデーション
    if (!skyCv){ skyCv = document.createElement('canvas'); skyCv.width = 4; skyCv.height = 128; skyT = new THREE.CanvasTexture(skyCv); skyT.colorSpace = THREE.SRGBColorSpace; }
    var k = top + ',' + hor; if (k === skyKey) return skyT; skyKey = k;
    var g = skyCv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128), hx = function(n){ return '#' + ('00000' + n.toString(16)).slice(-6); };
    gr.addColorStop(0, hx(top)); gr.addColorStop(.75, hx(hor)); gr.addColorStop(1, hx(hor)); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    skyT.needsUpdate = true; return skyT;
  }
  var surf = { floor:null, wall:null }, looked = [], lookTexs = {};
  function setSurface(o){ o = o || {};
    var nf = o.floor || null, nw = o.wall || null;
    if ((nf && nf.id) === (surf.floor && surf.floor.id) && (nw && nw.id) === (surf.wall && surf.wall.id)) return;
    surf = { floor:nf, wall:nw }; looked.forEach(lookApply); }
  function lookReg(m, role, rx, ry){
    m.userData.look = { role:role, rx:rx, ry:ry, map:m.map, nmap:m.normalMap, color:m.color.getHex(), em:m.emissiveMap || null };
    looked.push(m);
  }
  // 箱の面ごとに模様の回数を合わせる（0,1＝左右の面 2＝上 3＝下 4,5＝前後の面）
  function lookBox(mesh, wx, h, wz){
    [].concat(mesh.material).forEach(function(m, i){ if (i===3) return;
      lookReg(m, 'wall', i===2 ? wx : (i<2 ? wz : wx), i===2 ? wz : h); });
  }
  function lookTex(S, kind, rx, ry){
    var base = lookTexs[S.id + kind];
    if (!base){ base = lookTexs[S.id + kind] = new THREE.CanvasTexture(S[kind]); base.wrapS = base.wrapT = THREE.RepeatWrapping; base.anisotropy = 8;
      base.colorSpace = kind==='color' ? THREE.SRGBColorSpace : THREE.NoColorSpace; }
    var k = S.id + kind + rx.toFixed(2) + 'x' + ry.toFixed(2), t = lookTexs[k];
    if (!t){ t = lookTexs[k] = base.clone(); t.repeat.set(rx/S.period, ry/S.period); t.needsUpdate = true; }
    return t;
  }
  function lookApply(m){
    var L = m.userData.look, S = surf[L.role];
    if (!S){ m.map = L.map; m.normalMap = L.nmap; m.color.setHex(L.color); if (L.em) m.emissiveMap = L.em; }
    else { m.map = lookTex(S, 'color', L.rx, L.ry); m.normalMap = lookTex(S, 'normal', L.rx, L.ry); m.normalScale.set(S.bump, S.bump); m.color.setHex(0xffffff); if (L.em) m.emissiveMap = m.map; }
    m.needsUpdate = true;
  }
  function setLighting(m){ mode = m === 'dark' ? 'dark' : 'normal'; applyLighting(); }
  function applyLighting(){
    var D = DEFAULTS, N = D.normal, dark = mode === 'dark', env = curEnv, S = (!dark && skyO) ? skyO : null;
    var bg = S ? S.horizon : dark ? (env.bg != null ? env.bg : D.bg) : (env.normalBg != null ? env.normalBg : N.bg);
    var fog = S ? S.fog : dark ? (env.fog || [14, 30]) : (env.normalFog || N.fog);
    R.setClearColor(bg, 1); scene.fog.color.set(bg); scene.fog.near = fog[0]; scene.fog.far = fog[1];
    var h = S ? S.hemi : dark ? D.hemi : N.hemi; hemi.color.set(h[0]); hemi.groundColor.set(h[1]); hemi.intensity = h[2];
    R.toneMappingExposure = S ? S.exposure : dark ? D.exposure : N.exposure;
    scene.background = null; dome.visible = !!(S && S.top != null); if (dome.visible) dome.material.uniforms.uHor.value.set(S.horizon);
    var tm = (!dark && N.tone === 'agx' && THREE.AgXToneMapping) ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
    if (R.toneMapping !== tm){ R.toneMapping = tm; scene.traverse(function(o){ var m = o.material; if (m) [].concat(m).forEach(function(x){ x.needsUpdate = true; }); }); }
    sun.visible = !dark; sun.color.set(S ? S.sun[0] : N.sun[0]); sun.intensity = S ? S.sun[1] : N.sun[1]; sun.castShadow = shadows;
    if (S){ var el = S.el*Math.PI/180, az = S.az*Math.PI/180; sun.position.set(35*Math.cos(el)*Math.cos(az), 35*Math.sin(el), 35*Math.cos(el)*Math.sin(az)); }
    else sun.position.set(-14, 30, 12);
    var sp = sun.position.clone().normalize();
    MistFog.set(S ? { mist:S.mist || 0, height:S.mistH || MistFog.DEFAULTS.height, glow:S.glow != null ? S.glow : MistFog.DEFAULTS.glow, wind:S.wind != null ? S.wind : 1, sunDir:[sp.x, sp.y, sp.z], sunColor:S.sun[0], skyTop:S.top != null ? S.top : null,
        thick:1 - Math.exp(-((S.mist || 0)*1.6 + 35/Math.max(1, S.fog[1]))) }   // 霧・モヤが濃いほど空も霧の色に
      : { mist:0, glow:0, skyTop:null });
    if (moonLight) moonLight.visible = dark;
    if (waterMat) waterMat.color.set(S ? S.water : dark ? OUTDOOR.water : N.water);
    Object.keys(units).forEach(function(id){ unitLights(units[id]); });
  }
  function unitLights(U){
    var dark = mode === 'dark';
    if (U.light) U.light.visible = dark;
    U.fl.visible = dark; U.foot.visible = dark && U.side==='ally';
    if (U.blob) U.blob.material.opacity = dark ? DEFAULTS.blob.opacity : DEFAULTS.normal.blob;
    if (U.k3) U.k3.setRim(dark ? 1 : 0);
  }
  function setLight(id, kind){
    var U = units[id]; if (!U) return; if (U.light){ scene.remove(U.light); U.light.dispose && U.light.dispose(); }
    U.lkind = kind; U.light = makeLight(kind);
    if (U.light){ if (U.light.isSpotLight) U.light.target = U.target; scene.add(U.light); }
    unitLights(U);
  }
  function faceUnit(id, deg){ var U = units[id]; if (U) U.dir = deg; }
  function jumpUnit(id, c, r, o){
    var U = units[id]; if (!U) return Promise.resolve(); o = o || {}; var J = DEFAULTS.jump, K = U.k3, hasPose = K && K.pose;
    var dx = c - U.c, dz = r - U.r; if (dx || dz) U.dir = Math.atan2(dz, dx)*180/Math.PI;
    if (K){ K.play('idle'); if (hasPose) K.pose('wind'); else K.crouch(true); }   // 溜め：少ししゃがんで腕を後ろへ
    return new Promise(function(ok){
      var x0 = U.x, z0 = U.z, y0 = U.y, x1 = cx(c), z1 = cz(r), y1 = stand(c, r), top = Math.max(y0, y1) + J.high;
      U.c = c; U.r = r;
      setTimeout(function(){
        if (K){ if (hasPose) K.pose('air'); else K.crouch(false); } if (o.onJump) o.onJump();   // 腕を振り上げて跳ぶ → 空中はバンザイ
        // 本物の放物線：横は同じ速さ、縦は同じ重力で上がって落ちる（頂点で止まらない）
        var g = J.g, v0 = Math.sqrt(2*g*(top - y0)), tUp = v0/g, tDown = Math.sqrt(2*(top - y1)/g), T = tUp + tDown;
        U.jp = { t:0, d:T, ts:1, stopAt:(tUp + J.stop*tDown)/T,
          f:function(k){ var t = k*T; U.x = x0 + (x1-x0)*k; U.z = z0 + (z1-z0)*k; U.y = y0 + v0*t - g*t*t/2; },
          onStop:function(){ return o.onPeak && o.onPeak(); }, onSlow:o.onSlow,
          end:function(){ U.jp = null; U.x = x1; U.z = z1; U.y = y1; U.g.position.y = y1;
            if (K){ if (hasPose) K.pose('land'); else K.crouch(true); setTimeout(function(){ if (hasPose) K.pose(null); else K.crouch(false); }, J.land*1000); }   // 忍者のように着地
            if (o.onLand) o.onLand(); setTimeout(ok, J.land*1000); } };
      }, J.wind*1000);
    });
  }
  function moveUnit(id, c, r, sec, anim, opt){
    var U = units[id]; if (!U) return Promise.resolve();
    var dx = c - U.c, dz = r - U.r; if (dx || dz) U.dir = Math.atan2(dz, dx)*180/Math.PI;
    var n = Math.max(1, Math.max(Math.abs(dx), Math.abs(dz)));
    var y1 = stand(c, r), lvs = Math.abs(y1 - U.y)/DEFAULTS.lv, cl = lvs >= .9 ? (y1 > U.y ? 'up' : (opt && opt.climbDown ? 'down' : null)) : null, CL = DEFAULTS.climb;
    var clip = null;   // 登り降りの動きがモデルに入っていれば、それを使う（1段はひょいと乗り越える、2段以上はよじ登る）
    if (cl && U.k3 && U.k3.clipOf){ var cn = cl === 'up' ? (lvs < 1.5 ? 'vault' : 'climbUp') : 'climbDown'; var cc = U.k3.clipOf(cn) || (cn === 'vault' ? U.k3.clipOf('climbUp') : null); if (cc) clip = { name:cc === U.k3.clipOf(cn) ? cn : 'climbUp', d:cc.duration }; }
    if (U.k3){ if (clip) U.k3.play(clip.name, { stay:true, pinY:true }); else if (cl && U.k3.pose){ U.k3.play('idle'); U.k3.pose(cl === 'up' ? 'reach' : 'pull'); } else U.k3.play(anim || 'walk', { speed:WALK0 / DEFAULTS.walk }); }   // 歩く速さを変えたら、足の動きも同じだけ速く
    return new Promise(function(ok){
      U.mv = { x0:U.x, z0:U.z, x1:cx(c), z1:cz(r), y0:U.y, y1:y1, t:0, cl:cl, ok:ok, clip:!!clip,
        d:(clip ? clip.d : cl ? CL.base + CL.per*Math.round(lvs) : (sec!=null ? sec : DEFAULTS.walk*n)) };
      U.c = c; U.r = r;
    });
  }
  function follow(id, ox, oz){ followId = id; cam.ox = ox || 0; cam.oz = oz || 0; }   // キャラを追う（立つ高さも）。ox・oz＝見る所をキャラからずらす（マス）
  var aimL = { x:0, y:0, on:false };
  function aimLook(x, y){ if (x == null){ aimL.on = false; return; } aimL.on = true; aimL.x = x; aimL.y = y || 0; }
  function focus(c, r, h){ followId = null; cam.gx = cx(c); cam.gz = cz(r); cam.gfy = h || 0; }   // マス（小数も可）を画面の中心へ（追うのはやめる）
  // キャラの画面上の位置（canvas の中の px）。h＝足元からの高さ（マス）
  var sp = new THREE.Vector3();
  function screenPos(id, h){
    var U = units[id]; if (!U) return null;
    sp.set(U.x, U.y + (h == null ? DEFAULTS.tapUnit.h : h), U.z).project(camera);
    if (sp.z > 1) return null;
    return { x:(sp.x+1)/2*cv.clientWidth, y:(1-sp.y)/2*cv.clientHeight };
  }
  // 仮の画角で、マップの見える範囲（各マスの上面の四隅）が画面のどこに映るか（-1〜1）。pose＝{ c, r, tilt, yaw, dist, lookY }。部品 BattleCamera が全体を画面に収める時に使う
  var pcam = null, pv = new THREE.Vector3();
  function mapBounds(pose){
    if (!pcam) pcam = camera.clone(); pcam.aspect = camera.aspect; pcam.fov = camera.fov; pcam.updateProjectionMatrix();
    var tr = pose.tilt*Math.PI/180, yr = (pose.yaw || 0)*Math.PI/180, hd = Math.cos(tr)*pose.dist, tx = cx(pose.c), tz = cz(pose.r);
    pcam.position.set(tx + Math.sin(yr)*hd, Math.sin(tr)*pose.dist, tz + Math.cos(yr)*hd); pcam.lookAt(tx, .4 + (pose.lookY || 0), tz); pcam.updateMatrixWorld(true);
    var b = { x0:1e9, x1:-1e9, y0:1e9, y1:-1e9 };
    for (var r=0;r<stage.rows;r++) for (var c=0;c<stage.cols;c++){ var y = stand(c, r);
      for (var k=0;k<4;k++){ pv.set(cx(c) + (k&1 ? .5 : -.5), y, cz(r) + (k&2 ? .5 : -.5)).project(pcam);
        b.x0 = Math.min(b.x0, pv.x); b.x1 = Math.max(b.x1, pv.x); b.y0 = Math.min(b.y0, pv.y); b.y1 = Math.max(b.y1, pv.y); } }
    return b;
  }
  function cellScreen(c, r, h){
    sp.set(cx(c), (h || 0) + stand(Math.round(c), Math.round(r)), cz(r)).project(camera);
    if (sp.z > 1) return null;
    return { x:(sp.x+1)/2*cv.clientWidth, y:(1-sp.y)/2*cv.clientHeight };
  }
  // ===== 選べるマスを光らせ、それ以外を暗くする（マスの高さに合わせた板。隙間なくつながる）=====
  var mark = null, markK = 0, markGoal = 0, markList = null;
  function markCells(list){
    var M = DEFAULTS.mark; markList = list || null;
    if (!list){ markGoal = 0; return; }
    var set = {}; list.forEach(function(q){ set[q[1]*100+q[0]] = 1; });
    var gv = [], dv = [], tv = [];
    for (var r=0;r<stage.rows;r++) for (var c=0;c<stage.cols;c++){
      var y = stand(c, r) + .02, x0 = cx(c) - .5, z0 = cz(r) - .5, a = set[r*100+c] ? (tops[r*100+c] ? tv : gv) : dv;   // 置き物の上は明るい色なので光を弱く
      a.push(x0, y, z0, x0, y, z0+1, x0+1, y, z0, x0+1, y, z0, x0, y, z0+1, x0+1, y, z0+1);
    }
    function geo(v){ var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; }
    if (!mark){
      mark = new THREE.Group();
      var gc = new THREE.Color(M.glowColor);
      mark.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:0, depthWrite:false, fog:false, side:THREE.DoubleSide })));
      mark.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color:gc, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, fog:false, side:THREE.DoubleSide })));
      mark.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color:gc, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, fog:false, side:THREE.DoubleSide })));
      mark.children.forEach(function(m){ m.renderOrder = 2; }); scene.add(mark);
    }
    mark.children[2].geometry.dispose(); mark.children[2].geometry = geo(tv);
    mark.children[0].geometry.dispose(); mark.children[0].geometry = geo(dv);
    mark.children[1].geometry.dispose(); mark.children[1].geometry = geo(gv);
    markGoal = 1;
  }
  // ===== 色の板（庇う範囲など）=====
  var zones = {};
  function zone(name, list, color){
    var Z = zones[name];
    if (!list){ if (Z) Z.goal = 0; return; }
    var v = [];
    list.forEach(function(q){ var c = q[0], r = q[1]; if (c<0 || r<0 || c>=stage.cols || r>=stage.rows) return;
      var y = stand(c, r) + .03, x0 = cx(c) - .46, z0 = cz(r) - .46, w = .92;
      v.push(x0, y, z0, x0, y, z0+w, x0+w, y, z0, x0+w, y, z0, x0, y, z0+w, x0+w, y, z0+w); });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    if (!Z){ Z = zones[name] = { k:0, goal:0, mesh:new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color:color || 0x6aa8ff, transparent:true, opacity:0, depthWrite:false, fog:false, side:THREE.DoubleSide })) };
      Z.mesh.renderOrder = 3; scene.add(Z.mesh); }
    else { Z.mesh.geometry.dispose(); Z.mesh.geometry = g; if (color) Z.mesh.material.color.set(color); }
    Z.goal = 1;
  }
  // ===== 手番の目印（ring＝足元の光る輪、arrow＝頭の上の▼、beam＝上からの光、tile＝足元のマス）=====
  var TM = { id:null, on:{}, parts:{}, k:{}, col:'ally' };
  var TM_COL = { ally:{ main:0xffd36a, beam:0xfff2c8 }, enemy:{ main:0xff4a3a, beam:0xffc8c0 } };   // 手番の目印の色（味方は金・敵は赤）
  function tex(draw){ var c2 = document.createElement('canvas'); c2.width = c2.height = 128; draw(c2.getContext('2d')); var t = new THREE.CanvasTexture(c2); t.colorSpace = THREE.SRGBColorSpace; return t; }
  function tmPart(n){
    if (TM.parts[n]) return TM.parts[n];
    var m, add = { transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, fog:false };
    if (n==='ring'){
      m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial(Object.assign({ map:tex(function(x){
        x.strokeStyle = '#ffffff'; x.lineWidth = 7; x.setLineDash([22, 10]); x.beginPath(); x.arc(64, 64, 54, 0, Math.PI*2); x.stroke();
        x.setLineDash([]); x.globalAlpha = .25; x.fillStyle = '#ffffff'; x.beginPath(); x.arc(64, 64, 46, 0, Math.PI*2); x.fill(); }) }, add)));
      m.rotation.x = -Math.PI/2;
    } else if (n==='arrow'){
      m = new THREE.Mesh(new THREE.ConeGeometry(.17, .3, 3), new THREE.MeshBasicMaterial({ color:0xffd36a, transparent:true, opacity:0, fog:false }));
      m.rotation.x = Math.PI;   // 下向き
    } else if (n==='beam'){
      m = new THREE.Group();
      var cone = new THREE.Mesh(new THREE.CylinderGeometry(.12, .6, 4, 24, 1, true), new THREE.MeshBasicMaterial(Object.assign({ color:0xfff2c8, side:THREE.DoubleSide, map:tex(function(x){
        var g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.22)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }) }, add)));
      cone.position.y = 2; m.add(cone);
      var pool = new THREE.Mesh(new THREE.CircleGeometry(.75, 32), new THREE.MeshBasicMaterial(Object.assign({ color:0xfff2c8, map:tex(function(x){
        var g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }) }, add)));
      pool.rotation.x = -Math.PI/2; pool.position.y = .03; m.add(pool);
    } else if (n==='tile'){
      m = new THREE.Mesh(new THREE.PlaneGeometry(.96, .96), new THREE.MeshBasicMaterial(Object.assign({ color:0xffd36a }, add)));
      m.rotation.x = -Math.PI/2;
    }
    m.renderOrder = 4; m.visible = false; scene.add(m); TM.parts[n] = m; TM.k[n] = 0; return m;
  }
  // ===== 半透明の分身（移動の下見）：キャラの今の姿を写して、そのマスに半透明で立たせる。フェードで出入り =====
  var GH = { g:null, id:null, k:0, goal:0, mats:[] };
  function dropGhost(){ if (!GH.g) return; scene.remove(GH.g); GH.mats.forEach(function(m){ m.dispose(); }); GH.g = null; GH.id = null; GH.mats = []; GH.k = 0; }
  function ghost(id, c, r, opt){
    var U = id != null && units[id], G2 = DEFAULTS.ghost;
    if (!U){ GH.goal = 0; return; }
    if (!GH.g || GH.id !== id){ dropGhost();
      var g = skClone(U.g), rm = [];
      g.traverse(function(o){ if (o.isLight) rm.push(o); });
      g.children.forEach(function(ch){ if (ch.isMesh && ch.position.y < .05) rm.push(ch); });   // 足元の輪・影は写さない
      rm.forEach(function(o){ if (o.parent) o.parent.remove(o); });
      g.traverse(function(o){ if (!o.isMesh || !o.material) return; o.castShadow = false; o.receiveShadow = false;
        o.material = [].concat(o.material).map(function(m){ var n = m.clone(); n.transparent = true; n.depthWrite = false; n.opacity = 0; n.userData.op0 = m.opacity == null ? 1 : m.opacity;
          if (n.emissive) n.emissive.setHex(G2.glow); if (n.color) n.color.lerp(new THREE.Color(G2.tint), G2.tintK); GH.mats.push(n); return n; });
        if (o.material.length === 1) o.material = o.material[0]; o.renderOrder = 3; });
      scene.add(g); GH.g = g; GH.id = id; GH.k = 0; }
    GH.g.position.set(cx(c), stand(c, r), cz(r));
    GH.g.rotation.y = opt && opt.dir != null ? -opt.dir*Math.PI/180 + Math.PI/2 : U.g.rotation.y;
    GH.goal = 1;
  }
  function stepGhost(dt){ if (!GH.g) return; GH.k += (GH.goal - GH.k) * (1 - Math.exp(-DEFAULTS.ghost.fade*dt));
    if (GH.goal === 0 && GH.k < .02){ dropGhost(); return; }
    var a = GH.k * DEFAULTS.ghost.alpha * (.85 + .15*Math.sin(clock.elapsedTime*3)); GH.mats.forEach(function(m){ m.opacity = m.userData.op0 * a; }); }
  function turnMark(id, on){ TM.id = id || null; if (on) TM.on = Object.assign({}, on); if (on && on.color) TM.col = on.color;
    var C2 = TM_COL[TM.col] || TM_COL.ally;
    ['ring', 'arrow', 'beam', 'tile'].forEach(function(n){ if (!TM.on[n]) return; var m = tmPart(n);
      (m.isGroup ? m.children : [m]).forEach(function(o){ o.material.color.setHex(n === 'beam' ? C2.beam : C2.main); }); }); }
  function stepTurnMark(dt){
    var U = TM.id && units[TM.id], t = performance.now()/1000;
    Object.keys(TM.parts).forEach(function(n){
      var m = TM.parts[n], goal = U && TM.on[n] ? 1 : 0, k = TM.k[n];
      k += (goal - k) * (1 - Math.exp(-5*dt)); if (Math.abs(k - goal) < .01) k = goal; TM.k[n] = k;
      m.visible = k > 0; if (!m.visible || !U) return;
      var p = U.g.position, op;
      if (n==='ring'){ m.position.set(p.x, p.y + .025, p.z); m.rotation.z += dt*.8; op = .75 + .25*Math.sin(t*3.3); }
      else if (n==='arrow'){ m.position.set(p.x, p.y + (U.k3 ? 2.0 : 1.5) + Math.sin(t*3)*.08, p.z); m.rotation.y += dt*1.2; op = 1; }
      else if (n==='beam'){ m.position.set(p.x, p.y, p.z); op = .8 + .2*Math.sin(t*2); }
      else { m.position.set(cx(U.c), stand(U.c, U.r) + .028, cz(U.r)); op = .45 + .15*Math.sin(t*3); }
      (m.isGroup ? m.children : [m]).forEach(function(o){ o.material.opacity = k*op; });
    });
  }
  function stepMarks(dt){
    Object.keys(zones).forEach(function(n){ var Z = zones[n]; if (Z.k === Z.goal) return;
      Z.k += (Z.goal - Z.k) * (1 - Math.exp(-5*dt)); if (Math.abs(Z.k - Z.goal) < .01) Z.k = Z.goal;
      Z.mesh.visible = Z.k > 0; Z.mesh.material.opacity = Z.k*.35; });
    stepTurnMark(dt); stepGhost(dt);
  }
  // 押した所にいるキャラ（体のどこでも）。手前のキャラを優先
  function unitAtScreen(px, py){
    var b = cv.getBoundingClientRect(), x = px - b.left, y = py - b.top, T = DEFAULTS.tapUnit, best = null, bd = 1e9;
    Object.keys(units).forEach(function(id){
      var f = screenPos(id, 0), h = screenPos(id, T.h); if (!f || !h) return;
      var hw = Math.abs(f.y - h.y) * T.w / T.h + T.pad;
      if (x < f.x - hw || x > f.x + hw || y < h.y - T.pad || y > f.y + T.pad) return;
      var d = camera.position.distanceTo(units[id].g.position); if (d < bd){ bd = d; best = id; }
    });
    return best;
  }
  // フェードで消してから外す
  function fadeOutUnit(id, sec){
    var U = units[id]; if (!U) return Promise.resolve();
    var mats = [];
    U.g.traverse(function(o){ if (!o.isMesh || !o.material) return;
      o.material = [].concat(o.material).map(function(m){ var n = m.clone(); n.transparent = true; n.userData.op0 = m.opacity; mats.push(n); return n; });
      if (o.material.length === 1) o.material = o.material[0]; o.castShadow = false; });
    U.foot.visible = false;
    return new Promise(function(ok){ U.fade = { t:0, d:sec || .8, mats:mats, ok:ok }; });
  }
  function view(v){ if (v.tilt!=null) cam.gt = v.tilt; if (v.yaw!=null) cam.gy = v.yaw; if (v.dist!=null) cam.gd = v.dist; cam.gly = v.lookY || 0; cam.gpi = v.pitch || 0; }
  function setShadows(on){
    shadows = !!on; R.shadowMap.enabled = shadows; sun.castShadow = shadows;
    Object.keys(units).forEach(function(id){ setLight(id, units[id].lkind); });
    scene.traverse(function(o){ if (o.material){ [].concat(o.material).forEach(function(m){ m.needsUpdate = true; }); } });
  }

  // ===== 毎コマ =====
  function ease(a, b, k, dt){ return a + (b - a) * (1 - Math.exp(-k*dt)); }
  function angDiff(a, b){ return ((b - a) % 360 + 540) % 360 - 180; }
  var clock = new THREE.Clock(), alive = true, raf = 0, paused = false;
  function tick(){
    if (!alive) return; raf = requestAnimationFrame(tick);
    if (paused){ clock.getDelta(); return; }   // 止めている間は動かさず、描きもしない（最後の絵のまま）
    var dt = Math.min(clock.getDelta(), .05), now = clock.elapsedTime;
    Object.keys(units).forEach(function(id){
      var U = units[id];
      if (U.jp && U.jp.end){ var jp = U.jp;
        if (jp.stopAt != null && !jp.stopped){   // ふつうの速さで落ちて、止まる一瞬手前だけスロー
          var rest = jp.stopAt*jp.d - jp.t;
          if (rest < DEFAULTS.jump.slowAt && jp.ts === 1 && DEFAULTS.jump.slow < 1){ jp.ts = DEFAULTS.jump.slow; if (jp.onSlow) jp.onSlow(); }
          if (rest < .001){ jp.stopped = true; jp.ts = 0; jp.t = jp.stopAt*jp.d; jp.waiting = true;
            Promise.resolve(jp.onStop && jp.onStop()).then(function(){ jp.waiting = false; }); } }
        else if (jp.stopped && !jp.waiting) jp.ts = Math.min(1, jp.ts + dt/DEFAULTS.jump.resume);   // 終わったら、だんだん元の速さへ
        jp.t += dt*jp.ts; if (jp.stopped && jp.ts === 0 && !jp.waiting) jp.ts = .02;
        var jk = Math.min(1, jp.t/jp.d); jp.f(jk); U.g.position.y = U.y; if (jk >= 1){ var je = jp.end; jp.end = null; je(); } }   // end が無い＝空中で止まっている
      if (U.mv && U.mv.cl){   // よじ登る：縁へ寄って手を掛ける → 体を引き上げる → 立つ。よじ降りる：縁に腰を下ろす → ぶら下がって降りる → 立つ
        var m = U.mv, CL = DEFAULTS.climb; m.t += dt; var k = Math.min(1, m.t/m.d), a = CL.rise[0], b = CL.rise[1], up = m.cl === 'up';
        var hk = k < a ? CL.edge*(k/a) : CL.edge + (1-CL.edge)*Math.min(1, (k-a)/(1-a));   // 横：まず縁まで、そのあと上がりながら残り
        hk = hk*hk*(3-2*hk); U.x = m.x0 + (m.x1-m.x0)*hk; U.z = m.z0 + (m.z1-m.z0)*hk;
        var vk = Math.max(0, Math.min(1, (k-a)/(b-a))); vk = vk*vk*(3-2*vk);   // 縦：体が上下する間だけ
        U.y = m.y0 + (m.y1 - m.y0)*vk; U.g.position.y = U.y;
        if (U.k3 && U.k3.pose && !m.clip){ var ph = k < a ? 0 : k < b ? 1 : 2;
          if (ph !== m.ph){ m.ph = ph; U.k3.pose(ph === 2 ? null : (up ? (ph === 0 ? 'reach' : 'pull') : (ph === 0 ? 'pull' : 'reach'))); } }
        if (k>=1){ U.mv = null; U.y = m.y1; U.g.position.y = U.y; if (U.k3 && U.k3.pose && !m.clip) U.k3.pose(null); if (U.k3 && m.clip) U.k3.play('idle'); m.ok(); } }
      if (U.mv){ var m = U.mv; m.t += dt; var k = Math.min(1, m.t/m.d), s = k*k*(3-2*k);
        U.x = m.x0 + (m.x1-m.x0)*s; U.z = m.z0 + (m.z1-m.z0)*s;
        // 高さ：登る・降りる時は弧をえがく（降りる時は飛び降りるように）
        var dy = m.y1 - m.y0, arc = dy ? Math.sin(k*Math.PI)*(.18 + Math.max(0, -dy)*.15) : 0;
        U.y = m.y0 + dy*(dy > 0 ? Math.min(1, k*1.6) : k*k) + arc;
        var bob = U.k3 ? 0 : Math.abs(Math.sin(k*Math.PI*Math.max(1, Math.round(m.d/DEFAULTS.walk))))*.05;   // 3Dキャラは歩きの動きがあるので弾ませない
        U.g.position.y = U.y + bob;
        if (k>=1){ U.mv = null; U.y = m.y1; U.g.position.y = U.y; if (U.k3) setTimeout(function(){ if (!U.mv) U.k3.play('idle'); }, 60); m.ok(); } }
      if (U.fade){ var fd = U.fade; fd.t += dt; var fk = Math.max(0, 1 - fd.t/fd.d);
        fd.mats.forEach(function(m){ m.opacity = m.userData.op0 * fk; });
        if (fk <= 0){ U.fade = null; setTimeout(function(){ removeUnit(U.id); fd.ok(); }, 0); } }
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
    if (waterMat){ waterMat.normalMap.offset.x = now*OUTDOOR.wave*.6; waterMat.normalMap.offset.y = now*OUTDOOR.wave; }
    scen.forEach(function(f){ f(now); });
    xrayTick(); seeTick(dt);
    stepMarks(dt);
    if (mark && markK !== markGoal){ markK += (markGoal - markK) * (1 - Math.exp(-DEFAULTS.mark.fade*dt)); if (Math.abs(markK - markGoal) < .01) markK = markGoal;
      mark.visible = markK > 0; mark.children[0].material.opacity = markK*DEFAULTS.mark.dark; mark.children[1].material.opacity = markK*DEFAULTS.mark.glow; mark.children[2].material.opacity = markK*DEFAULTS.mark.glow*DEFAULTS.mark.topGlow; }
    if (gridK !== gridGoal){ gridK += (gridGoal - gridK) * (1 - Math.exp(-DEFAULTS.grid.fade*dt)); if (Math.abs(gridK - gridGoal) < .01) gridK = gridGoal;
      if (gridLine){ gridLine.visible = gridK > 0; gridLine.material.opacity = DEFAULTS.grid.opacity * gridK; }
      gridMats.forEach(function(m){ var G = DEFAULTS.grid; m.emissiveIntensity = G.base + G.glow * .25 * gridK; }); }
    props.forEach(function(p){ if (!p.sway && !p.walk) return; var a = now*.35 + p.t;   // 巨体の呼吸（ゆっくり上下・わずかに傾く）
      var W = p.walk, bob = 0; if (W){ W.t += dt; var k = Math.min(1, W.t/W.d), e = k*k*(3-2*k); p.g.position.x = W.x0 + (W.x1-W.x0)*e; p.g.position.z = W.z0 + (W.z1-W.z0)*e; bob = -Math.sin(k*Math.PI)*2.5; if (k >= 1) p.walk = null; }
      p.g.position.y = p.y + Math.sin(a)*.25*p.sway + bob; p.g.rotation.z = Math.sin(a*.7)*.012*p.sway; p.g.rotation.x = Math.cos(a*.5)*.01*p.sway; });
    var F = followId && units[followId];
    if (F){ cam.gx = F.x + cam.ox; cam.gz = F.z + cam.oz; cam.gfy = F.y; }
    placeCam(cam, camera, dt);
    if (!aimL.on){ aimL.x = ease(aimL.x, 0, C.ease, dt); aimL.y = ease(aimL.y, 0, C.ease, dt); }
    if (Math.abs(aimL.x) > .001 || Math.abs(aimL.y) > .001){ camera.rotateY(-aimL.x*Math.PI/180); camera.rotateX(aimL.y*Math.PI/180); }   // 照準のミニゲーム：その場で向きを変える
    MistFog.attach(scene); MistFog.tick(now);
    if (xf){   // 重ねて切り替え中：前のカメラも動かし続けて描き、上に重ねて薄くしていく
      placeCam(xf.st, xf.cam, dt); dome.position.copy(xf.cam.position);
      R.setRenderTarget(xf.rt); R.render(scene, xf.cam); R.setRenderTarget(null);
    }
    dome.position.copy(camera.position);
    R.render(scene, camera);
    if (xf){ xf.t += dt; var xk = Math.min(1, xf.t/xf.d); xf.mat.opacity = 1 - xk*xk*xk*(xk*(xk*6 - 15) + 10);   // 出だしと終わりをよりゆっくり（新しい絵がふわっと出る）
      var ac = R.autoClear; R.autoClear = false; R.render(xf.qs, xf.qc); R.autoClear = ac;
      if (xk >= 1) endCrossfade(); }
  }
  function placeCam(st, cm, dt){   // 見る所・角度・距離を目標へなめらかに寄せて、カメラ cm を置く（st＝そのカメラの状態）
    st.tx = ease(st.tx, st.gx, C.follow, dt); st.tz = ease(st.tz, st.gz, C.follow, dt); st.fy = ease(st.fy, st.gfy, C.follow, dt);
    st.tilt = ease(st.tilt, st.gt, C.ease, dt); st.dist = ease(st.dist, st.gd, C.ease, dt);
    st.yaw += angDiff(st.yaw, st.gy) * (1 - Math.exp(-C.ease*dt));
    var tr = st.tilt*Math.PI/180, yr = st.yaw*Math.PI/180, hd = Math.cos(tr)*st.dist;
    cm.position.set(st.tx + Math.sin(yr)*hd, Math.sin(tr)*st.dist + st.fy, st.tz + Math.cos(yr)*hd);
    st.ly = ease(st.ly, st.gly, C.ease, dt);
    cm.lookAt(st.tx, .4 + st.ly + st.fy, st.tz);
    st.pi = ease(st.pi, st.gpi, C.ease, dt); if (st.pi > .01) cm.rotateX(st.pi*Math.PI/180);   // 見上げる（カメラはその場で上を向く）
  }
  // ===== 重ねて切り替え（ディゾルブ）：今のカメラを「前のカメラ」として残し、sec 秒かけて新しいカメラの絵へ溶かす。前のカメラは viewOld で動かし続けられる =====
  var xf = null, xfKit = null;
  function xfPrep(){   // 重ねるための下準備（絵をためる所・重ねる板）。前もって一度だけ作り、描き方も先に覚えさせておく（重ねる瞬間にカクつかないように）
    var sz = R.getDrawingBufferSize(new THREE.Vector2());
    if (xfKit && xfKit.w === sz.x && xfKit.h === sz.y) return xfKit;
    if (xfKit){ xfKit.rt.dispose(); }
    var rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { samples:R.capabilities.isWebGL2 ? 4 : 0 });
    rt.texture.colorSpace = THREE.SRGBColorSpace; rt.isXRRenderTarget = true;   // 画面に描く時と同じ描き方（霧・明るさの調整・色の出し方）にさせる。こうしないと重ねた絵だけ白っぽくなる
    var mat = xfKit ? xfKit.mat : new THREE.MeshBasicMaterial({ transparent:true, depthTest:false, depthWrite:false, opacity:0, toneMapped:false });
    mat.map = rt.texture; mat.needsUpdate = true;
    var qs = xfKit ? xfKit.qs : new THREE.Scene(); if (!xfKit) qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    xfKit = { w:sz.x, h:sz.y, rt:rt, mat:mat, qs:qs, qc:xfKit ? xfKit.qc : new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    try{ R.setRenderTarget(rt); R.render(scene, camera); R.setRenderTarget(null); var ac = R.autoClear; R.autoClear = false; mat.opacity = 0; R.render(qs, xfKit.qc); R.autoClear = ac; if (R.compile){ R.compile(qs, xfKit.qc); R.compile(scene, camera); }   // 画面の外の物（遠くの巨体など）の描き方も先に覚えさせる
      scene.traverse(function(o){ var m = o.material; if (m && R.initTexture) [].concat(m).forEach(function(x){ ['map','normalMap','roughnessMap','emissiveMap','alphaMap'].forEach(function(k){ if (x[k]) R.initTexture(x[k]); }); }); }); }catch(_){ R.setRenderTarget(null); }
    return xfKit;
  }
  function crossfade(sec){
    endCrossfade(); var K = xfPrep();
    xf = { st:Object.assign({}, cam), cam:camera.clone(), rt:K.rt, mat:K.mat, qs:K.qs, qc:K.qc, t:0, d:Math.max(.1, sec || 1) };
    K.mat.opacity = 1;
  }
  function endCrossfade(){ if (!xf) return; xf.mat.opacity = 0; xf = null; }
  function viewOld(v){ if (!xf) return; var c = xf.st; if (v.tilt!=null) c.gt = v.tilt; if (v.yaw!=null) c.gy = v.yaw; if (v.dist!=null) c.gd = v.dist; c.gly = v.lookY || 0; c.gpi = v.pitch || 0; }
  // ===== 手前の物を薄くする：カメラからキャラと動けるマスへ線を引き、間にある物を薄くする =====
  var seeT = 0, sRay = new THREE.Ray(), sv = new THREE.Vector3(), sh = new THREE.Vector3();
  var focusIds = null, focusKeep = [], ghosted = {};
  function focusSee(ids, keep){ focusIds = ids && ids.length ? ids.slice() : null; focusKeep = keep ? [].concat(keep) : []; seeT = 0;   // keep＝透かさないキャラ（行動しているキャラ。何が起きているか分かるように）
    if (!focusIds) Object.keys(ghosted).forEach(function(id){ var U = units[id]; if (U && U.k3 && U.k3.ghost) U.k3.ghost(1); delete ghosted[id]; }); }
  var gBox = new THREE.Box3(), gMin = new THREE.Vector3(), gMax = new THREE.Vector3();
  function xrayTick(){   // キャラの3Dモデルが読み終わったら、透けて見える輪郭を付ける（味方は青・敵は赤）
    Object.keys(units).forEach(function(id){ var U = units[id]; if (U.xr || !U.k3 || !U.k3.ready || !U.k3.model) return;
      U.xr = XrayOutline.attach(THREE, U.k3.model, U.side === 'ally' ? 'ally' : 'enemy'); });
  }
  function seeTick(dt){
    var S = DEFAULTS.see, FO = DEFAULTS.focus;
    if ((fades.length || focusIds) && (seeT -= dt) <= 0){
      seeT = S.every;
      var pts = [], c, r;
      if (focusIds) focusIds.forEach(function(id){ var U = units[id]; if (U) FO.pts.forEach(function(h){ pts.push([U.x, U.y + h, U.z]); }); });   // 狙う時は敵だけを見る
      else Object.keys(units).forEach(function(id){ var U = units[id]; pts.push([U.x, U.y + .2, U.z], [U.x, U.y + 1.3, U.z]); });
      if (focusIds){   // 敵を隠すキャラ（味方など）を透かす
        var hide = {};
        pts.forEach(function(p){ sv.set(p[0], p[1], p[2]); var d = camera.position.distanceTo(sv);
          sRay.origin.copy(camera.position); sRay.direction.copy(sv).sub(camera.position).normalize();
          Object.keys(units).forEach(function(id){ if (hide[id] || focusIds.indexOf(id) >= 0 || focusKeep.indexOf(id) >= 0) return; var U = units[id];
            gMin.set(U.x - FO.r, U.y, U.z - FO.r); gMax.set(U.x + FO.r, U.y + FO.h, U.z + FO.r); gBox.set(gMin, gMax);
            if (gBox.containsPoint(camera.position) || (sRay.intersectBox(gBox, sh) && camera.position.distanceTo(sh) < d - .3)) hide[id] = true; }); });
        Object.keys(units).forEach(function(id){ var U = units[id]; if (!U.k3 || !U.k3.ghost) return;
          if (hide[id]){ if (!ghosted[id]){ ghosted[id] = 1; U.k3.ghost(FO.alpha); } }
          else if (ghosted[id]){ delete ghosted[id]; U.k3.ghost(1); } });
      }
      if (GH.g && GH.goal > 0) pts.push([GH.g.position.x, GH.g.position.y + .2, GH.g.position.z], [GH.g.position.x, GH.g.position.y + 1.3, GH.g.position.z]);   // 移動の下見の半透明のキャラも隠させない
      pts.push([cam.tx, cam.fy + .2, cam.tz]);   // 画面の真ん中（見ている所）も
      if (DEFAULTS.see.cells && markGoal > 0 && markList) markList.forEach(function(q){ pts.push([cx(q[0]), stand(q[0], q[1]) + .05, cz(q[1])]); });   // see.cells:true の時だけ、動けるマスを隠す物も透かす
      fades.forEach(function(f){ f.hit = false; });
      pts.forEach(function(p){
        sv.set(p[0], p[1], p[2]); var d = camera.position.distanceTo(sv);
        sRay.origin.copy(camera.position); sRay.direction.copy(sv).sub(camera.position).normalize();
        fades.forEach(function(f){ if (f.hit || f.box.containsPoint(sv) || (!focusIds && f.box.max.y < p[1] + S.low)) return;   // 狙う時は低い物でも敵を隠せば透かす   // 低い物（その点より low しか高くない物）は透かさない
          if (sRay.intersectBox(f.box, sh) && camera.position.distanceTo(sh) < d - .3) f.hit = true; });
      });
      fades.forEach(function(f){   // 隠したらすぐ薄く、隠さなくなってもしばらく待ってから戻す（ちらつき防止）
        if (!S.fade && !f.bg){ f.goal = 1; } else if (f.hit){ f.miss = 0; f.goal = f.bg ? 0 : S.alpha; } else if ((f.miss = (f.miss||0) + 1) >= S.hold) f.goal = 1; });
    }
    fades.forEach(function(f){
      if (Math.abs(f.cur - f.goal) < .003) return;
      f.cur += (f.goal - f.cur) * (1 - Math.exp(-S.speed*dt)); if (Math.abs(f.cur - f.goal) < .003) f.cur = f.goal;
      var see = f.cur < .99, flip = see !== !!f.see; f.see = see;
      f.root.visible = f.cur > .01;   // 背景は消えきったら描かない（影も消える）
      f.mats.forEach(function(m){ m.opacity = m.userData.op * f.cur;
        if (flip){ m.transparent = see || m.userData.tr; m.depthWrite = !see; m.needsUpdate = true; } });
    });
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
    ray.setFromCamera(nd, camera);
    // 段や登れる置き物がある時は、高い段から順に「その高さの面」と交わる所を調べる（登れる置き物の上も選べる）
    var maxL = 0; for (var rr=0; rr<stage.rows; rr++) for (var cc=0; cc<stage.cols; cc++) maxL = Math.max(maxL, height(cc, rr));
    for (var lv = maxL; lv > 0; lv--){
      plane.constant = -lv*DEFAULTS.lv;
      if (ray.ray.intersectPlane(plane, hit)){ var c1 = Math.floor(hit.x + stage.cols/2), r1 = Math.floor(hit.z + stage.rows/2);
        if (height(c1, r1) === lv){ plane.constant = 0; return { c:c1, r:r1 }; } }
    }
    plane.constant = 0;
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    var c = Math.floor(hit.x + stage.cols/2), r = Math.floor(hit.z + stage.rows/2);
    return (c>=0 && r>=0 && c<stage.cols && r<stage.rows) ? { c:c, r:r } : null;
  }
  var P = {}, moved = 0, pinch0 = 0, dist0 = 0, lim = null;   // lim：指で動かせる範囲（{ yaw:[左,右], tilt:[低,高] }。ある間はズームしない）
  function limit(o){ lim = o || null; }
  var panOn = false;   // 見渡す：1本指でなぞると見る所が動く（回さない）。2本指で寄る・引く
  function pan(on){ panOn = !!on; }
  function pts(){ return Object.keys(P).map(function(k){ return P[k]; }); }
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', function(e){
    P[e.pointerId] = { x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY }; cv.setPointerCapture(e.pointerId);
    var a = pts(); if (a.length===1) moved = 0; if (a.length===2 && !lim){ pinch0 = Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y); dist0 = cam.gd; moved = 99; }
  });
  cv.addEventListener('pointermove', function(e){
    var p = P[e.pointerId]; if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    var a = pts();
    if (a.length===1){ moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 8 && panOn){ followId = null; var k = 2*cam.gd*Math.tan(camera.fov*Math.PI/360)/(cv.clientHeight || 1), y = cam.gy*Math.PI/180, st = Math.max(.3, Math.sin(cam.gt*Math.PI/180));
        var sx = -dx*k, sf = dy*k/st;   // 画面の右へ sx、奥へ sf だけ見る所を動かす
        cam.gx += sx*Math.cos(y) - sf*Math.sin(y); cam.gz += -sx*Math.sin(y) - sf*Math.cos(y);
        var hx = stage.cols/2 + 2, hz = stage.rows/2 + 2; cam.gx = Math.max(-hx, Math.min(hx, cam.gx)); cam.gz = Math.max(-hz, Math.min(hz, cam.gz)); }
      else if (moved > 8){ cam.gy -= dx*DEFAULTS.dragYaw;
        // 上になぞる：まず角度を寝かせ、いちばん寝かせたら見る高さを上げて見上げる（下になぞると逆の順で戻る）
        var nt = cam.gt + dy*DEFAULTS.dragTilt;
        if (dy < 0 && nt < C.minTilt){ cam.gpi = Math.min(C.maxPitch, cam.gpi - dy*DEFAULTS.dragPitch); nt = C.minTilt; }
        else if (dy > 0 && cam.gpi > 0){ cam.gpi = Math.max(0, cam.gpi - dy*DEFAULTS.dragPitch); nt = cam.gt; }
        cam.gt = Math.max(C.minTilt, Math.min(C.maxTilt, nt));
        if (lim){ cam.gpi = 0; cam.gy = Math.max(lim.yaw[0], Math.min(lim.yaw[1], cam.gy)); cam.gt = Math.max(lim.tilt[0], Math.min(lim.tilt[1], cam.gt)); } } }
    else if (a.length===2 && pinch0 && !lim){ var d = Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y);
      cam.gd = Math.max(C.minDist, Math.min(C.maxDist, dist0 * pinch0 / Math.max(20, d))); }
  });
  function up(e){
    var p = P[e.pointerId]; if (!p) return; delete P[e.pointerId];
    if (moved <= 8 && !pts().length){
      var id = unitAtScreen(e.clientX, e.clientY);
      var h = pick(e.clientX, e.clientY);
      if (id){ var U = units[id]; onTap(h ? h.c : U.c, h ? h.r : U.r, id); }
      else if (h) onTap(h.c, h.r, null); }
    if (pts().length < 2) pinch0 = 0;
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', function(e){ delete P[e.pointerId]; pinch0 = 0; moved = 99; });
  cv.addEventListener('wheel', function(e){ e.preventDefault(); if (lim) return; cam.gd = Math.max(C.minDist, Math.min(C.maxDist, cam.gd * (e.deltaY>0 ? 1.1 : .9))); }, { passive:false });

  function dispose(){ alive = false; cancelAnimationFrame(raf); ro.disconnect(); clearWorld(); R.dispose(); }

  // 設定パネルなどから数値を変える。key：exposure（全体の明るさ）hemi（周りの明かり）torch/broken/lamp/face/self（各光の強さ）
  //   walk（1マスの秒数）turn（振り向き）follow（カメラの追いかけ）sway（懐中電灯の揺れ）
  function tune(key, v){
    var D = DEFAULTS;
    if (key==='exposure'){ if (mode==='dark') D.exposure = v; else D.normal.exposure = v; R.toneMappingExposure = v; }
    else if (key==='hemi'){ if (mode==='dark') D.hemi[2] = v; else D.normal.hemi[2] = v; hemi.intensity = v; }
    else if (key==='sun'){ D.normal.sun[1] = v; sun.intensity = v; }
    else if (key==='torch' || key==='broken' || key==='lamp'){ D[key].power = v;
      Object.keys(units).forEach(function(id){ var U = units[id]; if (U.lkind===key && U.light) U.light.intensity = v; }); }
    else if (key==='face' || key==='self'){ D[key].power = v;
      Object.keys(units).forEach(function(id){ var U = units[id]; if (key==='face') U.fl.intensity = v; else if (U.side==='ally') U.foot.intensity = v; }); }
    else if (key==='walk' || key==='turn') D[key] = v;
    else if (key==='follow'){ D.cam.follow = v; }
    else if (key==='ease'){ D.cam.ease = v; }
    else if (key==='sway'){ D.torch.sway = v; }
  }

  return { moveProp:moveProp, setSky:setSky, setSurface:setSurface, setLighting:setLighting, lighting:function(){ return mode; }, showGrid:function(on){ gridGoal = on ? 1 : 0; }, tune:tune, setStage:setStage, addProp:addProp, addScenery:addScenery, lookUp:function(d){ cam.gpi = Math.max(0, Math.min(C.maxPitch, d||0)); }, pitch:function(){ return cam.gpi; }, addUnit:addUnit, removeUnit:removeUnit, moveUnit:moveUnit, faceUnit:faceUnit, setLight:setLight,
    follow:follow, focus:focus, limit:limit, pan:pan, mapBounds:mapBounds, view:view, aimLook:aimLook, focusSee:focusSee, screenPos:screenPos, cellScreen:cellScreen, markCells:markCells, yaw:function(){ return cam.gy; },
    level:level, height:height, stand:stand, jumpUnit:jumpUnit, ghost:ghost, zone:zone, turnMark:turnMark, crossfade:crossfade, crossfadePrep:xfPrep, viewOld:viewOld, snapView:function(){ cam.tx = cam.gx; cam.tz = cam.gz; cam.fy = cam.gfy; cam.tilt = cam.gt; cam.dist = cam.gd; cam.yaw = cam.gy; cam.ly = cam.gly; cam.pi = cam.gpi; },   // なめらかに追わず、今すぐその画角へ（カットの切り替え）
    getView:function(){ return { tilt:cam.gt, yaw:cam.gy, dist:cam.gd, lookY:cam.gly, pitch:cam.gpi }; }, fadeOutUnit:fadeOutUnit, setShadows:setShadows, pick:pick, dispose:dispose,
    pause:function(on){ paused = !!on; }, cellWorld:function(c, r, h){ return { x:cx(c), y:stand(Math.round(c), Math.round(r)) + (h || 0), z:cz(r) }; },
    isBlocked:function(c, r){ return !!blocked[r*100+c]; }, chara:function(id){ var U = units[id]; return U ? U.k3 : null; }, unit:function(id){ var U = units[id]; return U ? { c:U.c, r:U.r, dir:U.dir } : null; },
    scene:scene, camera:camera, renderer:R, THREE:THREE };
}

window.Board3D = { VERSION:VERSION, DEFAULTS:DEFAULTS, LOOK:LOOK, create:create };
window.dispatchEvent(new Event('board3d-ready'));
