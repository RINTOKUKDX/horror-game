// 音係（SoundBox）
// BGM・環境音・効果音（SE）を鳴らす部品。どれもフェードで入ってフェードで消える。
// ページからは「このBGMにして」「この環境音を流して」「この音を1回鳴らして」だけを頼む。
//
//   var snd = SoundBox.create({ base:'../assets/' });   base＝素材の置き場所（sfx/名前.mp3 を探す）
//   snd.unlock()                 最初のタップの中で呼ぶ（スマホは触るまで音が出せないため）
//   snd.bgm('battle')            BGM を切り替える（前の曲はフェードで消える）。null で止める
//                                名前はプログラムで作る仮の曲（'battle'＝戦闘、'explore'＝探索）か、{ url:'bgm/曲.mp3' }（用意した曲。素材えらびで選んだ場所をそのまま渡せる）
//   snd.amb('港')                環境音（くり返し流す）。null で止める。{ vol:.5 } で大きさ
//   snd.se('拳銃を撃つ', { vol, rate, max, delay })   効果音を1回。max＝長い音を何秒で切るか（最後はフェード）
//   snd.ui('knock'|'switch', 強い)   ボタンの音（knock＝重い木の「コッ」をその場で作る、switch＝古いスイッチの「カチッ」）。強い＝決定
//   snd.volume('bgm'|'amb'|'se'|'master', 0〜1)   音量
//   snd.mute(true/false)
//   snd.muffle(true/false)       BGM を籠った音にする（壁の向こう・モニター越しのような音）。なめらかに切り替え
//   snd.static(秒, 大きさ)       ザザッという短いノイズ（フェードで入って消える）
(function(){
  var VERSION = '1.2.0';

  // 数値はここに集める
  var DEFAULTS = {
    master: .9, bgm: .7, amb: .45, se: .8,   // 音量
    bgmIn: 1.6, bgmOut: 1.2,                 // BGM のフェード（秒）
    ambIn: 2.0, ambOut: 1.5,                 // 環境音のフェード（秒）
    seTail: .25,                             // 効果音を max で切る時のフェード（秒）
    muffle: { hz:650, q:.9, sec:.6 },        // 籠った音：残す高さの上限（Hz）・こもり方・切り替えの秒
    staticVol: .22,                          // ザザッの大きさ
    beat: .78,                               // 戦闘の曲の鼓動の間隔（秒）
    ui: { knock:{ f:[210, 115], len:.09, vol:[.55, 1], noise:950 },   // ボタンの「コッ」：音の高さ（始め→終わり Hz）・長さ（秒）・大きさ［弱い, 決定］・木の響き（Hz）
          'switch':{ name:'スイッチを押す', max:.16, vol:[.55, 1.05] } }   // ボタンの「カチッ」：素材・切る長さ（秒）・大きさ［弱い, 決定］
  };

  function create(o){
    o = o || {};
    var base = o.base || '../assets/', D = Object.assign({}, DEFAULTS, o.defaults || {});
    var AC = null, master, lp, busB, busA, busS, nbuf, buffers = {}, cur = { bgm:null, amb:null }, muted = false, beatT = 0, timer = 0;

    function ctx(){
      if (AC) return AC;
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(_){ return null; }
      master = AC.createGain(); master.gain.value = D.master; master.connect(AC.destination);
      busB = AC.createGain(); busB.gain.value = D.bgm; lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = .7; busB.connect(lp); lp.connect(master);
      busA = AC.createGain(); busA.gain.value = D.amb; busA.connect(master);
      busS = AC.createGain(); busS.gain.value = D.se; busS.connect(master);
      nbuf = AC.createBuffer(1, AC.sampleRate*3, AC.sampleRate);   // ブラウンノイズ（風やざわめきの元）
      var d = nbuf.getChannelData(0), last = 0;
      for (var i=0;i<d.length;i++){ var w = Math.random()*2-1; last = (last + .02*w)/1.02; d[i] = last*3.5; }
      timer = setInterval(tick, 120);
      return AC;
    }
    function unlock(){ var a = ctx(); if (a && a.state !== 'running'){ try{ a.resume(); }catch(_){} } }
    // 名前だけ → sfx/名前.mp3、'bgm/曲.mp3' のような場所 → base から、'../' や http で始まる → そのまま
    function url(name){
      if (/^(https?:|blob:|data:|\.\.?\/|\/)/.test(name)) return name;
      if (/\.(mp3|ogg|wav|m4a)$/i.test(name)) return base + name.split('/').map(encodeURIComponent).join('/');
      return base + 'sfx/' + encodeURIComponent(name) + '.mp3';
    }
    function load(name){
      var u = url(name);
      if (!buffers[u]) buffers[u] = fetch(u).then(function(r){ if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then(function(b){ return new Promise(function(ok, ng){ AC.decodeAudioData(b, ok, ng); }); })
        .catch(function(){ buffers[u] = null; return null; });
      return buffers[u];
    }
    function fadeTo(g, v, sec){ var t = AC.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + sec); }
    function lfo(rate, depth, param, out){ var x = AC.createOscillator(); x.frequency.value = rate; var g = AC.createGain(); g.gain.value = depth; x.connect(g); g.connect(param); x.start(); out.push(x); }

    // ===== 仮の曲（プログラムで作る）=====
    var SYNTH = {
      battle: function(dest, nodes){   // 不協和な低い弦＋高い耳鳴り（鼓動は tick で足す）
        var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650; f.connect(dest); lfo(.25, 300, f.frequency, nodes);
        [110, 116.5, 155.6, 233].forEach(function(fr){ var x = AC.createOscillator(); x.type = 'sawtooth'; x.frequency.value = fr; x.detune.value = Math.random()*14-7;
          var g = AC.createGain(); g.gain.value = .035; x.connect(g); g.connect(f); x.start(); nodes.push(x); });
        [1760, 1864].forEach(function(fr){ var x = AC.createOscillator(); x.frequency.value = fr; var g = AC.createGain(); g.gain.value = .006; x.connect(g); g.connect(dest); x.start(); nodes.push(x); lfo(5.5, .005, g.gain, nodes); });
      },
      explore: function(dest, nodes){   // 風と低いうなり
        var s = AC.createBufferSource(); s.buffer = nbuf; s.loop = true;
        var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 1.2;
        var g = AC.createGain(); g.gain.value = .55; s.connect(f); f.connect(g); g.connect(dest); s.start(); nodes.push(s);
        lfo(.07, 260, f.frequency, nodes); lfo(.11, .3, g.gain, nodes);
        [55, 55.6, 82.6].forEach(function(fr, k){ var x = AC.createOscillator(); x.frequency.value = fr; var gg = AC.createGain(); gg.gain.value = k<2 ? .05 : .018; x.connect(gg); gg.connect(dest); x.start(); nodes.push(x); });
      }
    };
    function tone(t, type, f0, f1, dur, peak, dest){
      var x = AC.createOscillator(); x.type = type; x.frequency.setValueAtTime(f0, t); if (f1) x.frequency.exponentialRampToValueAtTime(f1, t+dur);
      var g = AC.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t+.005); g.gain.exponentialRampToValueAtTime(.0001, t+dur);
      x.connect(g); g.connect(dest); x.start(t); x.stop(t+dur+.1);
    }
    function tick(){   // 戦闘の曲：心臓の鼓動のような低い太鼓
      var B = cur.bgm; if (!AC || !B || B.name !== 'battle' || B.dying) return;
      var t = AC.currentTime; if (beatT < t) beatT = t + .1;
      while (beatT < t + .4){ tone(beatT, 'sine', 62, 34, .28, .55, B.g); tone(beatT+.2, 'sine', 55, 32, .25, .35, B.g); beatT += D.beat; }
    }

    // 流れている物（BGM・環境音）をフェードで消して止める
    function stopTrack(T, sec){
      if (!T || T.dying) return; T.dying = true; fadeTo(T.g, 0, sec);
      setTimeout(function(){ T.nodes.forEach(function(n){ try{ n.stop(); }catch(_){} }); try{ T.g.disconnect(); }catch(_){} }, sec*1000 + 100);
    }
    function startTrack(kind, spec, bus, fin, vol){
      var T = { name:typeof spec === 'string' ? spec : (spec.url || spec.name), g:AC.createGain(), nodes:[] };
      T.g.gain.value = 0; T.g.connect(bus); cur[kind] = T;
      function go(){ if (T.dying) return; fadeTo(T.g, vol, fin); }
      if (kind === 'bgm' && SYNTH[spec]){ SYNTH[spec](T.g, T.nodes); go(); return; }
      load(typeof spec === 'string' ? spec : spec.url).then(function(buf){
        if (!buf || T.dying) return;
        var s = AC.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(T.g); s.start(0, Math.random()*Math.max(0, buf.duration-1)); T.nodes.push(s); go();
      });
    }
    function bgm(spec, opt){
      if (!ctx()) return; opt = opt || {};
      var key = spec && (typeof spec === 'string' ? spec : spec.url);
      if (cur.bgm && !cur.bgm.dying && cur.bgm.name === key) return;
      stopTrack(cur.bgm, opt.out || D.bgmOut); cur.bgm = null;
      if (spec) startTrack('bgm', spec, busB, opt.in || D.bgmIn, opt.vol != null ? opt.vol : 1);
    }
    function amb(spec, opt){
      if (!ctx()) return; opt = opt || {};
      if (cur.amb && !cur.amb.dying && cur.amb.name === spec) return;
      stopTrack(cur.amb, opt.out || D.ambOut); cur.amb = null;
      if (spec) startTrack('amb', spec, busA, opt.in || D.ambIn, opt.vol != null ? opt.vol : 1);
    }
    // 効果音：長い音は max 秒で、最後をフェードさせて切る（間延びさせない）
    function se(name, opt){
      if (!ctx() || muted) return; opt = opt || {};
      load(name).then(function(buf){
        if (!buf) return;
        var t = AC.currentTime + (opt.delay || 0), s = AC.createBufferSource(), g = AC.createGain(), v = opt.vol != null ? opt.vol : 1;
        s.buffer = buf; s.playbackRate.value = opt.rate || 1; s.connect(g); g.connect(busS);
        var len = buf.duration / (opt.rate || 1), end = opt.max ? Math.min(len, opt.max) : len, tail = Math.min(D.seTail, end/2);
        g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + end - tail); g.gain.linearRampToValueAtTime(0, t + end);
        s.start(t); s.stop(t + end + .05);
      });
    }
    // ボタンの音
    function ui(kind, strong){
      if (!ctx() || muted) return; var U = D.ui[kind] || D.ui.knock, k = strong ? 1 : 0;
      if (kind === 'switch'){ se(U.name, { vol:U.vol[k], max:U.max, rate:strong ? .92 : 1.05 }); return; }
      var t = AC.currentTime + .005, v = U.vol[k], len = U.len*(strong ? 1.35 : 1);
      var o1 = AC.createOscillator(), g1 = AC.createGain(); o1.type = 'sine';   // 低い胴鳴り
      o1.frequency.setValueAtTime(U.f[0]*(strong ? .85 : 1), t); o1.frequency.exponentialRampToValueAtTime(U.f[1], t + len);
      g1.gain.setValueAtTime(.0001, t); g1.gain.exponentialRampToValueAtTime(v, t + .004); g1.gain.exponentialRampToValueAtTime(.0001, t + len*1.4);
      o1.connect(g1); g1.connect(busS); o1.start(t); o1.stop(t + len*1.5);
      var n = AC.createBufferSource(), bp = AC.createBiquadFilter(), g2 = AC.createGain();   // 木を叩いた「コ」の擦れ
      n.buffer = nbuf; bp.type = 'bandpass'; bp.frequency.value = U.noise; bp.Q.value = 3;
      g2.gain.setValueAtTime(v*.9, t); g2.gain.exponentialRampToValueAtTime(.0001, t + .035*(strong ? 1.4 : 1));
      n.connect(bp); bp.connect(g2); g2.connect(busS); n.start(t, Math.random()*2, .08);
    }
    function volume(kind, v){ D[kind] = v; if (!AC) return; var g = { master:master, bgm:busB, amb:busA, se:busS }[kind]; if (g) fadeTo(g, muted && kind==='master' ? 0 : v, .2); }
    function muffle(on){ if (!ctx()) return; var t = AC.currentTime, f = lp.frequency, M = D.muffle;
      f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(on ? M.hz : 20000, t + M.sec);
      lp.Q.setTargetAtTime(on ? M.q : .7, t, M.sec/3); }
    function staticNoise(sec, vol){ if (!ctx() || muted) return; sec = sec || .35; vol = (vol == null ? 1 : vol) * D.staticVol;
      var n = AC.createBufferSource(), b = AC.createBuffer(1, Math.ceil(AC.sampleRate*sec), AC.sampleRate), d = b.getChannelData(0);
      for (var i=0, c=1; i<d.length; i++){ if (Math.random() < .002) c = .3 + Math.random()*.9; d[i] = (Math.random()*2-1)*c; }   // ザザッ：白いノイズの強さが途切れ途切れに揺れる
      n.buffer = b; var bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = .6;
      var g = AC.createGain(), t = AC.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .04); g.gain.setValueAtTime(vol, t + sec*.6); g.gain.linearRampToValueAtTime(0, t + sec);
      n.connect(bp); bp.connect(g); g.connect(busS); n.start(t); n.stop(t + sec + .05); }
    function mute(on){ muted = !!on; if (AC) fadeTo(master, muted ? 0 : D.master, .4); }
    function preload(list){ if (!ctx()) return; list.forEach(load); }

    return { unlock:unlock, bgm:bgm, amb:amb, se:se, ui:ui, volume:volume, mute:mute, muffle:muffle, static:staticNoise, preload:preload, muted:function(){ return muted; } };
  }

  window.SoundBox = { VERSION:VERSION, DEFAULTS:DEFAULTS, create:create };
})();
