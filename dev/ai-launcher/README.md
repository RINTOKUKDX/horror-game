# 制作AI Android起動器 v0.2.2（2026-12-11 08:19 JST）

制作アプリ v0.2.4 とゲーム本体から独立。スマホのみの公式管理画面からの停止・再開は確認済み。今回は起動器のソースを実装した段階で、署名済みAPKは存在しない。

## 実装
- 純Java判断層 LaunchPolicy、1回の有限セッション LaunchSession、Android UI MainActivity、Android KeystoreのAES-GCM設定保存 TokenVault、固定GitHub HTTPS API CodespacesApi。
- 最初の設定で既存の制作アプリURL（またはCodespace名）、対象リポジトリ限定の期限付きfine-grained PATを本人が入力する想定。設定画面のスクリーンショット・自動入力を抑止。トークンはチャット・公開リポジトリ・URL・ログに置かない。バックアップ無効。消去は端末内のみ。
- 予算上限0ドル・超過停止の本人確認がない場合は停止中Codespaceの起動を許可しない。アプリによる請求設定の取得ではない。既存の稼働中Codespaceへの接続は可能。初回設定の予算チェックは本人が事実を確認してからのみ有効にする。
- GETのname・repository.full_name・stateを照合し、対象は RINTOKUKDX/horror-game に固定。Shutdownの場合に限り、起動要求前の永続保留を保存した上で1回のPOSTを試行。公式仕様の200/304のみ受理。通信エラー・権限・課金エラー時に自動再送しない。保留はAvailableの確認、または公式管理画面で停止を確認した本人の明示操作で解除する。取消は未送信操作・状態確認を打ち切るが送信済み起動要求を取り消さない。
- 前景中の有限確認（150秒の判定期限、接続・読込タイムアウトあり。通信終了分は超過し得る）。バックグラウンド常時起動なし。AvailableはCodespaceのみの状態で制作サーバー自体の接続成功とはしない。既存ブラウザ認証でポート8765を開く。404の場合は公式管理画面で確認。APIトークンをブラウザに渡さない。
- ポート公開、予算変更、権限追加、Codespaceの作成・削除・再構築、モデル送信は行わない。

## 検証・ビルド
- ローカルOpenJDKで判断26項目・セッション22項目PASS。模擬試験のみ。Android SDKはローカル未導入だが、GitHub Actions run 48577572233 / job 149262129017でAndroidコンパイル・unsigned APKビルド成功。48項目PASSをログで再確認。成果物は保存せず検査終了時に破棄。実機は未確認。
- Android SDK platform 35 / build-tools 35.0.0 / JDK / zipがある環境で `bash build.sh`。純Javaテスト、Androidコンパイル、dex、unsigned APKの整列。既定では一時ファイルだけを生成し終了時に破棄。明示した `--output-unsigned` でbuild/に出力可能。署名鍵は作成・公開しない。
- 公開リポジトリの無料標準GitHub Actionsでビルド検査を行う。今回のみ専用の要求ファイルの追加でpush検査を起動する。通常の制作更新では起動しない。有料ランナー・成果物保存・Codespaces起動は設定しない。署名方法は本人承認前に決めない。
- Androidの実機でのKeystore、認証、APIポーリング、Chromeの非公開ポート遷移、フック単独起動、安定性、署名付きAPK配布は未検証。認証・実起動を有効にする前に予算上限と停止設定を確認する。

参考：https://docs.github.com/en/rest/codespaces/codespaces 、https://developer.android.com/reference/android/security/keystore/KeyGenParameterSpec.Builder 、https://docs.github.com/en/actions/reference/runners/github-hosted-runners

## v0.2.1 オフライン試験版
- 起動器 v0.2.1（2026-12-11 JST）：Androidのブラウザ引き渡し後にActivityを終了し次回アイコン起動で再確認する補正、画面のシステムバー余白処理を追加。別パッケージのオフライン試験版を作成するビルド経路を追加。試験版では通信権限・認証入力・実API接続を無効化し、使い捨て試験署名鍵を作業終了時に破棄。署名検証後、1MB以下のAPKとSHA256のみを標準ランナーの短期（1日）成果物へ出力する一度の検査を要求。正式署名・本番起動・予算上限・権限は未確認。既存制作アプリ・ゲーム・料金設定は変更しない。
- `bash build.sh --output-trial` は studio.launcher.trial パッケージ、INTERNET権限なし。模擬画面のみ表示し、認証情報は入力できない。署名済み試験APKは正式版と別のアプリであり、継続更新用の署名鍵は保持しない。ユーザー承認前に正式署名・実起動は行わない。
- 参考：https://developer.android.com/tools/apksigner 、https://developer.android.com/studio/publish/app-signing 、https://docs.github.com/en/actions/concepts/billing-and-usage

