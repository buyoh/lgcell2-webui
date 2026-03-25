# コンポーネント設計

## レイアウト構成

```
┌──────────────────────────────────────┐
│              Toolbar                 │
├──────────────────────────────────────┤
│                                      │
│                                      │
│            GridView (SVG)            │
│                                      │
│                                      │
├──────────────────────────────────────┤
│          ExecutionPanel              │
└──────────────────────────────────────┘
```

全体を `CircuitContainer` が管理し、3つのコンポーネントを配置する。

## CircuitContainer

**ファイル**: `src/web/containers/CircuitContainer.tsx`

回路エディタのメインコンテナ。Jotai atoms から状態を取得し、子コンポーネントに props として渡す。

### 責務

- 回路データ（`Circuit`）の保持
- シミュレーション状態の管理（`useSimulation` フック経由）
- 子コンポーネントへの props 配布

## GridView

**ファイル**: `src/web/components/GridView.tsx`

SVG要素で回路グリッドを描画する。

### Props

```typescript
interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
}
```

### 描画仕様

#### セル

- サイズ: 60×60px（定数、将来変更可能に）
- セル間ギャップ: 10px
- 回路の `bounds` 範囲内の全座標にセルを描画する
  - セルが存在し、state=1: 白 (`#FFFFFF`)、黒枠
  - セルが存在し、state=0: グレー (`#CCCCCC`)、黒枠
  - セルが存在しない座標: グレー (`#CCCCCC`)、黒枠（state=0 と同じ表示）
- セル中央に座標テキストを表示（デバッグ用、小さいフォント）

#### ワイヤ（矢印）

- セル中央からセル中央へ線を引き、先端に矢頭をつける
- Positive ワイヤ: 青 (`#2196F3`)
- Negative ワイヤ: 赤 (`#F44336`)
- 矢頭は SVG `<marker>` で定義
- ワイヤの線はセルの枠に重ならないよう、セル端で止める（セル中心から辺までの距離を計算）

#### 座標変換

グリッド座標 `(gx, gy)` → SVG座標 `(sx, sy)`:

```
CELL_SIZE = 60
CELL_GAP = 10
PADDING = 20

sx = PADDING + (gx - bounds.minX) * (CELL_SIZE + CELL_GAP)
sy = PADDING + (gy - bounds.minY) * (CELL_SIZE + CELL_GAP)
```

セル中心:
```
cx = sx + CELL_SIZE / 2
cy = sy + CELL_SIZE / 2
```

#### SVGビューポート

```
width  = PADDING * 2 + (bounds.maxX - bounds.minX + 1) * (CELL_SIZE + CELL_GAP) - CELL_GAP
height = PADDING * 2 + (bounds.maxY - bounds.minY + 1) * (CELL_SIZE + CELL_GAP) - CELL_GAP
```

## Toolbar

**ファイル**: `src/web/components/Toolbar.tsx`

Wire種別の選択UI。機能は未実装で、UIの骨組みのみ用意する。

### 表示内容

- 「Wire: 」ラベル
- Positive / Negative の選択ボタン（トグル風）
- 選択状態はローカル state で管理（どこにも接続しない）

### スタイル

- 横並びのボタン群
- 選択中のボタンはハイライト表示
- Positive ボタン: 青系の色
- Negative ボタン: 赤系の色

## ExecutionPanel

**ファイル**: `src/web/components/ExecutionPanel.tsx`

### Props

```typescript
interface ExecutionPanelProps {
  status: SimulationStatus;
  tick: number;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
}
```

### 表示内容

- 現在の tick 番号表示
- 「開始」ボタン: `status === 'stopped' || status === 'paused'` のとき有効
- 「一時停止」ボタン: `status === 'running'` のとき有効
- 「リセット」ボタン: 常時有効

### 動作

- 開始: `onStart()` を呼び出す
- 一時停止: `onPause()` を呼び出す
- リセット: `onReset()` を呼び出す

## ページ更新

**ファイル**: `src/web/pages/index.tsx`

`CounterContainer` を `CircuitContainer` に置換する。ヘッダーテキストも「LGCELL2」に変更する。
