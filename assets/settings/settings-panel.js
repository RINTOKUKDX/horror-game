// 設定パネル部品（SettingsPanel）
// ⚙ボタンで開く設定の窓。中は項目ごとのアコーディオン（「光源 △」「動き △」…）で、一つ開くと他は閉じる。
// 値はこの部品が覚えておく（localStorage）。ページ側は「変わったら教えて」「この値をください」だけ。
//
// 使い方（ページ側）
//   <script src="../assets/settings/settings-panel.js"></script>
//   var sp = SettingsPanel.create({
//     key:'board3dSettings',               // 覚えておく名前
//     button:{ left:'8px', top:'26px' },    // ⚙ボタンの位置（省略で左上）
//     sections:[ { id:'light', title:'光源', items:[
//       { key:'exposure', label:'全体の明るさ', min:.5, max:2.5, step:.05, value:1.35 }, ... ] } ],
//     onChange:function(key, value){ ... }  // 動かすたびに呼ばれる。開いた時にも今の値で一度ずつ呼ばれる
//   });
//   sp.get('exposure')  sp.open()  sp.close()  sp.reset()
//   ボタンの項目：{ type:'button', key:'map', label:'マップ：埠頭' } → 押すと onAction(key) が呼ばれる。sp.setLabel(key, '文字') で表示を変える
//   onAction が true を返すと、設定の窓を閉じる
//   onClose:function(){ ... }  設定の窓を閉じた時に呼ばれる（省略可）
(function(){
  var VERSION = '1.3.0';
  var DEFAULTS = { fade:.25, width:'min(46vw, 360px)' };

  var css = '\
.spBtn{position:fixed;z-index:60;font:inherit;font-size:13px;padding:5px 10px;background:rgba(18,15,14,.85);color:#c7b07c;border:1px solid #c7b07c;border-radius:4px}\
.spWrap{position:fixed;inset:0;z-index:61;opacity:0;pointer-events:none;transition:opacity .25s ease}\
.spWrap.on{opacity:1;pointer-events:auto}\
.spBack{position:absolute;inset:0;background:transparent}\
.spWrap.hide{opacity:0}\
.spBox{position:absolute;left:8px;top:8px;bottom:8px;display:flex;flex-direction:column;background:rgba(16,13,12,.96);border:1px solid #c7b07c;border-radius:6px;color:#e8e2da;\
 transform:translateX(-12px);transition:transform .25s ease;font-family:inherit}\
.spWrap.on .spBox{transform:none}\
.spHead{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border-bottom:1px solid #4a3f33;color:#c7b07c;font-size:15px}\
.spHead button{font:inherit;font-size:13px;background:none;color:#c7b07c;border:1px solid #4a3f33;border-radius:4px;padding:3px 10px}\
.spList{flex:1;overflow-y:auto;padding:4px 0}\
.spSec{border-bottom:1px solid #2e2620}\
.spTitle{display:flex;justify-content:space-between;align-items:center;width:100%;font:inherit;font-size:14px;background:none;color:#e8e2da;border:0;padding:9px 12px;text-align:left}\
.spTitle i{font-style:normal;color:#c7b07c;transition:transform .25s ease;display:inline-block}\
.spSec.open .spTitle i{transform:rotate(180deg)}\
.spBody{overflow:hidden;max-height:0;transition:max-height .3s ease}\
.spRow{padding:4px 12px 6px}\
.spRow .l{display:flex;justify-content:space-between;font-size:12px;color:#cfc6b8}\
.spRow .l b{font-weight:normal;color:#c7b07c;min-width:3em;text-align:right}\
.spRow input{touch-action:none;width:100%;accent-color:#c7b07c;margin:2px 0 0}\
.spAct{display:block;width:calc(100% - 24px);margin:4px 12px;font:inherit;font-size:13px;text-align:left;background:#1d1712;color:#e8e2da;border:1px solid #4a3f33;border-radius:4px;padding:7px 10px}\
.spAct:active{border-color:#c7b07c}\
.spReset{margin:4px 12px 10px;font:inherit;font-size:12px;background:none;color:#928b82;border:1px solid #4a3f33;border-radius:4px;padding:3px 10px}';

  function create(opt){
    if (!document.getElementById('spCss')){ var st = document.createElement('style'); st.id = 'spCss'; st.textContent = css; document.head.appendChild(st); }
    var saved = {}; try { saved = JSON.parse(localStorage.getItem(opt.key) || '{}') || {}; } catch(_){ saved = {}; }
    if(opt.part&&window.GameParts)saved=Object.assign({},GameParts.data(opt.part).values,saved);
    var vals = {}, inputs = {}, items = {}, acts = {}, onChange = opt.onChange || function(){}, onAction = opt.onAction || function(){};
    function save(){
      if(opt.part==='battle'&&window.LookSettings)LookSettings.set({film:vals.film,vignette:vals.vignette});
      try { localStorage.setItem(opt.key, JSON.stringify(vals)); } catch(_){} }
    function fmt(it, v){ return it.fmt ? it.fmt(v) : (Math.round(v*100)/100).toString(); }

    var btn = document.createElement('button'); btn.className = 'spBtn'; btn.textContent = '⚙ 設定';
    var bp = opt.button || {}; btn.style.left = bp.left || '8px'; btn.style.top = bp.top || '26px';
    if (bp.right){ btn.style.left = 'auto'; btn.style.right = bp.right; } if (bp.bottom){ btn.style.top = 'auto'; btn.style.bottom = bp.bottom; }
    var wrap = document.createElement('div'); wrap.className = 'spWrap';
    wrap.innerHTML = '<div class="spBack"></div><div class="spBox"><div class="spHead"><span>設定</span><button>閉じる</button></div><div class="spList"></div></div>';
    var box = wrap.querySelector('.spBox'), list = wrap.querySelector('.spList'); box.style.width = opt.width || DEFAULTS.width;
    document.body.appendChild(btn); document.body.appendChild(wrap);

    var secs = [];
    function openSec(sec){   // 一つ開いたら他は閉じる
      secs.forEach(function(s){ var on = s===sec && !s.el.classList.contains('open');
        s.el.classList.toggle('open', on); s.body.style.maxHeight = on ? (s.body.scrollHeight + 'px') : '0'; });
    }
    (opt.sections || []).forEach(function(S){
      var el = document.createElement('div'); el.className = 'spSec';
      var t = document.createElement('button'); t.className = 'spTitle'; t.innerHTML = '<span></span><i>△</i>'; t.firstChild.textContent = S.title;
      var body = document.createElement('div'); body.className = 'spBody';
      el.appendChild(t); el.appendChild(body); list.appendChild(el);
      var sec = { el:el, body:body }; secs.push(sec); t.onclick = function(){ openSec(sec); };
      var hasRange = false;
      S.items.forEach(function(it){
        if (it.type === 'button'){
          var b = document.createElement('button'); b.className = 'spAct'; b.textContent = it.label; acts[it.key] = b;
          b.onclick = function(){ if (onAction(it.key) === true) close(); };
          body.appendChild(b); return;
        }
        hasRange = true;
        items[it.key] = it;
        var v = it.source ?? (saved[it.key] != null ? +saved[it.key] : it.value); vals[it.key] = v;
        var row = document.createElement('div'); row.className = 'spRow';
        row.innerHTML = '<div class="l"><span></span><b></b></div><input type="range">';
        row.querySelector('span').textContent = it.label;
        var out = row.querySelector('b'), inp = row.querySelector('input');
        inp.min = it.min; inp.max = it.max; inp.step = it.step || .01; inp.value = v; out.textContent = fmt(it, v);
        // なぞっている間は設定画面ごと消して、盤を全部見えるようにする（指を離すと戻る）
        inp.addEventListener('pointerdown', function(){ wrap.classList.add('hide');
          function up(){ wrap.classList.remove('hide'); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }
          window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); });
        inp.oninput = function(){ var x = +inp.value; vals[it.key] = x; out.textContent = fmt(it, x); onChange(it.key, x); save(); };
        inputs[it.key] = { inp:inp, out:out };
        body.appendChild(row);
      });
      if (hasRange){
        var rs = document.createElement('button'); rs.className = 'spReset'; rs.textContent = 'この項目を元に戻す';
        rs.onclick = function(){ S.items.forEach(function(it){ if (it.type !== 'button') set(it.key, it.value); }); save(); };
        body.appendChild(rs);
      }
    });
    function set(k, v){ var it = items[k]; if (!it) return; vals[k] = v; var I = inputs[k]; I.inp.value = v; I.out.textContent = fmt(it, v); onChange(k, v); }
    function open(){ wrap.classList.add('on'); }
    function close(){ var was = wrap.classList.contains('on'); wrap.classList.remove('on'); if (was && opt.onClose) opt.onClose(); }
    btn.onclick = open; wrap.querySelector('.spBack').onclick = close; wrap.querySelector('.spHead button').onclick = close;
    Object.keys(vals).forEach(function(k){ onChange(k, vals[k]); });   // 覚えていた値をページへ伝える
    return { open:open, close:close,      get:function(k){ return vals[k]; }, set:function(k, v){ set(k, v); save(); },
      reset:function(){ Object.keys(items).forEach(function(k){ set(k, items[k].value); }); save(); }, button:btn,
      setLabel:function(k, t){ if (acts[k]) acts[k].textContent = t; } };
  }
  window.SettingsPanel = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
