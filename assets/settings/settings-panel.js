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
(function(){
  var VERSION = '1.1.0';
  var DEFAULTS = { fade:.25, width:'min(46vw, 360px)' };

  var css = '\
.spBtn{position:fixed;z-index:60;font:inherit;font-size:13px;padding:5px 10px;background:rgba(18,15,14,.85);color:#c7b07c;border:1px solid #c7b07c;border-radius:4px}\
.spWrap{position:fixed;inset:0;z-index:61;opacity:0;pointer-events:none;transition:opacity .25s ease}\
.spWrap.on{opacity:1;pointer-events:auto}\
.spBack{position:absolute;inset:0;background:rgba(0,0,0,.35)}\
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
.spRow input{width:100%;accent-color:#c7b07c;margin:2px 0 0}\
.spBack,.spBox,.spHead,.spTitle,.spRow,.spReset{transition:opacity .2s ease,background-color .2s ease,border-color .2s ease}\
.spWrap.peek .spBack{opacity:0}\
.spWrap.peek .spBox{background-color:transparent;border-color:transparent}\
.spWrap.peek .spHead,.spWrap.peek .spTitle,.spWrap.peek .spReset,.spWrap.peek .spRow{opacity:0}\
.spWrap.peek .spRow.act{opacity:1;background:rgba(16,13,12,.82);border-radius:4px}\
.spReset{margin:4px 12px 10px;font:inherit;font-size:12px;background:none;color:#928b82;border:1px solid #4a3f33;border-radius:4px;padding:3px 10px}';

  function create(opt){
    if (!document.getElementById('spCss')){ var st = document.createElement('style'); st.id = 'spCss'; st.textContent = css; document.head.appendChild(st); }
    var saved = {}; try { saved = JSON.parse(localStorage.getItem(opt.key) || '{}') || {}; } catch(_){ saved = {}; }
    var vals = {}, inputs = {}, items = {}, onChange = opt.onChange || function(){};
    function save(){ try { localStorage.setItem(opt.key, JSON.stringify(vals)); } catch(_){} }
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
      S.items.forEach(function(it){
        items[it.key] = it;
        var v = saved[it.key] != null ? +saved[it.key] : it.value; vals[it.key] = v;
        var row = document.createElement('div'); row.className = 'spRow';
        row.innerHTML = '<div class="l"><span></span><b></b></div><input type="range">';
        row.querySelector('span').textContent = it.label;
        var out = row.querySelector('b'), inp = row.querySelector('input');
        inp.min = it.min; inp.max = it.max; inp.step = it.step || .01; inp.value = v; out.textContent = fmt(it, v);
        inp.oninput = function(){ var x = +inp.value; vals[it.key] = x; out.textContent = fmt(it, x); onChange(it.key, x); save(); };
        // なぞっている間は、そのバー以外を消して盤を見えるようにする（指を離すと戻る）
        function peek(on){ row.classList.toggle('act', on); wrap.classList.toggle('peek', on); }
        inp.addEventListener('pointerdown', function(){ peek(true); });
        ['pointerup','pointercancel','change','blur'].forEach(function(ev){ inp.addEventListener(ev, function(){ peek(false); }); });
        inp.addEventListener('touchstart', function(){ peek(true); }, { passive:true });
        inp.addEventListener('touchend', function(){ peek(false); });
        inputs[it.key] = { inp:inp, out:out };
        body.appendChild(row);
      });
      var rs = document.createElement('button'); rs.className = 'spReset'; rs.textContent = 'この項目を元に戻す';
      rs.onclick = function(){ S.items.forEach(function(it){ set(it.key, it.value); }); save(); };
      body.appendChild(rs);
    });
    function set(k, v){ var it = items[k]; if (!it) return; vals[k] = v; var I = inputs[k]; I.inp.value = v; I.out.textContent = fmt(it, v); onChange(k, v); }
    function open(){ wrap.classList.add('on'); }
    function close(){ wrap.classList.remove('on'); }
    btn.onclick = open; wrap.querySelector('.spBack').onclick = close; wrap.querySelector('.spHead button').onclick = close;
    Object.keys(vals).forEach(function(k){ onChange(k, vals[k]); });   // 覚えていた値をページへ伝える
    return { open:open, close:close, get:function(k){ return vals[k]; }, set:function(k, v){ set(k, v); save(); },
      reset:function(){ Object.keys(items).forEach(function(k){ set(k, items[k].value); }); save(); }, button:btn };
  }
  window.SettingsPanel = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
