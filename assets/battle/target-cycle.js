// 狙う敵の切り替え（TargetCycle）
// 敵を選ぶ時に、画面の下に「◀ 名前 1/3 ▶」を出す。◀ ▶ を押すか、この帯を左右になぞると、狙える敵を順に選ぶ。
// どの敵が並ぶか（当たりやすい順）と、選んだ時に何をするかはページが決める。見せるだけ。フェードで出入り。
//
//   var tc = TargetCycle.create({ parent:stage, bottom:'54px', onPick:function(item, i){ … }, sound:function(){ … } });
//   tc.show([{ id, name, note }...], 今の番号 or -1)   並べて出す（-1 はまだ選んでいない。最初の ▶ で1番目）
//   tc.set(i)         今の番号を変える（敵を直接押した時。onPick は呼ばない）
//   tc.hide()
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = { fade:.25, swipe:40 };   // なぞって切り替える長さ（px）
  var css = '.tcBar{position:absolute;left:50%;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:6px;padding:4px;border-radius:24px;'
    + 'background:rgba(18,14,12,.82);border:1px solid #8a6d3b;box-shadow:0 0 10px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:opacity var(--tc-f) ease;touch-action:none;-webkit-user-select:none;user-select:none}'
    + '.tcBar.on{opacity:1;pointer-events:auto}'
    + '.tcBar button{font:inherit;width:40px;height:34px;border-radius:17px;border:1px solid #c9a34a;background:rgba(60,42,18,.9);color:#ffe2a0;font-size:16px;line-height:1}'
    + '.tcBar button:active{transform:scale(.92)}'
    + '.tcBar .tx{min-width:112px;text-align:center;color:#eadfc8;font-size:13px;line-height:1.2;padding:0 4px}'
    + '.tcBar .tx small{display:block;color:#c9a34a;font-size:11px}';
  function create(o){
    o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {});
    if (!document.getElementById('tcCss')){ var st = document.createElement('style'); st.id = 'tcCss'; st.textContent = css; document.head.appendChild(st); }
    var el = document.createElement('div'); el.className = 'tcBar'; el.style.setProperty('--tc-f', D.fade + 's'); el.style.bottom = o.bottom || '54px';
    el.innerHTML = '<button data-d="-1">◀</button><div class="tx"></div><button data-d="1">▶</button>';
    (o.parent || document.body).appendChild(el);
    var tx = el.querySelector('.tx'), list = [], cur = -1;
    function paint(){
      if (!list.length){ tx.textContent = ''; return; }
      if (cur < 0){ tx.innerHTML = '狙う敵を選ぶ<small>◀ ▶ ・ なぞる ・ 敵を押す（' + list.length + '体）</small>'; return; }
      var it = list[cur]; tx.innerHTML = ''; tx.appendChild(document.createTextNode(it.name || ''));
      var s = document.createElement('small'); s.textContent = (it.note ? it.note + '　' : '') + (cur + 1) + '/' + list.length; tx.appendChild(s);
    }
    function step(d){ if (!list.length) return; cur = cur < 0 ? (d > 0 ? 0 : list.length - 1) : (cur + d + list.length) % list.length; paint(); if (o.sound) o.sound(); if (o.onPick) o.onPick(list[cur], cur); }
    el.querySelectorAll('button').forEach(function(b){ b.onclick = function(e){ e.stopPropagation(); step(+b.dataset.d); }; });
    var x0 = null;   // 帯を左右になぞる
    el.addEventListener('pointerdown', function(e){ if (e.target.tagName !== 'BUTTON') x0 = e.clientX; });
    el.addEventListener('pointerup', function(e){ if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) >= D.swipe) step(dx < 0 ? 1 : -1); });
    el.addEventListener('pointercancel', function(){ x0 = null; });
    return {
      show:function(l, i){ list = l || []; cur = i == null ? -1 : i; paint(); el.classList.toggle('on', list.length > 0); },
      set:function(i){ cur = i; paint(); },
      hide:function(){ el.classList.remove('on'); },
      el:el
    };
  }
  window.TargetCycle = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
