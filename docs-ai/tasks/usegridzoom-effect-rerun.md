# useGridZoom の useEffect 再実行問題

**重要度: low**
**元タスク: code-review-2.md #6**

## 問題点

`useGridZoom` の `useEffect` が `[containerRef, cellSize, offset, setCellSize, setOffset]` に依存している。ズーム操作のたびに `cellSize` と `offset` が変化するため、effect が再実行されてイベントリスナーを付け直す。

SplitView ドラッグ処理（タスク #1）と同様のパターンだが、ズーム操作はドラッグほど連続的でないため影響は軽微。

## 違反するルール / 設計原則

- React パフォーマンスベストプラクティス

## 解決策

`cellSize`, `offset`, `setCellSize`, `setOffset` を ref に保持し、`useEffect` の依存を `[containerRef]` のみにする。

## 影響範囲

- `useGridZoom.ts` のみ
- テスト `useGridZoom.spec.tsx` の修正は不要（外部動作は同じ）
