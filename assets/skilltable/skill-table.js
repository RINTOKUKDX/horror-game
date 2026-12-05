// 技能表（SkillTable）
// 行動の輪の「技能」を選んだあとに出す、横の表。技能がたくさんあっても見やすく選べる。
// 1回押す → 光って枠が下に開き、回数と消費Pが並ぶ → 回数を押すと確定（呼び出し側がダイスを振る）。
// ダイスや盤の中身は触らない。ページからは「技能の一覧」「残りP」を渡し、「選んだ技能と回数」を受け取る。
//
//   var t = SkillTable.open({
//     parent: 要素,
//     skills: [{ id:'fist', name:'こぶし', rate:50, cost:3, cat:'combat', fav:true, usable:true, icon:'⚔', max:1 }, ...],   ← max＝回数の上限（省略は DEFAULTS.maxCount）
//     points: 残り行動P,
//     opt: { ... }                DEFAULTS の一部を上書き（省略可）
//     pick: function(skill, count){ 確定したとき },
//     close: function(){ 何も選ばず閉じたとき }
//   });
//   t.close()   t.setPoints(n)
//   reload:true の技能（弾が0の銃。名前は「射撃 ハンドガン リロード」）：行には名前とPだけ、押すと「弾をこめる」ボタンが1つ開く（have・ammo＝いまの弾と装弾数）
//   reload: function(行) → Promise({ skills, points })  あれば、リロードの行を押すと表を開いたままその場で込めて、新しい行で描き直す
//   撃つ技能：costLabel（行に出す文字。例「狙1〜3P＋撃1P」）・costOf(回数) → 撃つP（回数ボタンの下に「撃◯P」）・have・ammo（行に「弾 5/8」）・cost＝最低限いるP（足りなければ押せない）・max＝回数の上限
//   撃ち方のある銃（modes:['semi','burst','full']・shotsOf(mode,P)→発数・maxP・defP）：枠の中に「撃ち方の切替（弾の絵＋動くレバー。文字なし）」と「Pのドラム（回すとコリコリ振動）」と「撃つ」ボタンが出る。
//     確定すると pick(skill, 発数, {mode, p}) 。切替はカチッ（o.sound('mode')）と振動。ドラム1目盛りごとに振動（Haptic）
//   other:true の技能は普通の一覧に出さず、「ほかの武器」ボタンを押した先の一覧に出す（基本の武器以外）
//   usable:false の技能は「この場では使えない」として一番下に暗く出る（押せない）
(function(){
  var VERSION = '1.9.0';

  // 見た目・動きの決まり（数値はここに集める）
  var DEFAULTS = {
    width: 420,         // 表の幅(px)
    margin: 14,         // 画面の端との余白(px)
    rowH: 44,           // 1行の高さ(px)
    font: 19,           // 技能名の文字(px)
    rateFont: 24,       // 成功率の文字(px)
    msPerP: 1000,       // 1Pで撃てる時間(ms)。ドラムの下に「◯秒」と出す
    chipW: 58,          // 回数ボタンの幅(px)
    chipH: 46,          // 回数ボタンの高さ(px)
    maxCount: 12,       // 回数の上限
    nameMin: .8,        // 長い名前を小さくする下限（元の大きさに対する倍率）
    speed: 1,           // アニメーションの速さ（2＝倍速）
    tabs: [ { id:'fav', label:'よく使う' }, { id:'combat', label:'戦闘' }, { id:'search', label:'探索' }, { id:'magic', label:'魔術' }, { id:'other', label:'他' } ],
    unusableLabel: 'この場では使えない',
    moreLabel: 'ほかの武器 ▸', backLabel: '◂ もどる', reloadLabel: '弾をこめる'
  };

  var css = ''
    + '.st-back{position:absolute;inset:0;z-index:50;touch-action:none;}'
    + '.st-panel{position:absolute;top:var(--m);bottom:var(--m);right:var(--m);width:min(var(--w),calc(100% - var(--m)*2));display:flex;flex-direction:column;border-radius:10px;overflow:hidden;color:#2a1d10;'
    + 'font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;background:linear-gradient(160deg,#e8d9b4,#cdb98c 60%,#b9a272);'
    + 'box-shadow:0 0 0 2px #4a3520,0 0 0 5px #b8964f,0 0 0 7px #2a1d10,0 10px 30px rgba(0,0,0,.7);opacity:0;transform:translateX(40px);'
    + 'transition:opacity calc(.3s/var(--sp)) ease,transform calc(.3s/var(--sp)) ease;-webkit-user-select:none;user-select:none;}'
    + '.st-panel.on{opacity:1;transform:none;}'
    + '.st-panel:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,transparent 55%,rgba(70,40,10,.3));pointer-events:none;z-index:2;}'
    + '.st-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px 6px;}'
    + '.st-title{font-size:20px;font-weight:bold;letter-spacing:4px;}'
    + '.st-pts{font-size:14px;background:#3a2614;color:#f3d98a;padding:3px 10px;border-radius:12px;}'
    + '.st-tabs{display:flex;gap:4px;padding:0 10px;border-bottom:2px solid #6b4c28;}'
    + '.st-tab{flex:1;text-align:center;font-size:15px;padding:7px 0;border-radius:8px 8px 0 0;background:rgba(80,55,25,.18);cursor:pointer;}'
    + '.st-tab.on{background:#3a2614;color:#f3d98a;font-weight:bold;}'
    + '.st-list{flex:1;overflow-y:auto;padding:6px 10px 10px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;}'
    + '.st-item{margin:4px 0;border-radius:8px;border:1px solid rgba(90,60,30,.25);background:rgba(255,248,225,.45);position:relative;overflow:hidden;'
    + 'transition:background calc(.2s/var(--sp)),box-shadow calc(.2s/var(--sp)),border-color calc(.2s/var(--sp));}'
    + '.st-item.open{background:rgba(255,240,190,.92);border:2px solid #c28a2a;box-shadow:0 0 14px rgba(255,190,60,.75);}'
    + '.st-item.open:after{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:#e0a030;}'
    + '.st-row{display:flex;align-items:center;height:var(--rh);padding:0 12px;cursor:pointer;}'
    + '.st-ic{width:24px;height:24px;border-radius:50%;border:2px solid #5a3d1e;margin-right:12px;display:flex;align-items:center;justify-content:center;font-size:12px;flex:none;}'
    + '.st-nm{flex:1;min-width:0;font-size:var(--fs);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
    + '.st-nt{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'   // 長い名前：少し小さく→…で切る→開いた行は横に流れる
    + '.st-item.open .st-nt.long{text-overflow:clip;}.st-item.open .st-nt.long span{display:inline-block;animation:stMq var(--mt,4s) ease-in-out .6s infinite alternate;}'
    + '@keyframes stMq{0%,15%{transform:translateX(0)}85%,100%{transform:translateX(calc(-1px*var(--mx,0)))}}'
    + '.st-cost{font-size:12px;color:#6b4c28;margin-right:10px;}'
    + '.st-bar{width:54px;height:6px;background:rgba(60,40,20,.2);border-radius:3px;margin-right:12px;overflow:hidden;flex:none;}'
    + '.st-bar i{display:block;height:100%;background:#5a2a12;}'
    + '.st-rate{font-size:var(--rfs);font-weight:bold;width:70px;text-align:right;font-family:"DejaVu Serif",serif;flex:none;}'
    + '.st-drawer{max-height:0;opacity:0;overflow:hidden;transition:max-height calc(.25s/var(--sp)) ease,opacity calc(.25s/var(--sp)) ease;}'
    + '.st-item.open .st-drawer{max-height:calc(var(--ch) + 24px);opacity:1;}'
    + '.st-drawer-in{display:flex;align-items:center;padding:4px 10px 8px 14px;border-top:1px dashed rgba(120,80,30,.5);}'
    + '.st-lbl{font-size:13px;color:#6b4c28;margin-right:8px;writing-mode:vertical-rl;flex:none;}'
    + '.st-strip{display:flex;gap:6px;overflow-x:auto;flex:1;padding:4px 20px 4px 0;-webkit-overflow-scrolling:touch;scrollbar-width:none;}'
    + '.st-strip::-webkit-scrollbar{display:none;}'
    + '.st-chip{flex:0 0 var(--cw);height:var(--ch);border-radius:8px;background:#3a2614;color:#f3d98a;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;'
    + 'box-shadow:0 0 8px rgba(240,190,80,.5);}'
    + '.st-chip:active{filter:brightness(1.4);}'
    + '.st-chip b{font-size:18px;line-height:1;}.st-chip span{font-size:11px;margin-top:2px;opacity:.85;}'

    + '.st-item.gun.open .st-drawer{max-height:150px;}'
    + '.gn{display:flex;align-items:center;gap:10px;padding:6px 10px 8px 12px;border-top:1px dashed rgba(120,80,30,.5);}'
    + '.gn-sel{position:relative;width:180px;height:108px;flex:none;border-radius:10px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;'
    + 'background:radial-gradient(ellipse at 30% 20%,#2c2a26,#151412 70%);box-shadow:inset 0 2px 6px rgba(0,0,0,.9),inset 0 0 0 1px rgba(255,255,255,.05),0 1px 0 rgba(255,235,190,.5);}'
    + '.gn-sel{overflow:hidden;}.gn-sel svg{position:absolute;inset:0;}'
    + '.gn-ic{opacity:.45;transition:opacity .25s;}.gn-ic.no{opacity:.13;}'
    + '.gn-ic.sel{opacity:1;animation:gn-glow 1.6s ease-in-out infinite;}'
    + '@keyframes gn-glow{0%,100%{opacity:1;filter:drop-shadow(0 0 2px rgba(255,140,60,.8));}50%{opacity:.6;filter:drop-shadow(0 0 7px rgba(255,170,80,1));}}'
    + '.gn-ic[data-m=safe]{opacity:.35;cursor:default;}.gn-ic[data-m=safe].sel{animation-name:gn-glowW;}@keyframes gn-glowW{0%,100%{opacity:1;filter:drop-shadow(0 0 2px rgba(255,255,255,.7));}50%{opacity:.6;filter:drop-shadow(0 0 7px #fff);}}'
    + '.gn-go.safe{filter:grayscale(1) brightness(.75);box-shadow:none;}.gn-go.safe b{font-size:16px;}'
    + '.gn-lv{transition:transform .2s cubic-bezier(.3,1.5,.5,1);}'
    + '.gn-drum{position:relative;width:70px;height:96px;flex:none;border-radius:10px;background:#24190f;box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 1px 0 rgba(255,235,190,.5);overflow:hidden;}'
    + '.gn-scroll{position:absolute;inset:0;overflow-y:scroll;scroll-snap-type:y mandatory;scrollbar-width:none;padding:34px 0;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;'
    + '-webkit-mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent);mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent);}'
    + '.gn-scroll::-webkit-scrollbar{display:none;}'
    + '.gn-it{height:28px;scroll-snap-align:center;display:flex;align-items:baseline;justify-content:center;gap:3px;color:#8a7650;font-size:15px;transition:color .15s,transform .15s;transform:scale(.82);}'
    + '.gn-it.on{color:#ffe08a;transform:scale(1.15);font-weight:bold;}.gn-it small{font-size:10px;opacity:.8;}'
    + '.gn-band{position:absolute;left:4px;right:4px;top:34px;height:28px;border-top:1px solid rgba(255,220,130,.5);border-bottom:1px solid rgba(255,220,130,.5);border-radius:4px;pointer-events:none;box-shadow:0 0 8px rgba(255,200,90,.25);}'
    + '.gn-go{flex:1;min-width:64px;height:78px;}.gn-go b{font-size:20px;}.gn-go span{font-size:12px!important;}'
    + '.st-item.off{opacity:.4;}'
    + '.st-sep{text-align:center;font-size:12px;color:#6b4c28;margin:8px 0 2px;}'
    + '.st-item.dark{opacity:.45;background:rgba(40,25,10,.3);}.st-item.dark .st-row{cursor:default;}'
    + '.st-item.rl{background:rgba(255,225,205,.95);border:2px solid #b5361e;box-shadow:0 0 14px rgba(220,60,30,.55);}.st-item.rl .st-cost{color:#b5361e;font-weight:bold;font-size:17px;margin:0;}'
    + '.st-item.rl{position:relative;overflow:hidden;}.st-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,rgba(255,200,120,.0),rgba(255,190,90,.55));pointer-events:none;}.st-item.loading .st-fill{transition:width var(--rl) linear;width:100%;}'
    + '.st-item.flash{animation:st-flash 1.1s ease-out;}@keyframes st-flash{0%{box-shadow:0 0 0 3px #ffcf70,0 0 22px rgba(255,190,80,.95);background:rgba(255,240,200,.98)}100%{box-shadow:none}}'
    + '.st-item.rl .st-drawer-in{border-top-color:rgba(181,54,30,.6);gap:10px;}.st-ammo{font-size:13px;color:#6b4c28;white-space:nowrap;}'
    + '.st-chip.rl{flex:1;background:#7a2a14;color:#ffe6c0;flex-direction:row;gap:8px;}.st-chip.rl b{font-size:19px;}'
    + '.st-sub{font-size:12px;color:#6b4c28;line-height:1.1;margin-top:1px;}'
    + '.st-am{font-size:12px;color:#6b4c28;margin-right:8px;white-space:nowrap;flex:none;}'
    + '.st-more{margin:8px 0;padding:11px 0;text-align:center;font-size:17px;border-radius:8px;border:1px dashed #6b4c28;background:rgba(80,55,25,.12);cursor:pointer;}'
    + '.st-empty{text-align:center;color:#6b4c28;font-size:14px;padding:24px 0;}'
    + '@keyframes st-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}'
    + '.st-shake{animation:st-shake .2s linear 2;}';

  var SVGNS = 'http://www.w3.org/2000/svg';
  // 撃ち方の切替（実銃のセレクターを見本に）：黒い樹脂の板にオレンジの線で弾の絵。しずく形のレバーが軸で回り、根元の白い線が選んだ絵を指す（細い先は指をかける所）
  //   単発・3点バースト・フルオートが全部ある銃：安全装置（白・見た目だけで選べない）・単発・3点・フルオートの4つ　／　単発とフルオートの銃：その2つ　／　単発だけの銃：切替は出さない
  var PIV = [124, 48], OR = '#c8662f', SELW = 180, SELH = 108;
  var LAYOUT = {
    4: { safe:{ a:270, r:44, n:0 }, semi:{ a:222, r:56, n:1 }, burst:{ a:183, r:62, n:3 }, full:{ a:148, r:62, n:5 } },   // 絵の置き場所（軸からの向き°・距離）と弾の数
    2: { semi:{ a:222, r:56, n:1 }, full:{ a:160, r:60, n:5 } }
  };
  function modeIcon(m, P){
    var rad = P.a*Math.PI/180, cx = PIV[0] + Math.cos(rad)*P.r, cy = PIV[1] - Math.sin(rad)*P.r;
    var bw = 12, gap = 3, n = Math.max(1, P.n), w = n*bw + (n-1)*gap + 10, h = 14, x = cx - w/2, y = cy - h/2, c = m==='safe' ? '#f2f2f2' : OR;
    var out = '<g class="gn-ic" data-m="'+m+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="'+c+'" stroke-width="1.6"/>';
    for (var i=0;i<n;i++){ var bx = x + 5 + i*(bw+gap) + bw/2;
      out += '<ellipse cx="'+bx+'" cy="'+cy+'" rx="'+(bw/2)+'" ry="3.4" fill="none" stroke="'+c+'" stroke-width="1.4"/>'; }
    if (m==='safe') out += '<path d="M'+(x+3)+' '+(y+2)+'L'+(x+w-3)+' '+(y+h-2)+'M'+(x+w-3)+' '+(y+2)+'L'+(x+3)+' '+(y+h-2)+'" stroke="'+c+'" stroke-width="1.4"/>';   // 弾に×＝撃てない
    return out + '<rect x="'+(x-8)+'" y="'+(y-8)+'" width="'+(w+16)+'" height="'+(h+16)+'" fill="transparent"/></g>';
  }
  function selectorSvg(L){
    // 古い青焼きの鉄（トンプソン風）：まだらに擦れた青黒い鉄、角だけ銀色に剥げ、ところどころ赤茶の錆。板には細かい擦り傷
    var sv = '<svg viewBox="0 0 '+SELW+' '+SELH+'" width="'+SELW+'" height="'+SELH+'"><defs>'
      + '<linearGradient id="gnL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121417"/><stop offset=".2" stop-color="#3d4450"/><stop offset=".34" stop-color="#a7adb3"/><stop offset=".44" stop-color="#58606c"/><stop offset=".72" stop-color="#262a31"/><stop offset="1" stop-color="#08090b"/></linearGradient>'
      + '<radialGradient id="gnK" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#b9bdc0"/><stop offset=".35" stop-color="#5a616b"/><stop offset=".8" stop-color="#22262c"/><stop offset="1" stop-color="#0a0b0d"/></radialGradient>'
      + '<filter id="gnR" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .22  0 0 0 0 .08  0 0 0 -2.4 1.25"/><feComposite in2="SourceGraphic" operator="in"/></filter>'
      + '<filter id="gnW"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="3"/><feDisplacementMap in="SourceGraphic" scale="1.6"/></filter>'
      + '<filter id="gnS" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="1.5" dy="2.5" stdDeviation="2" flood-color="#000" flood-opacity=".85"/></filter></defs>';
    // 板の擦り傷
    var sc = ''; for (var i=0;i<14;i++){ var x = (i*53)%SELW, y = (i*37)%SELH, l = 10 + (i*7)%22, an = -20 + (i*29)%40;
      sc += '<line x1="'+x+'" y1="'+y+'" x2="'+(x + l*Math.cos(an*Math.PI/180))+'" y2="'+(y + l*Math.sin(an*Math.PI/180))+'" stroke="rgba(255,255,255,'+(0.04 + (i%3)*0.02)+')" stroke-width=".6"/>'; }
    sv += '<g>'+sc+'</g><g filter="url(#gnW)">';
    Object.keys(L).forEach(function(m){ sv += modeIcon(m, L[m]); });
    sv += '</g>';
    // レバー（トンプソン風の細い鉄の板）：先で絵を指す。根元はギザギザの丸い軸。CSS で回す
    var kn = ''; for (var k=0;k<20;k++){ var t = k*18*Math.PI/180; kn += '<line x1="'+(Math.cos(t)*13)+'" y1="'+(Math.sin(t)*13)+'" x2="'+(Math.cos(t)*10)+'" y2="'+(Math.sin(t)*10)+'" stroke="#050607" stroke-width="1"/>'; }
    sv += '<g transform="translate('+PIV[0]+' '+PIV[1]+')"><g class="gn-lv">'
      + '<path filter="url(#gnS)" d="M0,-9 L38,-5 Q45,0 38,5 L0,9Z" fill="url(#gnL)" stroke="#050607" stroke-width="1"/>'
      + '<path d="M2,-9 L38,-5 Q45,0 38,5 L2,9Z" fill="#000" filter="url(#gnR)" opacity=".55"/>'
      + '<path d="M3,-6 L38,-2.6" stroke="rgba(220,225,230,.55)" stroke-width=".9"/>'
      + '<line x1="16" y1="0" x2="36" y2="0" stroke="rgba(235,230,215,.75)" stroke-width="1.4" stroke-dasharray="7 1.2 5 1.5 6"/>'
      + '<circle r="13" fill="url(#gnK)" stroke="#050607" stroke-width="1"/>' + kn
      + '<circle r="9.5" fill="url(#gnK)" stroke="rgba(0,0,0,.6)"/><circle r="10" fill="#000" filter="url(#gnR)" opacity=".7"/>'
      + '<circle r="3.6" fill="#2a2e33" stroke="#050607"/><line x1="-2.6" y1="0" x2="2.6" y2="0" stroke="#0a0b0c" stroke-width="1.2"/>'
      + '</g></g></svg>';
    return sv;
  }
  var MODE_ALL = ['safe', 'semi', 'burst', 'full'];
  function H(k){ try { if (window.Haptic) window.Haptic[k](); } catch(_){} }

  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text!=null) e.textContent = text; return e; }

  function open(o){
    if (!document.getElementById('st-css')){ var st = document.createElement('style'); st.id = 'st-css'; st.textContent = css; document.head.appendChild(st); }
    var D = {}; Object.keys(DEFAULTS).forEach(function(k){ D[k] = (o.opt && o.opt[k]!=null) ? o.opt[k] : DEFAULTS[k]; });
    var sp = Math.max(.2, +D.speed||1), points = o.points==null ? 99 : o.points, skills = o.skills||[], done = false;
    var tab = D.tabs[0].id, openId = null;

    var back = el('div', 'st-back'), panel = el('div', 'st-panel');
    panel.style.setProperty('--sp', sp); panel.style.setProperty('--m', D.margin+'px'); panel.style.setProperty('--w', D.width+'px');
    panel.style.setProperty('--rh', D.rowH+'px'); panel.style.setProperty('--fs', D.font+'px'); panel.style.setProperty('--rfs', D.rateFont+'px');
    panel.style.setProperty('--cw', D.chipW+'px'); panel.style.setProperty('--ch', D.chipH+'px');
    back.style.setProperty('--sp', sp);
    var head = el('div', 'st-head'), pts = el('div', 'st-pts');
    head.appendChild(el('div', 'st-title', '技 能')); head.appendChild(pts);
    var tabs = el('div', 'st-tabs'), list = el('div', 'st-list');
    panel.appendChild(head); panel.appendChild(tabs); panel.appendChild(list);
    back.appendChild(panel); o.parent.appendChild(back);

    var sub = false;   // 「ほかの武器」の一覧を見ているか
    var busy = false, flashId = null;   // その場で込めている最中・込め終わって光らせる行
    // 「よく使う」＝最近使った順に上から（端末に覚える。o.who があれば人ごと）。まだ使っていない分は、初めから fav の物を下に
    var RKEY = 'skillRecent' + (o.who ? '_'+o.who : ''), recent = [];
    try{ recent = JSON.parse(localStorage.getItem(RKEY) || '[]') || []; }catch(_){ recent = []; }
    function rank(s){ var i = recent.indexOf(s.id); return i < 0 ? 1e6 : i; }
    function remember(s){ if (!s || !s.id) return; recent = [s.id].concat(recent.filter(function(x){ return x !== s.id; })).slice(0, D.recentMax || 12); try{ localStorage.setItem(RKEY, JSON.stringify(recent)); }catch(_){} }
    function inTab(s){
      if (tab==='fav' && !sub && recent.indexOf(s.id) >= 0) return true;
      if (s.other) return sub; return !sub && (tab==='fav' ? !!s.fav : (s.cat||'other')===tab); }
    function hasOther(){ return skills.some(function(s){ return s.other; }); }
    function shade(rate){ var t = Math.max(0, Math.min(1, rate/100)), l = 48 - t*30; return 'hsl(22,60%,'+l.toFixed(0)+'%)'; }   // 成功率が高いほど濃いインク色

    function drawTabs(){
      tabs.innerHTML = '';
      D.tabs.forEach(function(t){
        var b = el('div', 'st-tab'+(t.id===tab?' on':''), t.label);
        b.addEventListener('click', function(e){ e.stopPropagation(); if (tab===t.id) return; H('tick'); tab = t.id; sub = false; openId = null; draw(); list.scrollTop = 0; drawTabs(); });
        tabs.appendChild(b);
      });
    }
    function drawPts(){ pts.textContent = points<99 ? '残り '+points+'P' : ''; pts.style.display = points<99 ? '' : 'none'; }

    // 撃ち方の切替（弾の絵＋レバー）・Pのドラム・撃つボタン
    var lastMode = {}; try { lastMode = JSON.parse(localStorage.getItem('skillTableMode') || '{}') || {}; } catch(_){}
    function snd(k){ if (o.sound) try { o.sound(k); } catch(_){} }
    function gunPanel(s){
      var has = function(m){ return s.modes.indexOf(m) >= 0; };
      var L = (has('semi') && has('burst') && has('full')) ? LAYOUT[4] : (s.modes.length >= 2 ? LAYOUT[2] : null);   // 単発だけ（撃ち方が1つ）の銃は切替を出さない
      var avail = L ? MODE_ALL.filter(function(m){ return !!L[m] && m!=='safe' && has(m); }) : s.modes.slice(0, 1);   // 安全装置は見た目だけ（選べない）
      var want = s.mode || lastMode[s.id];
      var mode = (want && want!=='safe' && avail.indexOf(want) >= 0) ? want : avail.filter(function(m){ return m!=='safe'; })[0];   // 開いた時は安全装置にしない
      var maxP = Math.max(1, s.maxP || 1), P = Math.max(1, Math.min(maxP, s.defP || 1));
      var wrap = el('div', 'gn'), sel = null, lv = null, ics = {};
      function choose(m){ if (m===mode) return; mode = m; if (m!=='safe'){ lastMode[s.id] = m; try { localStorage.setItem('skillTableMode', JSON.stringify(lastMode)); } catch(_){} } H('click'); snd('mode'); paint(); }
      if (L){
        sel = el('div', 'gn-sel'); sel.innerHTML = selectorSvg(L);
        lv = sel.querySelector('.gn-lv');
        Array.prototype.forEach.call(sel.querySelectorAll('.gn-ic'), function(g){ ics[g.getAttribute('data-m')] = g; });
        // 押した所が絵ならその撃ち方、それ以外（レバー・選んでいる絵・すき間）なら次の撃ち方へ
        sel.addEventListener('click', function(e){
          e.stopPropagation();
          var g = e.target.closest && e.target.closest('.gn-ic'), m = g && g.getAttribute('data-m');
          if (m==='safe'){ H('warn'); return; }
          if (m && m!==mode){ choose(m); return; }
          choose(avail[(avail.indexOf(mode) + 1) % avail.length]);
        });
      }
      var drum = el('div', 'gn-drum'), sc = el('div', 'gn-scroll'), its = [];
      for (var i=1;i<=maxP;i++){ (function(i){ var it = el('div', 'gn-it', i+'P'); it.appendChild(el('small', '', (i*D.msPerP/1000)+'秒'));
        it.addEventListener('click', function(e){ e.stopPropagation(); sc.scrollTo({ top:(i-1)*28, behavior:'smooth' }); }); its.push(it); sc.appendChild(it); })(i); }
      drum.appendChild(sc); drum.appendChild(el('div', 'gn-band'));
      var go = el('div', 'st-chip gn-go'), gb = el('b', '', '撃つ'), gs = el('span');
      go.appendChild(gb); go.appendChild(gs);
      go.addEventListener('click', function(e){ e.stopPropagation(); if (mode==='safe'){ H('warn'); go.classList.remove('st-shake'); void go.offsetWidth; go.classList.add('st-shake'); return; } H('thud'); finish(s, s.shotsOf(mode, P), { mode:mode, p:P }); });
      function paint(){
        Object.keys(ics).forEach(function(m){ ics[m].classList.toggle('sel', m===mode); });
        if (lv) lv.style.transform = 'rotate('+(-L[mode].a)+'deg)';
        go.classList.toggle('safe', mode==='safe');
        if (mode==='safe'){ gb.textContent = '安全装置'; gs.textContent = '撃てない'; return; }
        gb.textContent = '撃つ'; var n = s.shotsOf(mode, P); gs.textContent = n+'発 ・'+(P*D.msPerP/1000)+'秒';
      }
      var cur = -1;
      sc.addEventListener('scroll', function(){ var i = Math.max(0, Math.min(maxP-1, Math.round(sc.scrollTop/28))); if (i===cur) return; if (cur>=0) H('tick'); cur = i; P = i+1;
        its.forEach(function(x, k){ x.classList.toggle('on', k===i); }); paint(); });
      if (sel) wrap.appendChild(sel); wrap.appendChild(drum); wrap.appendChild(go);
      paint(); its[P-1].classList.add('on'); cur = P-1;
      var setScroll = function(){ sc.scrollTop = (P-1)*28; };
      setScroll(); requestAnimationFrame(setScroll); setTimeout(setScroll, 60);
      return wrap;
    }

    function item(s, dark){
      var low = !dark && s.cost!=null && s.cost > points;
      var gun = !dark && !s.reload && s.modes && s.shotsOf;
      var it = el('div', 'st-item'+(gun?' gun':'')+(dark?' dark':'')+(low?' off':'')+(s.reload?' rl':'')+(!dark && openId===s.id?' open':''));
      if (!s.reload && flashId && s.id === flashId) it.classList.add('flash');
      if (s.reload && o.reload) it.appendChild(el('div', 'st-fill'));
      var row = el('div', 'st-row');
      row.appendChild(el('div', 'st-ic', s.icon||'◆'));
      var two = !!s.costOf;   // 撃つ技能：名前の下に小さく「弾 8/8　狙1P＋撃1P」
      var nm = el('div', 'st-nm'), nt = el('div', 'st-nt'), ns = el('span', '', s.name); nt.appendChild(ns); nm.appendChild(nt);
      requestAnimationFrame(function(){ fitName(nt, ns); });
      if (two){ nm.style.whiteSpace = 'normal'; nm.appendChild(el('div', 'st-sub', (s.have!=null ? '弾 '+s.have+'/'+(s.ammo||0)+'　' : '') + (s.costLabel || ''))); }
      row.appendChild(nm);
      if (s.cost!=null && !two) row.appendChild(el('div', 'st-cost', s.costLabel || s.cost+'P'));
      if (!s.reload && !two){
        var bar = el('div', 'st-bar'), bi = el('i'); bi.style.width = Math.min(100, s.rate)+'%'; bar.appendChild(bi); row.appendChild(bar);
        var rate = el('div', 'st-rate', s.rate+'%'); rate.style.color = shade(s.rate); row.appendChild(rate);
      }
      if (two){ var rt = el('div', 'st-rate', s.rate+'%'); rt.style.color = shade(s.rate); row.appendChild(rt); }
      it.appendChild(row);
      if (!dark){
        var dr = el('div', 'st-drawer'), inn = el('div', 'st-drawer-in'), strip = el('div', 'st-strip');
        if (gun){ dr.appendChild(gunPanel(s)); inn = null; }
        if (!s.reload && inn) inn.appendChild(el('div', 'st-lbl', '回数'));
        var cost = s.cost||0, n = s.costOf ? (s.max || D.maxCount) : (cost>0 ? Math.floor(points/cost) : 1);
        n = Math.max(0, Math.min(s.max || D.maxCount, n));
        var single = !gun && !s.reload && (s.max || D.maxCount) === 1;   // 1回しか使えない技能は回数を選ばず、押したら確定
        if (s.reload){   // リロード：弾の数と「弾をこめる」ボタンだけ（Pは行に出ているので出さない）
          if (inn) inn.appendChild(el('div', 'st-ammo', '弾 '+(s.have||0)+'/'+(s.ammo||0)));
          var rb = el('div', 'st-chip rl'); rb.appendChild(el('b', '', '⟳ '+D.reloadLabel));
          rb.addEventListener('click', function(e){ e.stopPropagation(); H('click'); finish(s, 1); }); strip.appendChild(rb);
          n = 0;
        }
        for (var c=1;c<=(gun ? 0 : n);c++){ (function(c){
          var ch = el('div', 'st-chip'); ch.appendChild(el('b', '', '×'+c)); if (s.costOf) ch.appendChild(el('span', '', '撃'+s.costOf(c)+'P')); else if (cost>0) ch.appendChild(el('span', '', (cost*c)+'P'));
          ch.addEventListener('click', function(e){ e.stopPropagation(); H('click'); finish(s, c); });
          strip.appendChild(ch);
        })(c); }
        if (!gun){ inn.appendChild(strip); dr.appendChild(inn); } it.appendChild(dr);
        row.addEventListener('click', function(e){
          e.stopPropagation();
          if (low || (n<1 && !s.reload && !gun)){ H('warn'); it.classList.remove('st-shake'); void it.offsetWidth; it.classList.add('st-shake'); return; }
          if (s.reload && o.reload){ reloadHere(s, it); return; }   // その場で込める（表は閉じない）
          if (single){ it.classList.add('open'); finish(s, 1); return; }
          H('tick'); openId = (openId===s.id) ? null : s.id;
          // 開いている行をつけかえる（他の行は閉じる）
          Array.prototype.forEach.call(list.querySelectorAll('.st-item.open'), function(x){ if (x!==it) x.classList.remove('open'); });
          it.classList.toggle('open', openId===s.id);
          // 下の方の行が開いたら、開いた分が見えるまで表を上にスクロール
          if (openId===s.id) setTimeout(function(){ var lr = list.getBoundingClientRect(), ir = it.getBoundingClientRect(), over = ir.bottom - lr.bottom + 8; if (over>0) list.scrollBy({ top:over, behavior:'smooth' }); }, (260/sp));
        });
      }
      return it;
    }

    // 名前が入らない時：最小 D.nameMin 倍まで文字を小さく → それでも入らなければ「…」。開いた行は横に流れて全部読める
    function fitName(nt, ns){
      if (!nt.isConnected) return; var w = nt.clientWidth; if (!w) return;
      var full = ns.offsetWidth; if (full <= w) return;
      var k = Math.max(D.nameMin, w/full); nt.style.fontSize = (k*100) + '%';
      var f2 = ns.offsetWidth; if (f2 <= w + 1) return;
      nt.classList.add('long'); nt.style.setProperty('--mx', Math.ceil(f2 - w + 4)); nt.style.setProperty('--mt', Math.max(2.5, (f2 - w)/30) + 's');
    }
    function draw(){
      list.innerHTML = '';
      var shown = skills.filter(inTab), ok = shown.filter(function(s){ return s.usable!==false; }), ng = shown.filter(function(s){ return s.usable===false; });
      // 使えるもの：Pが足りるものを上、足りないものを下
      if (tab==='fav' && !sub) ok = ok.map(function(s, i){ return [s, i]; }).sort(function(a,b){ return (rank(a[0]) - rank(b[0])) || (a[1] - b[1]); }).map(function(x){ return x[0]; });
      else ok.sort(function(a,b){ return ((a.cost>points)?1:0) - ((b.cost>points)?1:0); });
      if (sub){ var bk = el('div', 'st-more', D.backLabel); bk.addEventListener('click', function(e){ e.stopPropagation(); sub = false; openId = null; draw(); list.scrollTop = 0; }); list.appendChild(bk); }
      ok.forEach(function(s){ list.appendChild(item(s, false)); });
      if (!sub && (tab==='fav' || tab==='combat') && hasOther()){ var mb = el('div', 'st-more', D.moreLabel); mb.addEventListener('click', function(e){ e.stopPropagation(); sub = true; openId = null; draw(); list.scrollTop = 0; }); list.appendChild(mb); }
      if (!ok.length && !ng.length) list.appendChild(el('div', 'st-empty', '技能がありません'));
      if (ng.length){ list.appendChild(el('div', 'st-sep', '― '+D.unusableLabel+' ―')); ng.forEach(function(s){ list.appendChild(item(s, true)); }); }
    }

    function reloadHere(s, it){
      if (busy) return; busy = true; H('click');
      it.style.setProperty('--rl', '0.6s'); void it.offsetWidth; it.classList.add('loading');
      var t0 = Date.now();
      Promise.resolve(o.reload(s)).then(function(res){
        setTimeout(function(){
          busy = false; if (!res || done) return;
          skills = res.skills || skills; if (res.points != null) points = res.points;
          flashId = s.id; openId = null; drawPts(); draw(); flashId = null; H('thud');
        }, Math.max(0, 600 - (Date.now() - t0)));
      }, function(){ busy = false; it.classList.remove('loading'); });
    }

    // 表の外をタップで閉じる
    back.addEventListener('click', function(){ if (!busy) finish(null); });
    panel.addEventListener('click', function(e){ e.stopPropagation(); });

    function finish(s, count, ex){
      if (done) return; done = true;
      if (s) remember(s);
      panel.classList.remove('on');
      setTimeout(function(){ back.remove(); if (s){ if (o.pick) o.pick(s, count, ex); } else if (o.close) o.close(); }, 300/sp);
    }

    drawTabs(); drawPts(); draw();
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ panel.classList.add('on'); }); });
    return {
      el: back,
      close: function(){ finish(null); },
      setPoints: function(n){ points = n; drawPts(); draw(); }
    };
  }

  window.SkillTable = { VERSION:VERSION, DEFAULTS:DEFAULTS, open:open };
})();
