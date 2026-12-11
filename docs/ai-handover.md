# AI制作 引き継ぎ台帳

運用版 1.0 / 2026-12-10 JST。関連：CLAUDE.md、game-spec.md、decision-log.md、pending-tasks.md。

## 作業中：共通AI制作環境 v0.2.4（スマホのみで停止・再開確認）
- 目的：スマホのアプリアイコンから起動し、PC・VS Code・ターミナルなしで普段の制作を行う。詳細設計は dev-ai-studio-spec.md。
- 実装基準：003f700043d566783ea3674dae83e2b5db6888f0（コンテナ起動フック追加）。v0.2.4では起動処理のみ修正、手動HTTP 200を所有者報告で確認、再起動操作後にスマホ制作アプリが開いたことを所有者報告で確認。
- 確認済み（所有者の実機報告）：v0.2.2への画面内更新、手動起動HTTP 200、停止後の自動復帰404/HTTP 000。暗号化バックアップを作成し復号内容が元データと一致することを確認。元バックアップも保持。v0.2.3を取り込み、コンテナ再構築後、Codex CLIが無いことと両バックアップが残ることを確認。Codex CLI 0.175.0 の再導入成功。
- 注意：以前の暗号化試行失敗は解決済み。バックアップは公開しない。バックアップのディレクトリ700・ファイル600への権限制限は所有者のコマンド結果で成功確認。実際の保存先・秘密情報はここに記載しない。
- **現在地（2026-12-10 JST）：CLI再導入・バックアップ権限制限・認証／制作履歴のアーカイブ展開完了。所有者の端末で RESTORE OK を確認。ChatGPT認証の状態確認成功（APIキーフォールバックなし、モデル送信なし）。resume.shの手動起動処理も正常終了。再構築後の手動起動サーバーでHTTP 200確認済み。所有者からスマホの制作アプリが開けたとの報告あり。スマホの制作履歴が残り、短文送信へのAI返信が届いたことを所有者報告で確認。版表示のみ個別未確認。通常停止後、再開時に停止中表示が続き、管理メニューのブラウザで開くからVS Codeの起動画面へ進んだが、スマホではHTTP 404。VS Code接続後のローカルcurlも接続拒否 HTTP 000。サーバーがポート8765で応答していないことを確認。自動復帰は不合格。原因未特定。追加診断でPID 1の開始14:13:06 UTC、resume.log/start.log更新14:14:35 UTC、確認時刻14:20:30 UTC、Codex CLI 0.175.0残存を確認。起動後に起動処理が走った形跡があるが、どのフックかは未確定。さらに start.log の PRIVATE PORT ONLY を確認。この文字はserver.cjsのlisten成功コールバック内で出るため、一度起動した後に応答しなくなったと判断。終了原因は未確定。**
- 次の安全な一手：2026-12-11 JST：起動器v0.2.3のAndroidビルド・自動検査成功（run 48687319179、artifact 16474951509）。未署名APK 16,816 bytes、SHA256 c9ed672ca3865d7ce24389a9a4c10854185363bfea185cd94a3f949508daae16、同梱チェックサムと一致。所有者提示のChrome画面は制作サーバー側URLのHTTP 404。起動器のAPI判定エラーとは別で、サーバー稼働・ポート・ブラウザ認証の内訳は未確定。課金による拒否は観測されていない。既存鍵で上書き更新し、GET専用診断を一度実施する方針。署名・上書き更新・実機接続は未確認。認証再発行、予算再確認、公開ポート化、保留解除は不要。
- 優先方針：2026-12-11 JST（所有者明示方針）：AI統括アプリはゲーム制作の必須基盤とする。長期の総制作時間を大幅に短縮することが目的であり、統括アプリの必要な機能の完成・検証を優先し、ゲーム本制作を先に再開する代替案は採用しない。所有者は総制作時間に倍以上の差が出ると見込むが、短縮効果は未測定。起動器の進捗と統括アプリ全体の進捗を区別し、未検証の完成率・所要時間を保証しない。
- その後：本人認証・追加課金なし・非公開ポートを維持するスマホ起動器を調査し、方式を提案する。コンテナ起動フック単独の検証は別途必要。コンテナのpostStartCommandは停止済みCodespace自体を起動しない。ワンタップ再開の仕組みは未実装。
- 不要な繰り返し：再構築、バックアップの再作成・暗号化のやり直し、CLI再インストールは現時点では不要。認証復元後に平文バックアップの安全な扱いを相談する。

### v0.2.4 起動後終了への修正
- 制作環境 v0.2.4（2026-12-10 23:22 JST）：v0.2.3の再開時に起動ログの PRIVATE PORT ONLY（listenコールバック）を確認したが、その後HTTP 000。起動元によるプロセスグループ終了を仮説とし、既存start.shにnohup + setsid --fork、HTTP 200による起動判定、既存PIDでHTTP不通の場合の安全な失敗、supervisorのSIGTERM/SIGINT定型ログを追加。既存コンテナ設定は変更しない。ローカルLinux模擬試験で親プロセスグループへのSIGTERM後も分離プロセスが残ることを確認したが、実際のCodespacesでの終了原因・修正効果は未確認。認証・データ形式・ポート・料金設定は不変。通常のgit pullで取り込み、再構築なしで実機検証する。保存済みアプリ版を維持する設計のため画面版更新は別途必要な場合がある。
- 参考：https://code.visualstudio.com/remote/advancedcontainers/start-processes 、https://github.com/microsoft/vscode-remote-release/issues/8536 。類似のバックグラウンド終了問題は今回の原因を証明しない。

### 自動起動の外部資料調査（2026-12-10 JST）
- GitHub公式のポート転送トラブルシューティングでは、Codespace再開後に内部アプリを再起動する必要があると説明されている：https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-port-forwarding-for-github-codespaces
- Dev Containers仕様上postStartCommandはコンテナ起動時に実行されるが、Codespacesでライフサイクル処理が動かない報告もある（原因一致は未確認）：https://code.visualstudio.com/remote/advancedcontainers/start-processes 、https://github.com/orgs/community/discussions/41004 、https://github.com/orgs/community/discussions/191615
- 外部から停止中Codespaceを起動する公式REST API（POST /user/codespaces/{codespace_name}/start）がある。利用には本人の認証と適切な権限が必要。端末側の安全な認証保存・状態確認・サーバー復帰・非公開ポート接続の方式は未実装、実機未検証。公式資料：https://docs.github.com/en/rest/codespaces/codespaces
- 公式CLIのSSH接続も起動処理の代替候補（端末対応と認証・権限は未検証）：https://docs.github.com/en/codespaces/developing-in-a-codespace/using-github-codespaces-with-github-cli
- 次回は推測で再構築せず、現在のコンテナ開始時刻、起動ログ更新時刻、Codex CLI有無、起動ログの許可リストにある定型文のみを取得して原因を切り分ける。認証・接続コード等を含むログ全文を共有しない。原因が判明した後に修正・模擬検証・実機再開検証を行う。追加費用・権限拡大・常時起動は承認なしに行わない。
- 無料枠は無制限ではない：https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-included-usage 。使い勝手または費用条件を満たさない場合、別基盤も比較する。完了時期・起動時間の保証はしない。

## 他の制作作業
- ゲーム本編、ノベル、戦闘、素材等の現在の仕様は game-spec.md と該当する最新資料を参照。本記録でそれらの完了や変更を推定しない。
- 次回以降、対象別の節を追加し、更新日時・基準版・確認結果・次の安全な一手を記録する。
