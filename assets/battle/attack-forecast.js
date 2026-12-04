// 攻撃の見通し（AttackForecast）  狙う敵を選んだあと、ダイスの前に出すパネル。
//   「今の位置から攻撃すると何%で当たり、1発で何〜何のダメージか」を数字で見せる。
//   計算（calc）と見せる（show）を持つ。ダイス・盤・手番は知らない（ページ側が値を渡すだけ）。
//   装甲の見当（EnemyLore）が分かっていれば、それを引いた幅にする。分からなければ「装甲 ？？？」と書いて素のダメージ。
//
// 使い方（ページ側）
//   var fc = AttackForecast.create({ parent:舞台の要素 });
//   var v = fc.calc({ rate:55, dmg:'1D10', n:3, armor:[4, 7] | null });   → { rate, min, max, totMin, totMax }
//   fc.show({ actor:'探索者A', target:'狂信者A', skill:'拳銃', n:3, rate:55, notes:['遠い −10%'], dmg:'1D10', armor:[4,7]|null, study:false })
//   fc.hide()
// 数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = { fade: .22, width: 300, z: 31, left: 12, bottom: 54 };
  var css = '.fc-wrap{position:absolute;padding:8px 12px;font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;color:#efe2c2;'
    + 'background:linear-gradient(#1b1610f2,#0e0b08f2);border:1px solid #8a7140;border-radius:6px;box-shadow:0 3px 12px rgba(0,0,0,.75);opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity var(--f) ease,transform var(--f) ease;}'
    + '.fc-wrap.on{opacity:1;transform:none;}'
    + '.fc-head{display:flex;align-items:center;gap:6px;font-size:13px;}.fc-head .fc-arrow{color:#c9a95c;}.fc-head small{font-size:11px;opacity:.75;margin-left:4px;}'
    + '.fc-cols{display:flex;justify-content:space-around;margin-top:6px;text-align:center;gap:8px;}'
    + '.fc-l{font-size:11px;opacity:.8;}.fc-big{font-size:26px;color:#fff3c8;line-height:1.15;}.fc-big small{font-size:14px;}'
    + '.fc-n{font-size:10px;color:#d98a7c;}.fc-n.good{color:#9fc99a;}.fc-foot{margin-top:4px;font-size:11px;text-align:center;color:#f3d98c;}';
  function inject(){ if (document.getElementById('fc-css')) return; var s = document.createElement('style'); s.id = 'fc-css'; s.textContent = css; document.head.appendChild(s); }
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;' }[c]; }); }
  // '1D10+2' '1D3+1D4' の最小・最大
  function range(f){
    var lo = 0, hi = 0; String(f || '').toUpperCase().replace(/\s/g, '').replace(/-/g, '+-').split('+').forEach(function(p){
      if (!p) return; var m = p.match(/^(-?)(\d*)D(\d+)$/);
      if (m){ var n = (+m[2] || 1)*(m[1] ? -1 : 1); if (n > 0){ lo += n; hi += n*(+m[3]); } else { lo += n*(+m[3]); hi += n; } }
      else if (/^-?\d+$/.test(p)){ lo += +p; hi += +p; } });
    return [Math.max(0, lo), Math.max(0, hi)];
  }
  function calc(o){
    var g = range(o.dmg), a = o.armor, n = Math.max(1, o.n || 1);
    var min = a ? Math.max(0, g[0] - a[1]) : g[0], max = a ? Math.max(0, g[1] - a[0]) : g[1];
    return { rate:Math.max(1, Math.min(99, Math.round(o.rate))), min:min, max:max, totMin:min*n, totMax:max*n };
  }
  function create(o){
    inject(); o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {}), parent = o.parent || document.body;
    var el = document.createElement('div'); el.className = 'fc-wrap';
    el.style.cssText += 'left:' + D.left + 'px;bottom:' + D.bottom + 'px;width:' + D.width + 'px;z-index:' + D.z + ';';
    el.style.setProperty('--f', D.fade + 's'); parent.appendChild(el);
    function show(d){
      var v = calc(d), n = Math.max(1, d.n || 1), notes = (d.notes || []).map(function(t){ return '<span class="fc-n' + (/[+＋]/.test(t) ? ' good' : '') + '">' + esc(t) + '</span>'; }).join('　');
      var dmgCol = d.study ? '' : '<div><div class="fc-l">ダメージ' + (n > 1 ? '（1発）' : '') + '</div><div class="fc-big">' + (v.min === v.max ? v.min : v.min + '〜' + v.max) + '</div>'
        + '<div class="fc-l">' + esc(d.dmg) + '　' + (d.armor ? '装甲 ' + (d.armor[0] === d.armor[1] ? d.armor[0] : d.armor[0] + '〜' + d.armor[1]) + ' を引いた' : '装甲 ？？？') + '</div></div>';
      el.innerHTML = '<div class="fc-head">' + esc(d.actor) + '<small>' + esc(d.skill) + (n > 1 ? ' ×' + n : '') + '</small><span class="fc-arrow">▶</span>' + esc(d.target) + '</div>'
        + '<div class="fc-cols"><div><div class="fc-l">' + (d.study ? '成功する確率' : '当たる確率') + '</div><div class="fc-big">' + v.rate + '<small>%</small></div>' + (notes ? '<div>' + notes + '</div>' : '') + '</div>' + dmgCol + '</div>'
        + (!d.study && n > 1 ? '<div class="fc-foot">' + n + '発すべて当たれば ' + v.totMin + '〜' + v.totMax + '</div>' : '');
      void el.offsetWidth; el.classList.add('on');
    }
    function hide(){ el.classList.remove('on'); }
    return { show:show, hide:hide, calc:calc };
  }
  window.AttackForecast = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create, calc:calc, range:range };
})();
