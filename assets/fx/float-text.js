// 浮かぶ文字（FloatText）
// ・字幕：画面の上に文をフェードで出して、少し置いてフェードで消す（メッセージ窓の代わり）
// ・数字：キャラの頭上にダメージなどの数字を出して、上へ浮かびながら消す
// ページからは「ここに出して」だけを頼む。中身は触らない。
//
//   FloatText.caption(親要素, '怨霊 が現れた！')
//   FloatText.pop(親要素, x, y, '5', { crit:true })   x,y は親要素の中の位置(px)。crit で金色に光る
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = {
    capIn: .35,       // 字幕が出る時間(秒)
    capHold: 2.2,     // 字幕を置いておく時間(秒)。文が長いと少し延びる
    capOut: .6,       // 字幕が消える時間(秒)
    capTop: '7%',     // 字幕の高さ（親要素の上から）
    capSize: 'clamp(15px,4.6vmin,24px)',
    popRise: 46,      // 数字が浮かぶ高さ(px)
    popTime: 1.3,     // 数字が消えるまで(秒)
    popSize: 'clamp(22px,7vmin,40px)'
  };
  var css = ''
    + '.ft-cap{position:absolute;left:50%;transform:translate(-50%,-6px);z-index:30;pointer-events:none;max-width:86%;text-align:center;white-space:pre-wrap;'
    + 'color:#f3ead6;letter-spacing:.08em;line-height:1.55;padding:.35em 1.4em;font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;'
    + 'text-shadow:0 0 6px #000,0 0 3px #000,0 2px 4px #000;background:radial-gradient(ellipse at center,rgba(0,0,0,.55),rgba(0,0,0,0) 72%);opacity:0;transition:opacity var(--fi) ease,transform var(--fi) ease;}'
    + '.ft-cap.on{opacity:1;transform:translate(-50%,0);}'
    + '.ft-cap.off{opacity:0;transition:opacity var(--fo) ease;}'
    + '.ft-pop{position:absolute;z-index:31;pointer-events:none;transform:translate(-50%,-50%);font-weight:bold;font-family:"DejaVu Serif",Georgia,serif;color:#ffd9cf;'
    + 'text-shadow:0 0 4px #000,0 0 2px #000,0 0 10px rgba(200,20,20,.9);animation:ft-pop var(--pt) ease-out forwards;}'
    + '.ft-pop.crit{color:#fff2b8;text-shadow:0 0 4px #000,0 0 12px #e6c877,0 0 24px rgba(255,200,80,.95);}'
    + '.ft-pop.miss{color:#d8dde4;font-style:italic;letter-spacing:.08em;text-shadow:0 0 4px #000,0 0 2px #000,0 0 10px rgba(120,140,170,.8);}'
    + '.ft-pop small{display:block;font-size:.42em;letter-spacing:.2em;text-align:center;}'
    + '@keyframes ft-pop{0%{opacity:0;margin-top:6px;scale:.6}15%{opacity:1;margin-top:0;scale:1.15}30%{scale:1}70%{opacity:1}100%{opacity:0;margin-top:calc(var(--pr)*-1)}}';
  function inject(){ if (document.getElementById('ft-css')) return; var s = document.createElement('style'); s.id = 'ft-css'; s.textContent = css; document.head.appendChild(s); }

  var caps = new WeakMap();
  function caption(parent, text, opt){
    inject(); opt = opt || {};
    var old = caps.get(parent);
    if (old){ clearTimeout(old.t1); clearTimeout(old.t2); old.el.remove(); }
    if (!text) return;
    var el = document.createElement('div'); el.className = 'ft-cap'; el.textContent = text;
    el.style.top = DEFAULTS.capTop; el.style.fontSize = DEFAULTS.capSize;
    el.style.setProperty('--fi', DEFAULTS.capIn+'s'); el.style.setProperty('--fo', DEFAULTS.capOut+'s');
    parent.appendChild(el);
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ el.classList.add('on'); }); });
    var hold = opt.hold != null ? opt.hold : DEFAULTS.capHold + Math.min(2.5, text.length*0.04);
    var rec = { el:el };
    rec.t1 = setTimeout(function(){ el.classList.add('off'); rec.t2 = setTimeout(function(){ el.remove(); if (caps.get(parent)===rec) caps.delete(parent); }, DEFAULTS.capOut*1000); }, (DEFAULTS.capIn + hold)*1000);
    caps.set(parent, rec);
  }
  function pop(parent, x, y, text, opt){
    inject(); opt = opt || {};
    var el = document.createElement('div'); el.className = 'ft-pop' + (opt.crit ? ' crit' : '') + (opt.miss ? ' miss' : '');   // miss＝外れ（灰色の斜体）
    el.innerHTML = String(text) + (opt.note ? '<small>'+opt.note+'</small>' : '');
    el.style.left = x+'px'; el.style.top = y+'px'; el.style.fontSize = DEFAULTS.popSize;
    el.style.setProperty('--pt', DEFAULTS.popTime+'s'); el.style.setProperty('--pr', DEFAULTS.popRise+'px');
    parent.appendChild(el);
    setTimeout(function(){ el.remove(); }, DEFAULTS.popTime*1000 + 50);
  }
  window.FloatText = { VERSION:VERSION, DEFAULTS:DEFAULTS, caption:caption, pop:pop };
})();
