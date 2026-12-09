(function(){
'use strict';
const VERSION='0.5.0',npc='志乃',title='返事';
const intro=[
 ['','十月二十四日。三日前に届いた手紙を頼りに、あなたは郊外の古い洋館を訪れました。'],
 ['','依頼人は、傍らに立つ志乃という女性。亡くなった祖父の遺品を引き取りたいという、ささやかな頼みです。'],
 [npc,'すみません、こんなところまで。写真一枚だけなんです。祖父が客間に飾っていた、昔の家族写真。'],
 [npc,'一人で来るつもりだったんですけど……最後にここに来たとき、少し変なことがあって。'],
 ['','玄関の扉を閉めると、外の風の音が途絶えました。古い木と、雨に濡れた土の匂いが残っています。'],
 [npc,'この先の廊下を左へ。突き当たりの手前、右手の部屋です。まだ、あの写真が掛かっているはず。']
];
const spots={
 picture:['壁の写真','額の中には、正装した人々の古い集合写真。ガラスの縁に指を添えると、冷たさが指先に残ります。志乃が探していたのは、この写真のようです。','evidence/group_photo.webp'],
 desk:['棚','棚の端に、折り畳まれた紙片が挟まっていました。\n「写真は伏せたまま運ぶこと。誰の声が聞こえても、返事をしてはいけない」\n筆跡は、持参した手紙とよく似ています。'],
 window:['窓','窓枠の隙間から、ごくわずかに外の空気が入ってきます。冷えたガラスに触れると、湿り気が指に移りました。'],
 secret:['額の周囲の痕跡','額の下に、何度も位置を直したような細い擦れ跡。古い壁の汚れとは対照的に、その部分にはほとんど埃がありません。']
};
const entry={
 guest:[['','敷居を越えた途端、廊下に残っていた湿った木の匂いが薄れました。\n代わりに鼻をかすめるのは、かすかな蝋の匂い。'],['','窓辺に近づくほど、冷たい空気が足元を這うように流れてきます。部屋の奥から、時折、小さく木の軋む音。'],[npc,'……昔のままですね。祖父はいつも、ここで本を読んでいたんです。'],[npc,'写真を探しましょう。私も覚えていることがあれば、お話しします。']],
 hall:[['','廊下へ出ると、足元にまとわりついていた冷気が和らぎます。自分たちの足音が、思ったより遠くまで響きました。']]
};
function arrival(room,first){return first&&entry[room]?entry[room]:room==='guest'?[['','客間には、まだ薄い蝋の匂いが残っています。']]:entry.hall}
function talk(room,seen){
 if(room==='hall')return [[npc,'祖父の家にはよく遊びに来ていました。でも、最後の数年はあまり……。この先を左に曲がって、突き当たりの手前の右手です。']];
 if(seen.has('desk'))return [[npc,'この字、祖父のものです。昔から、妙に細かい注意書きを残す人でした。'],[npc,'でも……返事をするな、って。どういう意味なんでしょう。']];
 if(seen.has('picture'))return [[npc,'この写真で間違いありません。前列に座っているのが祖父の父です。'],[npc,'祖父は、これだけは捨てないでくれと何度も言っていました。']];
 return [[npc,'家族写真なら、壁に掛かっていたと思います。棚にも祖父の手紙が残っているかもしれません。']];
}
const decision=[
 ['','額を外そうと手を伸ばした、その時。廊下の方から、誰かが咳払いをするのが聞こえました。'],
 ['声','……志乃。そちらにいるのかい。'],
 [npc,'……おじいちゃん？'],
 ['','志乃は振り返りかけ、あなたの顔を見ます。廊下からは、それきり物音がしません。']
];
const choices=[['silent','黙って写真を伏せる'],['reply','声に返事をする'],['leave','写真を置いて帰る']];
function ending(id){
 if(id==='silent')return [['','あなたは答えず、額を裏返します。廊下から、今度はあなたのすぐ後ろに立っているかのような声がしました。'],['声','……聞こえているんだろう。'],['','志乃の手が、あなたの袖を強く握ります。二人は口を閉ざしたまま、玄関を出ました。'],[npc,'……祖父の声でした。でも、あの人はもう……。'],['','外の風が、冷えた頬に触れます。志乃の腕には、伏せられた写真。\n屋敷の中から、もう声は聞こえません。'],['','── 返事　／　終幕「沈黙」']];
 if(id==='reply')return [['','あなたが声に応えた瞬間、廊下の奥で何かが床を踏み鳴らしました。'],['','コツ、コツ……。それは、あなたたちのいる部屋とは反対の方へ遠ざかっていきます。'],[npc,'……今の、あなたの声じゃ……。'],['','もう一度、廊下の奥から声がします。今度は、あなたが先ほど発したのと同じ声、同じ言葉。'],['','志乃の手を取って外へ出ることはできました。\nそれでも帰り道、あなたは背後で、時折自分の声を聞きます。'],['','── 返事　／　終幕「残響」']];
 return [['','写真を残し、あなたは志乃とともに屋敷を後にします。志乃は何度か振り返りかけましたが、やがて前を向きました。'],[npc,'……ごめんなさい。今日は、もう帰りましょう。'],['','外に出たあなたたちの背後で、木製の扉が小さく軋みます。\nもう、誰の声も聞こえません。'],['','── 返事　／　終幕「未練」']];
}
function rollText(skill,outcome,{doorId=null,room='hall',seen=new Set()}={}){
 const success=outcome==='critical'||outcome==='success',critical=outcome==='critical',fumble=outcome==='fumble';
 if(doorId){
  if(skill==='聞き耳'&&doorId==='a'&&room==='hall'){
   if(critical)return '扉の向こうから、何かが木の床を擦るような音。次第に部屋の奥へ遠ざかっていくのが分かります。';
   if(success)return '扉の向こうで、何かを引きずるような音が聞こえました。';
   if(fumble)return '扉に耳を近づけたその時、足元の床板が大きく軋みました。向こう側の物音が、ぴたりと止まります。';
   return '耳を澄ませるものの、屋敷の軋む音に紛れ、室内の様子までは分かりませんでした。';
  }
  if(skill==='目星'&&success)return critical?'鍵穴の周囲に細かな擦れ跡が残っています。ただし、傷がいつ付いたものかまでは判断できません。':'取っ手と鍵穴に使い込まれた跡が見つかりました。目立った仕掛けは見当たりません。';
  if(skill==='聞き耳'&&success)return 'かすかな風の音が聞こえます。それ以外に、はっきりした物音は聞き取れませんでした。';
  if(fumble)return '身を屈めた拍子に肩が扉に触れ、小さな物音を立ててしまいました。';
  return skill==='目星'?'注意深く調べましたが、新たな手掛かりは見つかりませんでした。':'耳を澄ませましたが、向こう側の様子までは分かりませんでした。';
 }
 if(skill==='目星'&&success&&room==='guest')return critical?'額の下に細い擦れ跡。埃の積もり方から見て、写真はつい最近も動かされたようです。':'額の周囲に、古い壁の汚れとは違う細い擦れ跡を見つけました。';
 if(skill==='聞き耳'&&success)return room==='guest'?'窓枠を通る風の音に混じって、ときおり床の軋む音が聞こえます。':'廊下の奥で、古い木がわずかに軋む音が聞こえました。';
 if(skill==='アイデア'&&success&&seen.has('picture')&&seen.has('desk'))return '紙片の注意書きが、志乃の探す写真について書かれたものだと考えられます。';
 if(skill==='クトゥルフ神話'&&success)return 'あなたの知識の中に、この状況と明確に結びつく伝承は見つかりませんでした。';
 if(fumble)return '調べる途中で、足元の板を踏み鳴らしてしまいました。それ以上の情報は得られませんでした。';
 return skill==='聞き耳'?'耳を澄ませましたが、新しい情報は得られませんでした。':'考えを巡らせましたが、新たな手掛かりには至りませんでした。';
}
// Evidence selection belongs to scenario writing, independent of dice success.
// A misleading observation or a failure can be marked here without exposing its truth.
function spotClue(id){
 if(id==='picture')return {id:'family-photo',title:'家族写真',kind:'photo',image:spots.picture[2],text:spots.picture[1]};
 if(id==='desk')return {id:'warning-note',title:'棚の紙片',kind:'paper',face:'写真は伏せたまま運ぶこと。\n誰の声が聞こえても、返事をしてはいけない。',text:spots.desk[1]};
 if(id==='secret')return {id:'frame-marks',title:'額の擦れ跡',kind:'paper',text:spots.secret[1]};
 return null;
}
function rollClue(skill,outcome,{doorId=null,room='hall',seen=new Set()}={},text=''){
 const success=outcome==='critical'||outcome==='success';
 if(doorId==='a'&&room==='hall'&&skill==='聞き耳'&&(success||outcome==='fumble'))return {id:'door-sound-'+outcome,title:'扉の向こうの物音',kind:'paper',text};
 if(!doorId&&room==='guest'&&skill==='目星'&&success)return {id:'frame-observation-'+outcome,title:'写真の額の痕跡',kind:'paper',text};
 if(!doorId&&room==='guest'&&skill==='アイデア'&&success&&seen.has('picture')&&seen.has('desk'))return {id:'photo-warning',title:'写真と注意書き',kind:'paper',text};
 return null;
}
// Companion knows the layout from past visits, not the current hidden lock state.
function doorReaction({room,doorId,action,status,ok}){
 if(room!=='hall'||doorId==='a'||action!=='open'||ok||status!=='locked')return null;
 let line;
 if(doorId==='c')line='あれ、鍵が掛かってるんですね。……あ、すみません。客間はそこじゃなくて、向かいの部屋です。';
 else if(doorId==='g'||doorId==='h')line='あ、ここじゃないです。この先の廊下を左に曲がった奥に、客間があります。';
 else line='あ、そちらじゃないです。客間は廊下の左の突き当たりに近い方です。';
 return {speaker:npc,text:line,portrait:'../assets/tachie/trial_b.png'};
}
// A question is part of the scene's writing, not an automatic UI suffix.
// Most observations and all skill results need no question at all.
function decisionPrompt({phase,room,doorId,status}){
 if(doorId!=='a')return '';
 if(phase==='arrival'&&room==='hall'&&status==='closed')return 'どうしますか。';
 if(phase==='open'&&room==='hall'&&status==='open')return 'このまま中へ入りますか。';
 if(phase==='arrival'&&room==='guest'&&status==='open')return '廊下へ出ますか。';
 return '';
}
function mapOnly(room){return room==='hall'}
window.PreviewScenario={VERSION,title,npc,intro,spots,arrival,talk,decision,choices,ending,rollText,spotClue,rollClue,doorReaction,decisionPrompt,mapOnly};
})();
