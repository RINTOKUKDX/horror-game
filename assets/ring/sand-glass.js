// 砂時計（行動の輪の真ん中に置く、残り行動Pの砂時計）
//   var g = SandGlass.make({ size:半径(px), value:残り, max:最大 })
//   g.el            … SVG の <g>（中心が 0,0）。輪の真ん中に appendChild する
//   g.set(value, max)   残りを変える（上の砂の量・「あと N」）
//   g.preview(n)    使う分 n を赤く光らせる（0 / null で消す）
//   g.undo(on)      やり直せる時の光の矢印を出す／消す
//   g.note(text)    下の字を少しの間だけ別の言葉に（例「これ以上戻れません」）。少し揺れる
//   g.flip(done)    くるっと逆さに回る演出。終わったら done()
//   見た目だけ。押した時に何をするかは呼ぶ側（行動の輪）が決める
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = { sand:'#e0b060', use:'#ff5a3a', glass:'#f3e3bd', text:'#f3e3bd', flipMs:650 };
  var NS = 'http://www.w3.org/2000/svg', n = 0;
  var css = ''
    + '.sg-use{animation:sg-use 0.9s ease-in-out infinite;}'
    + '@keyframes sg-use{0%,100%{opacity:.55}50%{opacity:1}}'
    + '.sg-arrow{transform-box:fill-box;transform-origin:50% 50%;animation:sg-spin 6s linear infinite reverse;transition:opacity .3s ease;}'
    + '@keyframes sg-spin{to{transform:rotate(360deg)}}'
    + '.sg-stream{animation:sg-stream .5s linear infinite;stroke-dasharray:3 3;}'
    + '@keyframes sg-stream{to{stroke-dashoffset:-6}}';

  function E(tag, at, kids){ var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); (kids||[]).forEach(function(c){ e.appendChild(c); }); return e; }

  function make(o){
    if (!document.getElementById('sg-css')){ var st = document.createElement('style'); st.id = 'sg-css'; st.textContent = css; document.head.appendChild(st); }
    var D = Object.assign({}, DEFAULTS, o.opt || {});
    var S = o.size || 50, w = S*.36, h = S*.52, y0 = -S*.14, id = 'sg' + (++n) + Math.floor(Math.random()*1e6);
    var value = o.value || 0, max = Math.max(1, o.max || value || 1), use = 0, busy = false;
    var root = E('g'), body = E('g', { transform:'translate(0 '+y0+')' }); root.appendChild(body);

    var top = 'M'+(-w)+' '+(-h)+'Q'+(-w)+' '+(-h*.25)+' 0 0Q'+w+' '+(-h*.25)+' '+w+' '+(-h)+'Z';
    var bot = 'M'+(-w)+' '+h+'Q'+(-w)+' '+(h*.25)+' 0 0Q'+w+' '+(h*.25)+' '+w+' '+h+'Z';
    var defs = E('defs'); defs.appendChild(E('clipPath', { id:id+'t' }, [E('path', { d:top })])); defs.appendChild(E('clipPath', { id:id+'b' }, [E('path', { d:bot })]));
    var gl = E('linearGradient', { id:id+'g', x1:0, x2:1 });
    gl.appendChild(E('stop', { offset:0, 'stop-color':'rgba(255,255,255,.2)' })); gl.appendChild(E('stop', { offset:.35, 'stop-color':'rgba(255,255,255,.03)' })); gl.appendChild(E('stop', { offset:1, 'stop-color':'rgba(255,255,255,.14)' }));
    var br = E('linearGradient', { id:id+'m', x1:0, x2:1 });
    br.appendChild(E('stop', { offset:0, 'stop-color':'#6b5228' })); br.appendChild(E('stop', { offset:.5, 'stop-color':'#f0d9a0' })); br.appendChild(E('stop', { offset:1, 'stop-color':'#6b5228' }));
    var rg = E('filter', { id:id+'r', x:'-50%', y:'-50%', width:'200%', height:'200%' }); rg.appendChild(E('feDropShadow', { dx:0, dy:0, stdDeviation:2.5, 'flood-color':D.use, 'flood-opacity':.9 }));
    defs.appendChild(gl); defs.appendChild(br); defs.appendChild(rg); root.insertBefore(defs, body);

    // やり直せる時の光の矢印（ぐるっと逆回り）
    var arrow = E('g', { 'class':'sg-arrow', opacity:0 }), ar = S*.86;
    arrow.appendChild(E('circle', { r:ar, fill:'none', stroke:'none' }));
    arrow.appendChild(E('path', { d:'M'+(ar*Math.cos(-2.2))+' '+(ar*Math.sin(-2.2))+'A'+ar+' '+ar+' 0 1 1 '+(ar*Math.cos(2.5))+' '+(ar*Math.sin(2.5)), fill:'none', stroke:'#ffe1a0', 'stroke-width':2, 'stroke-dasharray':'5 4', 'stroke-linecap':'round' }));
    var hx = ar*Math.cos(-2.2), hy = ar*Math.sin(-2.2);
    arrow.appendChild(E('path', { d:'M'+(hx-7)+' '+(hy+1)+'L'+(hx+1)+' '+(hy-6)+'L'+(hx+2)+' '+(hy+5)+'Z', fill:'#ffe1a0' }));
    root.insertBefore(arrow, body);

    var sandT = E('rect', { x:-w, width:w*2, height:h, fill:D.sand, 'clip-path':'url(#'+id+'t)' });
    var useR = E('rect', { x:-w, width:w*2, height:0, fill:D.use, 'clip-path':'url(#'+id+'t)', filter:'url(#'+id+'r)', 'class':'sg-use', opacity:0 });
    var sandB = E('path', { fill:D.sand, 'clip-path':'url(#'+id+'b)' });
    var stream = E('line', { x1:0, y1:0, x2:0, y2:h-3, stroke:D.sand, 'stroke-width':1.6, 'class':'sg-stream' });
    [sandT, useR, sandB, stream].forEach(function(e){ body.appendChild(e); });
    body.appendChild(E('path', { d:top, fill:'url(#'+id+'g)', stroke:D.glass, 'stroke-width':1.4 }));
    body.appendChild(E('path', { d:bot, fill:'url(#'+id+'g)', stroke:D.glass, 'stroke-width':1.4 }));
    body.appendChild(E('rect', { x:-w-5, y:-h-6, width:w*2+10, height:6, rx:2, fill:'url(#'+id+'m)' }));
    body.appendChild(E('rect', { x:-w-5, y:h, width:w*2+10, height:6, rx:2, fill:'url(#'+id+'m)' }));
    body.appendChild(E('rect', { x:-w-4.5, y:-h, width:3, height:h*2, fill:'url(#'+id+'m)' }));
    body.appendChild(E('rect', { x:w+1.5, y:-h, width:3, height:h*2, fill:'url(#'+id+'m)' }));

    var txt = E('text', { y:h+y0+S*.3, 'text-anchor':'middle', fill:D.text, 'font-size':Math.max(11, S*.24), 'font-family':'serif', 'font-weight':'bold' });
    root.appendChild(txt);

    function draw(){
      var f = Math.max(0, Math.min(1, value/max)), ty = -h*f*.92;
      sandT.setAttribute('y', ty);
      var u = Math.min(use, value), uh = h*.92*u/max;
      useR.setAttribute('y', ty); useR.setAttribute('height', uh); useR.setAttribute('opacity', u > 0 ? 1 : 0);
      var mound = h - h*(1-f)*.85;
      sandB.setAttribute('d', 'M'+(-w)+' '+h+'Q0 '+(mound-h*.18)+' '+w+' '+h+'Z');
      stream.style.display = (value > 0 && value < max) ? '' : 'none';
      txt.textContent = '';
      if (u > 0){ txt.appendChild(document.createTextNode('あと '+value+' → ')); var t2 = E('tspan', { fill:D.use }); t2.textContent = (value-u); txt.appendChild(t2); }
      else txt.textContent = 'あと ' + value;
    }
    draw();

    return {
      el: root,
      set: function(v, m){ value = v; if (m) max = Math.max(1, m); use = 0; draw(); },
      preview: function(k){ k = +k || 0; if (k === use) return; use = k; draw(); },
      undo: function(on){ arrow.setAttribute('opacity', on ? 1 : 0); },
      note: function(t){
        clearTimeout(this._nt); var fs0 = txt.getAttribute('font-size'); if (!this._fs) this._fs = fs0; txt.setAttribute('font-size', Math.max(10, S*.19)); txt.textContent = t; txt.setAttribute('fill', '#ff9a72'); txt.style.transition = 'opacity .2s'; txt.style.opacity = 1;
        var k = 0, iv = setInterval(function(){ body.setAttribute('transform', 'translate('+(k%2?2.5:-2.5)+' '+y0+')'); if (++k > 5){ clearInterval(iv); body.setAttribute('transform', 'translate(0 '+y0+')'); } }, 45);
        var me = this; this._nt = setTimeout(function(){ txt.style.opacity = 0; setTimeout(function(){ txt.setAttribute('fill', D.text); txt.setAttribute('font-size', me._fs); draw(); txt.style.opacity = 1; }, 220); }, 1300);
      },
      flip: function(done){
        if (busy) return; busy = true; arrow.setAttribute('opacity', 0); use = 0; draw();
        var t0 = performance.now(), ms = D.flipMs;
        (function step(t){
          var k = Math.min(1, (t - t0)/ms), e = k < .5 ? 2*k*k : 1 - Math.pow(-2*k+2, 2)/2;
          body.setAttribute('transform', 'translate(0 '+y0+') rotate('+(-180*e)+')');
          if (k < 1) requestAnimationFrame(step); else { busy = false; if (done) done(); }
        })(t0);
      }
    };
  }

  window.SandGlass = { VERSION:VERSION, DEFAULTS:DEFAULTS, make:make };
})();
