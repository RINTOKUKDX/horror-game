# 開発のきまり（Claude 向け）

## 部品は小さく分ける
- 新しい機能を足すときは、まず「既存の部品に入れるか、別の部品にするか」を判断し、作る前に持ち主へ提案する。
- 次のどれかに当てはまるなら別部品にする：
  - 独立した画面やパネルになる（開く・閉じるがある）
  - 自分のデータや保存を持つ
  - 他の場所からも呼び出せそう
  - 中身が大きく、今後も手が入りそう
- 部品どうしは「開いて」「この値をください」程度の呼び出しだけでつなぐ。他の部品の中身を直接いじらない。
- 一つの部品に何でも詰め込まない。一つ直すと他が壊れる状態を避けるのが目的。
- 今ある部品が大きくなりすぎたと感じたら、分け方を提案する。

## 演出・効果音
- エフェクト（光・暗転・ノイズなど）は、特に指定が無ければ突然出さず、フェードで入れてフェードで消す。
- 効果音は、その動きが終わるころに自然にフェードして消す（間延びさせない）。新しく効果音を付ける時も同じにする。

## 3Dモデルを足す時
- 新しいキャラのモデルを入れる時は、持ち主が言っていなければ「人間の動き」か「クリーチャー」かを必ず尋ねる（UNITS の body：'human'／'creature'）。
- 動き入りGLBを書庫（motion-library.js）に足す時も、共通・人間・クリーチャーのどれにするか尋ねる。
- 今はチンピラSD（探索者A）と男1（探索者B）が人間、ほかは全員クリーチャー。

