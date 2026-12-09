(function(){
'use strict';
const VERSION='0.2.0';
function observe({status,reverse=false,doorId}){
 if(status==='locked')return '先ほど取っ手を回しても開かなかった扉です。鍵が掛かっています。';
 if(status==='open')return reverse?'廊下から、湿った木の匂いが流れ込んできます。':'開け放たれた扉の向こうから、ひやりとした空気が流れ出ています。';
 if(doorId==='a'&&!reverse)return 'どこからともなく漂う、湿った木の匂い。\n足を止めて初めて、あなたはこの屋敷の異様な静けさに気づきます。';
 return '扉のそばに立つと、廊下の冷気が肌に触れます。足音が消え、古い木の軋む音だけが残りました。';
}
function result(action,res,status,reverse,doorId){
 if(action==='open'&&res.ok)return reverse?'扉の向こうから、湿った木の匂いが戻ってきます。廊下に出るには、まだ一歩も踏み出していません。':'頬を撫でる冷たい空気。\n長い間、閉め切られていたと思われる部屋。それなのに、埃の匂いがほとんどしない。\nあなたは妙な違和感を覚えます。';
 if(action==='open'&&status==='locked')return '取っ手を回すと、金属の小さな音が指先に伝わります。何度か押してみましたが、扉は開きませんでした。';
 if(action==='close'&&res.ok)return '扉が閉まると、向こうから流れていた冷気が途絶えました。';
 return res.message||'';
}
window.PreviewDoorNarration={VERSION,observe,result};
})();
