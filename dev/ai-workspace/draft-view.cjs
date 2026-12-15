'use strict';
const crypto=require('node:crypto');
function tickets(){const map=new Map();const ttl=10*60*1000;function prune(){for(const [k,v] of map)if(v.expires<Date.now())map.delete(k);while(map.size>=12)map.delete(map.keys().next().value)}
 return {issue(html){prune();if(typeof html!=='string'||html.length>3000000)throw Error('試遊サイズ上限');const key=crypto.randomBytes(24).toString('hex');map.set(key,{html,expires:Date.now()+ttl});return '/draft-view/'+key},get(key){const v=map.get(key);if(!v||v.expires<Date.now()){map.delete(key);return null}return v.html}}}
const policy="sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob: https://rintokukdx.github.io https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline' https://rintokukdx.github.io; img-src data: blob: https://rintokukdx.github.io; font-src data: https://rintokukdx.github.io; media-src blob: https://rintokukdx.github.io; connect-src blob: https://rintokukdx.github.io; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri https://rintokukdx.github.io; frame-ancestors 'self'";
module.exports={tickets,policy};