## 今ある部品
- `assets/sheet/investigator-sheet.js` 探索者シート
- `assets/picker/asset-picker.js` 素材えらび（効果音・背景・BGM）
- `assets/charmake/character-rules.js` 探索者づくりのルール（計算だけ。数値は DEFAULTS に集約）
- `assets/model3d/chara3d.js` 3Dキャラ（骨入りGLBを小さな画面に映して動かす。crouch しゃがむ・prone 伏せる（骨を曲げて体ごと倒す・ひじをついて腕を前へ）。ひじは上腕の中の軸で曲げ 0〜145度に制限、腕のねじり（roll）も上腕の軸で。腕が胴にめり込んだら外へ開く（guard）。parent を渡すと3D盤の中に直接立つ。clipsFrom で同じ骨のモデルから動きを借りる（グール←狂信者）。motionFrom で骨の種類が違うモデル（Tripo）へ Mixamo の動きを移す（大学生←探索者）。動き入りモデル（チンピラSD）は ALIAS で名前を引き当て、登り降りは climbUp・climbDown・vault（1段）の動きを3D盤が使う（pinY で腰の上下を打ち消し、体を上げるのは盤）。three.js は assets/lib/three に同梱）
- `assets/model3d/retarget.js` 動きの移し替え（計算だけ。Mixamo の骨の動きを Tripo の骨へ。最初の姿勢からの回り方を写す。向きも自動でそろえる。骨の対応は DEFAULTS.map）
- `assets/model3d/idle-moves.js` 待機の動き（ファイル不要。骨の曲げ具合を時間の式で作る。ふだんの待機7種（呼吸・重心移動・戦闘の構え・警戒・怯え・負傷・疲れ）＋ときどきのクセ5種（見回す・振り返る・首を回す・手元を見る・身震い）。モデルごとに選んだ待機を端末に覚える。曲げるのは Chara3D（setIdle・quirk、待機の動きが無いモデルは自動で重心移動／戦闘中は構え））
- `assets/model3d/motion-library.js` 動きの書庫（動き入りGLBを「動きの持ち主」として並べるだけ。全キャラが自分に無い動きをここから借りる。同じMixamoの骨ならそのまま（腰の高さだけ合わせる）、Tripoの骨なら移し替え。優先：入っている→motionFrom→clipsFrom→書庫。増やす時は GLB を置いて SOURCES に1行足す。group＝common（全員）／human（人間の動き）／creature（クリーチャー）、キャラ側は body）
- `assets/model3d/weapon-hold.js` 武器を持つ（武器のGLBを右手の骨にくっつけるだけ。向きは指の骨から自動（人差し指→小指＝握り、手首→中指＝銃口）。ItemList の銃の kind（hand・auto・rifle・shot）でモデルを選ぶ。モデルは assets/model3d/weapons（メッシーで作成・銃口が −X）。増やす時は GLB を置いて DEFAULTS.models に1行。ページは WeaponHold.hold(k3, 'handgun')、UNITS の weapon で最初から持つ）
- `assets/model3d/motion-shelf.js` 動きの棚（スマホから読み込んだ動き入りGLBを端末にしまい、モデルごとに動きの枠（待機・歩く…）への割り当てを覚えるだけ。当てるのは Chara3D）
- `assets/model3d/motion-lab.js` モーション確認（キャラを選び動きを1つずつ再生・出どころ（入っている／移した／借りた／追加）を表示・「追加」で棚のGLBの動きを割り当て。見本 tools/motion-lab.html、戦闘の見本の⚙「キャラの動き」から開く）
- `assets/board/view-control.js` 盤の画角操作（¤ボタン：移動・大きさ／角度・回転、画角ボタン：登録した画角の切り替え）
- `assets/ring/action-ring.js` 行動の輪（ドーナツ型の行動メニュー。見本 tools/action-ring-sample.html）
- `assets/ring/sand-glass.js` 砂時計（行動の輪の真ん中。上の砂＝残り行動P・「あと N」、区切りに指をのせると使う分が赤く光る、やり直せる時は光の矢印が回り押すと逆さに回る。見た目だけ）
- `assets/ring/ring-back.js` 戻る輪（輪が消えている間ずっと出す：移動・狙う・技能表・持ち物・何もしていない時。行動の輪が縮んで小さな丸い「戻る」ボタンになる。押すとフェードで消える）
- `assets/fx/screen-fx.js` 画面効果（ビネット・フィルムノイズ・ブロックノイズ。フェードで出入り）
- `assets/fx/float-text.js` 浮かぶ文字（上の字幕をフェードで出し入れ・頭上のダメージ数字）
- `assets/skilltable/skill-table.js` 技能表（リロードの行は表を開いたままその場で込める（opt reload）。「よく使う」は最近使った順・人ごとに端末に覚える。長い名前は少し小さく→…で切る→開いた行は横に流れる。行動の輪の「技能」で出す横の表。撃ち方のある銃は弾の絵＋レバーで切替・Pのドラムで選ぶ。押すと枠が下に開き回数を選んで確定。見本 tools/skill-table-sample.html）
- `assets/board3d/board3d.js` 3D盤（床・壁・家具を three.js で描く。懐中電灯の本物の光と影、なめらかに追うカメラ。見本 tools/board3d-sample.html）
- `assets/board3d/xray-outline.js` 透けて見える輪郭（物の向こうに隠れたキャラの隠れた部分だけふちを光らせる。味方は青・敵は赤。物は消さない。3D盤が読み込んでキャラに付ける。数値は DEFAULTS）
- `assets/board3d/scenery.js` 背景の建物（クレーン・倉庫・街灯・陸地を形の組み合わせで作る。3D盤の addScenery から使う）
- `assets/board3d/battle-camera.js` 戦闘のカメラ（場面ごと：全体・行動の輪・技能表・移動・攻撃。画角は CameraTuner で登録した値を使う。行動中のキャラは高さ込みで追って画面の真ん中（技能表の時は空いた所の真ん中）。全体・真上はマップの四隅を映して測り、ページの飾り frame をよけて余白をそろえて収める）
- `assets/settings/settings-panel.js` 設定パネル（⚙ボタンで開く。項目ごとのアコーディオンで一つ開くと他は閉じる。値は自分で覚える。type:'button' の項目も置ける）
- `assets/board3d/cam-switch.js` カメラの切り替え（右上の小さなボタン。押すたびに 手番→全体→真上 と回る。選んだものは端末に覚える。set でページがマップごとの最初の見え方に戻す。カメラを動かすのはページ側で BattleCamera.follow／overview(tilt)）
- `assets/board3d/camera-tuner.js` 画角を決める（場面ごとの基準の画角を指で決めて登録。上の帯のつまみで見る高さ・横位置・回る速さ。端末に覚える）
- `assets/battle/battle-turns.js` 手番の流れ（DEX順の手番・行動P・技能とダメージ・敵の仮AI。見せ方はページ側に頼むだけ。見本 tools/battle3d-sample.html）
- `assets/sound/sound-box.js` 音係（BGM・環境音・効果音をフェードで出し入れ。ボタンの音 ui（knock＝木のコッ・switch＝カチッ、決定は強め）。用意した曲は assets/bgm に入れて manifest.js の bgm に名前を足す）
- `assets/battle/guard-rules.js` 体勢のルール（行動の輪の「体勢」＝防御・庇う・隠密・伏せるの計算だけ。防御・庇うは手番が終わる・ダメージ半分・庇う3×3。隠密・伏せるはどこでも・手番は終わらず移動で解ける・1段でも射線を切る。伏せるは2マス・立つのに rise P・近くで殴られやすい。数値は DEFAULTS）
- `assets/battle/move-rules.js` 移動のルール（平ら・斜め・よじ登る・よじ降りるの行動Pと飛び降りのダメージを計算するだけ。climbRoll 段以上を登る時は登攀を振る（成功でP半分・失敗で登れない。振るのはページ）。数値は DEFAULTS、変えた値は端末に覚える）
- `assets/battle/move-rules-panel.js` 移動時のダメージ計算（移動のルールの数値を表で見て −／＋ で変える画面）
- `assets/sound/bgm-shelf.js` 曲の棚（スマホの曲をまとめて取り込み端末に保存。試し聞き・選ぶ・消す。鳴らすのは音係）
- `assets/board3d/aim-marks.js` 射線の目印（遠距離攻撃で狙う時、狙える敵に赤い二重の輪・弧の点線・照準、狙えない敵はさえぎる所まで灰色の点線と×。3D盤の scene に描く。点線は直線、投擲だけ arc:true で山なり）
- `assets/battle/line-of-fire.js` 射線の判定（計算だけ。胸→胸の線・投擲は山なりの線が物にぶつかるか、距離で成功率−、高所から＋、投擲は高所からダメージ＋。しゃがむ相手は体の何点が見えるかで成功率±・見えなければ不可（投擲は山なりで緩め）。数値は DEFAULTS）
- `assets/fx/aim-focus.js` 狙いの演出（遠距離で敵を選んだ後のワンクッション。肩越し＝黒い帯＋照準ロック／暗転＝二人だけ照らす。カメラはページ側で BattleCamera.shoulder）
- `assets/battle/fire-button.js` 撃つボタン（照準のあと右に出す「射撃×3」「投擲」ボタン。弾・投げる物の残りを絵で並べる。押すとダイスへ。フェードで出入り）
- `assets/battle/battle-story.js` 戦闘の語り（行動のあとに出すTRPG風の文章。判定・ダメージ・ファンブルで文が変わる。文は技能ごとの表に置き、乱数で選ぶ。自傷ダメージの式も技能ごと。装甲の硬さで変わる手応えの文 feel も）
- `assets/fx/story-box.js` 語りの窓（行動のあとの文章をど真ん中・幅90%に出す。後ろをぼかし、盤とキャラを止める。タップで次の文へ）
- `assets/items/item-bag.js` 持ち物（品物と人ごとの持ち数、アイテム欄の画面。投擲で投げる物を選ぶ時に開く。見せ方・投げる動きはページ側）
- `assets/update/auto-update.js` 自動更新（開いた時に新しい版があれば自動で読み直す。ページの head に meta page-ver を書いて読み込むだけ。版を上げる時は page-ver を変える）
- `assets/board3d/sky-weather.js` 空と天気（夕方・青空・曇り・夜。空の色・霧・光の色と強さ・明るさを決めて3D盤の setSky へ。なめらかに切り替え。数値は PRESETS）
- `assets/board3d/mist-fog.js` 霧（three.js の霧の描き方を差し替える。遠くの霞み＋地面近くほど濃く流れるモヤ＋日の方が光る。3D盤が読み込む。値は setSky の mist・mistH・glow・wind）
- `assets/board3d/surface-look.js` 床と壁の質感（石畳・木の床・苔むした石・レンガなどの色と凹凸の絵をその場で描くだけ。貼るのは3D盤の setSurface）
- `assets/look/look-settings.js` 見た目の設定（空と天気・明るさ・霧・フィルムノイズ・四隅の暗さ・質感を端末に覚え、各部品に頼んで盤に当てる。見本 tools/look-sample.html、戦闘の見本も同じ値を使う）
- `assets/fx/hurt-fx.js` ダメージ演出（ダメージの量で段階的に重ねる：揺れ・画面が赤く・画面に血がべちゃっ・倒れる時は血まみれ。血は clear でフェードで消す。キャラが赤くなるのはページ側で Chara3D の flash）
- `assets/fx/bullet-fx.js` 着弾（味方が撃たれた時は画面に着弾の光と弾痕、ダメージが強いほど真ん中寄り。敵に当たった時は3D盤の敵の胸に小さな光。素材は assets/fx/bullet）
- `assets/fx/throw-fx.js` 投擲の演出（投げた物は描かず速い光の軌跡だけを山なりに。着いた所に破片と土ぼこり。3D盤の scene に描く）
- `assets/dice/quick-dice.js` 簡易ダイス（敵の判定用。10面ダイス2つがその場で回ってパッと止まり「🎲 80/？ 成功」。見た目はダイス部品と同じ面の絵）
- `assets/battle/enemy-lore.js` 敵の図鑑（計算と記憶だけ。種類ごとに装甲の見当・説明が明かされたか・分かった武器を端末に覚える。負けても残る。数値は DEFAULTS）
- `assets/battle/enemy-info.js` 敵の情報（敵を押した時の右上のパネル。HPは言葉、装甲は ？？？か見当の幅、説明、武器。フェードで出入り）
- `assets/battle/attack-forecast.js` 攻撃の見通し（ダイスの前に、当たる確率と1発のダメージの幅を出すパネル。装甲の見当が分かれば引く）
- `assets/battle/undo-button.js` 戻すボタン（※戦闘の見本では使わなくなった。やり直すは砂時計へ。左下の「↶ 戻す」。何を戻すかは手番の流れ。区切りはダイスと手番の交代）
- `assets/battle/aim-game.js` 照準のミニゲーム（射撃ボタンのあと約3秒、画面をなぞると景色が動き真ん中の照準で狙う。ゆらっと流れるブレ・バー満タンで自動発射・円に重なった広さの割合で当たるキャラを決める。技能が低いほど円が大きくブレが強い。円の中を敵が占める割合で成功率±。連射は反動で跳ね上がる。撃った瞬間は着弾を見せない。数値は DEFAULTS）
- `assets/battle/search-area.js` 調べる広さ（目星のミニゲーム。マスを選ぶと金色の円、なぞると大きさが変わる。円が小さい＝成功率＋、大きい＝−で広く調べる。円・上の字・「調べる」ボタン・ヒントを持つ。場所はページが教える。数値は DEFAULTS）
- `assets/battle/aim-tune-panel.js` 照準の調整（射撃シーンの数値を表で見て −／＋ で変える画面。技能とブレ・技能の効き方・反動など。設定の「照準」から開く。項目は ShootScene.tune.list、値は ShootScene が端末に覚える）
- `assets/battle/aim-trial.js` 照準の試し打ち（射撃シーンを本体と別に何度でも再現。ItemList の銃から選び、撃ち方・撃つ時間(P)・技能の値・距離を決めて撃ち、命中・味方・外れを弾の絵で出す。調整画面の「試し打ち」から開く。消しても本体は変わらない）
- `assets/items/item-list.js` 持ち物の一覧（武器も日用品も情報だけ。撃つ・殴る・投げるの3つの使い方を持ち、できない物は null。距離の区分・装弾数・リロード・故障・ブレ・スコープ・炸裂・耐久・手に入れ方（だれでも／職業／奪う／海外／製作）・製作の作り方と完成度ごとの威力。リロードの実際の秒数 RELOAD（弾倉か1発ずつか）・見た目の種類 kind。見る画面 tools/item-list.html）
- `assets/items/craft-items.js` 製作の品（製作で作れる品物の情報だけ。ItemList.add で一覧に足す。小分け：爆発・射撃・近接・防具・罠・オカルト・探索。完成度ごとの威力は自動）
- `assets/battle/shoot-scene.js` 射撃シーン（技能表で選んだP＝撃てる時間のバー。左をなぞって狙い、右のボタンで撃つ。単発・3点・フルオート。当たりは照準の真ん中の点だけ。弾0で離すと自動リロード（時間は進む。時間切れの時リロード中なら込め終わり扱い）。散弾は spread の円に粒が散り入った全員に当たる。撃った光は kind（拳銃・ライフル・散弾・連射）で変わる。命中判定の結果でブレが変わる。数値は DEFAULTS、調整は ShootScene.tune（端末に覚える）。技能20%以下＝ど素人・90%以上＝達人を基準にブレと反動が決まる。pose（隠密・伏せ）でブレと反動が小さい。始まる前に3・2・1と数える（tick））
- `assets/items/ammo-box.js` 弾の箱（人ごとに銃の中の弾・予備の弾（種類ごと）・壊れた銃を端末に覚える。戦闘が終わっても残る）
- `assets/haptic/haptic.js` 振動（スマホをブルッと震わせるだけ。tick＝刻み・click＝カチッ・thud＝ドンッ・warn＝ブブッ。切り替えは Haptic.set。非対応端末では何も起きない）
- `assets/battle/move-preview.js` 移動の下見（行き先のマスを押すと、半透明のキャラ（3D盤の ghost）・足元を流れる点の道・キャラの下に残りP・近接（赤）と長物（青・2マス先）の範囲・射線（AimMarks、確率は「62%」だけ）・投擲／狙撃のスイッチ（両方持つ時だけ）・「やめる」「移動する」。見せるだけで、計算はページ。フェードで出入り。敵の手番は buttons:false で少し見せる）
- `assets/battle/enemy-brain.js` 敵の考え（計算だけ。敵も味方と同じ行動Pで、Pが残る限り「攻撃できるなら攻撃・できなければ攻撃のPを残して届く所へ・届かなければ近づく」を1手ずつ決める。弱った相手→近い相手の順。銃の敵は物陰の隣・仲間が射線に入らない所。数値は DEFAULTS、攻撃1回のPは手番の流れの enemyAtkP）
- `assets/nakoto/nakoto-desk.js` 机メニュー（※分岐表とセーブ演出がまだ中に入っている。分ける予定）
