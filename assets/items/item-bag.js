// 持ち物（ItemBag）
// 持ち物のデータ（人ごとの数）と、アイテム欄の画面を受け持つ部品。盤・ダイス・手番は知らない。
// 行動の輪の「アイテム」や、投擲で「何を投げるか」を選ぶ時に、ページ側が open で開く。
//
//   var bag = ItemBag.create({
//     items: [{ id:'stone', name:'石', icon:'●', dmg:'1D3', throwable:true, note:'ただの石' }, ...],   ← 品物の一覧
//     stock: { あるキャラのid: { stone:3, bottle:2 } }                                               ← 人ごとの持ち数
//   });
//   bag.list(who, { throwable:true }) → [{ ...品物, qty }]   （持ち数 1 以上だけ）
//   bag.qty(who, id)  bag.add(who, id, n)  bag.use(who, id, n) → 残った数
//   bag.open({ parent:要素, who, title:'何を投げる？', filter:{ throwable:true }, need:回数, pick(品物), close() }) → { close() }
//     need＝必要な数（持ち数が足りない物は暗く押せない）。フェードで出てフェードで消える。
(function(){
  var VERSION = '1.0.0';
  var DEFAULTS = { width: 360, fade: .25 };   // 表の幅(px)・出入りの秒
  var css = ''
    + '.ib-back{position:absolute;inset:0;z-index:55;touch-action:none;background:rgba(0,0,0,.35);opacity:0;transition:opacity var(--fd) ease;}'
    + '.ib-back.on{opacity:1;}'
    + '.ib-panel{position:absolute;top:50%;left:50%;width:min(var(--w),calc(100% - 28px));max-height:calc(100% - 28px);display:flex;flex-direction:column;border-radius:10px;overflow:hidden;color:#2a1d10;transform:translate(-50%,-46%);'
    + 'font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;background:linear-gradient(160deg,#e8d9b4,#cdb98c 60%,#b9a272);'
    + 'box-shadow:0 0 0 2px #4a3520,0 0 0 5px #b8964f,0 0 0 7px #2a1d10,0 10px 30px rgba(0,0,0,.7);transition:transform var(--fd) ease;}'
    + '.ib-back.on .ib-panel{transform:translate(-50%,-50%);}'
    + '.ib-title{font-size:19px;font-weight:bold;letter-spacing:3px;padding:10px 14px 6px;border-bottom:2px solid #6b4c28;}'
    + '.ib-list{overflow-y:auto;padding:8px 10px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;}'
    + '.ib-item{display:flex;align-items:center;margin:5px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(90,60,30,.25);background:rgba(255,248,225,.55);cursor:pointer;}'
    + '.ib-item:active{background:rgba(255,240,190,.95);border-color:#c28a2a;box-shadow:0 0 12px rgba(255,190,60,.7);}'
    + '.ib-item.off{opacity:.4;pointer-events:none;}'
    + '.ib-ic{width:30px;height:30px;border-radius:50%;border:2px solid #5a3d1e;margin-right:10px;display:flex;align-items:center;justify-content:center;font-size:15px;flex:none;}'
    + '.ib-nm{flex:1;font-size:18px;}.ib-nm small{display:block;font-size:12px;color:#6b4c28;}'
    + '.ib-qty{font-size:16px;font-weight:bold;margin-left:8px;}'
    + '.ib-empty{padding:16px;text-align:center;font-size:15px;color:#6b4c28;}'
    + '.ib-close{margin:4px 10px 10px;padding:9px;text-align:center;font-size:16px;border-radius:8px;background:#3a2614;color:#f3d98a;cursor:pointer;}';
  function addCss(){ if (document.getElementById('ib-css')) return; var s = document.createElement('style'); s.id = 'ib-css'; s.textContent = css; document.head.appendChild(s); }

  function create(o){
    var items = (o.items || []).slice(), stock = {};
    Object.keys(o.stock || {}).forEach(function(w){ stock[w] = Object.assign({}, o.stock[w]); });
    function find(id){ return items.filter(function(i){ return i.id === id; })[0] || null; }
    function qty(w, id){ return (stock[w] && stock[w][id]) || 0; }
    function add(w, id, n){ stock[w] = stock[w] || {}; stock[w][id] = Math.max(0, qty(w, id) + (n == null ? 1 : n)); return stock[w][id]; }
    function use(w, id, n){ return add(w, id, -(n == null ? 1 : n)); }
    function list(w, f){
      return items.filter(function(i){ return qty(w, i.id) > 0 && (!f || Object.keys(f).every(function(k){ return !!i[k] === !!f[k]; })); })
        .map(function(i){ return Object.assign({}, i, { qty:qty(w, i.id) }); });
    }
    function open(p){
      addCss();
      var D = Object.assign({}, DEFAULTS, p.opt || {}), need = p.need || 1, done = false;
      var back = document.createElement('div'); back.className = 'ib-back'; back.style.setProperty('--fd', D.fade + 's'); back.style.setProperty('--w', D.width + 'px');
      var panel = document.createElement('div'); panel.className = 'ib-panel';
      panel.innerHTML = '<div class="ib-title"></div><div class="ib-list"></div><div class="ib-close">もどる</div>';
      panel.querySelector('.ib-title').textContent = p.title || 'アイテム';
      var ls = panel.querySelector('.ib-list'), all = list(p.who, p.filter);
      if (!all.length){ ls.innerHTML = '<div class="ib-empty">使えるものを持っていない</div>'; }
      all.forEach(function(it){
        var d = document.createElement('div'); d.className = 'ib-item' + (it.qty < need ? ' off' : '');
        d.innerHTML = '<div class="ib-ic"></div><div class="ib-nm"><span></span><small></small></div><div class="ib-qty"></div>';
        d.querySelector('.ib-ic').textContent = it.icon || '●'; d.querySelector('.ib-nm span').textContent = it.name;
        d.querySelector('small').textContent = (it.dmg ? 'ダメージ ' + it.dmg + '　' : '') + (it.note || ''); d.querySelector('.ib-qty').textContent = '×' + it.qty;
        d.addEventListener('click', function(){ if (done) return; shut(); if (p.pick) p.pick(it); });
        ls.appendChild(d);
      });
      panel.querySelector('.ib-close').addEventListener('click', function(){ if (done) return; shut(); if (p.close) p.close(); });
      back.appendChild(panel); (p.parent || document.body).appendChild(back);
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ back.classList.add('on'); }); });
      function shut(){ if (done) return; done = true; back.classList.remove('on'); setTimeout(function(){ back.remove(); }, D.fade*1000 + 60); }
      return { close:shut };
    }
    return { items:items, find:find, qty:qty, add:add, use:use, list:list, open:open };
  }
  window.ItemBag = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
