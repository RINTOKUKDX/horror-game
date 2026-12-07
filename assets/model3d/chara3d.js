// 3Dキャラ部品（Chara3D）
// 骨入りの3Dモデル（GLB）を、小さな画面（canvas）に映して動かす。
// 盤やゲーム本体からは「作って」「この動きをして」「この向きで映して」だけを頼む。中身は触らない。
//
// 使い方（ページ側）
//   <script type="importmap">{"imports":{"three":"../assets/lib/three/build/three.module.min.js"}}</script>
//   <script type="module" src="../assets/model3d/chara3d.js"></script>
//   用意ができると window.Chara3D ができて、'chara3d-ready' の合図が出る。
//
//   var k = Chara3D.create({ url:'../assets/model3d/investigator_purple.glb', canvas:cv });
//   k.view(仰角, 向き)   仰角＝見下ろす角度(度)、向き＝キャラが画面の手前から何度回っているか(度)
//   k.setMode('battle')  待機を戦闘の構えに（'normal' で普段の可愛い揺れ）。DEFAULTS.newIdle=false で前の待機に戻る
//   k.play('walk')       ループする動き。一回だけの動きは k.play('slash') → 終わると待機へ戻る
//   k.play('fire', { holdAt:秒 })  その秒の形で止めて待つ（銃を構えたまま）。{ from:秒 } はその秒から再生、{ stay:true } は終わっても待機へ戻らず最後の形のまま
//   k.crouch(true)       その場にしゃがむ（false で立つ）。フェードでなめらかに
//   k.prone(true)        その場に伏せる（体ごと前へ倒して寝そべり、顔を上げて腕を前へ。false で立つ）
//   k.pose('wind'|'air'|'land'|'reach'|'pull'|null)  跳ぶ・よじ登る時の形（溜め・空中のバンザイ・忍者の着地・縁へ手を伸ばす・体を引き上げる）。なめらかに切り替わる
//   k.flash(0xff2020, .45)  体が一瞬その色に光って、フェードで戻る（ダメージを受けた時）
//   k.handPos() → {x,y,z}  右手の3Dの位置（銃口の光など）。k.handBone() 右手の骨（武器を持たせる部品 WeaponHold 用）
//   k.ghost(.12)            体をフェードで透かす（狙う時に手前の味方が敵を隠さないように）。k.ghost(1) で戻す
//   k.dispose()          消す
//   k.setIdle('scared')  待機の種類を決める（部品 IdleMoves。覚えない。null で元へ）。k.quirk('behind') クセを今すぐ1回
//   k.sourceOf('walk')   その動きの出どころ（'added'・'own'・'moved'・'lend'・'pose'・null）。部品 MotionLab が使う
//   動きの棚（MotionShelf）が読み込まれていれば、割り当てた動きを優先して使う。変えた後は Chara3D.refreshMotions()
//
// 盤の中に直接立たせる（3D盤 Board3D 用）：canvas の代わりに parent（three.js の入れ物）を渡す
//   var k = Chara3D.create({ url:..., parent:入れ物 });  向き・位置は入れ物を動かす。影も落ちる。描くのは盤の側
// 動きの入っていないモデル：clipsFrom に同じ骨のモデルを渡すと、その動きを借りる（グール←狂信者）
//   var k = Chara3D.create({ url:'.../ghoul.glb', clipsFrom:'.../fanatic.glb', parent:入れ物 });
// 骨の種類が違うモデル（Tripo の骨）へ Mixamo の動きを移す：motionFrom（移し替えは部品 retarget.js）
//   var k = Chara3D.create({ url:'.../student_m.glb', motionFrom:'.../investigator_purple.glb', parent:入れ物 });
//
// 1マス＝長さ1。キャラの背の高さは DEFAULTS.height（マス）。

import * as THREE from 'three';
import { GLTFLoader } from '../lib/three/jsm/loaders/GLTFLoader.js';
import { retargetClips } from './retarget.js';
import * as SkeletonUtils from '../lib/three/jsm/utils/SkeletonUtils.js';

var VERSION = '1.18.0';

var DEFAULTS = {
  height: 1.5,      // キャラの背の高さ（マス）
  frameW: 2.6,      // 映す範囲の幅（マス）倒れる・蹴るでも切れない広さ
  frameH: 2.8,      // 映す範囲の高さ（画面上、マス）
  footPad: 0.1,     // 足元の余白（マス）
  fade: 0.2,        // 動きの切り替え（秒）
  breath: 0.025,    // 待機の呼吸の大きさ（旧い待機）
  newIdle: true,    // true＝新しい待機（普段は可愛い揺れ・戦闘は構え）、false＝前の待機（呼吸だけ）に戻す
  idleFade: 4,      // 待機の動きの切り替わる速さ（大きいほど速い）
  autoIdle: { normal:'weight', battle:'stance' },
  standArm: 80,     // まっすぐ立った形で腕を下ろす角度（水平から下へ。度）
  standElbow: 10,   // まっすぐ立った形のひじの曲げ（度）
  elbowMax: 145,    // ひじが曲がる限界（度）。逆へは曲げない
  guard: true,      // 腕が胴にめり込んだら外へ開く
  torsoR: .3,       // 胴の太さ（両肩の幅に対する割合）   // 待機の動きが無いモデルに自動で付ける待機（部品 IdleMoves があれば）
  cute: { sway:2.5, tilt:7, arm:4, speed:1 },              // 普段：体の左右の揺れ・首かしげ・腕の揺れ（度）・速さ
  ready: { lean:12, arm:50, fore:65, close:6, twist:10, bob:1.5, speed:1 },  // 構え：前かがみ・腕を前へ・肘を曲げる・脇を締める・体のひねり・弾み（度）
  ambient: 2.4,     // 周りの明るさ
  sun: 2.0,         // 上からの光
  maxPx: 560,       // canvas の最大の大きさ（重さ対策）
  squat: { thigh:85, knee:115, lean:28, head:-18, drop:.3, speed:5 },
  proneClip: { hold:0.4, back:.3, fade:.5 },   // 伏せる動き（Prone_Reload など）がある時：止める秒・足の側へずらす（背の高さに対する割合）・切り替わる秒
  prone: { tilt:88, head:-65, lean:-12, arm:100, fore:62, lift:.1, back:.45, speed:4, skin:.06, legs:.9 },   // 伏せる：体を倒す角度・顔を上げる・背中を反らす・腕を前へ（度）・浮かす・足の側へずらす（背の高さに対する割合）・速さ   // しゃがむ：太もも・ひざ・前かがみ・顔を上げる（度）・腰を下げる（背の高さに対する割合）・速さ
  // 跳ぶ時の形（k.pose(名前)）。数値は度。armF＝腕を前へ上げる（＋で上、－で後ろ）、armO＝腕を外へ開く、fore＝肘を曲げる
  //   左右で違う所は L・R を付ける。drop＝腰を下げる割合。腕は戦闘の構え（腕が少し前）からの角度
  poses: {
    wind: { thigh:45, knee:65, lean:24, head:-10, armF:-40, armO:8, fore:20, drop:.13 },                   // 溜め：少ししゃがんで腕を後ろへ引く
    air:  { thigh:22, knee:40, lean:-6, head:-8, armF:118, armO:14, fore:6, drop:0 },                      // 空中：両手を上にバンザイ
    reach:{ thighL:10, kneeL:15, thighR:35, kneeR:40, lean:8, head:-25, armF:95, armO:10, fore:15, drop:0 },              // よじ登る1：両手を上の縁へ伸ばす
    pull: { thighL:95, kneeL:120, thighR:20, kneeR:35, lean:35, head:-15, armF:-30, armO:20, fore:55, drop:.08 },       // よじ登る2：片ひざを縁に掛け、腕で体を押し上げる
    land: { thighL:70, kneeL:85, thighR:100, kneeR:140, lean:30, head:-32, armFL:-105, armOL:35, armFR:-15, armOR:8, foreL:-10, foreR:-40, drop:.34 }   // 着地：忍者のように深くしゃがみ、片手を前の地面へ、片手は後ろへ
  },
  poseSpeed: 12     // 形の切り替わる速さ（大きいほど速い）
};

