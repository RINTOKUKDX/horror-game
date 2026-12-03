// 霧の部品（MistFog） v1.2.0
// three.js の霧を、本物らしい霧に置き換える（3D盤 board3d.js が読み込んで使う）。
//   ・遠くが霞む（今までの霧）に加えて、地面の近くほど濃い「地を這う霧」
//   ・霧はむらがあり、ゆっくり流れる（ノイズ）
//   ・日（月）の方を向くと、霧がその光の色に明るく光る
//   ・霧の色は見ている方向の空の色（上を見るほど空の上の色）。濃い霧の中の遠くの物は空に溶けて消える
// 参考：高さで濃さが変わる霧（Unreal の Exponential Height Fog）、見下ろしのゲーム向けの霧（three.js フォーラム XZFog・Ground Fog）
//
// 使い方（3D盤の中から）
//   MistFog.install(THREE)            最初に一度。three.js の霧の描き方を差し替える
//   MistFog.attach(scene)             描く前に毎回。新しく増えた物にも霧の値を渡す
//   MistFog.set({ mist, height, y, wind, sunDir:[x,y,z], sunColor:0xRRGGBB, glow, skyTop:0xRRGGBB|null, thick })   thick＝霧の濃さで空も霧の色になる割合（0〜1）   skyTop＝空の上の色（null なら霧は一色）   霧の濃さ・高さなど
//   MistFog.tick(秒)                  時間を進める（霧が流れる）
// 数値は DEFAULTS に集約。

export var VERSION = '1.2.0';
export var DEFAULTS = {
  mist: .25,     // 地を這う霧の濃さ（0＝なし）
  height: 1.1,   // 霧の厚み（マス）。地面からこの高さで濃さが約1/3に
  y: 0,          // 霧の底の高さ
  wind: 1,       // 流れる速さ
  scale: .12,    // むらの大きさ（小さいほど大きな塊）
  glow: .6       // 日の方を向いた時に光る強さ
};

var U = null, installed = false;

export function install(THREE){
  if (installed) return; installed = true;
  U = { uFogT:{ value:0 }, uMist:{ value:DEFAULTS.mist }, uMistH:{ value:DEFAULTS.height }, uMistY:{ value:DEFAULTS.y },
    uMistS:{ value:DEFAULTS.scale }, uWind:{ value:DEFAULTS.wind }, uSunDir:{ value:new THREE.Vector3(0, 1, 0) },
    uSunCol:{ value:new THREE.Color(0xffffff) }, uGlow:{ value:DEFAULTS.glow }, uSkyTop:{ value:new THREE.Color(0) }, uSkyOn:{ value:0 }, uThick:{ value:0 } };
  var C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogW = ( inverse( viewMatrix ) * mvPosition ).xyz;\n#endif';
  C.fog_pars_fragment = [
    '#ifdef USE_FOG',
    ' uniform vec3 fogColor;',
    ' varying float vFogDepth;',
    ' varying vec3 vFogW;',
    ' #ifdef FOG_EXP2',
    '  uniform float fogDensity;',
    ' #else',
    '  uniform float fogNear;',
    '  uniform float fogFar;',
    ' #endif',
    ' uniform float uFogT; uniform float uMist; uniform float uMistH; uniform float uMistY; uniform float uMistS; uniform float uWind; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uGlow; uniform vec3 uSkyTop; uniform float uSkyOn; uniform float uThick;',
    ' vec3 mfSky( vec3 d ){ return mix( fogColor, uSkyTop, uSkyOn * ( 1.0 - uThick ) * smoothstep( 0.0, 0.5, d.y ) ); }',
    ' float mfHash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }',
    ' float mfNoise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f*f*f*( f*( f*6.0 - 15.0 ) + 10.0 );',
    '   return mix( mix( mfHash( i ), mfHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( mfHash( i + vec2( 0.0, 1.0 ) ), mfHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }',
    ' float mfFbm( vec2 p ){ float s = 0.0, a = 0.5; mat2 r = mat2( 0.8, -0.6, 0.6, 0.8 ); for ( int i = 0; i < 4; i ++ ){ s += a * mfNoise( p ); p = r * p * 2.03 + 17.0; a *= 0.5; } return s / 0.9375; }',
    '#endif'
  ].join('\n');
  C.fog_fragment = [
    '#ifdef USE_FOG',
    ' #ifdef FOG_EXP2',
    '  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );',
    ' #else',
    '  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
    ' #endif',
    ' if ( uMist > 0.0 ) {',
    '  float t = uFogT * uWind;',
    '  vec2 q = vFogW.xz * uMistS;',
    '  vec2 warp = vec2( mfFbm( q * 0.7 + vec2( t * 0.02, 0.0 ) ), mfFbm( q * 0.7 + vec2( 5.2, t * 0.015 ) ) );',
    '  float n = mfFbm( q + warp * 1.6 + vec2( t * 0.035, t * 0.012 ) );',
    '  float hy = vFogW.y - uMistY - ( n - 0.5 ) * uMistH * 0.8;',   // 霧の上の面も波打つ
    '  float hgt = exp( - max( hy, 0.0 ) / max( uMistH, 0.01 ) );',
    '  float m = uMist * hgt * smoothstep( 0.2, 0.85, n ) * 1.6;',
    '  fogFactor = clamp( fogFactor + min( m, 0.97 ) * ( 1.0 - fogFactor ), 0.0, 1.0 );',
    '  float far = 1.0 - exp( - uMist * max( vFogDepth - 25.0, 0.0 ) * 0.07 );',   // モヤの中は遠くほど見えない（盤の近くには効かない）
    '  fogFactor = fogFactor + far * ( 1.0 - fogFactor );',
    ' }',
    ' vec3 vd = normalize( vFogW - cameraPosition );',
    ' float sunAmt = pow( max( dot( vd, uSunDir ), 0.0 ), 6.0 );',
    ' vec3 fc = mix( mfSky( vd ), uSunCol, clamp( sunAmt * uGlow * ( 1.0 - uSkyOn * smoothstep( 0.9, 1.0, fogFactor ) ), 0.0, 1.0 ) );',
    ' gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, fogFactor );',
    '#endif'
  ].join('\n');
}

