// モーション確認（MotionLab）
// キャラを選んで、動き（待機・歩く・斬る…）を1つずつ再生して確かめる画面。
// 「追加」でスマホの動き入りGLBを読み込み、動きの枠に割り当てる（しまう・覚えるのは部品 MotionShelf）。
// 映すのは 3Dキャラ部品 Chara3D。骨の種類が違う動き（Mixamo → Tripo）は Chara3D が自動で移し替える。
//
//   <script src="../assets/model3d/motion-shelf.js"></script>
//   <script src="../assets/model3d/motion-lab.js"></script>
//   MotionLab.open({ parent:要素, models:[{ name:'大学生（男）', url, motionFrom, clipsFrom, height }], onClose:function(changed){} })
//   changed＝割り当てを変えたか。閉じた時に Chara3D.refreshMotions() も呼ぶ
(function(){
  var VERSION = '1.0.0';
  // 動きの枠。pose＝骨を曲げて作る形（ファイルの動きは割り当てない）
  var SLOTS = [
    { id:'idle', name:'待機', loop:true }, { id:'walk', name:'歩く', loop:true }, { id:'run', name:'走る', loop:true },
    { id:'slash', name:'斬る・殴る' }, { id:'chop', name:'振り下ろす' }, { id:'kick', name:'蹴る' }, { id:'fire', name:'撃つ' },
    { id:'cast', name:'呪文' }, { id:'hit', name:'痛がる' }, { id:'afraid', name:'怯える', loop:true },
    { id:'fall', name:'倒れる' }, { id:'defeat', name:'やられる' }, { id:'dance', name:'踊る', loop:true },
    { id:'crouch', name:'しゃがむ', pose:true }, { id:'prone', name:'伏せる', pose:true }
  ];
  var FROM = { added:['追加', '#ffcf6b'], own:['入っている', '#9fd18b'], moved:['移した', '#8bc3d1'], lend:['借りた', '#b6a3d8'], lib:['書庫', '#d8a3b6'], pose:['骨で作る', '#928b82'] };
  var css = ''
    + '.ml-back{position:fixed;inset:0;z-index:150;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .3s ease;}'
    + '.ml-back.on{opacity:1;}'
    + '.ml-panel{width:calc(100% - 16px);height:calc(100% - 16px);display:flex;flex-direction:column;background:#120e0b;border:1px solid #6b5a3a;border-radius:6px;color:#e8e2da;font-family:"Noto Serif JP","Yu Mincho",serif;}'
    + '.ml-top{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid #3a3020;overflow-x:auto;}'
    + '.ml-top b{font-weight:normal;font-size:15px;color:#c7b07c;margin-right:6px;white-space:nowrap;}'
    + '.ml-btn{font:inherit;font-size:13px;padding:5px 10px;background:#1d1712;color:#c7b07c;border:1px solid #6b5a3a;border-radius:4px;white-space:nowrap;}'
    + '.ml-btn.on{background:#3a2e1c;color:#f3e3bd;border-color:#c7b07c;}'
    + '.ml-main{flex:1;display:flex;min-height:0;}'
    + '.ml-view{width:40%;position:relative;border-right:1px solid #3a3020;touch-action:none;}'
    + '.ml-view canvas{position:absolute;inset:0;width:100%;height:100%;}'
    + '.ml-now{position:absolute;left:8px;top:6px;font-size:13px;color:#c7b07c;pointer-events:none;}'
    + '.ml-hint{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:11px;color:#928b82;pointer-events:none;}'
    + '.ml-list{flex:1;overflow-y:auto;padding:4px 10px 10px;-webkit-overflow-scrolling:touch;}'
    + '.ml-row{display:flex;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid rgba(199,176,124,.15);font-size:14px;}'
    + '.ml-row .n{flex:1;}'
    + '.ml-tag{font-size:11px;padding:1px 6px;border-radius:8px;border:1px solid currentColor;white-space:nowrap;}'
    + '.ml-none{color:#7a3b32;}'
    + '.ml-h{font-size:13px;color:#c7b07c;margin:12px 0 4px;letter-spacing:.1em;}'
    + '.ml-note{font-size:12px;color:#928b82;line-height:1.7;margin-top:8px;}'
    + '.ml-pick{position:absolute;inset:0;z-index:2;background:rgba(10,8,6,.96);display:flex;flex-direction:column;opacity:0;transition:opacity .25s ease;}'
    + '.ml-pick.on{opacity:1;}';
  function inject(){ if (document.getElementById('ml-css')) return; var s = document.createElement('style'); s.id = 'ml-css'; s.textContent = css; document.head.appendChild(s); }
  function h(tag, cls, txt){ var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function fadeIn(e){ requestAnimationFrame(function(){ e.classList.add('on'); }); }
  function fadeOut(e){ e.classList.remove('on'); setTimeout(function(){ e.remove(); }, 300); }

  function open(o){
    inject(); o = o || {};
    var models = o.models || [], mi = 0, k = null, cur = 'idle', changed = false, azim = 20;
    var back = h('div', 'ml-back'), panel = h('div', 'ml-panel'), top = h('div', 'ml-top'), main = h('div', 'ml-main');
    var view = h('div', 'ml-view'), cv = document.createElement('canvas'), now = h('div', 'ml-now'), list = h('div', 'ml-list');
    view.appendChild(cv); view.appendChild(now); view.appendChild(h('div', 'ml-hint', '左右になぞると回る'));
    main.appendChild(view); main.appendChild(list);
    top.appendChild(h('b', '', 'モーション確認'));
    var mbtn = models.map(function(m, i){ var b = h('button', 'ml-btn', m.name); b.onclick = function(){ pickModel(i); }; top.appendChild(b); return b; });
    var cl = h('button', 'ml-btn', '閉じる'); cl.style.marginLeft = 'auto'; top.appendChild(cl);
    panel.appendChild(top); panel.appendChild(main); back.appendChild(panel); document.body.appendChild(back); fadeIn(back);   // 画面の一番上に出す（右上のボタンより前）

    // なぞって回す
    var dx = null;
    view.addEventListener('pointerdown', function(e){ dx = e.clientX; view.setPointerCapture(e.pointerId); });
    view.addEventListener('pointermove', function(e){ if (dx == null) return; azim += (e.clientX - dx)*.8; dx = e.clientX; if (k) k.view(15, azim); });
    view.addEventListener('pointerup', function(){ dx = null; });

    function size(){ var r = view.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.max(1, r.width*d|0); cv.height = Math.max(1, r.height*d|0); }
    function pickModel(i){
      mi = i; mbtn.forEach(function(b, j){ b.classList.toggle('on', j === i); });
      if (k) k.dispose();
      var m = models[i]; size();
      k = window.Chara3D.create({ url:m.url, motionFrom:m.motionFrom, clipsFrom:m.clipsFrom, canvas:cv, height:(m.height || 1.5)*1.5 });   // 大きめに映す
      k.view(15, azim); cur = 'idle';
      var wait = setInterval(function(){ if (!k || k.dead){ clearInterval(wait); return; } if (k.ready){ clearInterval(wait); render(); } }, 100);
      render();
    }
    function play(s){
      if (!k || !k.ready) return; cur = s.id;
      k.crouch(s.id === 'crouch'); k.prone(s.id === 'prone');
      k.setIdle(null);
      if (!s.pose) k.play(s.id, { restart:true, after:'idle' }); else k.play('idle');
      render();
    }
    function render(){
      var keep = list.scrollTop; list.innerHTML = '';
      var m = models[mi], nm = (SLOTS.filter(function(s){ return s.id === cur; })[0] || (window.IdleMoves ? IdleMoves.list.filter(function(x){ return 'im_' + x.id === cur; })[0] : null) || {}).name || '';
      now.textContent = m ? m.name + '：' + nm : '';
      var asg = window.MotionShelf ? MotionShelf.assigned(m && m.url) : {};
      SLOTS.forEach(function(s){
        var r = h('div', 'ml-row'), src = k && k.ready ? k.sourceOf(s.id) : null;
        var p = h('button', 'ml-btn' + (cur === s.id ? ' on' : ''), '▶'); p.onclick = function(){ play(s); }; r.appendChild(p);
        r.appendChild(h('span', 'n', s.name));
        if (s.id === 'idle' && src !== 'added' && src !== 'own') r.appendChild(h('span', 'ml-tag ml-none', '止まった形'));
        else if (src){ var t = h('span', 'ml-tag', FROM[src][0]); t.style.color = FROM[src][1]; r.appendChild(t); }
        else r.appendChild(h('span', 'ml-tag ml-none', 'なし'));
        if (!s.pose && window.MotionShelf){
          var a = h('button', 'ml-btn', asg[s.id] ? '替える' : '追加'); a.onclick = function(){ chooser(s); }; r.appendChild(a);
          if (asg[s.id]){ var x = h('button', 'ml-btn', '外す'); x.onclick = function(){ MotionShelf.unassign(m.url, s.id); changed = true; k.refreshMotions().then(render); }; r.appendChild(x); }
        }
        list.appendChild(r);
      });
      // 部品 IdleMoves の待機（ファイル不要。骨を式で動かす）
      if (window.IdleMoves){
        var ch = IdleMoves.chosen(m && m.url), useNow = k && k.ready && !k.idleId ? k.idleBase() : null;   // 自動で使われている待機
        list.appendChild(h('div', 'ml-h', '待機の種類（ふだんの待機）' + (ch ? '' : '：今は自動')));
        IdleMoves.list.forEach(function(x){
          if (x.kind === 'quirk' && !list.querySelector('.ml-q')){ var hq = h('div', 'ml-h ml-q', 'ときどき出るクセ（待機の間に自動で出る）'); list.appendChild(hq); }
          var r = h('div', 'ml-row'), p = h('button', 'ml-btn' + (cur === 'im_' + x.id ? ' on' : ''), '▶');
          p.onclick = function(){ if (!k || !k.ready) return; cur = 'im_' + x.id; k.crouch(false); k.prone(false);
            if (x.kind === 'base'){ k.setIdle(x.id); k.play('idle'); } else { k.play('idle'); k.quirk(x.id); } render(); };
          r.appendChild(p); r.appendChild(h('span', 'n', x.name));
          if (x.kind === 'base'){
            if (ch === x.id){ var t = h('span', 'ml-tag', 'この待機'); t.style.color = '#ffcf6b'; r.appendChild(t); }
            else if (!ch && useNow === x.id){ var t2 = h('span', 'ml-tag', '自動'); t2.style.color = '#928b82'; r.appendChild(t2); }
            var c = h('button', 'ml-btn', ch === x.id ? '自動に戻す' : 'これにする');
            c.onclick = function(){ IdleMoves.choose(m.url, ch === x.id ? null : x.id); changed = true; k.setIdle(null); k.play('idle'); render(); };
            r.appendChild(c);
          }
          list.appendChild(r);
        });
      }
      list.appendChild(h('div', 'ml-note', '待機の種類：ファイルが無くても使える待機の動き。「これにする」でそのキャラの待機に決まり、端末に覚えます（戦闘にも反映）。待機の動きが無いキャラは自動で「重心移動」（戦闘中は「戦闘の構え」）になります。「入っている」＝モデルに元から入っている動き、「移した」「借りた」＝ほかのモデルの動きを使っている、「追加」＝ここで足した動き。待機が「止まった形」だと、立っているだけで動きません。追加で、動き入りのGLB（TripoやMixamoで動きを付けたもの）を選ぶと、その中の動きを割り当てられます。'));
      list.scrollTop = keep;
    }
    // 動きを選ぶ画面：しまってあるファイルの動き一覧＋ファイルを読み込む
    function chooser(s){
      var m = models[mi], pk = h('div', 'ml-pick'), bar = h('div', 'ml-top'), body = h('div', 'ml-list');
      bar.appendChild(h('b', '', m.name + '・' + s.name + ' に割り当てる動き'));
      var add = h('button', 'ml-btn', 'ファイルを読み込む'), inp = document.createElement('input'), cb = h('button', 'ml-btn', 'やめる');
      inp.type = 'file'; inp.accept = '.glb,model/gltf-binary'; inp.multiple = true; inp.style.display = 'none';
      cb.style.marginLeft = 'auto'; bar.appendChild(add); bar.appendChild(cb); pk.appendChild(bar); pk.appendChild(body); pk.appendChild(inp);
      panel.style.position = 'relative'; panel.appendChild(pk); fadeIn(pk);
      cb.onclick = function(){ fadeOut(pk); };
      add.onclick = function(){ inp.click(); };
      inp.onchange = function(){
        var fs = Array.prototype.slice.call(inp.files || []); if (!fs.length) return;
        body.innerHTML = ''; body.appendChild(h('div', 'ml-note', '読み込み中…'));
        Promise.all(fs.map(function(f){ return MotionShelf.addFile(f); })).then(fill);
      };
      function fill(){
        body.innerHTML = '';
        MotionShelf.files().then(function(fs){
          if (!fs.length){ body.appendChild(h('div', 'ml-note', 'まだ動きのファイルがありません。「ファイルを読み込む」から、動き入りのGLBを選んでください。')); return; }
          var loader = window.Chara3D.parseGLB;
          fs.forEach(function(f){
            body.appendChild(h('div', 'ml-h', f.name + '（' + Math.round(f.size/1024) + 'KB）'));
            var box = h('div'); body.appendChild(box);
            var del = h('button', 'ml-btn', 'このファイルを消す'); del.onclick = function(){ MotionShelf.removeFile(f.id).then(function(){ changed = true; k.refreshMotions(); fill(); render(); }); };
            loader(f.id).then(function(names){
              if (!names.length) box.appendChild(h('div', 'ml-note', 'このファイルには動きが入っていません。'));
              names.forEach(function(n){
                var r = h('div', 'ml-row'), b = h('button', 'ml-btn', 'これにする');
                r.appendChild(h('span', 'n', n)); r.appendChild(b);
                b.onclick = function(){ MotionShelf.assign(m.url, s.id, f.id, n); changed = true; fadeOut(pk); k.refreshMotions().then(function(){ play(s); }); };
                box.appendChild(r);
              });
              box.appendChild(del);
            });
          });
        });
      }
      fill();
    }
    function close(){ if (k) k.dispose(); k = null; fadeOut(back); if (changed && window.Chara3D) Chara3D.refreshMotions(); if (o.onClose) o.onClose(changed); }
    cl.onclick = close;
    if (models.length) pickModel(0);
    return { close:close };
  }
  window.MotionLab = { VERSION:VERSION, SLOTS:SLOTS, open:open };
})();
