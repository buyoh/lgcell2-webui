# Viewport を回路 bounds から独立させ、チラツキを解消する

Viewport の座標系を回路の bounds（minX, minY）に依存しない絶対座標系に変更し、bounds 変化時のチラツキを根本的に解消する。

作成日: 2026-04-15
ステータス: 設計完了（未実装）

## 背景・動機

現在の GridView は、回路の bounds（minX, minY）を原点として SVG 座標を計算している。このため、セルの追加・削除で bounds が変化すると、全セルの SVG 座標が一斉にシフトする。GridView はこのシフトを `useEffect` で補正しているが、`useEffect` はレンダリング後に実行されるため、補正前の「ずれた状態」が1フレーム描画され、**チラツキ**が発生する。

```tsx
// GridView.tsx L72-74 — レンダリング後に実行されるため1フレーム遅れる
useEffect(() => {
  syncViewportWithBounds({ minX, minY });
}, [minX, minY, syncViewportWithBounds]);
```

### 現在の座標変換の問題

```
gridToSvg(gx, gy, minX, minY, cellSize):
  x = (gx - minX) * cellSize
  y = (gy - minY) * cellSize
```

- bounds 原点 (minX, minY) がグリッド座標 → SVG 座標の基準になっている
- bounds が変わると、**同じグリッド座標でも SVG 座標が変化**する
- これを補正するために `syncViewportWithBoundsAtom` が存在する

### 根本原因

座標変換に bounds が介在すること自体が問題。bounds は描画範囲の情報であり、座標系の原点として使うべきではない。

## 設計・方針

### 方針: 絶対座標系の導入

座標変換を回路 bounds に依存しない**絶対座標系**に変更する。原点を常にグリッド座標 (0, 0) に固定する。

```
// 変更前（相対座標系）
gridToSvg(gx, gy, minX, minY, cellSize):
  x = (gx - minX) * cellSize

// 変更後（絶対座標系）
gridToSvg(gx, gy, cellSize):
  x = gx * cellSize
```

これにより：

- **bounds が変化してもセルの SVG 座標は不変** → 補正不要 → チラツキ解消
- `syncViewportWithBoundsAtom` が完全に不要になる
- `previousBoundsOriginAtom` も不要になる
- コード量が減り、座標変換のロジックが単純化される

### 負の座標について

グリッド座標に負の値（例: x=-3）がある場合、SVG 座標も負の値になる。SVG の viewBox は負の座標を正しく扱えるため、問題ない。

### Viewport 初期位置

現在は offset (0, 0) で bounds 原点が表示される。変更後は offset (0, 0) でグリッド座標 (0, 0) が表示される。回路が (0, 0) 付近にある限り動作は同じ。回路が離れた位置にある場合のセンタリングは将来の改善として扱う。

## ステップ

### Step 1: gridGeometry.ts の座標変換を絶対座標化

`gridToSvg`, `cellCenter`, `svgToGrid`, `getVisibleGridRange` から `minX/minY` パラメータを除去する。

| 関数 | 変更内容 |
|------|----------|
| `gridToSvg(gx, gy, minX, minY, cellSize)` | → `gridToSvg(gx, gy, cellSize)` / `x = gx * cellSize` |
| `cellCenter(gx, gy, minX, minY, cellSize)` | → `cellCenter(gx, gy, cellSize)` |
| `svgToGrid(svgX, svgY, minX, minY, cellSize)` | → `svgToGrid(svgX, svgY, cellSize)` / `gx = floor(svgX / pitch)` |
| `getVisibleGridRange(offset, size, boundsOrigin, cellSize)` | → `getVisibleGridRange(offset, size, cellSize)` / boundsOrigin 除去 |

### Step 2: syncViewportWithBounds の除去

以下のコードを削除する:

- `viewportAtom.ts`: `syncViewportWithBoundsAtom`, `previousBoundsOriginAtom`, `GridBoundsOrigin` 型
- `PaneAtomsContext.ts`: `PaneAtoms` インターフェースから `syncBoundsAtom` を除去
- `usePaneScopedAtoms.ts`: `syncBoundsAtom`, `prevBoundsAtom` の生成・返却を除去
- `GridView.tsx`: `syncViewportWithBounds` 関連の useEffect と import を除去

### Step 3: 呼び出し元の更新

以下のファイルで `minX/minY` を渡していた箇所を更新する:

- **`GridView.tsx`**: `gridToSvg`, `cellCenter`, `getVisibleGridRange` の呼び出しから `minX, minY` を除去
- **`useGridInteraction.ts`**: 矩形選択確定時の座標計算 (`(cell.x - minX) * pitch`) を `cell.x * pitch` に変更

### Step 4: テストの更新

- **`gridGeometry.spec.ts`**: `minX/minY` パラメータを除去した新しいシグネチャに合わせてテストを更新
- **`viewportAtom.spec.ts`**: `syncViewportWithBoundsAtom` 関連のテストを削除。`viewportOffsetAtom` と `cellSizeAtom` のテストは維持
