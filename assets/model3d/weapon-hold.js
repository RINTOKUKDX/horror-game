// 武器を持つ（WeaponHold）
// 武器のモデル（GLB）を、3Dキャラ（Chara3D）の右手の骨にくっつけるだけの部品。
// 持ち物の一覧（ItemList）の銃の見た目の種類 kind（hand・auto・rifle・shot）から、どのモデルを持つか決める。
//
// 使い方（ページ側）
//   <script type="module" src="../assets/model3d/weapon-hold.js"></script>   （three の importmap の後）
//   WeaponHold.hold(k3, 'handgun')   その武器を持つ（ItemList の id か、kind か、'handgun' などのファイル名）。前に持っていた物は消える
//   WeaponHold.hold(k3, null)        何も持たない
//   WeaponHold.kindOf('mp5') → 'auto'
//   武器のモデルを増やす時は assets/model3d/weapons に GLB を置き、DEFAULTS.models に1行足す
//   モデルの向き：銃口が −X、上が +Y（メッシーで作った物はこの向き）。grip は握る所（モデルの長さを ±1 とした位置）
import * as THREE from 'three';
import { GLTFLoader } from '../lib/three/jsm/loaders/GLTFLoader.js';

var BASE = new URL('./weapons/', import.meta.url).href;
var DEFAULTS = {
  models: {   // len＝武器の長さ（マス。キャラの背は 1.5）
    hand:  { file:'handgun.glb', len:.32, grip:[ .62, -.30, 0] },
    auto:  { file:'smg.glb',     len:.48, grip:[ .20, -.25, 0] },
    rifle: { file:'sniper.glb',  len:.85, grip:[ .38, -.15, 0] },
    shot:  { file:'shotgun.glb', len:.78, grip:[ .42, -.12, 0] }
  },
  // 持ち方：向きは指の骨から自動で決める（人差し指→小指＝握りの向き、手首→中指＝銃口の向き）。
  //   tilt＝銃口を上下に傾ける（度・＋で上）、fist＝握りこぶしの真ん中の位置（手首→中指の長さに対する割合：前へ, 手のひら側へ）
  tilt: 8, fist: [.75, .35]
};
var KIND = { hand:'hand', auto:'auto', rifle:'rifle', shot:'shot', handgun:'hand', smg:'auto', sniper:'rifle', shotgun:'shot' };

var loader = new GLTFLoader(), cache = {};
function load(file){
  if (!cache[file]) cache[file] = new Promise(function(ok){ loader.load(BASE + file, function(g){ ok(g.scene); }, null, function(){ ok(null); }); });
  return cache[file];
}
function kindOf(what){
  if (!what) return null;
  if (DEFAULTS.models[what]) return what;
  var it = window.ItemList && ItemList.get && ItemList.get(what);
  if (it && it.shoot) return it.shoot.kind || 'rifle';
  return KIND[what] || null;
}
function whenReady(k3){
  return new Promise(function(ok){ (function look(){ if (!k3 || k3.dead) return ok(false); if (k3.ready && k3.handBone) return ok(true); setTimeout(look, 200); })(); });
}
function drop(k3){ if (k3 && k3._weapon){ if (k3._weapon.parent) k3._weapon.parent.remove(k3._weapon); k3._weapon = null; } }

// 手の骨の中で：指の骨の位置から、握りの向き・銃口の向き・手のひらの向きを出す
function childBy(hb, re){ for (var i=0;i<hb.children.length;i++) if (re.test(hb.children[i].name)) return hb.children[i]; return null; }
function basis(hb){
  var ix = childBy(hb, /index/i), pk = childBy(hb, /pinky|little/i), md = childBy(hb, /mid/i) || ix;
  if (!ix || !pk || !md) return null;
  var f = md.position.clone(), L = f.length(); f.normalize();                     // 手首→中指（銃口の向き）
  var d = pk.position.clone().sub(ix.position); d.addScaledVector(f, -d.dot(f)).normalize();   // 人差し指→小指（握りの向き）
  var n = new THREE.Vector3().crossVectors(f, d).normalize();                     // 手のひらの向き（右手）
  var t = DEFAULTS.tilt*Math.PI/180;                                              // 銃口を少し上へ
  var f2 = f.clone().multiplyScalar(Math.cos(t)).addScaledVector(d, -Math.sin(t)).normalize();
  var d2 = new THREE.Vector3().crossVectors(n, f2).normalize();
  var X = f2.clone().negate(), Y = d2.clone().negate(), Z = new THREE.Vector3().crossVectors(X, Y);
  var q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  var fist = f.clone().multiplyScalar(L*DEFAULTS.fist[0]).addScaledVector(n, L*DEFAULTS.fist[1]);
  return { q:q, fist:fist };
}

function hold(k3, what){
  var kind = kindOf(what);
  if (!k3) return Promise.resolve(null);
  k3._weaponWant = kind;
  if (!kind){ drop(k3); return Promise.resolve(null); }
  var M = DEFAULTS.models[kind];
  return Promise.all([whenReady(k3), load(M.file)]).then(function(r){
    if (!r[0] || !r[1] || k3._weaponWant !== kind) return null;
    if (k3._weapon && k3._weapon.userData.kind === kind) return k3._weapon;
    drop(k3);
    var hb = k3.handBone(); if (!hb) return null;
    var g = r[1].clone(true);
    g.traverse(function(o){ if (o.isMesh){ o.castShadow = true; o.receiveShadow = false; } });
    // 大きさ：骨の中の1が盤で何マスになるかで割る
    var ws = new THREE.Vector3(), hs = new THREE.Vector3();
    hb.updateWorldMatrix(true, false); hb.getWorldScale(ws);
    if (k3.holder){ k3.holder.getWorldScale(hs); } else hs.set(1, 1, 1);
    var unit = ws.x / (hs.x || 1);   // 骨の中の1 → マス
    var piv = new THREE.Group(); piv.userData.kind = kind;
    var s = M.len / 1.9;   // モデルの長さは約1.9
    g.scale.setScalar(s);
    g.position.set(-M.grip[0]*.95*s, -M.grip[1]*.95*s, -M.grip[2]*.95*s);   // 握る所を手の骨の位置へ
    piv.add(g);
    var B = basis(hb); if (!B) return null;
    piv.quaternion.copy(B.q);
    piv.position.copy(B.fist);
    piv.scale.setScalar(1/unit);
    hb.add(piv); k3._weapon = piv;
    return piv;
  });
}

window.WeaponHold = { DEFAULTS:DEFAULTS, hold:hold, drop:drop, kindOf:kindOf, VERSION:'1.0.0' };
window.dispatchEvent(new Event('weapon-hold-ready'));
