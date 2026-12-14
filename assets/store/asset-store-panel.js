// 素材の倉庫の画面（AssetStorePanel）
// 端末にしまった素材を見る・入れる・消す画面。中身を覚えるのは AssetStore。
//   <script src="../assets/store/asset-store.js"></script>
//   <script src="../assets/store/asset-store-panel.js"></script>
//   AssetStorePanel.open({ parent, closable:true, onClose })  → { close }
//   ・ZIPを取り込む（いくつでも選べる・順番に入れる）／フォルダから／ファイルを足す（入れる場所を選ぶ）／ZIPでバックアップ／全部消す
//   ・ゲームの素材フォルダ以外にできたフォルダは「入れる場所へ移す」でまとめて移せる
//   ・フォルダごとに開いて、試す（音・画像）・上書き・削除（削除と全部消すは2回押す）
//   ・同じ場所の素材は上書きするか選べる（端末に覚える）
//   ・「一覧をコピー」で、倉庫の素材の場所の一覧と使い方をコピー（ChatGPT などに渡す用）
(function(){
  'use strict';
  var VERSION = '1.3.1';
  var KEY = 'assetStorePanel';
  var FOLDERS = ['sfx', 'se', 'bg', 'bgm', 'model3d', 'chara', 'tachie', 'event', 'fx', 'nakoto', 'scenario'];
  var FOLDER_NAMES = { sfx:'効果音', se:'効果音（se）', bg:'背景', bgm:'BGM', model3d:'3Dモデル', chara:'キャラ', tachie:'立ち絵', event:'イベント絵', fx:'演出', nakoto:'机メニュー', scenario:'シナリオ', dice:'ダイス' };
  var css = [
    '.asp{position:fixed;inset:0;z-index:1200;background:rgba(5,4,7,.94);color:#e8e2da;font-family:"Noto Serif JP","Yu Mincho",serif;display:flex;flex-direction:column;opacity:0;transition:opacity .25s;user-select:none;-webkit-user-select:none}',
    '.asp.on{opacity:1}',
    '.asp button{font:inherit;color:#e8e2da;background:#1b1510;border:1px solid #5a4630;border-radius:8px;padding:6px 10px;min-height:36px;font-size:13px}',
    '.asp button:active{background:#3a2c1a}',
    '.asp button.warn{border-color:#8a3a2a}.asp button.arm{background:#7a2418;border-color:#e0573c}',
    '.asp-top{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid #3a2c1a;flex:0 0 auto}',
    '.asp-top b{font-weight:normal;font-size:16px;color:#c7b07c;white-space:nowrap}',
    '.asp-stat{flex:1;font-size:11px;color:#928b82;line-height:1.35;min-width:0}',
    '.asp-acts{display:flex;flex-wrap:wrap;gap:6px;padding:6px 10px;flex:0 0 auto;align-items:center}',
    '.asp-acts label{font-size:12px;color:#c9c0b4;display:flex;align-items:center;gap:4px}',
    '.asp-acts select{font:inherit;font-size:12px;background:#1b1510;color:#e8e2da;border:1px solid #5a4630;border-radius:6px;min-height:32px}',
    '.asp-prog{height:20px;margin:0 10px;position:relative;background:#140f0b;border-radius:6px;overflow:hidden;display:none;flex:0 0 auto}',
    '.asp-prog i{position:absolute;left:0;top:0;bottom:0;background:#6b5330;transition:width .15s}',
    '.asp-prog span{position:relative;font-size:11px;padding-left:6px;line-height:20px;white-space:nowrap}',
    '.asp-msg{font-size:12px;color:#c7b07c;padding:2px 10px;min-height:16px;flex:0 0 auto;white-space:pre-wrap;max-height:60px;overflow:auto}',
    '.asp-list{flex:1;overflow:auto;padding:4px 10px 20px;-webkit-overflow-scrolling:touch}',
    '.asp-fold{display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:4px;text-align:left}',
    '.asp-row{display:flex;align-items:center;gap:6px;min-height:40px;padding:2px 4px;border-bottom:1px solid #241a10}',
    '.asp-row .n{flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.asp-row .s{font-size:11px;color:#928b82;white-space:nowrap}',
    '.asp-row button{min-height:32px;padding:2px 8px;font-size:12px}',
    '.asp-empty{color:#928b82;font-size:13px;padding:16px 4px;line-height:1.7}',
    '.asp-big{position:fixed;inset:0;z-index:1201;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .2s}',
    '.asp-big.on{opacity:1}.asp-big img{max-width:94%;max-height:94%}'
  ].join('');
  function h(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function mb(n){ return n >= 1073741824 ? (n / 1073741824).toFixed(1) + 'GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; }
  function opts(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch(_){ return {}; } }
  function saveOpts(o){ try { localStorage.setItem(KEY, JSON.stringify(o)); } catch(_){} }
  function pick(accept, multi, dir){
    return new Promise(function(ok){
      var i = h('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = !!multi;
      if (dir){ i.setAttribute('webkitdirectory', ''); i.setAttribute('directory', ''); }
      i.style.display = 'none'; document.body.appendChild(i);
      i.onchange = function(){ var f = Array.prototype.slice.call(i.files || []); i.remove(); ok(f); };
      i.click();
    });
  }
  function fadeOut(a){ if (!a) return; var v = a.volume, t = setInterval(function(){ v -= .1; if (v <= 0){ clearInterval(t); a.pause(); } else a.volume = v; }, 25); }

  function open(o){
    o = o || {};
    var S = window.AssetStore; if (!S) { console.warn('AssetStorePanel: AssetStore がありません'); return { close:function(){} }; }
    if (!document.getElementById('asp-css')){ var st = h('style'); st.id = 'asp-css'; st.textContent = css; document.head.appendChild(st); }
    var O = opts(); if (O.overwrite == null) O.overwrite = true; if (!O.folder) O.folder = 'sfx';
    var root = h('div', 'asp'), busy = false, openFold = {}, audio = null, playing = '';
    var top = h('div', 'asp-top'); top.appendChild(h('b', '', '素材の倉庫')); var stat = h('div', 'asp-stat', '…'); top.appendChild(stat);
    if (o.closable !== false){ var cb = h('button', '', '閉じる'); cb.onclick = close; top.appendChild(cb); }
    root.appendChild(top);

    var acts = h('div', 'asp-acts');
    function btn(t, fn, cls){ var b = h('button', cls || '', t); b.onclick = function(){ if (!busy) fn(b); }; acts.appendChild(b); return b; }
    btn('ZIPを取り込む（いくつでも）', function(){ pick('.zip,application/zip,application/x-zip-compressed', true).then(function(f){ if (f.length) run('取り込み中', zips(f)); }); });
    function zips(fs){   // 選んだZIPを1つずつ順番に入れて、結果を合わせる
      var sum = { added:0, replaced:0, skipped:0, failed:0, errors:[] }, i = 0;
      function next(){
        if (i >= fs.length) return Promise.resolve(sum);
        var f = fs[i++], head = fs.length > 1 ? '（' + i + '/' + fs.length + '）' + f.name + '　' : '';
        return S.importZip(f, { overwrite:O.overwrite, folder:O.folder, onProgress:function(d, t, n){ prog(d, t, head + (n || '')); } })
          .then(function(r){ ['added', 'replaced', 'skipped', 'failed'].forEach(function(k){ sum[k] += r[k]; }); sum.errors = sum.errors.concat(r.errors); },
                function(e){ sum.failed++; sum.errors.push(f.name + '：' + (e && e.message || e)); })
          .then(next);
      }
      return next();
    }
    btn('フォルダから', function(){ pick('', true, true).then(function(f){ if (f.length) run('取り込み中', S.importFiles(f, { overwrite:O.overwrite, folder:O.folder, onProgress:prog })); }); });
    btn('ファイルを足す', function(){ pick('', true).then(function(f){ if (f.length) run('取り込み中', S.importFiles(f, { overwrite:O.overwrite, folder:O.folder, onProgress:prog })); }); });
    var lf = h('label'); lf.appendChild(document.createTextNode('入れる場所'));
    var sel = h('select'); FOLDERS.forEach(function(f){ var op = h('option', '', (FOLDER_NAMES[f] || f) + '（' + f + '）'); op.value = f; sel.appendChild(op); }); sel.value = O.folder;
    sel.onchange = function(){ O.folder = sel.value; saveOpts(O); }; lf.appendChild(sel); acts.appendChild(lf);
    var lo = h('label'), ck = h('input'); ck.type = 'checkbox'; ck.checked = O.overwrite; ck.onchange = function(){ O.overwrite = ck.checked; saveOpts(O); };
    lo.appendChild(ck); lo.appendChild(document.createTextNode('同じ場所は上書き')); acts.appendChild(lo);
    btn('バックアップ（ZIP）', function(){
      busy = true; msg('ZIPを作っています…'); showProg(true);
      S.backup(prog).then(function(blob){
        var d = new Date(), n = 'asset-backup_' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.zip';
        var a = h('a'); a.href = URL.createObjectURL(blob); a.download = n; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000);
        msg('「' + n + '」（' + mb(blob.size) + '）を保存しました。ダウンロードに入っています');
      }, function(e){ msg('バックアップできませんでした：' + (e && e.message || e)); }).then(function(){ busy = false; showProg(false); });
    });
    btn('一覧をコピー（ChatGPT用）', function(){
      S.list().then(function(all){
        if (!all.length){ msg('倉庫が空なので、コピーする物がありません'); return; }
        var g = {}; all.forEach(function(r){ var f = r.path.indexOf('/') > 0 ? r.path.split('/')[0] : '（いちばん上）'; (g[f] = g[f] || []).push(r.path); });
        var txt = ['【ゲームの素材の一覧（スマホの素材の倉庫に入っている物）】',
          '・サイト rintokukdx.github.io/horror-game の中のページで使える',
          '・ページの <head> で assets/store/asset-store.js を読み込む（例：tools/ のページなら <script src="../assets/store/asset-store.js"></script>）',
          '・素材は下の場所の前に assets/ を付けて、今まで通り読めばよい（例：new Audio("../assets/sfx/名前.mp3")）。倉庫にある物は自動でスマホから読まれる',
          '・素材の中身はスマホにだけあり、GitHubには無い。名前は変えずにそのまま使う', ''];
        Object.keys(g).sort().forEach(function(f){ txt.push('■ ' + f + '（' + g[f].length + '件）'); g[f].forEach(function(p){ txt.push(p); }); txt.push(''); });
        copy(txt.join('\n'), all.length);
      });
    });
    function copy(s, n){
      var done = function(){ msg(n + '件の一覧をコピーしました。ChatGPT に貼り付けて渡してください'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(done, fallback); else fallback();
      function fallback(){ var ta = h('textarea'); ta.value = s; ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch(_){ msg('コピーできませんでした'); } ta.remove(); }
    }
    var clr = btn('全部消す', function(b){
      if (!b.classList.contains('arm')){ b.classList.add('arm'); b.textContent = 'もう一度で全部消す'; setTimeout(function(){ b.classList.remove('arm'); b.textContent = '全部消す'; }, 3000); return; }
      b.classList.remove('arm'); b.textContent = '全部消す'; run('消しています', S.clear().then(function(){ return '倉庫を空にしました'; }));
    }, 'warn');
    root.appendChild(acts);
    var pg = h('div', 'asp-prog'), pgi = h('i'), pgs = h('span'); pg.appendChild(pgi); pg.appendChild(pgs); root.appendChild(pg);
    var m = h('div', 'asp-msg'); root.appendChild(m);
    var list = h('div', 'asp-list'); root.appendChild(list);
    (o.parent || document.body).appendChild(root);
    requestAnimationFrame(function(){ root.classList.add('on'); });

    function msg(t){ m.textContent = t || ''; }
    function showProg(on){ pg.style.display = on ? 'block' : 'none'; if (!on){ pgi.style.width = '0'; pgs.textContent = ''; } }
    function prog(done, total, name){ var p = total ? done / total * 100 : 0; pgi.style.width = p + '%'; pgs.textContent = done + ' / ' + total + (name ? '　' + name : ''); }
    function run(label, p){
      busy = true; msg(label + '…'); showProg(true);
      return p.then(function(r){
        if (typeof r === 'string') return msg(r);
        var t = '入れた ' + r.added + '　上書き ' + r.replaced + '　とばした ' + r.skipped + (r.failed ? '　失敗 ' + r.failed : '');
        if (r.skipped) t += '\n（とばした＝同じ場所に既にある・プログラムのファイル・使えない場所）';
        if (r.errors && r.errors.length) t += '\n' + r.errors.slice(0, 5).join('\n');
        if (S.status() === 'wait') t += '\nゲームに反映されるのは、次にページを開いた時からです';
        msg(t);
      }, function(e){ msg('できませんでした：' + (e && e.message || e)); }).then(function(){ busy = false; showProg(false); render(); });
    }

    function render(){
      S.usage().then(function(u){
        var sw = { on:'働いています', wait:'次に開いた時から働きます', off:'このブラウザでは使えません' }[S.status()];
        stat.textContent = u.count + '件・' + mb(u.bytes) + (u.quota ? '　／　端末の空き 約' + mb(Math.max(0, u.quota - u.used)) : '') +
          '　／　取り出し口：' + sw + (u.persisted ? '' : '　／　ブラウザが空きを作る時に消える可能性あり（バックアップ推奨）') + '　v' + VERSION;
      });
      S.list().then(function(all){
        list.innerHTML = '';
        if (!all.length){ list.appendChild(h('div', 'asp-empty', 'まだ何も入っていません。\n素材をまとめたZIPを「ZIPを取り込む」で入れてください。\nZIPの中は assets/sfx/〇〇.mp3 や sfx/〇〇.mp3 のように、ゲームの assets フォルダと同じ並びにします。\n倉庫に無い素材は、今まで通りサーバーから読みます。')); list.firstChild.style.whiteSpace = 'pre-line'; return; }
        var groups = {};
        all.forEach(function(r){ var f = r.path.indexOf('/') > 0 ? r.path.slice(0, r.path.lastIndexOf('/')) : '（いちばん上）'; (groups[f] = groups[f] || []).push(r); });
        Object.keys(groups).sort().forEach(function(f){
          var g = groups[f], size = g.reduce(function(s, r){ return s + r.size; }, 0), top = f.split('/')[0];
          var fb = h('button', 'asp-fold'); fb.appendChild(h('span', '', (openFold[f] ? '▼ ' : '▶ ') + f + (FOLDER_NAMES[top] && f === top ? '（' + FOLDER_NAMES[top] + '）' : '')));
          fb.appendChild(h('span', 'asp-stat', g.length + '件・' + mb(size)));
          fb.onclick = function(){ openFold[f] = !openFold[f]; render(); };
          list.appendChild(fb);
          if (typeof S.backupFolder === 'function'){
            var zb = h('button', '', 'このフォルダをZIP出力');
            zb.style.cssText = 'margin:2px 0 6px 18px;font-size:12px;min-height:32px';
            zb.onclick = function(){
              if (busy) return;
              busy = true; msg('ZIPを作っています…'); showProg(true);
              var folder = f === '（いちばん上）' ? '' : f;
              var name = 'asset-backup_' + (folder || 'root').replace(/[^a-zA-Z0-9_.-]/g, '_') + '.zip';
              S.backupFolder(folder, prog).then(function(blob){
                var a = h('a'), url = URL.createObjectURL(blob);
                a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
                setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
                msg('「' + name + '」（' + mb(blob.size) + '）のダウンロードを開始しました');
              }).catch(function(e){ msg('バックアップできませんでした：' + (e && e.message || e)); }).then(function(){ busy = false; showProg(false); });
            };
            list.appendChild(zb);
          }
          if (f !== '（いちばん上）' && (f.indexOf('/') > 0 || (FOLDERS.indexOf(f) < 0 && !FOLDER_NAMES[f]))){   // ゲームの素材フォルダ以外・フォルダの中のフォルダ
            var to = O.folder, mv = h('button', '', '↳ この' + g.length + '件を「' + (FOLDER_NAMES[to] || to) + '（' + to + '）」へ移す');
            mv.style.cssText = 'margin:2px 0 6px 18px;font-size:12px;min-height:32px';
            mv.onclick = function(){ if (!busy) run('移しています', S.moveFolder(f, to, prog).then(function(n){ return '「' + f + '」の' + n + '件を ' + to + ' へ移しました'; })); };
            list.appendChild(mv);
          }
          if (openFold[f]) g.forEach(function(r){ list.appendChild(row(r)); });
        });
      });
    }
    function row(r){
      var e = h('div', 'asp-row'), name = r.path.split('/').pop();
      e.appendChild(h('span', 'n', name)); e.appendChild(h('span', 's', mb(r.size)));
      if (r.kind === 'sound'){
        var pb = h('button', '', playing === r.path ? '■' : '▶');
        pb.onclick = function(){
          if (playing === r.path){ fadeOut(audio); audio = null; playing = ''; pb.textContent = '▶'; return; }
          if (audio) fadeOut(audio);
          S.url(r.path).then(function(u){ audio = new Audio(u); audio.volume = .8; playing = r.path; audio.onended = function(){ playing = ''; pb.textContent = '▶'; }; audio.play().catch(function(){}); render(); });
        };
        e.appendChild(pb);
      } else if (r.kind === 'image'){
        var vb = h('button', '', '見る');
        vb.onclick = function(){ S.url(r.path).then(function(u){ var b = h('div', 'asp-big'), im = h('img'); im.src = u; b.appendChild(im); b.onclick = function(){ b.classList.remove('on'); setTimeout(function(){ b.remove(); }, 220); }; root.appendChild(b); requestAnimationFrame(function(){ b.classList.add('on'); }); }); };
        e.appendChild(vb);
      }
      var ob = h('button', '', '上書き');
      ob.onclick = function(){ if (busy) return; pick('', false).then(function(f){ if (f[0]) run('上書き中', S.put(r.path, f[0]).then(function(){ return '「' + r.path + '」を上書きしました'; })); }); };
      e.appendChild(ob);
      var db = h('button', 'warn', '削除');
      db.onclick = function(){
        if (busy) return;
        if (!db.classList.contains('arm')){ db.classList.add('arm'); db.textContent = 'もう一度'; setTimeout(function(){ db.classList.remove('arm'); db.textContent = '削除'; }, 3000); return; }
        if (playing === r.path){ fadeOut(audio); audio = null; playing = ''; }
        run('消しています', S.remove(r.path).then(function(){ return '「' + r.path + '」を消しました（サーバーにあればそちらを読みます）'; }));
      };
      e.appendChild(db);
      return e;
    }
    var off = S.onChange(function(){ if (!busy) render(); });
    function close(){
      if (audio) fadeOut(audio); off();
      root.classList.remove('on'); setTimeout(function(){ root.remove(); }, 260);
      if (o.onClose) o.onClose();
    }
    render();
    return { close:close };
  }
  window.AssetStorePanel = { VERSION:VERSION, open:open };
})();