// 動きの呼び名 → モデルの中の名前（なければ順に探す）
var ALIAS = {   // 前から順に探す（Meshy などで書き出した名前も入れてある）
  idle:   ['idle', 'Idle_10', 'Idle_5', 'depressed'],
  walk:   ['walk', 'Walking'],
  run:    ['run', 'Running'],
  slash:  ['slash', 'Attack', 'chop'],          // 無いモデル（狂信者）は振り下ろしで代わりに
  chop:   ['chop', 'Heavy_Hammer_Swing'],
  fire:   ['fire', 'Side_Shot', 'cast_a_spell'],   // 銃の動きが無いモデルは、腕を突き出す動きで代わりに
  hit:    ['hit_to_head', 'hit'],
  afraid: ['afraid'],
  fall:   ['fall'],
  defeat: ['defeat_03', 'defeat', 'Dead'],
  kick:   ['front_kick_02', 'kick', 'Roundhouse_Kick'],
  punch:  ['Right_Jab_from_Guard'],
  throw:  ['throw', 'baseball_pitching'],
  dance:  ['dance_05', 'dance'],
  cast:   ['cast_a_spell', 'cast', 'Skill_01'],
  climbUp:   ['climbing_up_wall'],              // よじ登る（2段以上）
  climbDown: ['climbing_down_wall'],            // よじ降りる
  vault:     ['Jump_Over_Obstacle_1_inplace'],  // 1段の段差を乗り越える
  climbFail: ['Climb_Attempt_and_Fall_5'],      // 登りそこねて落ちる
  jumpDown:  ['Jumping_Down'],                  // 飛び降りる
  jump:      ['Basic_Jump'],
  prone:     ['prone', 'Prone_Reload']           // 伏せて銃を構える（男1のモデル。無いモデルは骨を曲げて伏せる）
};
var LOOP = { idle:1, walk:1, run:1, afraid:1, dance:1, depressed:1 };
var STAY = { fall:1, defeat:1 };   // 終わってもそのまま（倒れたまま）

var cache = {};
var loader = new GLTFLoader();
// 書庫の動きをこのモデル用にする。骨が同じ種類（Mixamo）ならそのまま（腰の位置だけ体の大きさに合わせる）、違えば移し替える
var libCache = {};
function libClips(tg, sg, key){
  if (libCache[key]) return libCache[key];
  function hipOf(g){ var h = null; g.scene.traverse(function(o){ if (!h && o.isBone && /hips$/i.test(o.name)) h = o; }); return h; }
  var th = hipOf(tg), sh = hipOf(sg), out;
  if (th && sh){   // 同じ Mixamo の骨
    var k = sh.position.y ? th.position.y / sh.position.y : 1;
    out = sg.animations.map(function(c){ var cc = c.clone();
      cc.tracks.forEach(function(t){ if (t.name === sh.name + '.position'){ t.name = th.name + '.position'; for (var i=0;i<t.values.length;i++) t.values[i] *= k; } });
      return cc; });
  } else out = retargetClips(tg, sg, key) || [];
  return (libCache[key] = out);
}
function preload(url){
  if (!cache[url]) cache[url] = new Promise(function(ok, ng){
    loader.load(url, function(g){
      g.scene.traverse(function(o){
        if (o.isMesh){
          o.frustumCulled = false;   // 骨で動くと外れて消えることがあるため
          var m = o.material; if (m){ m.metalness = 0; if (m.roughness == null) m.roughness = 1; }
        }
      });
      // その場で動くように、腰の前後左右の移動を消す（盤の上の移動はページ側が受け持つ）
      g.animations.forEach(function(c){
        c.tracks.forEach(function(t){
          if (!/hips\.position$/i.test(t.name.replace(/[^A-Za-z.]/g,''))) return;
          var v = t.values, x0 = v[0], z0 = v[2];
          for (var i=0;i<v.length;i+=3){ v[i] = x0; v[i+2] = z0; }
        });
      });
      ok(g);
    }, undefined, ng);
  });
  return cache[url];
}

// 共通の描画器（1つだけ作って、全キャラで使い回す）
var R = null;
function renderer(){
  if (R) return R;
  R = new THREE.WebGLRenderer({ alpha:true, antialias:true, preserveDrawingBuffer:true });
  R.setPixelRatio(1);
  R.setClearColor(0x000000, 0);
  return R;
}

var list = [];
var clock = new THREE.Clock();

// Mixamo の骨の名前 → Tripo の骨の名前（骨の種類が違うモデルでも、しゃがむ・伏せるなどが効くように）
var TRIPO = { Hips:'Hip', Spine:'Waist', Spine1:'Spine01', Spine2:'Spine02', Neck:'NeckTwist01', Head:'Head',
  LeftShoulder:'L_Clavicle', LeftArm:'L_Upperarm', LeftForeArm:'L_Forearm', LeftHand:'L_Hand',
  RightShoulder:'R_Clavicle', RightArm:'R_Upperarm', RightForeArm:'R_Forearm', RightHand:'R_Hand',
  LeftUpLeg:'L_Thigh', LeftLeg:'L_Calf', LeftFoot:'L_Foot', RightUpLeg:'R_Thigh', RightLeg:'R_Calf', RightFoot:'R_Foot' };
function tripoBone(root, name){
  var t = TRIPO[name], b = null; if (!t) return null;
  root.traverse(function(o){ if (!b && o.isBone && o.name === t) b = o; });
  return b;
}
function bone(root, name){
  var hit = boneSuffix(root, name); return hit || tripoBone(root, name);
}
function boneSuffix(root, name){
  var b = null;
  root.traverse(function(o){ if (!b && o.isBone && o.name.replace(/[^A-Za-z]/g,'').toLowerCase().slice(-name.length) === name.toLowerCase()) b = o; });
  return b;
}