### オフライン試験APKの検査結果
- 2026-12-11 JST：起動器v0.2.1オフライン試験APKのビルド・署名検証・短期成果物生成が成功（run 48578896647 / job 149266844466 / artifact 16420504809、ZIP 18,869 bytes、APK 24,997 bytes）。48項目PASS、署名v1/v2/v3検証成功、別パッケージ studio.launcher.trial、INTERNET権限なし、APKのSHA256一致を確認。APK SHA256: 08571f35472f6aebaf5c62850fd47ec7fcc6f4fe24c90ae796faf23bf1d06a12。成果物の保持期限は2026-12-12 00:20 JST頃。試験版は認証入力と実起動不可。署名鍵は使い捨てで正式版の更新には使わない。端末インストール・模擬画面の実機確認、正式署名・認証・予算上限確認は未実施。
- ビルド記録：https://github.com/RINTOKUKDX/horror-game/actions/runs/48578896647
- build.sh の末尾に従来の unsigned 表示も残るが、試験版の個別署名検査と成果物生成ログは成功。次のコード更新時に表示を整理する。

### 実機結果
- 2026-12-11 JST：所有者のAndroid端末スクリーンショットでオフライン試験版v0.2.1のインストール、起動、模擬テスト結果（Shutdown: START_ONCE、Starting: WAIT、Available: OPEN_BROWSER）を確認。通信、認証、Keystore、本番起動は未検証。正式版の持続署名鍵・予算上限0ドルと超過停止・対象限定権限確認は未完了。

### 予算確認
- 2026-12-11 JST：所有者提示のCodespacesアカウント予算編集画面で追加予算0ドル、予算上限到達時の利用停止有効、予算アラート有効を確認。設定変更なし。今後設定が変わった場合は再確認する。無料枠の残量は別途確認。正式署名・認証権限・API実起動は未実施。

## v0.2.2 正式版準備
- 起動器 v0.2.2（2026-12-11 08:19 JST）：予算0ドル・超過停止有効の実画面確認後、正式パッケージの未署名APKを無料標準ランナーで生成する経路と、所有者の非公開Codespace内でのみ持続署名鍵を生成・再利用する署名スクリプトを追加。公開の署名鍵・パスワード・本番トークンなし。正式鍵は暗号化PKCS12、本人の非表示入力パスフレーズ、リポジトリ外に保管し、別途安全なバックアップが必要。署名済みAPK生成と実APIは未確認。GET用 Codespaces read と POST用 Codespaces lifecycle admin write を公式仕様で確認、権限付与は本人の操作のみ。既存制作環境・ゲーム・課金設定は変更しない。
- CIのrun ID・head SHA・APK SHA256を確認し、非公開Codespaceの対話端末で `bash dev/ai-launcher/sign-owner.sh RUN_ID COMMIT_SHA APK_SHA256` を実行。署名ツール（Android SDK 35のapksigner またはOSのapksigner）が未導入なら事前に確認し、勝手にインストールしない。パスフレーズは本人が非表示入力。既存鍵は上書きせず再利用。署名後はAPKのv2署名と証明書を検査し、git無視のbuild/にAPKのみ置く。鍵ファイルは別の非公開場所に安全にバックアップする必要がある。署名は未実施。GETの Codespaces read と POSTの Codespaces lifecycle admin write が必要。正式版に他の権限は求めない。

