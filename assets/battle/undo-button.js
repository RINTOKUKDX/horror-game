// 戻すボタン（UndoButton）  左下に出す「↶ 戻す」。押された、を伝えるだけ（何を戻すかは手番の部品 BattleTurns）。
//   出るのも消えるのもフェード。
//   var ub = UndoButton.create({ parent:舞台の要素, press:function(){ bt.undo(); } });
//   ub.set(出すか, 戻せる数)   ub.dispose()
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = { fade: .2, left: 12, bottom: 12, z: 32 };
  var css = '.ub-btn{position:absolute;font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;font-size:14px;letter-spacing:.1em;color:#f3d98c;padding:7px 16px 7px 14px;'
    + 'background:rgba(27,22,16,.92);border:1px solid #c9a95c;border-radius:20px;box-shadow:0 2px 8px rgba(0,0,0,.6);opacity:0;pointer-events:none;transition:opacity var(--f) ease;-webkit-tap-highlight-color:transparent;user-select:none;}'
    + '.ub-btn.on{opacity:1;pointer-events:auto;}.ub-btn:active{background:rgba(70,55,30,.95);}.ub-btn small{font-size:11px;opacity:.75;margin-left:4px;}';
  function inject(){ if (document.getElementById('ub-css')) return; var s = document.createElement('style'); s.id = 'ub-css'; s.textContent = css; document.head.appendChild(s); }
  function create(o){
    inject(); o = o || {}; var D = Object.assign({}, DEFAULTS, o.opt || {}), parent = o.parent || document.body;
    var el = document.createElement('div'); el.className = 'ub-btn'; el.style.cssText += 'left:' + D.left + 'px;bottom:' + D.bottom + 'px;z-index:' + D.z + ';';
    el.style.setProperty('--f', D.fade + 's'); el.innerHTML = '↶ 戻す';
    el.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); });
    el.addEventListener('click', function(ev){ ev.stopPropagation(); if (el.classList.contains('on') && o.press) o.press(); });
    parent.appendChild(el);
    function set(on, n){ el.innerHTML = '↶ 戻す' + (n > 1 ? '<small>（' + n + '）</small>' : ''); el.classList.toggle('on', !!on); }
    return { set:set, dispose:function(){ el.remove(); } };
  }
  window.UndoButton = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
