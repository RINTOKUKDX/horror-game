// 動きの移し替え（Retarget）
// 骨の名前や向きが違うモデルへ、別のモデルの動き（クリップ）を移す。計算だけ。
// 今は「Tripo の骨（L_Thigh など）」へ「Mixamo の骨（LeftUpLeg など）」の動きを移す。
// やり方：元の骨が「最初の姿勢から世界の中でどれだけ回ったか」を、先の骨にも同じだけ回させる。
//   両方とも最初の姿勢（Tポーズ）がだいたい同じなら、骨の向きの違いは気にしなくてよい。
//
// 使い方（3Dキャラ部品 Chara3D から）
//   import { retargetClips } from './retarget.js';
//   var clips = retargetClips(先のglTF, 元のglTF);   // → AnimationClip の配列（先のモデルの骨の名前）
//   同じ組み合わせは2回目から覚えた結果を返す。
import * as THREE from 'three';
import * as SkeletonUtils from '../lib/three/jsm/utils/SkeletonUtils.js';

export var DEFAULTS = {
  fps: 30,
  // 先（Tripo）の骨 → 元（Mixamo）の骨。ここに無い骨は最初の姿勢のまま親について行く
  map: {
    Hip:'Hips', Waist:'Spine', Spine01:'Spine1', Spine02:'Spine2', NeckTwist01:'Neck', Head:'Head',
    L_Clavicle:'LeftShoulder', L_Upperarm:'LeftArm', L_Forearm:'LeftForeArm', L_Hand:'LeftHand',
    R_Clavicle:'RightShoulder', R_Upperarm:'RightArm', R_Forearm:'RightForeArm', R_Hand:'RightHand',
    L_Thigh:'LeftUpLeg', L_Calf:'LeftLeg', L_Foot:'LeftFoot', L_ToeBase:'LeftToeBase',
    R_Thigh:'RightUpLeg', R_Calf:'RightLeg', R_Foot:'RightFoot', R_ToeBase:'RightToeBase'
  }
};
// 指の骨は名前の形で足す（L_Index1 → LeftHandIndex1 など）
['L','R'].forEach(function(s){
  var S = s === 'L' ? 'Left' : 'Right';
  [['Index','Index'],['Mid','Middle'],['Ring','Ring'],['Pinky','Pinky'],['Thumb','Thumb']].forEach(function(f){
    for (var i=1;i<=3;i++) DEFAULTS.map[s+'_'+f[0]+i] = S+'Hand'+f[1]+i;
  });
});

function short(n){ return n.replace(/^.*:/,'').replace(/^mixamorig/i,''); }
function skinOf(root){ var s = null; root.traverse(function(o){ if (!s && o.isSkinnedMesh) s = o; }); return s; }

var memo = {};
export function retargetClips(tg, sg, key){
  if (key && memo[key]) return memo[key];
  var q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  var T = SkeletonUtils.clone(tg.scene), S = SkeletonUtils.clone(sg.scene);
  var ts = skinOf(T), ss = skinOf(S); if (!ts || !ss) return [];
  ts.skeleton.pose(); ss.skeleton.pose(); T.updateMatrixWorld(true); S.updateMatrixWorld(true);
  var sBy = {}; ss.skeleton.bones.forEach(function(b){ sBy[short(b.name)] = b; });
  var tBy = {}; ts.skeleton.bones.forEach(function(b){ tBy[b.name] = b; });
  // 向きをそろえる：左肩→右肩の向きが元と同じになるよう、先のモデルを縦の軸で回す（yaw はページ側のモデルにも当てる）
  var yaw = 0;
  if (tBy.L_Upperarm && tBy.R_Upperarm && sBy.LeftArm && sBy.RightArm){
    var a1 = wp(tBy.R_Upperarm).sub(wp(tBy.L_Upperarm)), a2 = wp(sBy.RightArm).sub(wp(sBy.LeftArm));
    yaw = Math.atan2(a1.z, a1.x) - Math.atan2(a2.z, a2.x);
    T.rotation.y = yaw; T.updateMatrixWorld(true);
  }
  function wq(o){ o.matrixWorld.decompose(p, q, sc); return q.clone(); }
  function wp(o){ return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); }
  // 先の骨を親から順に並べる
  var order = []; ts.skeleton.bones.forEach(function(b){ if (!b.parent || !b.parent.isBone || ts.skeleton.bones.indexOf(b.parent) < 0) b.traverse(function(o){ if (o.isBone && order.indexOf(o) < 0) order.push(o); }); });
  var info = order.map(function(b){
    var src = sBy[DEFAULTS.map[b.name]] || null;
    return { b:b, src:src, tb:wq(b), sbInv:src ? wq(src).invert() : null, lq:b.quaternion.clone() };
  });
  // 腰の高さの比（上下の動きを背の高さに合わせる）
  var hipT = info.filter(function(x){ return x.b.name === 'Hip'; })[0], hipS = sBy.Hips;
  var tHip0 = hipT ? wp(hipT.b) : null, sHip0 = hipS ? wp(hipS) : null;
  var ratio = (tHip0 && sHip0 && sHip0.y > 1e-4) ? tHip0.y / sHip0.y : 1;
  var rootT = new THREE.Box3().setFromObject(T).min.y, rootS = new THREE.Box3().setFromObject(S).min.y;
  if (tHip0 && sHip0) ratio = (tHip0.y - rootT) / Math.max(1e-4, sHip0.y - rootS);
  var mixer = new THREE.AnimationMixer(S), out = [];
  sg.animations.forEach(function(clip){
    mixer.stopAllAction(); var a = mixer.clipAction(clip); a.reset().play();
    var n = Math.max(2, Math.round(clip.duration*DEFAULTS.fps)+1), dt = clip.duration/(n-1);
    var times = new Float32Array(n), Q = info.map(function(){ return new Float32Array(n*4); }), HP = new Float32Array(n*3);
    var cur = new Map(), m = new THREE.Matrix4();
    for (var i=0;i<n;i++){
      mixer.setTime(i*dt); S.updateMatrixWorld(true); times[i] = i*dt; cur.clear();
      info.forEach(function(x, k){
        var par = x.b.parent, pw = (par && cur.has(par)) ? cur.get(par) : (par ? wq(par) : new THREE.Quaternion());
        var w, loc;
        if (x.src){ w = wq(x.src).multiply(x.sbInv).multiply(x.tb); loc = pw.clone().invert().multiply(w); }
        else { loc = x.lq.clone(); w = pw.clone().multiply(loc); }
        cur.set(x.b, w); loc.toArray(Q[k], i*4);
      });
      if (hipT && hipS){
        var d = wp(hipS).sub(sHip0).multiplyScalar(ratio), want = tHip0.clone(); want.y += d.y;   // その場で動くように上下だけ
        m.copy(hipT.b.parent.matrixWorld).invert(); want.applyMatrix4(m); want.toArray(HP, i*3);
      }
    }
    var tracks = [];
    info.forEach(function(x, k){ if (x.src) tracks.push(new THREE.QuaternionKeyframeTrack(x.b.name+'.quaternion', times, Q[k])); });
    if (hipT && hipS){
      tracks.push(new THREE.VectorKeyframeTrack(hipT.b.name+'.position', times, HP));
    }
    out.push(new THREE.AnimationClip(clip.name, clip.duration, tracks));
  });
  out.yaw = yaw;
  if (key) memo[key] = out;
  return out;
}
