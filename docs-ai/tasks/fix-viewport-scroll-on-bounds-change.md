# bounds 変化時のスクロール位置ジャンプの修正

## ステータス

**未着手**

- [ ] `gridGeometry.ts` の座標変換関数から `minX`/`minY` を除去
- [ ] `viewportAtom.ts` から bounds 補正ロジックを除去
- [ ] `GridView.tsx` から bounds 同期処理を除去し、座標変換の呼び出しを更新
- [ ] テストの更新（`gridGeometry.spec.ts`, `viewportAtom.spec.ts`, `GridView.spec.tsx`）

## 概要

ワイヤを追加した際、追加先の位置によっては一瞬スクロールが発生し、すぐ元の位置に戻るという視覚的なちらつきが起きる。根本原因は座標体系がデータの主従関係として不適切であり、設計レベルでの修正が必要。

## 現状の問題

### データフロー

```
circuitInput 変更
  → parseCircuit() が bounds (minX/minY) を再計算
  → GridView が新しい bounds で再描画（座標がずれた状態で1フレーム描画）
  → useEffect で syncViewportWithBounds が offset を補正
  → 補正後の offset で再描画（正しい位置に戻る）
```

### 根本原因: bounds 相対座標

`gridToSvg()` が `(gx - minX) * pitch` で SVG 座標を計算しており、回路の左上端 (`bounds.minX`, `bounds.minY`) を原点とした相対座標になっている。

ワイヤの追加で bounds が拡張されると `minX`/`minY` が変化し、**全セルの SVG 座標が一括でシフトする**。`syncViewportWithBoundsAtom` はこのシフトを viewport offset で打ち消す補正を行うが、React の state 更新は非同期であるため、「ずれた1フレーム」が描画されてからの補正となり、視覚的なジャンプが発生する。

### 影響範囲

| ファイル | 問題のあるコード |
|---|---|
| `src/web/utils/gridGeometry.ts` | `gridToSvg`: `(gx - minX) * pitch`, `getVisibleGridRange`: `boundsOrigin.minX + ...` |
| `src/web/stores/viewportAtom.ts` | `syncViewportWithBoundsAtom` — bounds 変化時の offset 補正ロジック全体 |
| `src/web/components/GridView.tsx` | `syncViewportWithBounds` の useEffect による非同期補正 |

## 設計方針

### 原点固定の絶対座標体系への移行

`gridToSvg()` のSVG座標計算から `minX`/`minY` の減算を除去し、グリッド座標 `(0, 0)` を常に SVG 座標 `(0, 0)` に対応させる。

```
現在: SVG_x = (gx - minX) * pitch   — bounds 相対
修正: SVG_x = gx * pitch             — 絶対座標
```

これにより bounds が変化しても既存セルの SVG 座標は不変となり、viewport offset の補正が不要になる。

### 変更内容

#### 1. `src/web/utils/gridGeometry.ts`

- `gridToSvg(gx, gy, minX, minY, cellSize)` → `gridToSvg(gx, gy, cellSize)`
  - `x: gx * (cellSize + CELL_GAP)`, `y: gy * (cellSize + CELL_GAP)`
- `cellCenter(gx, gy, minX, minY, cellSize)` → `cellCenter(gx, gy, cellSize)`
  - 内部の `gridToSvg` 呼び出しを更新
- `getVisibleGridRange(offset, viewportSize, boundsOrigin, cellSize)` → `getVisibleGridRange(offset, viewportSize, cellSize)`
  - `startGx: Math.floor(offset.x / pitch) - 1` (boundsOrigin 依存を除去)

#### 2. `src/web/stores/viewportAtom.ts`

- `syncViewportWithBoundsAtom`、`previousBoundsOriginAtom`、`GridBoundsOrigin` インターフェースを削除
- `viewportOffsetAtom` はそのまま維持（ドラッグスクロールで使用）

#### 3. `src/web/components/GridView.tsx`

- `syncViewportWithBoundsAtom` の import・useSetAtom・useEffect を削除
- `gridToSvg(gx, gy, minX, minY, cellSize)` → `gridToSvg(gx, gy, cellSize)`
- `cellCenter(gx, gy, minX, minY, cellSize)` → `cellCenter(gx, gy, cellSize)`
- `getVisibleGridRange(offset, viewportSize, { minX, minY }, cellSize)` → `getVisibleGridRange(offset, viewportSize, cellSize)`
- `allCoords` の生成で `startGx`〜`startGx + visibleCols` の範囲はそのまま（`getVisibleGridRange` 側で絶対座標ベースに）

#### 4. テスト更新

- `gridGeometry.spec.ts`: `minX`/`minY` 引数を除去し、期待値を絶対座標に修正
- `viewportAtom.spec.ts`: `syncViewportWithBoundsAtom` 関連テストを削除
- `GridView.spec.tsx`: 座標変換の引数変更に伴う影響を確認・修正

### 変更しないもの

- `Circuit` 型の `bounds` フィールド — 他の用途（描画範囲の決定等）で引き続き使用する可能性がある
- `parseCircuit()` — bounds の計算自体は残す
- `useGridDrag` — `viewportOffsetAtom` を直接使用しており、bounds 補正とは無関係
- `PADDING` 定数 — 現在 0 だが将来のために残す

## リスク・注意点

- 負のグリッド座標を持つセルは SVG 座標も負になる。`viewBox` は offset ベースであり負の座標も正しく描画できるため問題なし
- bounds が使われるのは GridView 内の「描画範囲の可視判定」だけではなく、将来的に他の用途でも使われうるため、`Circuit.bounds` 自体は残す