// 霧を使う物（材質）に値を渡す。three.js の部品が先に onBeforeCompile を持っていたらそれも呼ぶ
function hook(m){
  var prev = m.onBeforeCompile;
  if (prev && prev.__mist) return;
  var f = function(sh, r){ if (prev) prev.call(this, sh, r); for (var k in U) sh.uniforms[k] = U[k]; };
  f.__mist = true; m.onBeforeCompile = f; m.needsUpdate = true;
}
export function attach(scene){
  if (!U) return;
  scene.traverse(function(o){ var m = o.material; if (!m) return;
    if (Array.isArray(m)){ for (var i=0;i<m.length;i++) if (m[i].fog !== false) hook(m[i]); }
    else if (m.fog !== false) hook(m); });
}
export function set(o){
  if (!U || !o) return;
  if (o.mist != null) U.uMist.value = o.mist;
  if (o.height != null) U.uMistH.value = o.height;
  if (o.y != null) U.uMistY.value = o.y;
  if (o.wind != null) U.uWind.value = o.wind;
  if (o.scale != null) U.uMistS.value = o.scale;
  if (o.glow != null) U.uGlow.value = o.glow;
  if (o.sunDir) U.uSunDir.value.set(o.sunDir[0], o.sunDir[1], o.sunDir[2]).normalize();
  if (o.sunColor != null) U.uSunCol.value.set(o.sunColor);
  if (o.thick != null) U.uThick.value = Math.max(0, Math.min(1, o.thick));
  if (o.skyTop !== undefined){ U.uSkyOn.value = o.skyTop == null ? 0 : 1; if (o.skyTop != null) U.uSkyTop.value.set(o.skyTop); }
}
export function tick(sec){ if (U) U.uFogT.value = sec; }

// 空のドーム（霧と同じ式で空を塗る。霧に溶けた物と空の色がぴったり合う）
export function skyDome(THREE){
  var m = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, toneMapped:false,
    uniforms:{ uTop:U.uSkyTop, uHor:{ value:new THREE.Color(0) }, uThick:U.uThick },
    vertexShader:'varying vec3 vD; void main(){ vD = normalize( ( modelMatrix * vec4( position, 0.0 ) ).xyz ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader:'uniform vec3 uTop; uniform vec3 uHor; uniform float uThick; varying vec3 vD; void main(){ gl_FragColor = linearToOutputTexel( vec4( mix( uHor, uTop, ( 1.0 - uThick ) * smoothstep( 0.0, 0.5, normalize( vD ).y ) ), 1.0 ) ); }' });   // 霧と同じ色の出し方
  var d = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 16), m); d.renderOrder = -10; d.frustumCulled = false;
  return d;
}
