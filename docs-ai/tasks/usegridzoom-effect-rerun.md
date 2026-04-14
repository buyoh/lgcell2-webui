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

## 実装完了

✅ **実装済み**

### 修正内容

1. `useRef` を import に追加
2. `cellSize`, `offset`, `setCellSize`, `setOffset` を `useRef` で保持
3. 別の `useEffect` でこれらの ref を常に最新値に更新
4. ズーム操作のメイン `useEffect` の依存配列を `[containerRef]` のみに変更

- イベントハンドラー内では `cellSizeRef.current` 等を参照
- `effect` がズーム操作のたびに再実行されることなくなり、イベントリスナーの付け替えが削減

### テスト結果

✅ 全テスト成功 (7/7)
- useGridZoom.spec.tsx: PASS

### 型チェック

✅ 型チェック通過（エラーなし）