// 骨を名前どおりに探す（Spine と Spine2 を取り違えない）
function boneExact(root, name){
  var b = null, want = name.toLowerCase();
  root.traverse(function(o){ if (!b && o.isBone && o.name.replace(/^.*:/,'').replace(/mixamorig/i,'').replace(/[^A-Za-z0-9]/g,'').toLowerCase() === want) b = o; });
  return b || tripoBone(root, name);
}
// ===== 待機の動き（骨を少しずつ回す。毎回元に戻してから回すので、ずれがたまらない）=====
var _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _mq = new THREE.Quaternion(), _ax = new THREE.Vector3();
var AX = { x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1) };   // キャラから見て x＝左、y＝上、z＝前
var DEG = Math.PI/180;
var _hp = new THREE.Vector3();
function rotM(self, b, axis, deg){   // キャラの向きを基準にした軸で回す
  if (!b || !deg) return;
  self.model.getWorldQuaternion(_mq); if (self.yawInv) _mq.multiply(self.yawInv);   // 向きをそろえたモデルは、そろえた後の向きを基準に
  b.parent.getWorldQuaternion(_pq);
  _ax.copy(AX[axis]).applyQuaternion(_mq).applyQuaternion(_pq.invert());
  b.quaternion.premultiply(_q.setFromAxisAngle(_ax, deg*DEG)); b.updateMatrixWorld(true);
}
function savePose(self){ var sv = self.saved = []; Object.keys(self.B).forEach(function(k){ var b = self.B[k]; if (b) sv.push([b, b.quaternion.clone()]); }); }
function undoPose(self){ if (self.saved){ self.saved.forEach(function(e){ e[0].quaternion.copy(e[1]); }); self.saved = null; } }
var POSE = {
  // 普段：体をゆらゆら左右に、首をゆっくりかしげる、腕も少し揺れる
  cute: function(self, t, w){
    var P = DEFAULTS.cute, B = self.B, a = t*2.6*P.speed, s = Math.sin(a);
    rotM(self, B.Spine, 'z', s*P.sway*w);   // 腰は動かさない（足が滑って浮いて見えるため）
    rotM(self, B.Spine2, 'z', -s*P.sway*.6*w);
    rotM(self, B.Spine1, 'x', Math.sin(a*2)*1.2*w);   // 呼吸
    rotM(self, B.Head, 'z', Math.sin(t*1.3*P.speed)*P.tilt*w);
    rotM(self, B.Head, 'x', Math.sin(a*2+1)*1.5*w);
    rotM(self, B.LeftArm, 'x', s*P.arm*w); rotM(self, B.RightArm, 'x', -s*P.arm*w);
  },
  // 戦闘：前かがみで拳を前に構え、小さく弾む
  ready: function(self, t, w){
    var P = DEFAULTS.ready, B = self.B, a = t*3.2*P.speed, s = Math.sin(a);
    rotM(self, B.Spine, 'y', P.twist*w);
    rotM(self, B.Spine, 'x', (P.lean + s*P.bob)*w);
    rotM(self, B.Spine2, 'y', -P.twist*.5*w);
    rotM(self, B.Head, 'x', (-P.lean*.6 - s*P.bob*.5)*w);
    rotM(self, B.LeftArm, 'x', -P.arm*w); rotM(self, B.LeftArm, 'z', -P.close*w);
    rotM(self, B.RightArm, 'x', -P.arm*w); rotM(self, B.RightArm, 'z', P.close*w);
    bendElbow(self, 'L', (P.fore - s*3)*w); bendElbow(self, 'R', (P.fore + s*3)*w);
    rotM(self, B.Spine1, 'z', Math.sin(a*.5)*1.5*w);
  }
};

