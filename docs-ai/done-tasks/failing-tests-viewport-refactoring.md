# viewport-refactoring 実施時に確認した既存失敗テスト

## ステータス

**解決済み** — 原因特定完了。修正は [failing-tests-use-simulation.md](failing-tests-use-simulation.md) にて対応。

## 概要

viewport-refactoring の実装後に `npm test -- --runInBand` を実行したところ、今回の変更とは独立した既存失敗として `useSimulation.spec.tsx` の 3 件が失敗した。

## 切り分け結果

- 失敗箇所は `src/tests/web/useSimulation.spec.tsx` に集中しており、ビューポート関連コードの参照はない
- viewport-refactoring とは無関係の既存問題
- 原因: `useSimulation` の `circuitInput` 変更時の動作が変更されたが、テストが旧仕様のまま残っていた
- 詳細と修正方針は [failing-tests-use-simulation.md](failing-tests-use-simulation.md) を参照