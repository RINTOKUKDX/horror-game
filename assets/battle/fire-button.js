// 撃つボタン（FireButton）
// 照準を合わせたあと、画面の右側に出す「射撃」「投擲」などのボタン。押して初めてダイスに進む。
// 回数が2以上なら「射撃×3」のように出す。ボタンの下に、残りの弾（リアルな弾の絵）や投げる物の個数を並べる。
// 出るのも消えるのもフェード。ダイス・盤・手番は知らない（押された、を伝えるだけ）。
//
//   var fb = FireButton.create({ parent:要素 });
//   fb.show({ label:'射撃', count:3, kind:'bullet', have:4, max:6, tone:'red', press:function(){ ... } });
//     kind＝残りの絵：'bullet'（弾）'stone'（石）'bottle'（空き瓶）'knife'（ナイフ）'flare'（発煙筒）。省略すると絵なし
//     have＝今の残り、max＝並べる数の上限（撃つと右の弾から減る＝左が暗くなる）。tone＝'red'（射撃）'amber'（投擲）
//   fb.hide()   fb.dispose()
(function(){
  var VERSION = '1.2.0';
  var DEFAULTS = { fade: .25, right: 22, iconH: 44, maxIcons: 12, pad: 34 };   // pad＝ボタンのまわりの「押しても何も起こらない」余白(px)。押し間違えを防ぐ   // 出入りの秒・右の余白(px)・絵の高さ(px)・並べる数の上限
  var TONE = { red:['#eb3c32', 'rgba(235,60,50,.5)'], amber:['#e0a030', 'rgba(224,160,48,.5)'] };
  var DEFS = '<svg width="0" height="0" style="position:absolute"><defs>'
    + '<linearGradient id="fbBr" x1="0" x2="1"><stop offset="0" stop-color="#7a5316"/><stop offset=".3" stop-color="#f4d77a"/><stop offset=".55" stop-color="#c8962e"/><stop offset="1" stop-color="#5e3f0e"/></linearGradient>'
    + '<linearGradient id="fbCu" x1="0" x2="1"><stop offset="0" stop-color="#6b3a1c"/><stop offset=".35" stop-color="#e49a5e"/><stop offset=".6" stop-color="#b86a38"/><stop offset="1" stop-color="#4a2410"/></linearGradient>'
    + '<linearGradient id="fbRim" x1="0" x2="1"><stop offset="0" stop-color="#5a3f10"/><stop offset=".4" stop-color="#e8c768"/><stop offset="1" stop-color="#4a320c"/></linearGradient>'
    + '<radialGradient id="fbSt" cx=".35" cy=".3"><stop offset="0" stop-color="#d0ccc4"/><stop offset=".6" stop-color="#7d7a74"/><stop offset="1" stop-color="#3c3a36"/></radialGradient>'
    + '<linearGradient id="fbGl" x1="0" x2="1"><stop offset="0" stop-color="#2f6a48"/><stop offset=".4" stop-color="#7fd0a2"/><stop offset="1" stop-color="#214a34"/></linearGradient>'
    + '<linearGradient id="fbSteel" x1="0" x2="1"><stop offset="0" stop-color="#6c6c74"/><stop offset=".45" stop-color="#e6e6ee"/><stop offset="1" stop-color="#55555c"/></linearGradient>'
    + '<linearGradient id="fbRed" x1="0" x2="1"><stop offset="0" stop-color="#7a1a12"/><stop offset=".4" stop-color="#e2523f"/><stop offset="1" stop-color="#5a120c"/></linearGradient>'
    + '<symbol id="fb-bullet" viewBox="0 0 22 62"><path d="M3 24 Q3 8 11 2 Q19 8 19 24Z" fill="url(#fbCu)"/><rect x="3" y="24" width="16" height="32" rx="1" fill="url(#fbBr)"/><rect x="3" y="24" width="16" height="2.4" fill="#2a1a06" opacity=".55"/><rect x="2" y="55" width="18" height="6" rx="1.5" fill="url(#fbRim)"/><rect x="2" y="57.5" width="18" height="1" fill="#2a1a06" opacity=".6"/><rect x="5" y="28" width="3" height="24" fill="#fff" opacity=".28"/></symbol>'
    + '<symbol id="fb-stone" viewBox="0 0 48 48"><path d="M7 30 Q4 16 18 10 Q34 6 42 18 Q46 32 34 40 Q18 46 7 30Z" fill="url(#fbSt)"/><path d="M16 16 Q22 12 28 15" stroke="#e8e4dc" stroke-width="2" fill="none" opacity=".5"/></symbol>'
    + '<symbol id="fb-bottle" viewBox="0 0 22 62"><path d="M8 2 H14 V16 Q20 22 20 32 V56 Q20 60 16 60 H6 Q2 60 2 56 V32 Q2 22 8 16Z" fill="url(#fbGl)"/><rect x="8" y="1" width="6" height="4" rx="1" fill="#3a2a14"/><rect x="5" y="26" width="3" height="28" fill="#fff" opacity=".3"/></symbol>'
    + '<symbol id="fb-knife" viewBox="0 0 22 62"><path d="M11 1 Q18 14 16 38 H6 Q4 14 11 1Z" fill="url(#fbSteel)"/><rect x="3" y="38" width="16" height="4" rx="1" fill="#3a2a14"/><rect x="7" y="42" width="8" height="18" rx="2" fill="#5a3a1e"/><rect x="8" y="8" width="2" height="26" fill="#fff" opacity=".4"/></symbol>'
    + '<symbol id="fb-flare" viewBox="0 0 22 62"><rect x="4" y="12" width="14" height="48" rx="2" fill="url(#fbRed)"/><rect x="4" y="12" width="14" height="5" fill="#2a0a06" opacity=".5"/><rect x="6" y="3" width="10" height="9" rx="1" fill="#d8d2c0"/><rect x="7" y="26" width="4" height="30" fill="#fff" opacity=".25"/></symbol>'
    + '</defs></svg>';
  var css = ''
    + '.fb-wrap{position:absolute;top:50%;z-index:30;transform:translateY(-50%) translateX(14px);opacity:0;pointer-events:none;display:flex;flex-direction:column;align-items:flex-end;gap:10px;transition:opacity var(--fd) ease,transform var(--fd) ease;}'
    + '.fb-wrap.on{opacity:1;pointer-events:auto;transform:translateY(-50%);}'
    + '.fb-btn{font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;font-size:22px;letter-spacing:5px;color:#fff;padding:10px 24px 10px 30px;background:rgba(20,14,12,.9);'
    + 'border:2px solid var(--c);border-radius:44px 6px 6px 44px;box-shadow:0 0 16px var(--g);cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;}'
    + '.fb-btn:active{background:rgba(70,40,30,.95);box-shadow:0 0 26px var(--c);}'
    + '.fb-am{display:flex;gap:10px;justify-content:flex-end;font-family:"Noto Serif JP",serif;color:#f0e6d0;text-shadow:0 1px 4px #000;}'
    + '.fb-am>div{background:rgba(20,14,12,.82);border:1px solid rgba(220,190,120,.6);border-radius:8px;padding:4px 12px;display:flex;align-items:baseline;gap:6px;}'
    + '.fb-am small{font-size:12px;opacity:.85}.fb-am b{font-size:26px;line-height:1}.fb-am span{font-size:14px;opacity:.8}.fb-a2 b{color:#ffd98a}'
    + '.fb-ic{display:flex;gap:4px;justify-content:flex-end;}'
    + '.fb-ic svg{filter:drop-shadow(0 3px 3px rgba(0,0,0,.7));}'
    + '.fb-ic svg.u{opacity:.28;filter:grayscale(1);}';
  function addCss(){ if (document.getElementById('fb-css')) return; var s = document.createElement('style'); s.id = 'fb-css'; s.textContent = css; document.head.appendChild(s); }

  function create(o){
    addCss(); var D = Object.assign({}, DEFAULTS, o.opt || {});
    var wrap = document.createElement('div'); wrap.className = 'fb-wrap'; wrap.style.right = (D.right - D.pad) + 'px'; wrap.style.padding = D.pad + 'px'; wrap.style.setProperty('--fd', D.fade + 's');
    (o.parent || document.body).appendChild(wrap);
    var timer = 0, press = null;
    function show(p){
      clearTimeout(timer); var t = TONE[p.tone] || TONE.red; press = p.press;
      wrap.style.setProperty('--c', t[0]); wrap.style.setProperty('--g', t[1]);
      var html = DEFS + '<div class="fb-btn"></div>';
      if (p.kind && p.max > 0){
        var max = Math.min(D.maxIcons, p.max), hv = p.have == null ? p.max : p.have, have = Math.max(0, Math.min(max, p.max > max ? (hv > 0 ? Math.max(1, Math.round(hv/p.max*max)) : 0) : hv)), h = D.iconH, w = Math.round(h * (p.kind === 'stone' ? 1 : .36));
        html += '<div class="fb-ic">';
        for (var i = 0; i < max; i++) html += '<svg class="' + (i < max - have ? 'u' : '') + '" width="' + w + '" height="' + h + '"><use href="#fb-' + p.kind + '"/></svg>';
        html += '</div>';
      }
      if (p.loaded != null){   // 銃の中の弾 と 残りの弾（予備）を、文字でもはっきり
        html += '<div class="fb-am"><div class="fb-a1"><small>銃の中</small><b>' + p.loaded + '</b><span>/ ' + (p.mag || '') + '</span></div>'
          + (p.reserve != null ? '<div class="fb-a2"><small>残弾</small><b>' + p.reserve + '</b></div>' : '') + '</div>';
      }
      wrap.innerHTML = html;
      wrap.querySelector('.fb-btn').textContent = p.label + (p.count > 1 ? '×' + p.count : '');
      wrap.querySelector('.fb-btn').addEventListener('click', function(e){ e.stopPropagation(); var f = press; if (f) f(); });
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ wrap.classList.add('on'); }); });
    }
    function hide(){ press = null; wrap.classList.remove('on'); clearTimeout(timer); timer = setTimeout(function(){ if (!wrap.classList.contains('on')) wrap.innerHTML = ''; }, D.fade*1000 + 80); }
    return { show:show, hide:hide, dispose:function(){ hide(); wrap.remove(); } };
  }
  window.FireButton = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