### 正式パッケージのビルド結果
- 2026-12-11 JST：正式パッケージ起動器v0.2.2のAndroidビルド検査 run 48671810810 / job 149599537778 / artifact 16466214806 が成功。判断26・セッション22項目PASS、sign-owner.shのbash構文検査成功、正式パッケージstudio.launcher、versionCode4/versionName0.2.2、INTERNET権限、未署名APKを確認。APK SHA256 54cabcf9e66b3bfb8a3f3f8b3dfde5b16d7a7ed3dc12a74649606ca8e8d36cda。成果物期限2026-12-12 08:23 JST頃。署名鍵未生成、署名処理の実機動作・認証・API起動・配布は未確認。
- 署名コマンド（所有者の非公開端末のみ）：`bash dev/ai-launcher/sign-owner.sh 48671810810 e1bcccb469b5d31cbb343f97e5e43dfe8f42cc5e 54cabcf9e66b3bfb8a3f3f8b3dfde5b16d7a7ed3dc12a74649606ca8e8d36cda`。鍵のパスフレーズは共有しない。

### PC不要の署名代替案
- 2026-12-11 JST：所有者から、PC操作を繰り返せない・スマホのみで進めたいとの再確認。PCを前提とした非公開Codespace署名手順を保留。代替案はF-Droid配布のオープンソースApp Managerの非rootモード、APK Signingの専用鍵生成、AdvancedのBKS KeyStoreエクスポートによる非公開バックアップ、Installerの署名付きインストール。root/ADB・不要な権限は付与せず、GitHubトークンを署名アプリに入力しない。既存v0.2.2未署名APK（run 48671810810、artifact 16466214806）を取得し、ZIP展開後15,544 bytes、SHA256 54cabcf9e66b3bfb8a3f3f8b3dfde5b16d7a7ed3dc12a74649606ca8e8d36cda 一致を確認。Android端末での代替署名・鍵保護/復元・インストールは未検証、所有者の選択待ち。既存環境と予算は変更しない。参考：https://muntashir.dev/AppManager/en/ （2.6.4、2.6.5、2.6.6.5、2.6.9.3）、https://f-droid.org/packages/io.github.muntashirakon.AppManager/ 。

### 端末内署名準備の実機結果
- 2026-12-11 JST：App Manager 4.1.1の実機起動、RSA署名証明書の生成を画面で確認。所有者はキーストアのパスワード保管と端末内BKSエクスポート完了を報告。別媒体への保管・復元検証、正式APK署名・インストールは未完了。秘密情報や保存先実パスは記録しない。次は署名方式v1/v2の確認とInstallerのSign APK設定。トークンは正式版導入後に発行する。

### 正式版の端末内署名経由インストール結果
- 2026-12-11 JST：所有者のスマホでApp ManagerのAPK署名を有効化し、未署名v0.2.2 APKをApp Managerインストーラで開いた後、正式版起動器v0.2.2の初回設定前ホーム画面が表示されたことをスクリーンショットで確認。PC・ターミナル不要で端末内署名経由のインストール・起動成功。インストール済み証明書指紋・署名方式の個別照合、別媒体の鍵保管・復元、認証とAPI接続・停止状態からの起動は未確認。新トークンは発行保留。予算0ドルと停止設定確認済み。

### 2026-12-11 JST：正式起動器v0.2.3。既存の判定・通信部に、対象名とリポジトリの一致可否・既知状態の固定ラベル・予算確認フラグのみの診断を追加。任意のAPI応答文字列・接続先実名・トークンを表示しない。専用のGETのみ診断ボタンと安全判定停止時の診断表示。起動条件・POST保留・API権限・端末保存形式・署名鍵・ゲーム本体は不変。純Java診断12項目を追加（従来48項目と合わせ60項目、CI結果は未確認）。同一パッケージのversionCode 5で上書き更新を予定。署名は既存の所有者鍵のみ使用し、アンインストール・認証再発行を求めない。Androidビルド・署名・実機・エラー原因特定は未確認。無料標準ランナーで未署名APKの短期成果物を1回生成する検査経路。

### 2026-12-11 JST：起動器v0.2.3のAndroidビルド・自動検査成功（run 48687319179、artifact 16474951509）。未署名APK 16,816 bytes、SHA256 c9ed672ca3865d7ce24389a9a4c10854185363bfea185cd94a3f949508daae16、同梱チェックサムと一致。所有者提示のChrome画面は制作サーバー側URLのHTTP 404。起動器のAPI判定エラーとは別で、サーバー稼働・ポート・ブラウザ認証の内訳は未確定。課金による拒否は観測されていない。既存鍵で上書き更新し、GET専用診断を一度実施する方針。署名・上書き更新・実機接続は未確認。認証再発行、予算再確認、公開ポート化、保留解除は不要。
