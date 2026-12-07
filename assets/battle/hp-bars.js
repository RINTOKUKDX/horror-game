// 敵のHPバー（HpBars）
// 敵の頭の上に細いHPバーを出す部品。撃たれて減った分はしばらく白く残り、すっと縮む。倒れたらフェードで消える。
// 位置はページが教える（pos：キャラの画面上の位置）。数字は出さない。
//
//   var hb = HpBars.create({ parent:stage, pos:function(id, 高さ){ return { x, y } | null }, head:function(u){ return 頭の高さ } });
//   hb.sync(units)    いる敵とHPを合わせる（HPが変わった時に呼ぶ。減っていれば白く残す）
//   hb.show(on)       全部出す・隠す（フェード）
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    w:56, h:6, up:12,        // バーの幅・高さ(px)・頭からの上げ(px)
    hold:450, shrink:.6,     // 白く残す時間(ミリ秒)・縮む速さ(秒)
    fade:.3                  // 出入りのフェード(秒)
  };
  var css = '.hbWrap{position:absolute;inset:0;pointer-events:none;z-index:20;transition:opacity .3s ease}'
    + '.hbWrap.off{opacity:0}'
    + '.hb{position:absolute;left:0;top:0;width:56px;height:6px;margin-left:-28px;background:rgba(0,0,0,.65);border:1px solid rgba(0,0,0,.85);border-radius:2px;opacity:0;transition:opacity .3s ease;box-shadow:0 0 3px rgba(0,0,0,.6)}'
    + '.hb.on{opacity:1}'
    + '.hb i{position:absolute;left:0;top:0;bottom:0;border-radius:1px}'
    + '.hb .tr{background:#f2e6d0;transition:width .6s ease}'
    + '.hb .hp{background:linear-gradient(#e0584a,#a3271c)}';
  function create(o){
    var D = Object.assign({}, DEFAULTS, o.opt || {});
    if (!document.getElementById('hbCss')){ var st = document.createElement('style'); st.id = 'hbCss'; st.textContent = css; document.head.appendChild(st); }
    var wrap = document.createElement('div'); wrap.className = 'hbWrap'; o.parent.appendChild(wrap);
    var bars = {}, raf = 0;
    function make(u){
      var el = document.createElement('div'); el.className = 'hb'; el.style.width = D.w + 'px'; el.style.height = D.h + 'px'; el.style.marginLeft = (-D.w/2) + 'px';
      el.innerHTML = '<i class="tr"></i><i class="hp"></i>'; wrap.appendChild(el);
      var b = { el:el, tr:el.querySelector('.tr'), hp:el.querySelector('.hp'), u:u, last:null, t:0 };
      requestAnimationFrame(function(){ el.classList.add('on'); });
      return b;
    }
    function drop(id){ var b = bars[id]; if (!b) return; delete bars[id]; b.el.classList.remove('on'); setTimeout(function(){ b.el.remove(); }, D.fade*1000 + 50); }
    function sync(units){
      var seen = {};
      (units || []).forEach(function(u){
        if (u.side !== 'enemy' || u.hp <= 0) return;
        seen[u.id] = 1; var b = bars[u.id] || (bars[u.id] = make(u)); b.u = u;
        var r = Math.max(0, Math.min(1, u.hp/(u.hpMax || u.hp || 1))) * 100;
        if (b.last == null){ b.hp.style.width = r + '%'; b.tr.style.transition = 'none'; b.tr.style.width = r + '%'; }
        else if (r < b.last){ b.hp.style.width = r + '%'; clearTimeout(b.t); b.t = setTimeout(function(){ b.tr.style.transition = 'width ' + D.shrink + 's ease'; b.tr.style.width = r + '%'; }, D.hold); }   // 減った分は白く残してから縮む
        else { b.hp.style.width = r + '%'; b.tr.style.transition = 'none'; b.tr.style.width = r + '%'; }
        b.last = r;
      });
      Object.keys(bars).forEach(function(id){ if (!seen[id]) drop(id); });
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function loop(){
      raf = Object.keys(bars).length ? requestAnimationFrame(loop) : 0;
      Object.keys(bars).forEach(function(id){
        var b = bars[id], p = o.pos(id, o.head ? o.head(b.u) : 1.9);
        if (!p){ b.el.style.visibility = 'hidden'; return; }
        b.el.style.visibility = ''; b.el.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y - D.up) + 'px)';
      });
    }
    return { sync:sync, show:function(on){ wrap.classList.toggle('off', !on); }, el:wrap };
  }
  window.HpBars = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
