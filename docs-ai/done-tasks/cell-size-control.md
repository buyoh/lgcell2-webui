# セルサイズ変更機能

## ステータス

**完了** ✓

- [x] `cellSizeAtom` の追加
- [x] Toolbar に `input[type=number]` を追加
- [x] GridView で `cellSize` を props 経由で使用
- [x] 座標ラベルの表示制御（小サイズ時非表示）
- [x] テストの追加・修正

## 概要

ツールバーに `input[type=number]` を追加し、グリッドのセルサイズをユーザーが変更できるようにした。セルサイズの変更はリアルタイムにグリッド描画へ反映される。セルサイズが十分に小さい場合、座標ラベルを非表示にして視認性を確保する。

## 実装内容

### 状態管理（完了）

`cellSizeAtom` を `src/web/stores/circuitAtom.ts` に追加

```ts
/** セルサイズ（px）を管理するAtom。デフォルト60px */
export const cellSizeAtom = atom<number>(60);
```

### Toolbar の変更（完了）

ツールバーに以下を追加：
- `cellSize` と `onCellSizeChange` props
- `input[type=number]` UI に `min={16}` / `max={256}` / `step={1}`
- `handleSizeChange()` で範囲外の値をクランプ処理

### GridView の変更（完了）

- `GridViewProps` に `cellSize: number` を追加
- `cellSize` パラメータを `gridToSvg()`, `cellCenter()`, `getVisibleGridRange()` に渡すように修正
- 座標ラベル表示制御：`cellSize <= 24px` の場合に非表示
- `ARROW_OFFSET` を動的に計算：`cellSize / 2 + 4`
- セル `<rect>` の `width/height` を動的に設定

### GridGeometry ユーティリティの変更（完了）

以下の関数に `cellSize` パラメータを追加：
- `gridToSvg(gx, gy, minX, minY, cellSize = CELL_SIZE)`
- `cellCenter(gx, gy, minX, minY, cellSize = CELL_SIZE)`
- `getVisibleGridRange(offset, viewportSize, boundsOrigin, cellSize = CELL_SIZE)`

後方互換性を保つため、デフォルト値は `CELL_SIZE = 60`

### CircuitContainer の変更（完了）

- `cellSizeAtom` を `useAtom()` で取得
- Toolbar と GridView に `cellSize` と `onCellSizeChange` を props で渡す

### スタイル変更（完了）

`toolbar.scss` に以下を追加：
- `.toolbar__label--size`：`margin-left: auto` で右寄せ
- `.toolbar__size-input`：ダークテーマ対応のスタイル
  - width: 60px
  - background-color: #34495e
  - color: #ecf0f1
  - focus状態：border-color: #2196f3, box-shadow付

### テスト（完了）

`src/tests/web/GridView.spec.tsx` を新規作成
- ResizeObserver のモック化
- cellSize が正常に受け取られることをテスト
- cellSize <= 24px で座標ラベルが非表示になることをテスト
- cellSize >= 25px で座標ラベルが表示されることをテスト
- セルの `<rect>` 要素のサイズが cellSize に従うことをテスト

テスト結果：
- GridView.spec.tsx: 6テスト全て PASS
- 既存テスト: 全て PASS（59テスト）

## 検証結果

**全テスト通過** ✓

```
Test Suites: 9 passed, 9 total
Tests:       59 passed, 59 total
```

## 制約・注意事項

- `CELL_GAP` と `PADDING` は引き続き 0 で固定
- セルサイズの永続化（localStorage 等）は実装していない
- `useGridDrag` への影響なし（ピクセル単位のドラッグ処理で動作）

## 変更ファイル一覧

### 追加
- `src/tests/web/GridView.spec.tsx`

### 修正
- `src/web/stores/circuitAtom.ts`（cellSizeAtom追加）
- `src/web/components/Toolbar.tsx`（input UI追加）
- `src/web/components/GridView.tsx`（cellSizeProps化）
- `src/web/components/styles/toolbar.scss`（スタイル追加）
- `src/web/containers/CircuitContainer.tsx`（cellSizeAtom統合）
- `src/web/utils/gridGeometry.ts`（cellSizeパラメータ追加）
