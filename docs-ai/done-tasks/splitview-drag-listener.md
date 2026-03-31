# SplitView ドラッグ処理のイベントリスナー管理改善

**重要度: high**
**元タスク: code-review-2.md #1**

## 問題点

`SplitView.tsx` の `SplitContainer` で、分割比率のドラッグ中に `useEffect` が `localRatio` に依存しているため、`handleMouseMove` で `setLocalRatio()` が呼ばれるたびに（＝マウス移動のたびに）以下のサイクルが発生する：

1. `setLocalRatio(newRatio)` → 再レンダリング
2. `useEffect` cleanup → `window.removeEventListener('mousemove', ...)` / `window.removeEventListener('mouseup', ...)`
3. `useEffect` 再実行 → `window.addEventListener('mousemove', ...)` / `window.addEventListener('mouseup', ...)`

これにより：
- マウス移動のたびにイベントリスナーの付け外しが発生し、パフォーマンスが低下する
- cleanup と再登録の間に `mouseup` イベントが発生した場合、イベントが捕捉されないレースコンディションが存在する

## 違反するルール / 設計原則

- 一般的な React パフォーマンスベストプラクティス（不要な副作用の再実行を避ける）
- ドラッグ操作中のイベントハンドリングの安定性

## 解決策

`localRatio` を `useRef` で保持し、`useEffect` の依存配列から除外する。`handleMouseUp` では ref の現在値を読み取る。

```typescript
const localRatioRef = useRef(ratio);
// handleMouseMove 内: localRatioRef.current = newRatio; setLocalRatio(newRatio);
// handleMouseUp 内: onRatioChange(firstPanelId, localRatioRef.current);
```

## 影響範囲

- `SplitView.tsx` のみ
- テスト `SplitView.spec.tsx` にドラッグ操作のテストを追加すべき

## 進捗

- [x] `SplitView.tsx`: `localRatioRef` を追加し、`useEffect` の依存配列から `localRatio` を除外
- [x] `SplitView.spec.tsx`: ドラッグ操作のテスト4件を追加（draggingクラス付与、onRatioChange呼び出し、リスナー再登録なし確認、クランプ確認）
- [x] 全テスト通過（157/157）
