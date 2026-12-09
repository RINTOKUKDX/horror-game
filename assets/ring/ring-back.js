// 戻る輪（行動の輪が縮んで小さな丸い「戻る」ボタンになる）
//   RingBack.show({ parent, x, y, radius, label:'戻る', tap:fn, sound:fn(k) })  輪のあった所に出す
//   RingBack.hide()   フェードで消す
//   RingBack.veil(true|false)   出したまま一時的に見えなく・押せなくする（ほかの表示と重なる場面）
//   見た目は行動の輪（brass）に合わせる。5つの区切りが真ん中へ吸い込まれ → 丸いボタンがふわっと出る
(function(){
  var VERSION = '1.3.0';
  var DEFAULTS = { size:.46, shrink:.32, appear:.28, label:'戻る' };   // size＝輪の半径に対するボタンの大きさ、時間は秒
  var T = { a:'#3a2a14', b:'#120c06', line:'#c7a35a', text:'#f3e3bd', glow:'rgba(255,190,90,.75)', rune:'#b08a45' };
  var NS = 'http://www.w3.org/2000/svg';
  var css = ''
    + '.rb-wrap{position:absolute;z-index:32;pointer-events:none;}'
    + '.rb-ghost{position:absolute;inset:0;opacity:.55;transform:scale(.85) rotate(15deg);transition:transform var(--sh) cubic-bezier(.5,0,.8,.4),opacity var(--sh) ease-in;}'
    + '.rb-btn{position:absolute;inset:0;opacity:0;transform:scale(.55);transition:transform var(--ap) cubic-bezier(.2,1.4,.4,1),opacity var(--ap) ease-out;pointer-events:none;cursor:pointer;}'
    + '.rb-btn.on{opacity:1;transform:scale(1);}.rb-hit{pointer-events:none;}.rb-btn.on .rb-hit{pointer-events:auto;}'
    + '.rb-btn.press{transform:scale(.92);}'
    + '.rb-btn svg{overflow:visible;filter:drop-shadow(0 0 7px var(--gl));}'
    + '.rb-dots{transform-box:fill-box;transform-origin:50% 50%;animation:rb-spin 14s linear infinite;}'
    + '@keyframes rb-spin{to{transform:rotate(360deg)}}';
  var cur = null;

  function E(tag, at){ var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function pol(a, r){ a = a*Math.PI/180; return [Math.cos(a)*r, Math.sin(a)*r]; }
  function arc(a0, a1, R, r){
    var p0 = pol(a0,R), p1 = pol(a1,R), p2 = pol(a1,r), p3 = pol(a0,r);
    return 'M'+p0+'A'+R+' '+R+' 0 0 1 '+p1+'L'+p2+'A'+r+' '+r+' 0 0 0 '+p3+'Z';
  }

  function show(o){
    if (!document.getElementById('rb-css')){ var st = document.createElement('style'); st.id = 'rb-css'; st.textContent = css; document.head.appendChild(st); }
    hide(true);
    var D = {}; Object.keys(DEFAULTS).forEach(function(k){ D[k] = (o.opt && o.opt[k]!=null) ? o.opt[k] : DEFAULTS[k]; });
    var R = o.radius || 90, r = R*.5, M = R+16, B = R*D.size;
    var wrap = document.createElement('div'); wrap.className = 'rb-wrap';
    wrap.style.left = (o.x-M)+'px'; wrap.style.top = (o.y-M)+'px'; wrap.style.width = wrap.style.height = (M*2)+'px';
    wrap.style.setProperty('--sh', D.shrink+'s'); wrap.style.setProperty('--ap', D.appear+'s'); wrap.style.setProperty('--gl', T.glow);
    var vb = (-M)+' '+(-M)+' '+(M*2)+' '+(M*2);

    // 名残りの輪：5つの区切りが真ん中へ吸い込まれて消える
    var ghost = document.createElement('div'); ghost.className = 'rb-ghost';
    var gs = E('svg', { width:M*2, height:M*2, viewBox:vb }); ghost.appendChild(gs);
    for (var i=0;i<5;i++){ var a0 = -126+i*72+2; gs.appendChild(E('path', { d:arc(a0, a0+68, R, r), fill:T.a, stroke:T.line, 'stroke-width':1.3, opacity:.85 })); }
    wrap.appendChild(ghost);

    // 丸い「戻る」ボタン
    var btn = document.createElement('div'); btn.className = 'rb-btn';
    var bs = E('svg', { width:M*2, height:M*2, viewBox:vb }); btn.appendChild(bs);
    var uid = 'rb'+Math.floor(Math.random()*1e9), defs = E('defs'), g = E('radialGradient', { id:uid, cx:0, cy:0, r:B, gradientUnits:'userSpaceOnUse' });
    g.appendChild(E('stop', { offset:'0', 'stop-color':T.a })); g.appendChild(E('stop', { offset:'1', 'stop-color':T.b })); defs.appendChild(g); bs.appendChild(defs);
    var dots = E('circle', { r:B+7, fill:'none', stroke:T.rune, 'stroke-width':1, 'stroke-dasharray':'2 4', 'class':'rb-dots' }); bs.appendChild(dots);
    bs.appendChild(E('circle', { r:B, fill:'url(#'+uid+')', stroke:T.line, 'stroke-width':2 }));
    bs.appendChild(E('circle', { r:B+8, fill:'rgba(0,0,0,0)', 'class':'rb-hit' }));
    bs.appendChild(E('circle', { r:B*.7, fill:'none', stroke:T.line, 'stroke-width':.8, opacity:.7 }));
    // ↺（左回りの矢印）：上で少し切れた輪＋上の端に左向きの矢じり
    var cy = -B*.16, rr = B*.3, P = function(a){ a = a*Math.PI/180; return [(Math.cos(a)*rr).toFixed(2), (cy+Math.sin(a)*rr).toFixed(2)]; };
    var a0 = -100, a1 = 205, p0 = P(a0), p1 = P(a1), w = B*.06;
    bs.appendChild(E('path', { d:'M'+p0+'A'+rr+' '+rr+' 0 1 1 '+p1, fill:'none', stroke:T.text, 'stroke-width':w, 'stroke-linecap':'round' }));
    var tA = a0*Math.PI/180, dx = Math.sin(tA), dy = -Math.cos(tA), nx = -dy, ny = dx, h = B*.17, hx = +p0[0], hy = +p0[1];   // 進む向き（左回り）と横向き
    bs.appendChild(E('path', { d:'M'+(hx+dx*h*.75)+' '+(hy+dy*h*.75)+'L'+(hx-dx*h*.35+nx*h*.55)+' '+(hy-dy*h*.35+ny*h*.55)+'L'+(hx-dx*h*.35-nx*h*.55)+' '+(hy-dy*h*.35-ny*h*.55)+'Z', fill:T.text, stroke:T.text, 'stroke-width':w*.4, 'stroke-linejoin':'round' }));
    var tx = E('text', { x:0, y:B*.6, fill:T.text, 'font-size':B*.36, 'text-anchor':'middle', 'font-family':'serif', 'font-weight':'bold' }); tx.textContent = o.label || D.label; bs.appendChild(tx);
    wrap.appendChild(btn);

    // 押す所は丸の中だけ（rb-hit の丸だけが指を受ける）
    var down = false;
    btn.addEventListener('pointerdown', function(e){ e.preventDefault(); e.stopPropagation(); down = true; btn.classList.add('press'); });
    btn.addEventListener('pointerleave', function(){ down = false; btn.classList.remove('press'); });
    btn.addEventListener('pointerup', function(e){ e.stopPropagation(); if (!down) return; down = false; btn.classList.remove('press');
      if (me.gone) return; if (o.sound) try{ o.sound('tap'); }catch(_){}
      hide(); if (o.tap) o.tap(); });
    btn.addEventListener('click', function(e){ e.stopPropagation(); });

    o.parent.appendChild(wrap);
    if (veiled){ wrap.style.opacity = 0; wrap.style.visibility = 'hidden'; }
    var me = { wrap:wrap, gone:false };
    cur = me;
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      ghost.style.transform = 'scale('+(B/R*.9)+') rotate(40deg)'; ghost.style.opacity = 0;
      setTimeout(function(){ if (!me.gone) btn.classList.add('on'); }, D.shrink*700);
    }); });
    return { hide:hide, el:wrap };
  }

  function hide(now){
    var c = cur; if (!c) return; cur = null; c.gone = true;
    if (now === true){ c.wrap.remove(); return; }
    c.wrap.style.transition = 'opacity .25s ease'; c.wrap.style.opacity = 0;
    setTimeout(function(){ c.wrap.remove(); }, 260);
  }

  var veiled = false;
  function veil(on){ veiled = !!on; if (cur){ cur.wrap.style.transition = 'opacity .25s ease'; cur.wrap.style.opacity = on ? 0 : 1; cur.wrap.style.visibility = on ? 'hidden' : ''; } }
  window.RingBack = { VERSION:VERSION, DEFAULTS:DEFAULTS, show:show, hide:hide, veil:veil };
})();
