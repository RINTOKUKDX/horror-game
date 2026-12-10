# 制作AI Android起動器 v0.2.0（2026-12-11 00:10 JST）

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
