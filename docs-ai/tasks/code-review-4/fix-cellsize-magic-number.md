# cellSize デフォルト値のマジックナンバー重複

`cellSize: 60` が `panelAtom.ts` の 2 箇所と `viewportAtom.ts` の fallback にハードコードされており、`DEFAULT_CELL_SIZE` が使われていない。

作成日: 2026-04-23
ステータス: 未着手
重要度: low
元タスク: code-review-4 #10

## 背景・動機

`gridGeometry.ts` に `export const DEFAULT_CELL_SIZE = 60;` が存在するにも関わらず、`panelAtom.ts` の `createDefaultPanel` と `openCircuitTab` で `cellSize: 60` がハードコードされている。`viewportAtom.ts` の `cellSizeAtom` fallback も同様。

## 問題点

- DRY 原則違反: 同じマジックナンバーが 3 箇所以上に重複
- デフォルト値を変更する際に漏れが発生するリスク

## 設計・方針

- `panelAtom.ts` と `viewportAtom.ts` で `DEFAULT_CELL_SIZE` を import して使用

## 影響範囲

- `src/web/stores/panelAtom.ts`, `src/web/stores/viewportAtom.ts`
