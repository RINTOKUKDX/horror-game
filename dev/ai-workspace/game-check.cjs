'use strict';
// Validate this initial supported edit without executing AI-generated code.
// Only the two expected literals may change. This is not a device behavior test.
const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function verify(j){
 if(!j||j.status!=='accepted'||j.file!=='assets/haptic/haptic.js'||j.stream!=='horror-main'||hash(j.before)!==j.baseHash||hash(j.after)!==j.resultHash)throw Error('検査対象不一致');
 const version=/var VERSION = '(\d+)\.(\d+)\.(\d+)', KEY = 'hapticOn';/;
 const old=j.before.match(version),next=j.after.match(version);
 if(!old||!next||old[0]===next[0])throw Error('部品版が更新されていません');
 const a=old.slice(1).map(Number),b=next.slice(1).map(Number);
 if(!(b[0]>a[0]||(b[0]===a[0]&&(b[1]>a[1]||(b[1]===a[1]&&b[2]>a[2])))))throw Error('部品版が進んでいません');
 const expected=j.before.replace(old[0],next[0]).replace('click:[14]','click:[16]');
 if(!j.before.includes('click:[14]')||j.after!==expected)throw Error('指定した振動時間・部品版以外の差分があります');
 return {hash:j.resultHash,status:'passed',checks:['振動 click 14ms→16ms','部品版の増加','他のコード完全一致','生成コード未実行'],at:new Date().toISOString()};
}
module.exports={verify};
