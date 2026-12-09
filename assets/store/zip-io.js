// ZIPの読み書き（ZipIO）
// ZIPの中身を1つずつ取り出す・ファイルをまとめてZIPにするだけの部品。ライブラリ不要（ブラウザの DecompressionStream を使う）。
// 素材の倉庫（AssetStore）が取り込み・バックアップで使う。必要な時に AssetStore が読み込む。
//
//   ZipIO.list(file)                  → Promise<[{ name, dir, size, method, ... }]>  中身の一覧（中身はまだ読まない）
//   ZipIO.extract(file, entry, type)  → Promise<Blob>      1つ取り出す（無圧縮・deflate）
//   ZipIO.build(entries, onProgress)  → Promise<Blob>      entries：[{ name, get:()=>Promise<Blob> }]（無圧縮でまとめる）
//   ・名前は UTF-8。印の無い古いZIPは Shift_JIS も試す。パスワード付きは使えない
(function(){
  'use strict';
  var VERSION = '1.0.0';
  var TABLE = null;
  function crc32(u8){
    if (!TABLE){ TABLE = new Uint32Array(256); for (var n = 0; n < 256; n++){ var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLE[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) crc = TABLE[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function view(blob, s, e){ return blob.slice(s, e).arrayBuffer().then(function(b){ return new DataView(b); }); }
  function decodeName(bytes, utf8){
    if (utf8) return new TextDecoder().decode(bytes);
    try { return new TextDecoder('utf-8', { fatal:true }).decode(bytes); } catch(_){}
    try { return new TextDecoder('shift_jis').decode(bytes); } catch(_){ return new TextDecoder().decode(bytes); }
  }
  function big(dv, o){ return Number(dv.getBigUint64(o, true)); }

  function list(file){
    var size = file.size, tail = Math.min(size, 65557), base = size - tail;
    return view(file, base, size).then(function(dv){
      var e = -1;
      for (var i = tail - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50){ e = i; break; }
      if (e < 0) throw new Error('ZIPファイルではありません');
      var info = { count:dv.getUint16(e + 10, true), cdSize:dv.getUint32(e + 12, true), cdOff:dv.getUint32(e + 16, true) };
      if ((info.cdOff === 0xFFFFFFFF || info.count === 0xFFFF) && e >= 20 && dv.getUint32(e - 20, true) === 0x07064b50){
        var z = big(dv, e - 20 + 8);
        return view(file, z, z + 56).then(function(z64){ return { count:big(z64, 32), cdSize:big(z64, 40), cdOff:big(z64, 48) }; });
      }
      return info;
    }).then(function(info){
      return view(file, info.cdOff, info.cdOff + info.cdSize).then(function(cd){
        var out = [], p = 0;
        for (var n = 0; n < info.count && p + 46 <= cd.byteLength; n++){
          if (cd.getUint32(p, true) !== 0x02014b50) break;
          var flag = cd.getUint16(p + 8, true), method = cd.getUint16(p + 10, true);
          var csize = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true);
          var nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true), loff = cd.getUint32(p + 42, true);
          var name = decodeName(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl), flag & 0x800);
          var x = p + 46 + nl, xe = x + xl;   // ZIP64 の追加情報
          while (x + 4 <= xe){
            var id = cd.getUint16(x, true), len = cd.getUint16(x + 2, true), q = x + 4;
            if (id === 1){
              if (usize === 0xFFFFFFFF){ usize = big(cd, q); q += 8; }
              if (csize === 0xFFFFFFFF){ csize = big(cd, q); q += 8; }
              if (loff === 0xFFFFFFFF){ loff = big(cd, q); q += 8; }
            }
            x += 4 + len;
          }
          out.push({ name:name, dir:/\/$/.test(name), size:usize, csize:csize, method:method, offset:loff, locked:!!(flag & 1) });
          p = xe + cl;
        }
        return out;
      });
    });
  }

  function extract(file, ent, type){
    if (ent.locked) return Promise.reject(new Error('パスワード付きZIPは使えません'));
    return view(file, ent.offset, ent.offset + 30).then(function(h){
      if (h.getUint32(0, true) !== 0x04034b50) throw new Error('ZIPが壊れています');
      var start = ent.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(start, start + ent.csize);
      if (ent.method === 0) return raw.arrayBuffer().then(function(b){ return new Blob([b], { type:type || '' }); });
      if (ent.method === 8){
        if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザはZIPの展開ができません');
        return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
          .then(function(b){ return new Blob([b], { type:type || '' }); });
      }
      throw new Error('この圧縮の形式は使えません');
    });
  }

  function dosTime(d){ return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF; }
  function dosDate(d){ return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF; }

  function build(entries, onProgress){
    var enc = new TextEncoder(), parts = [], cds = [], off = 0, now = new Date(), t = dosTime(now), d = dosDate(now), i = 0;
    function next(){
      if (i >= entries.length) return Promise.resolve(finish());
      var e = entries[i];
      return Promise.resolve(e.blob || e.get()).then(function(blob){
        if (!blob) { i++; return next(); }
        return blob.arrayBuffer().then(function(buf){
          var u8 = new Uint8Array(buf), crc = crc32(u8), nb = enc.encode(e.name), size = u8.length;
          if (off + 30 + nb.length + size > 0xFFFFFFFF) throw new Error('4GBを超えるのでまとめられません');
          var h = new DataView(new ArrayBuffer(30));
          h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, 0, true);
          h.setUint16(10, t, true); h.setUint16(12, d, true); h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true);
          h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
          parts.push(h.buffer, nb, blob);
          cds.push({ nb:nb, crc:crc, size:size, off:off });
          off += 30 + nb.length + size; i++;
          if (onProgress) onProgress(i, entries.length, e.name);
          return next();
        });
      });
    }
    function finish(){
      var cdStart = off, cdLen = 0;
      cds.forEach(function(c){
        var h = new DataView(new ArrayBuffer(46));
        h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x800, true); h.setUint16(10, 0, true);
        h.setUint16(12, t, true); h.setUint16(14, d, true); h.setUint32(16, c.crc, true); h.setUint32(20, c.size, true); h.setUint32(24, c.size, true);
        h.setUint16(28, c.nb.length, true); h.setUint32(42, c.off, true);
        parts.push(h.buffer, c.nb); cdLen += 46 + c.nb.length;
      });
      var e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, cds.length, true); e.setUint16(10, cds.length, true);
      e.setUint32(12, cdLen, true); e.setUint32(16, cdStart, true);
      parts.push(e.buffer);
      return new Blob(parts, { type:'application/zip' });
    }
    return next();
  }

  window.ZipIO = { VERSION:VERSION, list:list, extract:extract, build:build, crc32:crc32 };
})();
