// 透けて見える輪郭（3D盤の部品）
//   物の向こうに隠れたキャラの「隠れた部分」だけ、ふちを光らせて見せる。見えている所には何も出ない。
//   味方は青・敵は赤。物は消さないので、何が起きているか分かりやすい。
//   使い方：var x = XrayOutline.attach(THREE, キャラの3Dモデル, 'ally'|'enemy')
//          x.show(true/false)  x.color(0xff0000)  x.remove()
//   数値は DEFAULTS（色・ふちの鋭さ・明るさ・中のうっすら具合）
export var VERSION = '1.0.0';
export var DEFAULTS = { ally:0x4aa8ff, enemy:0xff4a3a, edge:1.6, bright:1.3, fill:.05 };

var VS = [
  '#include <common>', '#include <skinning_pars_vertex>',
  'varying vec3 vN; varying vec3 vV;',
  'void main(){',
  '#include <beginnormal_vertex>', '#include <skinbase_vertex>', '#include <skinnormal_vertex>',
  '#include <begin_vertex>', '#include <skinning_vertex>',
  '  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);',
  '  vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz);',
  '  gl_Position = projectionMatrix * mv;',
  '}'].join('\n');
var FS = [
  'uniform vec3 col; uniform float edge, bright, fill;',
  'varying vec3 vN; varying vec3 vV;',
  'void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), edge);',
  '  gl_FragColor = vec4(col * (0.6 + f*bright), clamp(fill + f, 0.0, 1.0)); }'].join('\n');

export function attach(THREE, root, side){
  var D = DEFAULTS, c = typeof side === 'number' ? side : (side === 'ally' ? D.ally : D.enemy);
  var mat = new THREE.ShaderMaterial({ vertexShader:VS, fragmentShader:FS, transparent:false, blending:THREE.AdditiveBlending, depthWrite:false,
    depthFunc:THREE.GreaterDepth,   // 何かの向こうにある時だけ描く。
    // 描く順番：物 → 輪郭 → キャラ本体。キャラ本体が後から上書きするので、見えている所には輪郭が残らない（自分の服や髪の重なりで光らない）
    uniforms:{ col:{ value:new THREE.Color(c) }, edge:{ value:D.edge }, bright:{ value:D.bright }, fill:{ value:D.fill } } });
  var src = [], made = [];
  root.traverse(function(o){ if (o.isMesh && !o.userData.xray) src.push(o); });
  src.forEach(function(o){
    var x = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, mat) : new THREE.Mesh(o.geometry, mat);
    if (o.isSkinnedMesh) x.bind(o.skeleton, o.bindMatrix);
    x.position.copy(o.position); x.quaternion.copy(o.quaternion); x.scale.copy(o.scale);
    x.userData.xray = 1; x.renderOrder = 1; o.renderOrder = Math.max(o.renderOrder, 5); x.frustumCulled = false; x.castShadow = x.receiveShadow = false;
    o.parent.add(x); made.push(x);
  });
  return {
    show:function(on){ made.forEach(function(x){ x.visible = !!on; }); },
    color:function(v){ mat.uniforms.col.value.set(v); },
    remove:function(){ made.forEach(function(x){ if (x.parent) x.parent.remove(x); }); mat.dispose(); made = []; }
  };
}
