// 移動時のダメージ計算（MoveRulesPanel）
// 移動のルール（MoveRules）の数値を、表で見て −／＋ で変える画面。変えた値は MoveRules が端末に覚える。
//
//   MoveRulesPanel.open({ parent:要素, onClose:function(){} })
(function(){
  var VERSION = '1.1.0';
  var css = ''
    + '.mr-back{position:absolute;inset:0;z-index:85;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .3s ease;}'
    + '.mr-back.on{opacity:1;}'
    + '.mr-panel{width:min(680px,calc(100% - 20px));height:calc(100% - 20px);display:flex;flex-direction:column;background:#120e0b;border:1px solid #6b5a3a;border-radius:6px;color:#e8e2da;font-family:"Noto Serif JP","Yu Mincho",serif;}'
    + '.mr-top{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid #3a3020;}'
    + '.mr-top b{flex:1;font-weight:normal;font-size:15px;color:#c7b07c;}'
    + '.mr-btn{font:inherit;font-size:13px;padding:6px 12px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;}'
    + '.mr-body{flex:1;overflow-y:auto;padding:6px 12px 12px;-webkit-overflow-scrolling:touch;}'
    + '.mr-h{font-size:13px;color:#c7b07c;margin:10px 0 4px;letter-spacing:.1em;}'
    + '.mr-t{width:100%;border-collapse:collapse;font-size:13px;}'
    + '.mr-t td,.mr-t th{border-bottom:1px solid rgba(199,176,124,.15);padding:5px 4px;text-align:left;}'
    + '.mr-t th{font-weight:normal;color:#928b82;font-size:11px;}'
    + '.mr-v{white-space:nowrap;text-align:right!important;}'
    + '.mr-v button{font:inherit;width:32px;height:30px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;}'
    + '.mr-v span{display:inline-block;min-width:3.4em;text-align:center;color:#f3e3bd;font-size:15px;}'
    + '.mr-ex{font-size:11px;color:#928b82;}'
    + '.mr-note{font-size:12px;color:#928b82;line-height:1.7;margin-top:8px;}';
  function inject(){ if (document.getElementById('mr-css')) return; var s = document.createElement('style'); s.id = 'mr-css'; s.textContent = css; document.head.appendChild(s); }
  function h(tag, cls, txt){ var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  // 表の行：key・名前・例・単位・増やす幅・下限
  var MOVE = [
    { key:'step', name:'平らな1マス', unit:'P' },
    { key:'diag', name:'斜めの2回目ごと', ex:'斜めは1P→2P→1P…と交互。範囲が円に近くなる', unit:'P' },
    { key:'up1', name:'1段よじ登る', ex:'移動のPに足す', unit:'P' },
    { key:'upN', name:'2段目から1段ごと', ex:'例：3段登る＝1＋1＋1', unit:'P' },
    { key:'climbRoll', name:'登攀を振る高さ', ex:'これ以上を一度に登る時はダイス。成功＝登る分のPが半分、失敗＝登れない', unit:'段', min:2 },
    { key:'jumpFree', name:'飛び降りてもタダ・安全な高さ', unit:'段', min:0 },
    { key:'down1', name:'よじ降りる：1段', unit:'P' },
    { key:'down2', name:'よじ降りる：2段', unit:'P' },
    { key:'downN', name:'よじ降りる：3段目から1段ごと', unit:'P' }
  ];

  function open(o){
    inject(); o = o || {};
    var back = h('div', 'mr-back'), panel = h('div', 'mr-panel'), top = h('div', 'mr-top'), body = h('div', 'mr-body');
    var rs = h('button', 'mr-btn', '初めに戻す'), cl = h('button', 'mr-btn', '閉じる');
    top.appendChild(h('b', '', '移動時のダメージ計算')); top.appendChild(rs); top.appendChild(cl);
    panel.appendChild(top); panel.appendChild(body); back.appendChild(panel); (o.parent || document.body).appendChild(back);
    requestAnimationFrame(function(){ back.classList.add('on'); });

    function val(cell, text, minus, plus){
      var v = h('td', 'mr-v'), a = h('button', '', '−'), s = h('span', '', text), b = h('button', '', '＋');
      a.onclick = function(){ minus(); render(); }; b.onclick = function(){ plus(); render(); };
      v.appendChild(a); v.appendChild(s); v.appendChild(b); cell.appendChild(v);
    }
    function render(){
      var R = MoveRules.get(); body.innerHTML = '';
      body.appendChild(h('div', 'mr-h', '移動にかかる行動P'));
      var t = h('table', 'mr-t'), tr = h('tr'); ['動き', '', '数値'].forEach(function(x){ tr.appendChild(h('th', '', x)); }); t.appendChild(tr);
      MOVE.forEach(function(m){
        var r = h('tr'), n = h('td'); n.appendChild(document.createTextNode(m.name)); if (m.ex){ n.appendChild(h('div', 'mr-ex', m.ex)); }
        r.appendChild(n); r.appendChild(h('td'));
        val(r, R[m.key] + m.unit, function(){ MoveRules.set(m.key, Math.max(m.min != null ? m.min : 0, R[m.key] - 1)); }, function(){ MoveRules.set(m.key, R[m.key] + 1); });
        t.appendChild(r);
      });
      body.appendChild(t);

      body.appendChild(h('div', 'mr-h', '登る・降りるの合計（今の数値で計算）'));
      var t3 = h('table', 'mr-t'), hr = h('tr'); ['高さ', '登る', 'よじ降りる', '飛び降りる'].forEach(function(x){ hr.appendChild(h('th', '', x)); }); t3.appendChild(hr);
      for (var d=1; d<=5; d++){
        var r3 = h('tr'), F = MoveRules.fallOf(d);
        [d+'段', (R.step + MoveRules.upCost(d))+'P', d > R.jumpFree ? (R.step + MoveRules.downCost(d))+'P' : '—', d > R.jumpFree ? R.step+'P・'+F.chance+'%で'+F.dmg+'ダメージ' : R.step+'P・安全']
          .forEach(function(x){ r3.appendChild(h('td', '', x)); });
        t3.appendChild(r3);
      }
      body.appendChild(t3);

      body.appendChild(h('div', 'mr-h', '飛び降りのダメージ'));
      var t2 = h('table', 'mr-t'), tr2 = h('tr'); ['高さ', 'ダメージを受ける確率', 'ダメージ'].forEach(function(x){ tr2.appendChild(h('th', '', x)); }); t2.appendChild(tr2);
      Object.keys(R.fall).map(Number).sort(function(a, b){ return a-b; }).forEach(function(k){
        var F = R.fall[k], r = h('tr'); r.appendChild(h('td', '', k + '段' + (k===5 ? '以上' : '')));
        val(r, F.chance + '%', function(){ MoveRules.set('fall.'+k+'.chance', Math.max(0, F.chance - 5)); }, function(){ MoveRules.set('fall.'+k+'.chance', Math.min(100, F.chance + 5)); });
        var i = MoveRules.DICE.indexOf(F.dmg); if (i < 0) i = 0;
        val(r, F.dmg, function(){ MoveRules.set('fall.'+k+'.dmg', MoveRules.DICE[Math.max(0, i-1)]); }, function(){ MoveRules.set('fall.'+k+'.dmg', MoveRules.DICE[Math.min(MoveRules.DICE.length-1, i+1)]); });
        t2.appendChild(r);
      });
      body.appendChild(t2);
      body.appendChild(h('div', 'mr-note', '飛び降りるか、よじ降りるかは、移動を選んだ時の下のボタンで切り替えます。射線は1段の物なら通り、2段以上でさえぎられます。'));
      if (o.onChange) o.onChange();
    }
    function close(){ back.classList.remove('on'); setTimeout(function(){ back.remove(); }, 320); if (o.onClose) o.onClose(); }
    cl.onclick = close; rs.onclick = function(){ MoveRules.reset(); render(); };
    render();
    return { close:close };
  }
  window.MoveRulesPanel = { VERSION:VERSION, open:open };
})();
