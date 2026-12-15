/* 見た目の設定の部品（LookSettings） v1.1.0
   「見た目の見本」で選んだ空と天気・明るさ・霧・フィルムノイズ・ビネット・床と壁の質感を端末に覚え、盤に当てる。
   当てる時は各部品に頼むだけ：空＝SkyWeather、床と壁＝SurfaceLook＋3D盤 setSurface、ノイズ＝ScreenFX。
   使い方：
     LookSettings.get()            → 今の値 { sky, bright, haze, mist, mistH, wind, film, vignette, floor, wall }
     LookSettings.set({ sky:'dusk' })   値を変えて端末に覚える
     LookSettings.apply(board, fx, { fade })   盤（Board3D）と画面効果（ScreenFX、無くてもよい）に当てる
     LookSettings.reset()          初めの値に戻す
*/
(function(){
  'use strict';
  var VERSION = '1.1.0', KEY = window.GameParts?.key('battle','lookSettingsV1')||'lookSettingsV1';
  var DEFAULTS = { sky:'clear', bright:1, haze:1, mist:1, mistH:1, wind:1, film:.25, vignette:.5, floor:'none', wall:'none' };
  var cur = null;
  function load(){ if (cur) return cur; cur = Object.assign({}, DEFAULTS);
    var published=window.GameParts?.data('battle').values||{};
    Object.keys(DEFAULTS).forEach(function(k){if(typeof published[k]===typeof DEFAULTS[k])cur[k]=published[k]});
    try{ var j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j){ if (j.fog != null && j.haze == null) j.haze = j.fog; delete j.fog; Object.assign(cur, j); } }catch(_){}
    return cur; }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(cur)); }catch(_){} }
  function get(){ const v=load();return Object.fromEntries(Object.keys(DEFAULTS).map(k=>[k,v[k]])); }
  function preview(o){load();for(const k of Object.keys(DEFAULTS))if(typeof o[k]===typeof DEFAULTS[k])cur[k]=o[k]}
  function screen(fx){
    const v=load();
    if(!fx)return;
    if(v.film>0||v.vignette>0)fx.on({film:v.film,vignette:v.vignette,grain:0,dust:0,flicker:0});else fx.off();
  }
  function set(o){ load(); Object.assign(cur, o || {}); save(); return get(); }
  function reset(){ cur = Object.assign({}, DEFAULTS); save(); return get(); }
  function apply(board, fx, o){
    o = o || {}; var v = load();
    if (board && window.SkyWeather) SkyWeather.apply(board, v.sky, { bright:v.bright, haze:v.haze, mist:v.mist, mistH:v.mistH, wind:v.wind, fade:o.fade });
    if (board && board.setSurface && window.SurfaceLook) board.setSurface({ floor:SurfaceLook.make(v.floor), wall:SurfaceLook.make(v.wall) });
    screen(fx);
  }
  window.LookSettings = { VERSION:VERSION, DEFAULTS:DEFAULTS, get:get, preview:preview, screen:screen, set:set, reset:reset, apply:apply };
})();
