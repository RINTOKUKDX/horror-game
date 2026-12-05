// 照準の調整（AimTunePanel）
// 射撃シーン（ShootScene）の数値を、表で見て −／＋ で変える画面。変えた値は ShootScene が端末に覚える。
// 項目の並びは ShootScene.tune.list（名前・説明・刻み・範囲）から作る（無ければ古い AimGame.tune）。
//
//   AimTunePanel.open({ parent:要素, onClose:function(){}, onChange:function(){}, trial:{ …AimTrial.open へ渡す … } })
//   部品 AimTrial（照準の試し打ち）が読み込まれていれば「試し打ち」ボタンを出す（無ければ出さない。消しても本体は変わらない）
(function(){
  var VERSION = '2.0.0';
  var css = ''
    + '.at-back{position:absolute;inset:0;z-index:85;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .3s ease;}'
    + '.at-back.on{opacity:1;}'
    + '.at-panel{width:min(680px,calc(100% - 20px));height:calc(100% - 20px);display:flex;flex-direction:column;background:#120e0b;border:1px solid #6b5a3a;border-radius:6px;color:#e8e2da;font-family:"Noto Serif JP","Yu Mincho",serif;}'
    + '.at-top{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid #3a3020;}'
    + '.at-top b{flex:1;font-weight:normal;font-size:15px;color:#c7b07c;}'
    + '.at-btn{font:inherit;font-size:13px;padding:6px 12px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;}'
    + '.at-body{flex:1;overflow-y:auto;padding:6px 12px 12px;-webkit-overflow-scrolling:touch;}'
    + '.at-h{font-size:13px;color:#c7b07c;margin:12px 0 4px;letter-spacing:.1em;}'
    + '.at-t{width:100%;border-collapse:collapse;font-size:13px;}'
    + '.at-t td{border-bottom:1px solid rgba(199,176,124,.15);padding:5px 4px;text-align:left;}'
    + '.at-v{white-space:nowrap;text-align:right!important;}'
    + '.at-v button{font:inherit;width:32px;height:30px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;}'
    + '.at-v span{display:inline-block;min-width:4.6em;text-align:center;color:#f3e3bd;font-size:15px;}'
    + '.at-v span.ch{color:#ffcf6b;}'
    + '.at-ex{font-size:11px;color:#928b82;}'
    + '.at-note{font-size:12px;color:#928b82;line-height:1.7;margin-top:10px;}';
  function inject(){ if (document.getElementById('at-css')) return; var s = document.createElement('style'); s.id = 'at-css'; s.textContent = css; document.head.appendChild(s); }
  function h(tag, cls, txt){ var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function fmt(it, v){ var x = Math.round(v*it.scale*100)/100; return x + it.unit; }

  function open(o){
    inject(); o = o || {};
    var T = (window.ShootScene && ShootScene.tune) || (window.AimGame && AimGame.tune); if (!T) return { close:function(){} };
    var back = h('div', 'at-back'), panel = h('div', 'at-panel'), top = h('div', 'at-top'), body = h('div', 'at-body');
    var rs = h('button', 'at-btn', '初めに戻す'), cl = h('button', 'at-btn', '閉じる');
    top.appendChild(h('b', '', '照準・反動の調整'));
    if (window.AimTrial){ var tr = h('button', 'at-btn', '試し打ち'); tr.onclick = function(){ AimTrial.open(Object.assign({ parent:o.parent || document.body, onClose:render }, o.trial || {})); }; top.appendChild(tr); }
    top.appendChild(rs); top.appendChild(cl);
    panel.appendChild(top); panel.appendChild(body); back.appendChild(panel); (o.parent || document.body).appendChild(back);
    requestAnimationFrame(function(){ back.classList.add('on'); });

    function render(){
      var keep = body.scrollTop; body.innerHTML = ''; var group = null, t = null;
      T.list.forEach(function(it){
        if (it.group !== group){ group = it.group; body.appendChild(h('div', 'at-h', group)); t = h('table', 'at-t'); body.appendChild(t); }
        var r = h('tr'), n = h('td'), v = T.get(it.key);
        n.appendChild(document.createTextNode(it.name)); if (it.ex) n.appendChild(h('div', 'at-ex', it.ex)); r.appendChild(n);
        var c = h('td', 'at-v'), a = h('button', '', '−'), s = h('span', T.changed(it.key) ? 'ch' : '', fmt(it, v)), b = h('button', '', '＋');
        a.onclick = function(){ T.set(it.key, Math.max(it.min, T.get(it.key) - it.step)); render(); if (o.onChange) o.onChange(); };
        b.onclick = function(){ T.set(it.key, Math.min(it.max, T.get(it.key) + it.step)); render(); if (o.onChange) o.onChange(); };
        c.appendChild(a); c.appendChild(s); c.appendChild(b); r.appendChild(c); t.appendChild(r);
      });
      body.appendChild(h('div', 'at-note', '黄色の数字は、初めの値から変えた項目です。「技能が低い時／高い時」は技能0%と100%の値で、その間は「技能の効き方」に合わせてつながります（1＝まっすぐ、大きいほど技能が高くないと楽にならない）。次に撃つ時から反映されます。「試し打ち」で、銃と技能の値を選んでその場で確かめられます。'));
      body.scrollTop = keep;
    }
    function close(){ back.classList.remove('on'); setTimeout(function(){ back.remove(); }, 320); if (o.onClose) o.onClose(); }
    cl.onclick = close; rs.onclick = function(){ T.reset(); render(); };
    render();
    return { close:close };
  }
  window.AimTunePanel = { VERSION:VERSION, open:open };
})();
