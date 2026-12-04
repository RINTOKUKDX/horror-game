// 敵の情報（EnemyInfo）  敵を押した時に右上に出すパネル。見せるだけの部品（何が分かっているかは EnemyLore、決めるのはページ側）
//   HP のバー（数字は出さず「無傷」「だいぶ弱っている」などの言葉）、装甲のバー（分からなければ ？？？、見当がつけば 4〜7 の幅）、
//   説明（神話技能に成功するまで ？？？）、分かっている武器（分からなければ ？？？）。出るのも消えるのもフェード。
//
// 使い方（ページ側）
//   var info = EnemyInfo.create({ parent:舞台の要素, onClose:function(){ … } });
//   info.show({ name, label（種類の一言）, state（'隠れる中' など）, hp:[今, 最大], armor:[下, 上] | null, armorMax:10,
//               desc:'説明' | null, weapons:[{ name, range }] })
//   info.hide()   info.shown() → true/false
// 数値は DEFAULTS に集約。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = {
    fade: .22, width: 290, z: 36,
    armorMax: 10,   // 装甲のバーの右端（これ以上は端に寄せる）
    hpWords: [ [1, '無傷'], [.7, '軽い傷'], [.4, '傷ついている'], [.15, 'だいぶ弱っている'], [0, '瀕死'] ]   // HP の割合がこの数以上ならこの言葉
  };
  var css = '.ei-wrap{position:absolute;right:12px;top:50px;padding:10px 12px 10px;font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;font-size:12px;color:#efe2c2;'
    + 'background:linear-gradient(#1b1610f2,#0e0b08f2);border:1px solid #8a7140;border-radius:6px;box-shadow:0 3px 12px rgba(0,0,0,.75);opacity:0;transform:translateX(10px);pointer-events:none;transition:opacity var(--f) ease,transform var(--f) ease;}'
    + '.ei-wrap.on{opacity:1;transform:none;pointer-events:auto;}'
    + '.ei-top{display:flex;gap:10px;align-items:center;}.ei-face{width:40px;height:40px;flex:none;border-radius:50%;border:2px solid #b8574a;background:radial-gradient(circle at 50% 40%,#3a2a24 0 26%,#7a3328 27% 45%,#1d1412 46%);}'
    + '.ei-name{font-size:15px;}.ei-sub{font-size:11px;opacity:.8;}.ei-state{color:#9fc99a;margin-left:6px;}'
    + '.ei-x{position:absolute;right:6px;top:4px;width:26px;height:26px;line-height:24px;text-align:center;font-size:16px;color:#c9a95c;cursor:pointer;}'
    + '.ei-row{margin-top:7px;display:flex;justify-content:space-between;}.ei-row b{font-weight:normal;color:#f3d98c;}'
    + '.ei-bar{height:8px;border-radius:4px;background:rgba(0,0,0,.6);position:relative;overflow:hidden;margin-top:2px;}.ei-bar i{position:absolute;top:0;bottom:0;border-radius:4px;transition:width .3s ease,left .3s ease;}'
    + '.ei-hp i{left:0;background:linear-gradient(#e46a5a,#a3271d);}'
    + '.ei-ar i{background:linear-gradient(#c8cdd2,#6c7378);}.ei-ar.unk i{left:0;width:100%;background:repeating-linear-gradient(45deg,#555 0 6px,#383838 6px 12px);}'
    + '.ei-scale{display:flex;justify-content:space-between;font-size:10px;opacity:.6;margin-top:1px;}'
    + '.ei-sec{font-size:11px;color:#c9a95c;margin:8px 0 2px;border-bottom:1px solid rgba(138,113,64,.4);}'
    + '.ei-desc{line-height:1.6;}.ei-unk{color:#a99c82;}.ei-note{font-size:10px;opacity:.75;}'
    + '.ei-w span{display:inline-block;font-size:11px;border:1px solid rgba(138,113,64,.7);border-radius:10px;padding:1px 8px;margin:2px 4px 0 0;}';
  function inject(){ if (document.getElementById('ei-css')) return; var s = document.createElement('style'); s.id = 'ei-css'; s.textContent = css; document.head.appendChild(s); }
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;' }[c]; }); }

  function create(o){
    inject(); o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {}), parent = o.parent || document.body;
    var el = document.createElement('div'); el.className = 'ei-wrap'; el.style.width = D.width + 'px'; el.style.zIndex = D.z; el.style.setProperty('--f', D.fade + 's');
    el.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); });
    parent.appendChild(el);
    var on = false;
    function hpWord(k){ for (var i=0;i<D.hpWords.length;i++) if (k >= D.hpWords[i][0] - 1e-9) return D.hpWords[i][1]; return D.hpWords[D.hpWords.length-1][1]; }
    function show(d){
      var hp = d.hp || [1, 1], k = Math.max(0, Math.min(1, hp[0] / Math.max(1, hp[1]))), am = d.armorMax || D.armorMax, a = d.armor;
      var ar = a ? '<div class="ei-row">装甲<b>' + (a[0] === a[1] ? a[0] : a[0] + '〜' + a[1] + ' くらい') + '</b></div><div class="ei-bar ei-ar"><i style="left:' + Math.min(100, a[0]/am*100) + '%;width:' + Math.max(3, Math.min(100, (a[1] - a[0])/am*100)) + '%"></i></div>'
          + '<div class="ei-scale"><span>柔らかい</span><span>硬い</span></div>'
        : '<div class="ei-row">装甲<b>？？？</b></div><div class="ei-bar ei-ar unk"><i></i></div><div class="ei-note">攻撃を当てるたびに見当がついていく</div>';
      var ws = d.weapons && d.weapons.length ? '<div class="ei-w">' + d.weapons.map(function(w){ return '<span>' + esc(w.name) + (w.range ? '（' + esc(w.range) + '）' : '') + '</span>'; }).join('') + '</div>' : '<div class="ei-unk">？？？</div>';
      el.innerHTML = '<div class="ei-x">×</div><div class="ei-top"><div class="ei-face"></div><div><div class="ei-name">' + esc(d.name) + '</div><div class="ei-sub">' + esc(d.label || '') + (d.state ? '<span class="ei-state">◆' + esc(d.state) + '</span>' : '') + '</div></div></div>'
        + '<div class="ei-row">HP<b>' + hpWord(k) + '</b></div><div class="ei-bar ei-hp"><i style="width:' + (k*100) + '%"></i></div>' + ar
        + '<div class="ei-sec">説明</div>' + (d.desc ? '<div class="ei-desc">' + esc(d.desc) + '</div>' : '<div class="ei-unk">？？？</div><div class="ei-note">クトゥルフ神話技能に成功すると分かる</div>')
        + '<div class="ei-sec">武器</div>' + ws;
      el.querySelector('.ei-x').onclick = function(){ hide(); if (o.onClose) o.onClose(); };
      void el.offsetWidth; el.classList.add('on'); on = true;
    }
    function hide(){ el.classList.remove('on'); on = false; }
    return { show:show, hide:hide, shown:function(){ return on; } };
  }
  window.EnemyInfo = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
