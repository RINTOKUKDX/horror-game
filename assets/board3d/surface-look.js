/* 床と壁の質感の部品（SurfaceLook） v1.1.0
   石畳・木の床・苔むした石などの細かい模様を、画像ファイルを使わずその場で描く（色の絵＋凹凸の絵）。
   描くだけの部品。盤に貼るのは 3D盤 の setSurface（ページ側か「見た目の設定」が頼む）。
   使い方：
     SurfaceLook.KINDS.floor / .wall   → [{ id, name }]（選べる種類。id:'none' は元のまま）
     var s = SurfaceLook.make('cobble');   → { id, color:canvas, normal:canvas, bump, period }（'none' なら null）
   盤は世界の位置で模様を貼る（マスごとに切れない）。period＝絵1枚が何マス分か
     board.setSurface({ floor:SurfaceLook.make('cobble'), wall:SurfaceLook.make('brick') });
   数値（色・大きさ）は DEFAULTS に集約。一度描いた物は覚えておいて使い回す。
*/
(function(){
  'use strict';
  var VERSION = '1.1.0';
  var DEFAULTS = {
    size: 1024,   // 絵の大きさ（px）。大きいほど細かい・重い
    // bump＝凹凸の強さ、period＝絵1枚が何マス分か（大きいほどくり返しが目立たない）
    cobble:  { name:'石畳',         bump:1.6, period:3,   base:'#6e6a62', mortar:'#2a2622', cells:15 },
    wood:    { name:'木の床',       bump:1.0, period:2.5, base:'#6a4a30', planks:5 },
    moss:    { name:'苔むした石',   bump:1.5, period:4,   base:'#6a6c62', moss:'#4a5a2a', cells:8 },
    tile:    { name:'古いタイル',   bump:1.0, period:3,   a:'#8a8070', b:'#4a4038', n:8 },
    dirt:    { name:'土と砂利',     bump:1.2, period:4,   base:'#5a4a38' },
    brick:   { name:'レンガ',       bump:1.4, period:2,   base:'#7a3e2c', mortar:'#8a8478', rows:8 },
    stone:   { name:'荒い石積み',   bump:1.6, period:2.5, base:'#7a766c', mortar:'#3a3630', rows:5 },
    mossy:   { name:'苔むした石壁', bump:1.6, period:2.5, base:'#6a6a60', moss:'#3e5226', rows:5 },
    concrete:{ name:'コンクリート', bump:.8,  period:4,   base:'#86847e' }
  };
  var KINDS = {
    floor: [ { id:'none', name:'元のまま' }, 'cobble', 'wood', 'moss', 'tile', 'dirt' ],
    wall:  [ { id:'none', name:'元のまま' }, 'brick', 'stone', 'mossy', 'concrete' ]
  };
  Object.keys(KINDS).forEach(function(k){ KINDS[k] = KINDS[k].map(function(x){ return typeof x === 'string' ? { id:x, name:DEFAULTS[x].name } : x; }); });

  // ===== 道具 =====
  function rnd(s){ s = (s|0) % 2147483647; if (s <= 0) s += 2147483646; return function(){ s = s*16807 % 2147483647; return (s-1)/2147483646; }; }
  function hex(c){ var n = parseInt(c.slice(1), 16); return [n>>16, n>>8&255, n&255]; }
  // くり返してもつなぎ目が出ないノイズ（p＝くり返しのマス数）
  function makeNoise(seed){
    var R = rnd(seed), T = new Float32Array(256*256); for (var i=0;i<T.length;i++) T[i] = R();
    function v(x, y, p){ x = ((x % p) + p) % p; y = ((y % p) + p) % p; return T[(y&255)*256 + (x&255)]; }
    function n(x, y, p){ var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      fx = fx*fx*fx*(fx*(fx*6-15)+10); fy = fy*fy*fy*(fy*(fy*6-15)+10);
      var a = v(xi, yi, p), b = v(xi+1, yi, p), c = v(xi, yi+1, p), d = v(xi+1, yi+1, p);
      return a + (b-a)*fx + (c-a)*fy + (a-b-c+d)*fx*fy; }
    // u, w＝0〜1。f＝細かさ（整数。くり返しを保つ）。一番大きな塊は絵1枚に2つ＝マスの形が出ないように
    return function(u, w, oct, f){ var s = 0, amp = .5, p = 2*(f || 1), tot = 0; oct = (oct || 4) + 1;
      for (var o=0;o<oct;o++){ s += n(u*p + o*31.7, w*p + o*17.3, p)*amp; tot += amp; amp *= .5; p *= 2; } return s/tot; };
  }
  // くり返す石の形（ボロノイ）：一番近い点と二番目の差＝石の縁からの距離
  function makeCells(n, seed, jit){
    var R = rnd(seed), P = []; for (var y=0;y<n;y++) for (var x=0;x<n;x++) P.push([(x + .5 + (R()-.5)*jit)/n, (y + .5 + (R()-.5)*jit)/n, R()]);
    return function(u, w){
      var cx = Math.floor(u*n), cy = Math.floor(w*n), d1 = 9, d2 = 9, id = 0;
      for (var j=-1;j<=1;j++) for (var i=-1;i<=1;i++){
        var gx = cx+i, gy = cy+j, wx = ((gx % n)+n) % n, wy = ((gy % n)+n) % n, p = P[wy*n+wx];
        var px = p[0] + (gx - wx)/n, py = p[1] + (gy - wy)/n, dx = u - px, dy = w - py, d = Math.sqrt(dx*dx + dy*dy);
        if (d < d1){ d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
      }
      return { edge:(d2 - d1)*n, id:id };
    };
  }
  function clamp(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(a, b, x){ x = clamp((x-a)/(b-a)); return x*x*(3-2*x); }

  // 色と高さを1画素ずつ描く。fn(u, w) → [r, g, b, 高さ0〜1]
  function paint(fn){
    var N = DEFAULTS.size, cc = document.createElement('canvas'); cc.width = cc.height = N;
    var g = cc.getContext('2d'), im = g.createImageData(N, N), H = new Float32Array(N*N);
    for (var y=0;y<N;y++) for (var x=0;x<N;x++){
      var o = fn(x/N, y/N), p = y*N + x;
      im.data[p*4] = o[0]; im.data[p*4+1] = o[1]; im.data[p*4+2] = o[2]; im.data[p*4+3] = 255; H[p] = o[3];
    }
    g.putImageData(im, 0, 0);
    // 凹凸の絵（高さの傾きから作る。three.js の向きに合わせる）
    var nc = document.createElement('canvas'); nc.width = nc.height = N;
    var ng = nc.getContext('2d'), nm = ng.createImageData(N, N), k = N/64;
    for (y=0;y<N;y++) for (x=0;x<N;x++){
      var l = H[y*N + (x+N-1)%N], r = H[y*N + (x+1)%N], u = H[((y+N-1)%N)*N + x], d = H[((y+1)%N)*N + x];
      var nx = -(r - l)*k, ny = (d - u)*k, nz = 1, len = Math.sqrt(nx*nx + ny*ny + 1), q = (y*N + x)*4;
      nm.data[q] = (nx/len*.5 + .5)*255; nm.data[q+1] = (ny/len*.5 + .5)*255; nm.data[q+2] = (nz/len*.5 + .5)*255; nm.data[q+3] = 255;
    }
    ng.putImageData(nm, 0, 0);
    return { color:cc, normal:nc };
  }
  function mix(a, b, t){ return [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t]; }
  function mul(c, k){ return [c[0]*k, c[1]*k, c[2]*k]; }

  // ===== 種類ごとの描き方 =====
  var DRAW = {
    cobble: function(D){
      var cell = makeCells(D.cells, 31, 1), nz = makeNoise(7), nz2 = makeNoise(71), base = hex(D.base), mo = hex(D.mortar);
      return function(u, w){
        var c = cell(u + (nz2(w, u, 3)-.5)*.025, w + (nz2(u, w, 3)-.5)*.025), f = nz(u, w, 6), big = nz2(u, w, 2);
        var e = smooth(.02, .2 + c.id*.12, c.edge + (f-.5)*.05);
        var dome = Math.sqrt(e);                                  // 丸く盛り上がった石
        var sunk = c.id < .1 ? .3 : 0;                            // ところどころ沈んだ石
        var h = dome*(.8 - sunk) + f*.1;
        var st = mul(base, (.72 + c.id*.38)*(.85 + (f-.5)*.35)*(.85 + big*.3));
        if (c.id > .8) st = mix(st, [st[0]*1.08, st[1]*.96, st[2]*.84], .8);   // 茶色っぽい石
        else if (c.id < .22) st = mix(st, [st[0]*.88, st[1]*.93, st[2]*1.02], .7);   // 青っぽい石
        st = mul(st, .88 + dome*.2);
        var col = mix(mul(mo, .7 + f*.6), st, e);
        col = mul(col, 1 - smooth(.55, .85, nz(u, w, 3))*.22);   // 汚れのむら
        return [col[0], col[1], col[2], h];
      };
    },
    wood: function(D){
      var nz = makeNoise(13), R = rnd(5), n = D.planks, ends = [], tint = [];
      for (var i=0;i<n;i++){ ends.push(R()); tint.push(.75 + R()*.45); }
      var base = hex(D.base);
      return function(u, w){
        var row = Math.floor(w*n), fy = w*n - row, off = ends[row], su = (u + off) % 1, seg = su < .5 ? 0 : 1;
        var gap = Math.min(fy, 1-fy) < .035 || Math.abs(su - .5) < .004 || su < .004;
        var g = nz(u*.15 + row*.37, fy*.2 + row*.11, 3);
        var grain = Math.sin((fy*9 + g*14 + seg*3)*Math.PI*2)*.5 + .5;
        var knot = nz(su*2 + row, fy, 2); grain = grain*.75 + smooth(.72, .9, knot)*.5;
        var k = tint[row]*(seg ? .93 : 1.05)*(.82 + grain*.28)*(.9 + nz(u, w, 5)*.2);
        var col = mul(base, k);
        var nail = (Math.abs(su - .06) < .012 || Math.abs(su - .56) < .012) && Math.abs(fy - .5) < .1 && Math.hypot((su%.5 - .06)*n*2, fy - .5) < .055;
        if (nail) col = [40, 38, 36];
        var h = gap ? 0 : .7 + grain*.12;
        if (gap) col = mul(col, .25);
        return [col[0], col[1], col[2], h];
      };
    },
    moss: function(D){
      var cell = makeCells(D.cells, 57, .7), nz = makeNoise(21), nz2 = makeNoise(99), base = hex(D.base), ms = hex(D.moss);
      return function(u, w){
        var c = cell(u, w), f = nz(u, w, 5), e = smooth(.03, .16, c.edge + (f-.5)*.05);
        var st = mul(base, .75 + c.id*.35 + (f-.5)*.3);
        var crack = smooth(.48, .5, nz2(u, w, 4)) * (1 - smooth(.5, .52, nz2(u, w, 4)));
        var m = clamp(smooth(.45, .7, nz2(u, w, 4) + (1-e)*.35) + (1-e)*.6);
        var mc = mul(ms, .7 + nz(u, w, 3, 3)*.6);
        var col = mix(mul(st, 1 - crack*.5), mc, m*.9);
        var h = e*.7 - crack*.2 + m*.15 + f*.1;
        return [col[0], col[1], col[2], h];
      };
    },
    tile: function(D){
      var nz = makeNoise(41), R = rnd(17), n = D.n, a = hex(D.a), b = hex(D.b), tt = [];
      for (var i=0;i<n*n;i++) tt.push([.85 + R()*.25, R()]);
      return function(u, w){
        var x = Math.floor(u*n), y = Math.floor(w*n), fx = u*n - x, fy = w*n - y, t = tt[y*n + x];
        var gap = Math.min(fx, 1-fx, fy, 1-fy), e = smooth(.02, .06, gap);
        var base = ((x + y) % 2) ? a : b, f = nz(u, w, 5);
        var crack = t[1] > .6 ? smooth(.012, 0, Math.abs(fy - .3 - fx*.4 - (nz(u, w, 3, 2)-.5)*.3)) : 0;
        var grime = smooth(.55, .8, nz(u, w, 4));
        var col = mul(base, t[0]*(.9 + f*.2)*(1 - grime*.35)*(1 - crack*.6));
        col = mix([48, 44, 40], col, e);
        return [col[0], col[1], col[2], e*.8 - crack*.3 + f*.05];
      };
    },
    dirt: function(D){
      var nz = makeNoise(63), cell = makeCells(40, 77, 1), base = hex(D.base);
      return function(u, w){
        var f = nz(u, w, 6), c = cell(u, w), peb = c.id > .55 ? smooth(.05, .2, c.edge) : 0;
        var col = mul(base, .7 + f*.55);
        col = mix(col, mul([120, 114, 104], .7 + c.id*.5), peb*.85);
        var wet = smooth(.6, .75, nz(u, w, 3)); col = mul(col, 1 - wet*.25);
        return [col[0], col[1], col[2], f*.4 + peb*.5];
      };
    },
    brick: function(D){
      var nz = makeNoise(83), R = rnd(29), rows = D.rows, per = 4, tint = [], base = hex(D.base), mo = hex(D.mortar);
      for (var i=0;i<rows*per;i++) tint.push([.75 + R()*.4, R()]);
      return function(u, w){
        var y = Math.floor(w*rows), fy = w*rows - y, uu = (u*per + (y%2)*.5) % per, x = Math.floor(uu), fx = uu - x;
        var t = tint[y*per + x], f = nz(u, w, 5);
        var gap = Math.min(fx*2.2, (1-fx)*2.2, fy, 1-fy) + (f-.5)*.04, e = smooth(.05, .12, gap);
        var col = mul(base, t[0]*(.85 + f*.3));
        if (t[1] > .8) col = mix(col, [70, 40, 30], .4);
        var chip = smooth(.72, .78, nz(u, w, 4, 2)) * (1-e*.3);
        col = mix(mul(mo, .8 + f*.3), col, e);
        col = mul(col, 1 - chip*.2);
        return [col[0], col[1], col[2], e*(.8 - chip*.3) + f*.08];
      };
    },
    stone: function(D){ return ashlar(D, 0); },
    mossy: function(D){ return ashlar(D, 1); },
    concrete: function(D){
      var nz = makeNoise(91), nz2 = makeNoise(19), base = hex(D.base);
      return function(u, w){
        var f = nz(u, w, 6), s = nz2(u, w, 4), pit = smooth(.78, .82, nz(u, w, 2, 4));
        var streak = smooth(.4, .9, nz2(u, w, 3, 3))*.25;
        var col = mul(base, (.85 + f*.25)*(1 - smooth(.55, .8, s)*.3)*(1 - streak)*(1 - pit*.4));
        var joint = Math.min(w, 1-w) < .006 || Math.min(u, 1-u) < .006;
        var hole = [ [.25, .25], [.75, .25], [.25, .75], [.75, .75] ].some(function(p){ return Math.hypot(u-p[0], w-p[1]) < .012; });
        if (joint || hole) col = mul(col, .5);
        return [col[0], col[1], col[2], f*.3 - pit*.3 - (joint||hole ? .3 : 0)];
      };
    }
  };
  // 石積み（段ごとに幅の違う石）。moss＝苔
  function ashlar(D, moss){
    var nz = makeNoise(moss ? 47 : 37), nz2 = makeNoise(5), R = rnd(moss ? 61 : 43), rows = D.rows, base = hex(D.base), mo = hex(D.mortar || '#3a3630');
    var cut = []; for (var y=0;y<rows;y++){ var xs = [0], x = 0; while (x < .999){ x += .2 + R()*.25; if (x > .88) x = 1; xs.push(Math.min(1, x)); } cut.push({ xs:xs, t:xs.map(function(){ return [.75 + R()*.4, R()]; }) }); }
    var ms = moss ? hex(D.moss) : null;
    return function(u, w){
      var y = Math.floor(w*rows), fy = w*rows - y, C = cut[y], i = 0; while (i < C.xs.length-2 && u >= C.xs[i+1]) i++;
      var x0 = C.xs[i], x1 = C.xs[i+1], fx = (u - x0)/(x1 - x0), t = C.t[i], f = nz(u, w, 5);
      var gap = Math.min(fx*(x1-x0)*rows, (1-fx)*(x1-x0)*rows, fy, 1-fy) + (f-.5)*.12, e = smooth(.03, .14, gap);
      var bulge = Math.sin(clamp(fx)*Math.PI)*Math.sin(fy*Math.PI);
      var col = mul(base, t[0]*(.8 + f*.35)*(.9 + bulge*.15));
      col = mix(mul(mo, .8 + f*.3), col, e);
      var h = e*(.55 + bulge*.3) + f*.12;
      if (ms){ var m = clamp(smooth(.5, .72, nz2(u, w, 4) + (1-e)*.3) + (1-e)*.5*nz2(u, w, 3, 3)); col = mix(col, mul(ms, .7 + nz(u, w, 3, 4)*.6), m*.85); h += m*.1; }
      return [col[0], col[1], col[2], h];
    };
  }

  var cache = {};
  function make(id){
    if (!id || id === 'none' || !DRAW[id]) return null;
    if (cache[id]) return cache[id];
    var D = DEFAULTS[id], p = paint(DRAW[id](D));
    return (cache[id] = { id:id, color:p.color, normal:p.normal, bump:D.bump, period:D.period });
  }
  window.SurfaceLook = { VERSION:VERSION, DEFAULTS:DEFAULTS, KINDS:KINDS, make:make };
})();
