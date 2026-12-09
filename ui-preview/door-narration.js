(function(){
'use strict';
// Scenario-facing narration. Only the already observed door status is passed in.
const VERSION='0.1.0';
function observe({status,reverse=false}){
 if(status==='open')return reverse?'あなたの前の扉は、開いたままです。開口部の向こうには、廊下の一部が見えます。':'あなたの前の扉は、開いたままです。開口部から、室内の一部を見渡すことができます。';
 if(status==='locked')return 'あなたが先ほど確かめた木製の扉です。鍵が掛かっていることは、確認できています。';
 return 'あなたの目の前には、色の褪せた木製の扉があります。くすんだ金属の取っ手と、その下に鍵穴が見えます。扉は閉じています。';
}
function result(action,res,status,reverse){
 if(action==='open'&&res.ok)return reverse?'扉を開くと、向こうに廊下が見えます。あなたはまだ、敷居のこちら側に立っています。':'扉を開くと、その向こうに室内の一部が見えます。あなたはまだ、敷居のこちら側に立っています。';
 if(action==='open'&&status==='locked')return 'あなたが取っ手を回しても、扉は開きません。鍵が掛かっているようです。';
 if(action==='close'&&res.ok)return 'あなたは扉を閉めました。向こう側の景色は見えなくなります。';
 return res.message||'';
}
window.PreviewDoorNarration={VERSION,observe,result};
})();
