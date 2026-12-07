// 見渡すボタン（CamSwitch）
// 右上の小さな 🎥 ボタン（見渡している間は「🎥 もどる」）。押すと「見渡す」（一時的に真上からマップを見る）になり、もう一度押すと元に戻る。見渡す間はボタンが光る。
// カメラを動かす・画面のアイコンを消すのはページ側（onChange で on／off を受け取る）。
//
//   var cs = CamSwitch.create({ parent:document.body, right:'96px', top:'8px', onChange:function(on){ … } });
//   cs.on()            見渡しているか
//   cs.set(on)         見渡すのを始める・やめる（onChange は呼ばない。次の手番で戻す時など）
//   cs.show(on)        ボタンを出す・隠す（フェード）
//   cs.place(right)    右からの位置を変える（null で初めの位置）。技能表などにかぶらないように
(function(){
  var VERSION = '2.1.0';
  var DEFAULTS = { icon:'🎥', name:'見渡す', onText:'🎥 もどる' };   // onText＝見渡している間の文字
  var css = '.csw{position:fixed;z-index:115;font:inherit;font-size:16px;line-height:1;padding:6px 10px;background:rgba(18,15,14,.85);color:#ffe2a0;border:1px solid #c9a34a;border-radius:4px;'
    + 'box-shadow:0 0 6px rgba(201,163,74,.45);transition:opacity .3s ease,transform .08s,right .3s ease,box-shadow .3s ease,background .3s ease;white-space:nowrap;-webkit-user-select:none;user-select:none}'
    + '.csw.off{opacity:0;pointer-events:none}.csw:active{transform:scale(.94)}'
    + '.csw.on{background:rgba(70,48,14,.92);box-shadow:0 0 14px rgba(255,210,120,.85);}';
  function create(o){
    o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {});
    if (!document.getElementById('cswCss2')){ var st = document.createElement('style'); st.id = 'cswCss2'; st.textContent = css; document.head.appendChild(st); }
    var cur = false;
    var b = document.createElement('button'); b.className = 'csw'; b.style.right = o.right || '96px'; b.style.top = o.top || '8px';
    b.textContent = D.icon; b.title = D.name; b.setAttribute('aria-label', D.name);
    function paint(){ b.classList.toggle('on', cur); b.textContent = cur ? D.onText : D.icon; }
    b.onclick = function(){ cur = !cur; paint(); if (o.sound) o.sound(); if (o.onChange) o.onChange(cur); };
    (o.parent || document.body).appendChild(b);
    var home = b.style.right;
    return { on:function(){ return cur; }, set:function(v){ cur = !!v; paint(); },
      show:function(v){ b.classList.toggle('off', !v); }, place:function(r){ b.style.right = r == null ? home : r; }, el:b };
  }
  window.CamSwitch = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
