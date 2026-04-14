# 未使用の LayoutNode 関連型定義の整理

**重要度: low**
**元タスク: code-review-3.md #2**

## 問題点

`src/web/types/circuit.ts` に以下の型が定義されているが、現在のソースコード中に使用箇所が無い:

- `SplitDirection`
- `SplitNode`
- `PaneNode`
- `LayoutNode`

これらは画面分割 (SplitView) 機能のために作られたが、`sub-circuit-ui` タスクで SplitView が削除された際に型定義のみ残存した。

## 備考

今後、画面分割機能を再実装する可能性がある。再実装時にこれらの型をそのまま使うか、設計を見直すかを判断する。

## 対応方針

- 再実装が不要と判断された場合: `circuit.ts` から 4 つの型定義を削除する
- 再実装する場合: 型定義を精査し、必要に応じて更新する

## 影響範囲

- `src/web/types/circuit.ts` のみ。他ファイルからの import は無い。