// ===== 部品 IdleMoves の待機 =====
// ===== ひじ・腕のねじり（骨の向きに沿った軸で曲げる） =====
// ひじは「上腕の中の決まった軸」で曲げる。キャラの横向きの軸で曲げると、腕の向きが変わった時に曲がる向きがずれて折れて見えるため。
// 軸と向き（＋で前へ曲がる）は、腕を下ろした形で一度だけ調べて覚える。曲がる範囲は 0〜DEFAULTS.elbowMax 度。
var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q2 = new THREE.Quaternion();
function arm(self, side){ var L = side === 'L' ? 'Left' : 'Right', U = self.B[L+'Arm'], F = self.B[L+'ForeArm']; return { U:U, F:F, H:self.B[L+'Hand'] || (F && F.children.filter(function(c){ return c.isBone; })[0]) }; }
function modelQ(self){ self.model.getWorldQuaternion(_mq); if (self.yawInv) _mq.multiply(self.yawInv); return _mq; }
function toModel(self, v){ return v.applyQuaternion(modelQ(self).clone().invert()); }   // 世界の向き → キャラから見た向き
function calcHinge(self, side){
  var a = arm(self, side); if (!a.U || !a.F || !a.H) return null;
  self.model.updateMatrixWorld(true);
  var ax = new THREE.Vector3(1, 0, 0).applyQuaternion(modelQ(self));   // キャラの横の軸（世界）
  a.F.parent.getWorldQuaternion(_pq); ax.applyQuaternion(_pq.invert()).normalize();   // → 前腕の親（上腕）の中の軸
  var keep = a.F.quaternion.clone(); a.H.getWorldPosition(_v1);
  a.F.quaternion.premultiply(_q2.setFromAxisAngle(ax, 30*DEG)); self.model.updateMatrixWorld(true); a.H.getWorldPosition(_v2);
  a.F.quaternion.copy(keep); self.model.updateMatrixWorld(true);
  var fw = toModel(self, _v2.sub(_v1)).z;   // 手が前へ出たか
  var h = { axis:ax, sign:fw >= 0 ? 1 : -1 };
  // ねじり（内向きが＋）：ひじを90度曲げた形で、上腕を自分の軸で回して手が体の内側へ寄るか調べる
  a.F.quaternion.premultiply(_q2.setFromAxisAngle(ax, 90*DEG*h.sign)); self.model.updateMatrixWorld(true);
  var keepU = a.U.quaternion.clone(), h0 = new THREE.Vector3(), h1 = new THREE.Vector3(); a.H.getWorldPosition(h0);   // rollRaw は _v1〜_v3 を使うので別の入れ物で
  rollRaw(self, a, 20); a.H.getWorldPosition(h1);
  a.U.quaternion.copy(keepU); a.F.quaternion.copy(keep); self.model.updateMatrixWorld(true);
  var dx = toModel(self, h1.sub(h0)).x;   // キャラの左が＋x
  h.roll = (side === 'L' ? -dx : dx) >= 0 ? 1 : -1;
  return h;
}
function rollRaw(self, a, deg){
  a.U.getWorldPosition(_v1); a.F.getWorldPosition(_v2); _v3.subVectors(_v2, _v1).normalize();   // 上腕の向き（世界）
  a.U.parent.getWorldQuaternion(_pq); _v3.applyQuaternion(_pq.invert());
  a.U.quaternion.premultiply(_q2.setFromAxisAngle(_v3, deg*DEG)); self.model.updateMatrixWorld(true);
}
function bendElbow(self, side, deg){
  var h = self.hinge && self.hinge[side], a = arm(self, side); if (!h || !a.F || !deg) return;
  var acc = self.elb[side], to = Math.max(-5, Math.min(DEFAULTS.elbowMax, acc + deg)), d = to - acc; self.elb[side] = to;   // 曲がる範囲の制限
  if (!d) return;
  a.F.quaternion.premultiply(_q2.setFromAxisAngle(h.axis, d*h.sign*DEG)); a.F.updateMatrixWorld(true);
}
function rollArm(self, side, deg){ var h = self.hinge && self.hinge[side], a = arm(self, side); if (!h || !a.U || !deg) return; rollRaw(self, a, deg*h.roll); }
// 腕が体にめり込まないように：手と前腕のまん中が胴（腰〜首の太い棒）の中に入ったら、上腕を少しずつ外へ開く
function guardArms(self){
  var B = self.B; if (!B.Spine || !B.Neck || !B.LeftArm || !B.RightArm) return;
  self.model.updateMatrixWorld(true);
  var A = new THREE.Vector3(), N = new THREE.Vector3(); (B.Spine).getWorldPosition(A); B.Neck.getWorldPosition(N);
  B.LeftArm.getWorldPosition(_v1); B.RightArm.getWorldPosition(_v2); var r = _v1.distanceTo(_v2)*DEFAULTS.torsoR;
  var seg = new THREE.Line3(A, N), P = new THREE.Vector3(), C = new THREE.Vector3();
  ['L','R'].forEach(function(side){
    var a = arm(self, side); if (!a.U || !a.F || !a.H) return;
    for (var i=0;i<10;i++){
      a.H.getWorldPosition(P); a.F.getWorldPosition(C); C.add(P).multiplyScalar(.5);
      var dh = seg.closestPointToPoint(P, true, _v3).distanceTo(P), dc = seg.closestPointToPoint(C, true, _v3).distanceTo(C);
      if (Math.min(dh, dc) >= r) break;
      rotM(self, a.U, 'z', side === 'L' ? 4 : -4);   // 外へ開く
    }
  });
}
// まっすぐ立った形：最初の姿勢（Tポーズなど）から腕を下ろし、ひじを少し曲げた形。IdleMoves の待機・しゃがむ・伏せるの土台
function makeStand(self, rest){
  rest.forEach(function(e){ e[0].quaternion.copy(e[1]); e[0].position.copy(e[2]); });
  self.model.updateMatrixWorld(true);
  var B = self.B, down = 0;
  if (B.LeftArm && B.LeftForeArm){ B.LeftArm.getWorldPosition(_v1); B.LeftForeArm.getWorldPosition(_v2); _v2.sub(_v1); down = Math.atan2(-_v2.y, Math.hypot(_v2.x, _v2.z))/DEG; }   // 腕が水平から何度下がっているか
  var dn = Math.max(0, DEFAULTS.standArm - down);
  rotM(self, B.LeftArm, 'z', -dn); rotM(self, B.RightArm, 'z', dn);
  self.model.updateMatrixWorld(true);
  self.hinge = { L:calcHinge(self, 'L'), R:calcHinge(self, 'R') };
  self.elb = { L:0, R:0 }; bendElbow(self, 'L', DEFAULTS.standElbow); bendElbow(self, 'R', DEFAULTS.standElbow); self.elb = { L:0, R:0 };
  self.legRest = ['LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'].filter(function(n){ return B[n]; }).map(function(n){ return [B[n], B[n].quaternion.clone()]; });   // 伏せる時に脚をまっすぐへ戻す元の形
  var tr = [];
  self.model.traverse(function(o){ if (o.isBone) tr.push(new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', [0], o.quaternion.toArray())); });
  if (self.hip) tr.push(new THREE.VectorKeyframeTrack(self.hip.name + '.position', [0], self.hip.position.toArray()));
  self.stand = new THREE.AnimationClip('stand', 1, tr);
}
// 形の数値（IdleMoves の決まり）を骨に当てる。w＝重み
function applyShape(self, o, w){
  var B = self.B; function g(k){ return (o[k] || 0)*w; }
  rotM(self, B.Spine, 'x', g('lean')*.6); rotM(self, B.Spine1, 'x', g('lean')*.4);
  rotM(self, B.Spine, 'z', g('side')); rotM(self, B.Spine, 'y', g('twist')*.5); rotM(self, B.Spine2, 'y', g('twist')*.5);
  rotM(self, B.Spine2, 'x', g('chest'));
  rotM(self, B.Neck, 'y', g('turn')*.4); rotM(self, B.Head, 'y', g('turn')*.6);
  rotM(self, B.Head, 'x', g('head')); rotM(self, B.Head, 'z', g('tilt'));
  rotM(self, B.LeftShoulder, 'z', g('shrug_L')); rotM(self, B.RightShoulder, 'z', -g('shrug_R'));
  rotM(self, B.LeftArm, 'z', g('armO_L')); rotM(self, B.RightArm, 'z', -g('armO_R'));   // 横 → 前 → ねじり → ひじ の順
  rotM(self, B.LeftArm, 'x', -g('armF_L')); rotM(self, B.RightArm, 'x', -g('armF_R'));
  rollArm(self, 'L', g('roll_L')); rollArm(self, 'R', g('roll_R'));
  bendElbow(self, 'L', g('fore_L')); bendElbow(self, 'R', g('fore_R'));
  rotM(self, B.LeftUpLeg, 'x', -g('thigh_L')); rotM(self, B.RightUpLeg, 'x', -g('thigh_R'));
  rotM(self, B.LeftLeg, 'x', g('knee_L')); rotM(self, B.RightLeg, 'x', g('knee_R'));
  rotM(self, B.LeftFoot, 'x', -(g('knee_L') - g('thigh_L'))); rotM(self, B.RightFoot, 'x', -(g('knee_R') - g('thigh_R')));
}
function idleMoves(self, dt, idle, base){
  var IM = window.IdleMoves, iw = self.iw || (self.iw = {}), kf = Math.min(1, dt*DEFAULTS.idleFade), any = false;
  idle = idle && (self.squatGoal || 0) === 0 && (self.proneGoal || 0) === 0 && !self.poseGoal;   // しゃがむ・伏せる・跳ぶ形の間は待機の形を重ねない
  if (self.seed == null) self.seed = Math.random()*10;
  if (!(base in iw)) iw[base] = 0;
  Object.keys(iw).forEach(function(id){ iw[id] += ((idle && id === base ? 1 : 0) - iw[id])*kf; if (iw[id] < .002 && id !== base) delete iw[id]; else if (iw[id] > .002) any = true; });
  // ときどきのクセ：待機の間だけ、数秒〜十数秒おきにランダムで
  var D = IM.DEFAULTS;
  if (idle && !self.qk){
    if (self.qNext == null) self.qNext = D.gapMin + Math.random()*(D.gapMax - D.gapMin);
    self.qNext -= dt;
    var al = IM.quirksOf(base);
    if (self.qNext <= 0 && al.length){ self.qk = { id:al[Math.random()*al.length|0], t:0, seed:Math.random()*100 }; self.qNext = null; }
  }
  if (self.qk){ self.qk.t += dt; if (self.qk.t >= IM.lenOf(self.qk.id) || (!idle && !self.qk.force)) self.qk = null; }
  if (!any && !self.qk) return;
  savePose(self); self.model.updateMatrixWorld(true);
  var drop = 0;
  Object.keys(iw).forEach(function(id){ if (iw[id] <= .002) return; var o = IM.pose(id, self.t, self.seed); applyShape(self, o, iw[id]); drop += (o.drop || 0)*iw[id]; });
  if (self.qk){ var q = IM.pose(self.qk.id, self.qk.t, self.qk.seed); applyShape(self, q, 1); drop += q.drop || 0; }
  self.idleDrop = drop;
}
// 使うふだんの待機：setIdle で決めたもの → モーション確認で選んだもの → 待機の動きが無いモデルは自動（戦闘中は構え）
Inst.prototype.idleBase = function(){
  var IM = window.IdleMoves; if (!IM) return null;
  if (this.idleId) return this.idleId;
  var ch = IM.chosen(this._url); if (ch && IM.isBase(ch)) return ch;
  if (this.clipOf('idle')) return null;   // 待機の動きを持っているモデル（借りた・移した・足したも含む）はそれを使う
  return this.mode === 'battle' ? DEFAULTS.autoIdle.battle : DEFAULTS.autoIdle.normal;
};
Inst.prototype.setIdle = function(id){ this.idleId = id || null; };   // その場だけ（覚えない）
Inst.prototype.quirk = function(id){ if (window.IdleMoves && IdleMoves.isQuirk(id)) this.qk = { id:id, t:0, seed:Math.random()*100, force:true }; };   // クセを今すぐ1回

// 輪郭の光：視線に対して横を向いている面ほど光る（rim＝{ color, power, pow }）
function addRim(m, rim, self){
  m.traverse(function(o){ if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(function(x){ return x.clone(); }) : o.material.clone();
    o.userData.ownMat = true;   // 自分だけの材質（flash で写し直さない）
    [].concat(o.material).forEach(function(mt){
      mt.roughness = Math.max(mt.roughness == null ? 1 : mt.roughness, .85);   // てかりを抑える（服の白い欠けに見えるため）
      mt.onBeforeCompile = function(sh){
        sh.uniforms.rimColor = { value:new THREE.Color(rim.color).multiplyScalar(rim.power * self.rimK) }; sh.uniforms.rimPow = { value:rim.pow };
        mt.userData.rimU = sh.uniforms.rimColor; mt.userData.rimBase = new THREE.Color(rim.color).multiplyScalar(rim.power);
        sh.fragmentShader = 'uniform vec3 rimColor; uniform float rimPow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance += rimColor * pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), rimPow);');
      };
      mt.customProgramCacheKey = function(){ return 'rim'; };
    }); });
}

function Inst(opt){
  var self = this;
  this.canvas = opt.canvas || null; this.parent = opt.parent || null;
  this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
  this.elev = 35; this.azim = 0; this.light = 1;
  this.rimK = 1;
  this.ready = false; this.want = 'idle'; this.cur = null; this.curName = '';
  this.t = Math.random()*10;
  this.mode = 'normal'; this.pw = { cute:0, ready:0 };   // 待機の動きの重み（切り替えをなめらかに）
  this.scene = new THREE.Scene();
  this.amb = new THREE.AmbientLight(0xffffff, DEFAULTS.ambient); this.scene.add(this.amb);
  this.sun = new THREE.DirectionalLight(0xfff2dd, DEFAULTS.sun); this.sun.position.set(-1.5, 3, 2); this.scene.add(this.sun);
  this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  this.holder = new THREE.Group(); (this.parent || this.scene).add(this.holder);
  var libU = (window.MotionLibrary && opt.library !== false) ? window.MotionLibrary.urls(opt.body).filter(function(u){ return new URL(u, location.href).href !== new URL(opt.url, location.href).href; }) : [];   // 動きの書庫（部品 MotionLibrary）
  Promise.all([preload(opt.url), opt.clipsFrom ? preload(opt.clipsFrom) : null, opt.motionFrom ? preload(opt.motionFrom) : null,
    Promise.all(libU.map(function(u){ return preload(u).catch(function(){ return null; }); }))]).then(function(gs){
    var g = gs[0], lend = gs[1], moved = gs[2] ? retargetClips(g, gs[2], opt.url + '|' + opt.motionFrom) : null;
    if (self.dead) return;
    var m = SkeletonUtils.clone(g.scene);
    var rest = []; m.traverse(function(o){ if (o.isBone) rest.push([o, o.quaternion.clone(), o.position.clone()]); });   // 最初の姿勢（あとで動きのデータに上書きされる前に覚える）
    if (moved && moved.yaw){ m.rotation.y = moved.yaw; self.yawInv = new THREE.Quaternion().setFromAxisAngle(AX.y, -moved.yaw); }   // 動きを移したモデルは向きを元のモデルにそろえる
    m.updateMatrixWorld(true);
    // 背の高さを合わせる（頭のてっぺんの骨〜足元）
    var top = bone(m, 'HeadTopEnd'), v = new THREE.Vector3(), lo = 1e9, mx = -1e9;
    m.traverse(function(o){ if (o.isBone){ o.getWorldPosition(v); lo = Math.min(lo, v.y); mx = Math.max(mx, v.y); } });
    var hi = top ? top.getWorldPosition(v).y : lo + (mx-lo)*1.12;   // 頭のてっぺんの骨がないモデル（Mixamo以外の骨）は一番上の骨から見積もる
    var s = (opt.height || DEFAULTS.height) / Math.max(0.01, hi - lo);
    m.scale.multiplyScalar(s); m.position.y = -lo*s;
    if (opt.rim) addRim(m, opt.rim, self);   // 輪郭をうっすら光らせる（背景にまぎれないように）
    if (self.parent) m.traverse(function(o){ if (o.isMesh){ o.castShadow = true; o.receiveShadow = false; /* 自分の影は受けない（黒いギザギザ対策） */ } });
    self.holder.add(m); self.model = m;
    self.mixer = new THREE.AnimationMixer(m);
    self.clips = {}; self.from = {}; self.added = {}; self._g = g; self._url = opt.url;
    g.animations.forEach(function(c){ self.clips[c.name] = c; self.from[c.name] = 'own'; });
    if (moved) moved.forEach(function(c){ if (!self.clips[c.name]){ self.clips[c.name] = c; self.from[c.name] = 'moved'; } });   // 移し替えた動き
    if (lend) lend.animations.forEach(function(c){ if (!self.clips[c.name]){ self.clips[c.name] = c; self.from[c.name] = 'lend'; } });   // 足りない動きは借りる
    gs[3].forEach(function(lg, i){ if (!lg) return;   // 書庫：まだ無い動きだけ足す
      libClips(g, lg, opt.url + '|lib|' + libU[i]).forEach(function(c){ if (!self.clips[c.name]){ self.clips[c.name] = c; self.from[c.name] = 'lib'; } }); });
    self.spine = bone(m, 'Spine2'); self.head = bone(m, 'Head');
    self.B = {}; ['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','RightShoulder','LeftHand','RightHand','LeftArm','LeftForeArm','RightArm','RightForeArm','LeftUpLeg','LeftLeg','RightUpLeg','RightLeg','LeftFoot','RightFoot'].forEach(function(n){ self.B[n] = boneExact(m, n); });
    self.idleT = findIdle(self, g);
    makeStand(self, rest);
    // 腰の骨（名前がモデルごとに違う）。動きの中で腰が横にずれても、その場に戻す
    self.hip = self.B.Hips || boneExact(m, 'Hip') || boneExact(m, 'Pelvis');
    self.mx0 = m.position.x; self.mz0 = m.position.z; self.my0 = m.position.y; self.hgt = opt.height || DEFAULTS.height;
    self.mixer.addEventListener('finished', function(e){
      if (e.action === self.cur && !STAY[self.curName] && !self.stay) self.play(self.after || 'idle');
    });
    self.ready = true;
    self.play(self.want);
    loadAdded(self);   // 動きの棚（MotionShelf）で足した動き
    if (self.proneWant != null) self.prone(self.proneWant);   // 読み込み前に伏せと言われていた
  });
  list.push(this);
}

// 待機の姿勢：歩く動きの中で、両足がいちばん揃う瞬間を使う（モデルに待機の動きがないため）
function findIdle(self, g){
  var c = self.clips.walk; if (!c) return null;
  var a = self.mixer.clipAction(c), L = bone(self.model, 'LeftFoot'), Rt = bone(self.model, 'RightFoot');
  if (!L || !Rt){ return 0; }
  a.play(); var best = 0, bd = 1e9, p = new THREE.Vector3(), q = new THREE.Vector3();
  for (var i=0;i<24;i++){
    var t = c.duration*i/24; self.mixer.setTime(t); self.model.updateMatrixWorld(true);
    L.getWorldPosition(p); Rt.getWorldPosition(q); var d = Math.hypot(p.x-q.x, p.z-q.z);
    if (d < bd){ bd = d; best = t; }
  }
  a.stop(); self.mixer.setTime(0);
  return best;
}

// 動きの棚（MotionShelf）で割り当てた動きを読み込む。骨の種類が違えば移し替える（retarget.js）
var parsed = {};
function parseFile(id){
  if (!parsed[id]) parsed[id] = window.MotionShelf.load(id).then(function(buf){
    if (!buf) return null;
    return new Promise(function(ok){ loader.parse(buf, '', ok, function(){ ok(null); }); });
  });
  return parsed[id];
}
function loadAdded(self){
  if (!window.MotionShelf || !self.model) return Promise.resolve();
  var asg = window.MotionShelf.assigned(self._url), slots = Object.keys(asg), next = {};
  return Promise.all(slots.map(function(slot){
    var a = asg[slot];
    return parseFile(a.file).then(function(sg){
      if (!sg) return;
      var c = sg.animations.filter(function(x){ return x.name === a.clip; })[0]; if (!c) return;
      var t = c.tracks[0], bn = t ? t.name.split('.')[0] : '';
      if (bn && !self.model.getObjectByName(bn)){   // 骨の名前が合わない → 移し替える
        var mv = retargetClips(self._g, sg, self._url + '|' + a.file);
        c = mv.filter(function(x){ return x.name === a.clip; })[0]; if (!c) return;
      }
      next[slot] = c;
    });
  })).then(function(){
    var cur = self.curName, changed = self.added[cur] !== next[cur];
    self.added = next;
    if (changed && self.ready){ self.curName = ''; self.play(self.want, { stay:self.stay, holdAt:self.holdAt }); }
  });
}
Inst.prototype.refreshMotions = function(){ return loadAdded(this); };
// その動きがどこから来たか：'added'＝棚で足した・'own'＝モデルに入っている・'moved'＝移し替えた・'lend'＝借りた・'lib'＝動きの書庫・'pose'＝骨を曲げて作る・null＝無い
Inst.prototype.sourceOf = function(name){
  if (name === 'crouch' || (name === 'prone' && !this.clipOf('prone'))) return 'pose';
  if (this.added && this.added[name]) return 'added';
  var ns = ALIAS[name] || [name];
  for (var i=0;i<ns.length;i++) if (this.clips && this.clips[ns[i]]) return this.from[ns[i]] || 'own';
  return null;
};
Inst.prototype.has = function(name){ return !!this.clipOf(name) || name === 'idle'; };
Inst.prototype.clipOf = function(name){
  if (this.added && this.added[name]) return this.added[name];
  var ns = ALIAS[name] || [name];
  for (var i=0;i<ns.length;i++) if (this.clips && this.clips[ns[i]]) return this.clips[ns[i]];
  return null;
};
// 動きを再生する。opt.after＝一回だけの動きが終わったあとの動き（既定は待機）
Inst.prototype.play = function(name, opt){
  opt = opt || {};
  if (this.proneClip && (name === 'idle' || name === 'fire')){ name = 'prone'; opt = { holdAt:DEFAULTS.proneClip.hold, fade:opt.fade }; }   // 伏せている間は、待機・撃つも伏せて構えた形のまま
  if (name === 'prone' && this.curName === 'prone' && this.cur && this.ready){ this.want = name; this.after = null; return; }
  this.pinY = !!opt.pinY; this.hipY0 = null;   // pinY＝腰の上下も打ち消す（登る動きなど。体を上げるのは盤の側）
  this.want = name; this.after = opt.after || null; this.stay = !!opt.stay || opt.holdAt != null; this.holdAt = opt.holdAt != null ? opt.holdAt : null;
  if (!this.ready) return;
  if (name === this.curName && LOOP[name] && !opt.restart) return;
  var a, fade = opt.fade != null ? opt.fade : DEFAULTS.fade;
  if (name === 'idle' && this.stand && window.IdleMoves && this.idleBase()){
    a = this.mixer.clipAction(this.stand).reset(); a.setLoop(THREE.LoopRepeat);   // 部品 IdleMoves の待機は、まっすぐ立った形から作る
  } else if (name === 'idle' && !this.clipOf('idle')){
    a = this.mixer.clipAction(this.clips.walk).reset(); a.timeScale = 0; a.time = this.idleT || 0;
    a.setLoop(THREE.LoopRepeat);
  } else {
    var c = this.clipOf(name); if (!c) return;
    a = this.mixer.clipAction(c).reset();
    a.timeScale = opt.speed || 1; if (opt.from) a.time = Math.min(opt.from, c.duration);
    if (LOOP[name]) a.setLoop(THREE.LoopRepeat); else { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
  }
  // 待機と歩くは同じ動きのデータを使うため、別の動きとして重ねられない。そのときは切り替えだけにする
  if (this.cur && this.cur !== a) this.cur.fadeOut(fade);
  a.enabled = true; a.setEffectiveWeight(1);
  if (this.cur === a) a.play(); else a.fadeIn(fade).play();
  this.cur = a; this.curName = name;
};
// 映す角度。elev＝見下ろす角度（0＝真横、90＝真上）、azim＝キャラの向き（0＝こちらを向く、90＝画面の右を向く）
// 待機の種類：'normal'＝普段（可愛い揺れ）、'battle'＝戦闘（構え）
Inst.prototype.crouch = function(on){ this.squatGoal = on ? 1 : 0; };
Inst.prototype.prone = function(on){
  on = !!on; if (on) this.squatGoal = 0;
  if (!this.ready){ this.proneWant = on; return; }
  this.proneWant = null;
  if (!this.clipOf('prone')){ this.proneGoal = on ? 1 : 0; this.proneClip = false; return; }   // 伏せる動きが無いモデルは骨を曲げて伏せる
  this.proneGoal = 0; if (this.proneClip === on) return;
  this.proneClip = on;
  if (on) this.play('prone', { holdAt:DEFAULTS.proneClip.hold, fade:DEFAULTS.proneClip.fade });
  else this.play('idle', { fade:DEFAULTS.proneClip.fade });
};
// 跳ぶ時の形：'wind'（溜め）・'air'（空中のバンザイ）・'land'（忍者の着地）。null で戻す。なめらかに切り替わる
Inst.prototype.pose = function(name){ this.poseGoal = (name && DEFAULTS.poses[name]) ? name : null; };
Inst.prototype.setMode = function(m){ this.mode = m === 'battle' ? 'battle' : 'normal'; };
Inst.prototype.view = function(elev, azim){ this.elev = elev; this.azim = azim; };
Inst.prototype.setLight = function(v){ this.light = v; };
// 輪郭の光の強さ（1＝そのまま、0＝消す）。明るい場面では消す
Inst.prototype.setRim = function(k){ this.rimK = k; if (!this.model) return;
  this.model.traverse(function(o){ if (o.isMesh) [].concat(o.material).forEach(function(m){ if (m.userData.rimU) m.userData.rimU.value.copy(m.userData.rimBase).multiplyScalar(k); }); }); };
// 一瞬光る：初めて呼ばれた時に自分だけの材質に写し（同じモデルの他のキャラは光らない）、emissive をフェードで戻す
// 右手（銃を持つ手）の3Dの位置 → {x,y,z}（骨が無ければ null）。銃口の光などに使う
Inst.prototype.handBone = function(){ if (!this.model) return null; if (this._hand === undefined) this._hand = bone(this.model, 'RightHand') || null; return this._hand; };   // 右手の骨（武器を持たせる部品 WeaponHold が使う）
Inst.prototype.handPos = function(){
  if (!this.model) return null; if (this._hand === undefined) this._hand = bone(this.model, 'RightHand') || null;
  if (!this._hand) return null; var v = new THREE.Vector3(); this._hand.getWorldPosition(v); return { x:v.x, y:v.y, z:v.z };
};
function ownMats(model){   // 体の材質をこのキャラ専用にする（同じ形の別のキャラまで変わらないように）
  model.traverse(function(o){ if (!o.isMesh || !o.material || o.userData.ownMat) return;
    o.material = Array.isArray(o.material) ? o.material.map(function(x){ var c = x.clone(); c.onBeforeCompile = x.onBeforeCompile; c.customProgramCacheKey = x.customProgramCacheKey; return c; }) : (function(x){ var c = x.clone(); c.onBeforeCompile = x.onBeforeCompile; c.customProgramCacheKey = x.customProgramCacheKey; return c; })(o.material); o.userData.ownMat = true; });
}
Inst.prototype.ghost = function(a){
  var self = this; if (!this.model) return; a = Math.max(0, Math.min(1, a == null ? 1 : a));
  if (!this.ghostMats){ ownMats(this.model); this.ghostMats = [];
    this.model.traverse(function(o){ if (!o.isMesh || !o.material) return; [].concat(o.material).forEach(function(m){ self.ghostMats.push({ m:m, op:m.opacity, tr:m.transparent }); }); }); this.ghostCur = 1; }
  this.ghostGoal = a; if (this.ghostRaf) return;
  var last = performance.now();
  (function step(){ var now = performance.now(), dt = Math.min(.05, (now - last)/1000); last = now;
    var was = self.ghostCur < .99; self.ghostCur += (self.ghostGoal - self.ghostCur)*(1 - Math.exp(-8*dt)); if (Math.abs(self.ghostCur - self.ghostGoal) < .01) self.ghostCur = self.ghostGoal;
    var see = self.ghostCur < .99, flip = see !== was;
    self.ghostMats.forEach(function(g){ g.m.opacity = g.op*self.ghostCur; if (flip){ g.m.transparent = see || g.tr; g.m.depthWrite = !see; g.m.needsUpdate = true; } });
    if (self.ghostCur !== self.ghostGoal) self.ghostRaf = requestAnimationFrame(step); else self.ghostRaf = 0; })();
};
Inst.prototype.flash = function(color, sec){
  var self = this; if (!this.model) return; sec = sec || .45;
  if (!this.flashMats){ this.flashMats = [];
    this.model.traverse(function(o){ if (!o.isMesh || !o.material) return;
      if (!o.userData.ownMat) ownMats(o);
      [].concat(o.material).forEach(function(m){ if (m.emissive) self.flashMats.push({ m:m, base:m.emissive.clone() }); }); }); }
  var col = new THREE.Color(color == null ? 0xff2020 : color), t0 = performance.now(); cancelAnimationFrame(this.flashRaf);
  (function step(){ var k = Math.min(1, (performance.now() - t0)/(sec*1000)), a = k < .15 ? k/.15 : 1 - (k - .15)/.85;
    self.flashMats.forEach(function(f){ f.m.emissive.copy(f.base).lerp(col, a*.9); });
    if (k < 1) self.flashRaf = requestAnimationFrame(step); })();
};
Inst.prototype.dispose = function(){ this.dead = true; if (this.parent && this.holder.parent) this.holder.parent.remove(this.holder); var i = list.indexOf(this); if (i>=0) list.splice(i,1); };

Inst.prototype.draw = function(dt){
  if (!this.ready) return;
  var cv = this.canvas, r = null;
  if (cv){ if (!cv.isConnected) return; r = cv.getBoundingClientRect(); if (!r.width) return; }
  undoPose(this);   // 前の回で足した分を戻してから動かす
  this.elb = { L:0, R:0 };   // この回で足したひじの曲げ（範囲の制限用）
  this.mixer.update(dt);
  if (this.holdAt != null && this.cur && this.cur.time >= this.holdAt){ this.cur.time = this.holdAt; this.cur.timeScale = 0; this.mixer.update(0); }   // 構えたまま止める
  this.t += dt;
  if (this.hip){   // その場で動く：腰の横のずれを打ち消す（狂信者の待機のように、動きのデータに移動が入っているモデル用）
    var m = this.model; m.position.x = this.mx0; m.position.z = this.mz0; m.updateMatrixWorld(true);
    var hp = this.hip.getWorldPosition(_hp); this.holder.worldToLocal(hp);
    m.position.x = this.mx0 - hp.x; m.position.z = this.mz0 - hp.z;
    if (this.pinY){ var hy = hp.y - m.position.y; if (this.hipY0 == null) this.hipY0 = hy; this.hipDY = hy - this.hipY0; } else this.hipDY = 0;
  }
  var idle = this.curName === 'idle', imBase = window.IdleMoves ? this.idleBase() : null;
  this.idleDrop = 0;
  if (imBase){ idleMoves(this, dt, idle, imBase); }   // 部品 IdleMoves の待機（ふだんの待機＋ときどきのクセ）
  else if (DEFAULTS.newIdle){
    var want = this.mode === 'battle' ? 'ready' : 'cute', k = Math.min(1, dt*DEFAULTS.idleFade), self = this, any = false;
    Object.keys(this.pw).forEach(function(n){ self.pw[n] += ((idle && n===want ? 1 : 0) - self.pw[n])*k; if (self.pw[n] > .002) any = true; });
    if (any){ savePose(this); this.model.updateMatrixWorld(true); Object.keys(this.pw).forEach(function(n){ if (self.pw[n] > .002) POSE[n](self, self.t, self.pw[n]); }); }
  } else if (idle && this.B.Head){   // 前の待機（呼吸だけ）
    savePose(this); this.model.updateMatrixWorld(true);
    var b = Math.sin(this.t*2.2)*DEFAULTS.breath/DEG;
    rotM(this, this.B.Spine2, 'x', b); rotM(this, this.B.Head, 'x', -b*.6);
  }
  // しゃがむ（ほかの動きの上に重ねる）
  var Q = DEFAULTS.squat, sg = this.squatGoal || 0;
  this.squatW = (this.squatW || 0) + (sg - (this.squatW || 0))*Math.min(1, dt*Q.speed);
  var sw = this.squatW;
  if (sw > .002){
    if (!this.saved) savePose(this);
    this.model.updateMatrixWorld(true); var B = this.B;
    rotM(this, B.LeftUpLeg, 'x', -Q.thigh*sw); rotM(this, B.RightUpLeg, 'x', -Q.thigh*sw);
    rotM(this, B.LeftLeg, 'x', Q.knee*sw); rotM(this, B.RightLeg, 'x', Q.knee*sw);
    rotM(this, B.LeftFoot, 'x', -(Q.knee-Q.thigh)*sw); rotM(this, B.RightFoot, 'x', -(Q.knee-Q.thigh)*sw);
    rotM(this, B.Spine, 'x', Q.lean*sw); rotM(this, B.Head, 'x', Q.head*sw);
  }
  // 跳ぶ時の形（ほかの動きの上に重ねる）
  var pw = this.posW || (this.posW = {}), pk = Math.min(1, dt*DEFAULTS.poseSpeed), pdrop = 0, pg = this.poseGoal, self2 = this;
  Object.keys(DEFAULTS.poses).forEach(function(n){ pw[n] = (pw[n] || 0) + ((n === pg ? 1 : 0) - (pw[n] || 0))*pk; });
  Object.keys(pw).forEach(function(n){ var w = pw[n]; if (w <= .002) return;
    var P = DEFAULTS.poses[n], B = self2.B; function v(k, side){ var x = P[k+side]; return (x == null ? (P[k] || 0) : x)*w; }
    if (!self2.saved) savePose(self2); self2.model.updateMatrixWorld(true);
    rotM(self2, B.LeftUpLeg, 'x', -v('thigh','L')); rotM(self2, B.RightUpLeg, 'x', -v('thigh','R'));
    rotM(self2, B.LeftLeg, 'x', v('knee','L')); rotM(self2, B.RightLeg, 'x', v('knee','R'));
    rotM(self2, B.LeftFoot, 'x', -(v('knee','L') - v('thigh','L'))); rotM(self2, B.RightFoot, 'x', -(v('knee','R') - v('thigh','R')));
    rotM(self2, B.Spine, 'x', v('lean','')); rotM(self2, B.Head, 'x', v('head',''));
    rotM(self2, B.LeftArm, 'x', -v('armF','L')); rotM(self2, B.RightArm, 'x', -v('armF','R'));
    rotM(self2, B.LeftArm, 'z', v('armO','L')); rotM(self2, B.RightArm, 'z', -v('armO','R'));
    bendElbow(self2, 'L', v('fore','L')); bendElbow(self2, 'R', v('fore','R'));
    pdrop += (P.drop || 0)*w; });
  // 伏せる（ほかの動きの上に重ねる）：骨を曲げてから、体ごと前へ倒す
  var PR = DEFAULTS.prone, pg2 = this.proneGoal || 0;
  this.proneW = (this.proneW || 0) + (pg2 - (this.proneW || 0))*Math.min(1, dt*PR.speed);
  var prw = this.proneW < .002 ? 0 : this.proneW;
  if (prw){
    if (!this.saved) savePose(this); this.model.updateMatrixWorld(true); var B2 = this.B;
    rotM(this, B2.Head, 'x', PR.head*prw); rotM(this, B2.Spine, 'x', PR.lean*prw);
    rotM(this, B2.LeftArm, 'x', -PR.arm*prw); rotM(this, B2.RightArm, 'x', -PR.arm*prw);
    if (PR.fore){ bendElbow(this, 'L', PR.fore*prw); bendElbow(this, 'R', PR.fore*prw); }
    if (PR.legs && this.legRest) this.legRest.forEach(function(e){ e[0].quaternion.slerp(e[1], PR.legs*prw); });   // 脚はまっすぐ伸ばす（構えのひざ曲げで床にめり込まないように）
  }
  if (this.saved && DEFAULTS.guard) guardArms(this);   // 骨を曲げた回だけ、腕のめり込みを直す
  if (this.rx0 == null) this.rx0 = this.model.rotation.x;
  this.model.rotation.x = this.rx0 + prw*PR.tilt*Math.PI/180;
  if (this.mz00 == null) this.mz00 = this.model.position.z;
  var PC = DEFAULTS.proneClip; this.pcW = (this.pcW || 0) + ((this.proneClip ? 1 : 0) - (this.pcW || 0))*Math.min(1, dt/Math.max(.05, PC.fade)*3);
  var back = prw*PR.back + (this.pcW > .002 ? this.pcW*PC.back : 0);   // 体が足のマスへ伸びるように、足の側へずらす
  if (!this.hip) this.model.position.z = this.mz00 - back*this.hgt;
  else this.model.position.z -= back*this.hgt;
  if (this.my0 != null) this.model.position.y = this.my0 - (Q.drop*sw + pdrop + this.idleDrop)*this.hgt + prw*PR.lift*this.hgt - (this.hipDY || 0);
  if (prw && this.my0 != null) floorLift(this, prw);   // 伏せた時：体のどこかが床より下に出たら、その分だけ持ち上げる（めり込み対策）
  if (this.parent) return;   // 盤の中に立っているときは、描くのは盤の側
  this.holder.rotation.y = this.azim*Math.PI/180;
  // 画面上の見た目の大きさに合わせて canvas の大きさを決める（縦横比は映す範囲と同じ）
  var W = Math.min(DEFAULTS.maxPx, Math.max(32, Math.round(r.width*(window.devicePixelRatio||1))));
  var H = Math.round(W*DEFAULTS.frameH/DEFAULTS.frameW);
  if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  var e = Math.max(5, Math.min(85, this.elev))*Math.PI/180;
  var fw = DEFAULTS.frameW/2, fh = DEFAULTS.frameH/2;
  var ty = (fh - DEFAULTS.footPad)/Math.cos(e);   // 足元が下の端に来る高さ
  var c = this.cam; c.left = -fw; c.right = fw; c.top = fh; c.bottom = -fh; c.updateProjectionMatrix();
  c.position.set(0, ty + Math.sin(e)*10, Math.cos(e)*10); c.lookAt(0, ty, 0);
  this.amb.intensity = DEFAULTS.ambient*this.light; this.sun.intensity = DEFAULTS.sun*this.light;
  var g = renderer();
  var sz = g.getSize(new THREE.Vector2());
  if (sz.x !== W || sz.y !== H) g.setSize(W, H, false);
  g.render(this.scene, c);
  this.ctx.clearRect(0, 0, W, H);
  this.ctx.drawImage(g.domElement, 0, 0, W, H);
};

// 伏せる間、いちばん低い骨（足先・ひざ・手など）が床（holder の高さ0）＋体の厚みより下なら、体ごと持ち上げる
var flV = null;
function floorLift(self, w){
  if (!flV) flV = new THREE.Vector3();
  if (!self.allBones){ self.allBones = []; self.model.traverse(function(o){ if (o.isBone) self.allBones.push(o); }); }
  self.model.updateMatrixWorld(true);
  var lo = 1e9, hl = self.holder;
  for (var i=0;i<self.allBones.length;i++){ flV.setFromMatrixPosition(self.allBones[i].matrixWorld); hl.worldToLocal(flV); if (flV.y < lo) lo = flV.y; }
  var need = DEFAULTS.prone.skin*self.hgt - lo;
  if (need > 0) self.model.position.y += need;
}

var frozen = false;   // Chara3D.freeze(true) で全部のキャラの動きを止める
function loop(){
  var dt = Math.min(0.05, clock.getDelta());
  if (!document.hidden && !frozen) for (var i=0;i<list.length;i++) list[i].draw(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.Chara3D = {
  VERSION: VERSION,
  freeze: function(on){ frozen = !!on; },
  DEFAULTS: DEFAULTS,
  preload: preload,
  create: function(opt){ return new Inst(opt); },
  count: function(){ return list.length; },
  parseGLB: function(id){ return parseFile(id).then(function(g){ return g ? g.animations.map(function(c){ return c.name; }) : []; }); },   // 棚のファイルの中の動きの名前
  refreshMotions: function(){ return Promise.all(list.map(function(k){ return loadAdded(k); })); },   // 動きの棚の割り当てが変わった時に全キャラへ
};
window.dispatchEvent(new Event('chara3d-ready'));
