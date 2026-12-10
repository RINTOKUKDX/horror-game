# 制作AI Android起動器 — v0.1.0（2026-12-11 00:02 JST）
制作アプリ v0.2.4 およびゲーム本体から独立した起動判断部品。Androidアプリ本体・APK・ネットワーク実装ではない。

## 現状
- スマホのみで公式管理画面から停止・再開し制作画面を開けることは確認済み。
- 今回は純Javaの判断部品と模擬テストだけ。起動要求・認証情報保存・課金設定変更は行わない。
- 公式APIの GET /user/codespaces/{codespace_name} の応答を検査し、名前とリポジトリが一致すること、HTTP 200であることを条件にする。
- Available はブラウザ遷移候補（制作サーバー自身の稼働は別途確認）。Shutdown かつ予算確認済みかつ起動要求未送信時のみ START_ONCE。Starting / ShuttingDown は WAIT。未知状態・エラー・別対象は STOP。起動済みの判定だけでサーバー接続成功としない。
- 予算確認は呼び出し側で本人の設定確認を記録する必要があり、この部品は請求情報を確認しない。未確認のまま実APIを有効化しない。

## 次の実装（未実装）
- Android画面、端末内Keystore鍵による暗号化保存（バックアップ対象外）、対象リポジトリ限定の期限付き認証、HTTPSの固定APIホスト・リダイレクト禁止、JSON応答検査、有限回の状態確認・タイムアウト・取消、POST送信前の重複防止、起動後の非公開ブラウザ接続と未起動時の案内。
- 起動処理のPOSTは一度だけ。失敗時に自動再送しない。予算・認証・権限・署名・APKビルド・スマホ実機を別々に確認。権限の実際の追加は本人承認後。無料枠超過防止を確認してから実起動する。
- Android SDKがないためAPKは未作成。既存アプリ・本編・課金・認証の設定は変更なし。

## 模擬テスト
```sh
javac -d /tmp/launcher-test LaunchPolicy.java LaunchPolicyTest.java
java -cp /tmp/launcher-test studio.launcher.LaunchPolicyTest
```
ローカルOpenJDK 21で26項目PASS。外部APIへの通信なし。Android端末や本番APIでの動作は未確認。

参考： https://docs.github.com/en/rest/codespaces/codespaces / https://docs.github.com/en/billing/reference/product-usage-included / https://developer.android.com/privacy-and-security/keystore
