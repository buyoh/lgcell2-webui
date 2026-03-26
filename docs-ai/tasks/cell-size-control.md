# セルサイズ変更機能

## ステータス

**未着手**

- [ ] `cellSizeAtom` の追加
- [ ] Toolbar に `input[type=number]` を追加
- [ ] GridView で `cellSize` を props 経由で使用
- [ ] 座標ラベルの表示制御（小サイズ時非表示）
- [ ] テストの追加・修正

## 概要

ツールバーに `input[type=number]` を追加し、グリッドのセルサイズをユーザーが変更できるようにする。セルサイズの変更はリアルタイムにグリッド描画へ反映される。セルサイズが十分に小さい場合、座標ラベルを非表示にして視認性を確保する。

## 現状

- セルサイズは `GridView.tsx` 内で `CELL_SIZE = 60` としてハードコードされている
- セルの座標は SVG `<text>` で常に表示されている（`fontSize="10"`、`fill="#666666"`）
- Toolbar は Wire 種別選択のみ。セルサイズ変更のUIは存在しない

## 設計

### 状態管理

`cellSizeAtom` を `src/web/stores/circuitAtom.ts` に追加する。

```ts
/** セルサイズ（px）を管理するAtom。デフォルト60px */
export const cellSizeAtom = atom<number>(60);
```

### Toolbar の変更

Toolbar に `cellSize` と `onCellSizeChange` を props として追加する。

```ts
export interface ToolbarProps {
  cellSize: number;
  onCellSizeChange: (size: number) => void;
}
```

UI として `input[type=number]` を追加する。

- ラベル: `Size:`
- `min={16}` / `max={256}` / `step={1}`
- 値は `cellSize` にバインド
- `onChange` で `onCellSizeChange` を呼び出す
- 範囲外の値は `Math.min(256, Math.max(16, value))` でクランプする

### GridView の変更

`GridViewProps` に `cellSize` を追加する。

```ts
export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  cellSize: number;
}
```

現在のハードコード定数 `CELL_SIZE = 60` を削除し、props の `cellSize` を参照するよう変更する。影響箇所:

- `gridToSvg()` — セル位置の計算
- `cellCenter()` — セル中心座標の計算
- `ARROW_OFFSET` — `cellSize / 2 + 4` で動的に計算
- ビューポートのセル数計算（`visibleCols`, `visibleRows`）
- `<rect>` の `width`, `height`

### 座標ラベルの表示制御

セルサイズが **24px 以下** のとき、座標ラベル（`<text>` 要素）を非表示にする。

- 閾値: `cellSize <= 24`
- 24px は座標テキスト（fontSize=10）が判読困難になるサイズとして設定
- `fontSize` はセルサイズに応じた動的変更は行わない（固定 10px）

### CircuitContainer の変更

`cellSizeAtom` を `useAtom` で取得し、Toolbar と GridView に渡す。

```tsx
const [cellSize, setCellSize] = useAtom(cellSizeAtom);
// ...
<Toolbar cellSize={cellSize} onCellSizeChange={setCellSize} />
<GridView circuit={circuit} cellStates={cellStates} cellSize={cellSize} />
```

### スタイルの変更

`toolbar.scss` に `input[type=number]` のスタイルを追加する。ダークテーマのツールバーに合わせたスタイリング。

```scss
&__size-input {
  width: 60px;
  padding: 2px 4px;
  font-size: 0.8rem;
  border: 1px solid #5a6d7e;
  border-radius: 4px;
  background-color: #34495e;
  color: #ecf0f1;
  text-align: center;
}
```

## 変更対象ファイル

### 変更

```
src/web/
├── stores/
│   └── circuitAtom.ts            # cellSizeAtom の追加
├── components/
│   ├── Toolbar.tsx               # input[type=number] の追加、props 追加
│   ├── GridView.tsx              # CELL_SIZE を props 化、座標ラベル表示制御
│   └── styles/
│       └── toolbar.scss          # サイズ入力のスタイル追加
└── containers/
    └── CircuitContainer.tsx      # cellSizeAtom の統合、props の受け渡し
```

### テスト

```
src/tests/web/
└── GridView.spec.tsx             # セルサイズ変更時の描画、座標ラベル非表示の確認（新規）
```

## 制約・注意事項

- `CELL_GAP` と `PADDING` は引き続き 0 で固定（変更対象外）
- セルサイズの永続化（localStorage 等）は今回のスコープ外
- `useGridDrag` のドラッグ計算にも `CELL_SIZE` が参照されている場合は同様に動的化が必要 → 調査の結果、`useGridDrag` は `CELL_SIZE` を直接参照しておらず、ピクセル単位の `offset` のみを扱うため変更不要
