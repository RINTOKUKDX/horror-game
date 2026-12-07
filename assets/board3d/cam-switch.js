// カメラの切り替え（CamSwitch）
// 右上の小さなボタン。押すたびに 手番 → 全体 → 真上 → 手番… と回る。今の見え方を絵と字で出す。選んだものは端末に覚える。
// カメラを動かすのはページ側（onChange で今の見え方を受け取る）。
//
//   var cs = CamSwitch.create({ parent:stage, right:'96px', top:'8px', onChange:function(mode){ … } });
//   cs.mode()          'turn' | 'all' | 'above'
//   cs.show(on)        ボタンを出す・隠す（フェード）
//   cs.set(mode)       見え方を決める（ページがマップごとの最初の見え方に戻す時。onChange は呼ばない）
//   cs.place(right)    右からの位置を変える（null で初めの位置）。技能表などにかぶらないように
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = {
    key: 'battle3dCamView',
    order: ['turn', 'all', 'above'],
    modes: { turn:{ icon:'👤', name:'手番' }, all:{ icon:'🗺', name:'全体' }, above:{ icon:'⬇', name:'真上' } }
  };
  var css = '.csw{position:fixed;z-index:60;font:inherit;font-size:13px;padding:5px 10px;background:rgba(18,15,14,.85);color:#ffe2a0;border:1px solid #c9a34a;border-radius:4px;'
    + 'box-shadow:0 0 6px rgba(201,163,74,.45);transition:opacity .3s ease,transform .08s,right .3s ease;white-space:nowrap;-webkit-user-select:none;user-select:none}'
    + '.csw.off{opacity:0;pointer-events:none}.csw:active{transform:scale(.94)}.csw i{font-style:normal;margin-right:4px}';
  function create(o){
    o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {});
    if (!document.getElementById('cswCss')){ var st = document.createElement('style'); st.id = 'cswCss'; st.textContent = css; document.head.appendChild(st); }
    var cur = 'turn'; try{ var s = localStorage.getItem(D.key); if (D.order.indexOf(s) >= 0) cur = s; }catch(_){}
    var b = document.createElement('button'); b.className = 'csw'; b.style.right = o.right || '96px'; b.style.top = o.top || '8px';
    function label(){ var m = D.modes[cur]; b.innerHTML = '<i>' + m.icon + '</i>' + m.name; }
    b.onclick = function(){
      cur = D.order[(D.order.indexOf(cur) + 1) % D.order.length]; label();
      try{ localStorage.setItem(D.key, cur); }catch(_){}
      if (o.sound) o.sound(); if (o.onChange) o.onChange(cur);
    };
    label(); (o.parent || document.body).appendChild(b);
    var home = b.style.right;
    function set(m){ if (D.order.indexOf(m) < 0) return; cur = m; label(); try{ localStorage.setItem(D.key, cur); }catch(_){} }
    return { set:set, mode:function(){ return cur; }, show:function(on){ b.classList.toggle('off', !on); }, place:function(r){ b.style.right = r == null ? home : r; }, el:b };
  }
  window.CamSwitch = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
