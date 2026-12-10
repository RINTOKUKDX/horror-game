# AI接続の一次検証 v0.1.0（2026-12-10）
状態：検証用スクリプト準備済み。実際のCodex CLIインストール、ユーザー認証、送受信は未実施。

## 方針
ChatGPT優先。現在のプロジェクトは維持し、Claude側は移行しない。月額契約の利用枠を先に検証する。有料API・画像生成は自動実行しない。
公開GitHub Pagesでは認証情報を扱わない。非公開のユーザー管理下Linux実行環境が必要。スマホだけで操作する候補は、個人GitHub Codespacesまたは非公開VM。Codespacesには無料枠があるが無制限ではない。作成前に無料残量と支出停止設定を確認し、不要時は停止・削除する。今回サーバーは作成していない。

## 一次検証（所有者のみ）
1. 非公開の実行環境で公式Codex CLIをインストールする（公式CLI資料参照）。APIキーを設定しない。
2. ChatGPTのセキュリティ設定で必要に応じてデバイスコードログインを許可する。
3. リポジトリのルートで `bash dev/ai-connection-check.sh --login`。発行された公式認証ページを本人がスマホで開き、認証する。コード・認証ファイル・トークンをチャット、GitHub、公開ログに貼らない。
4. `bash dev/ai-connection-check.sh --status`。ChatGPTログインと確認できない場合は停止。
5. `bash dev/ai-connection-check.sh --send`。この明示操作で短い文章を1回だけ送受信。読み取り専用・別作業ディレクトリ・180秒タイムアウト・自動再試行なし。プラン利用枠を消費し得る。クレジットを購入する操作は含まない。利用枠・料金は公式設定でも確認する。
6. PASSなら一次検証合格（CLIの短文送受信のみ）。実機UI、同時3制作、モデル/effort、コード変更、全画面、永続履歴は未検証。
7. 終了時は `bash dev/ai-connection-check.sh --logout`。非公開ホストを停止する。認証ファイルはリポジトリ外の専用CODEX_HOMEで管理。公共・共有ホストや公開CIでは実行しない。

## 別経路：Sign in with ChatGPT
OSS/ローカルアプリのプラン利用は公式デバイス内SDKにより可能だが、通常のWebサイトのログインは同じ権限ではない。リモートホストへの移行は公式のセルフホストVM手順（ローカル認証後に保護済み資格情報を安全に移送）に従う。公開ページ内のJavaScriptにOAuthトークンを渡さない。プレビューではResponsesの永続会話やbackground、画像生成、ホスト型file search等が非対応。会話や結果は独立した安全な実行環境で保持する。公式ChatGPTの既存会話は取得できない。
Codex CLIの一次検証は、独自UIのプラン認証を証明しない。独自UI連携に利用できる公式経路・条件は別途検証する。

公式資料：
- https://learn.chatgpt.com/docs/auth?surface=cli
- https://learn.chatgpt.com/docs/non-interactive-mode
- https://developers.openai.com/siwc/quickstart
- https://developers.openai.com/siwc/token-sharing-open-source
- https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- https://github.com/openai/sign-in-with-chatgpt-devkit
- https://docs.github.com/ja/codespaces/troubleshooting/troubleshooting-included-usage

## 2026-12-10 一次検証結果
ユーザーの実機スクリーンショットにて Codex CLI v0.175.0、Successfully logged in、ChatGPT sign-in detected、API key fallback disabled、PASS の表示を確認。認証コード・個人情報は記録しない。次は `docs/dev-ai-workspace-test.md` に従って非公開UIを検証。実際の課金明細と並行処理は未確認。
