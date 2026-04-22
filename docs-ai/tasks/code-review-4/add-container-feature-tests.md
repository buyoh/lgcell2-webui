# Feature-Fake テストの欠如

`CircuitContainer` / `PaneContainer` の Feature-Fake テストが存在せず、統合的な機能フローの破壊を検知できない。

作成日: 2026-04-23
ステータス: 未着手
重要度: low
元タスク: code-review-4 #9

## 背景・動機

`copilot-instructions.md` では「Feature-Fake test: アプリケーションの機能を確認する」テストカテゴリが定義されている。現在 `src/tests/web/` にはコンポーネント単位の Unit-Fake テストは豊富にあるが、コンテナレベルの統合テストが無い。

実際、code-review-4 #1 の型エラー（コンパイルエラー 3 件）はテストが Unit のみなので検知されていない。

## 問題点

- `CircuitContainer.spec.tsx` / `PaneContainer.spec.tsx` が存在しない
- サブ回路の追加 → タブ open → ポート配置 → Main に戻ってモジュール配置、といったフローが壊れても Unit テストだけでは検知できない

## 設計・方針

- `WasmSimulatorFactory` をスタブ化した Feature-Fake テストを追加
- サブ回路作成・削除・タブ切替・配置の end-to-end を検証

## 影響範囲

- `src/tests/web/` に新規テストファイル
