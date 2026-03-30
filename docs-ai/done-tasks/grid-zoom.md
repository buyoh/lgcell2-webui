# スクロールによるズーム機能

## ステータス

**完了**

- [x] `useGridZoom` フックの作成
- [x] `viewportAtom` の `GRID_PITCH` 動的化（前回コードレビューで実施済み）
- [x] GridView への統合
- [x] テストの追加

## 実装結果

- `src/web/hooks/useGridZoom.ts` を新設（カバレッジ 100%）
- `src/tests/web/useGridZoom.spec.tsx` を新設（6テスト）
- `src/web/components/GridView.tsx` に `useGridZoom(containerRef)` を追加
- Tests: 71 passed (11 suites)

## 概要

グリッド上でホイールスクロールすることでセルサイズを変更（ズームイン・ズームアウト）できるようにする。マウスカーソル位置を中心としてズームし、カーソル下のグリッド座標が固定されるよう viewport offset を補正する。

## 現状の課題

- セルサイズの変更は Toolbar の `input[type=number]` でのみ可能であり、直感的なズーム操作ができない
- `viewportAtom.ts` の `syncViewportWithBoundsAtom` がグリッドピッチを `GRID_PITCH = 60` でハードコードしており、セルサイズが変わった状態で bounds が変化すると offset 補正量にずれが生じる

## 設計方針

### 1. `useGridZoom` フックの新設

`src/web/hooks/useGridZoom.ts` を新設し、ホイールイベントによるズーム操作を管理する。

#### シグネチャ

```typescript
export function useGridZoom(
  containerRef: React.RefObject<HTMLElement | null>,
): void;
```

- `containerRef`: GridView のコンテナ `<div>` への参照。ネイティブイベントリスナー登録に使用

#### 内部で使用する Atom

- `cellSizeAtom`（read/write）— 現在のセルサイズの取得・更新
- `viewportOffsetAtom`（read/write）— ズーム時の offset 補正

#### ネイティブイベントリスナーの必要性

React 18 では合成 `onWheel` イベントは passive listener として登録されるため、`preventDefault()` が呼べない。ページ全体のスクロールを抑制するには `useEffect` 内でネイティブ `wheel` イベントリスナーを `{ passive: false }` で登録する必要がある。

```typescript
useEffect(() => {
  const el = containerRef.current;
  if (!el) return;

  const handler = (event: WheelEvent) => {
    event.preventDefault();
    // ズーム処理
  };

  el.addEventListener('wheel', handler, { passive: false });
  return () => el.removeEventListener('wheel', handler);
}, [containerRef, /* その他の依存値 */]);
```

#### ズームアルゴリズム

カーソル位置を中心にズームするため、セルサイズ変更時に viewport offset を補正する。

**手順:**

1. カーソルのコンテナ内ローカル座標を取得:
   ```
   cursorLocalX = event.clientX - containerRect.left
   cursorLocalY = event.clientY - containerRect.top
   ```

2. カーソル下の SVG 座標を求める（viewBox と 1:1 対応）:
   ```
   svgX = offset.x + cursorLocalX
   svgY = offset.y + cursorLocalY
   ```

3. スクロール方向からズーム倍率を算出し新しいセルサイズを計算:
   ```
   ZOOM_FACTOR = 1.1
   factor = deltaY > 0 ? 1 / ZOOM_FACTOR : ZOOM_FACTOR
   newCellSize = clamp(round(cellSize * factor), 16, 256)
   ```

4. 新旧ピッチの比率でカーソル下の SVG 座標を再計算（PADDING = 0, CELL_GAP = 0 前提）:
   ```
   scale = newCellSize / cellSize
   newSvgX = svgX * scale
   newSvgY = svgY * scale
   ```

5. カーソル位置のグリッド座標が移動しないよう offset を補正:
   ```
   newOffset.x = newSvgX - cursorLocalX
   newOffset.y = newSvgY - cursorLocalY
   ```

6. `cellSizeAtom` と `viewportOffsetAtom` を更新

**数学的根拠:**
- ズーム前: カーソルの画面上ピクセル位置 = `svgX - offset.x`
- ズーム後: 同じグリッド座標の SVG 位置 = `svgX * scale`
- 同じ画面位置に見えるには: `newOffset.x = newSvgX - (svgX - offset.x) = svgX * scale - cursorLocalX`

### 2. `viewportAtom` の `GRID_PITCH` 動的化

`syncViewportWithBoundsAtom` のハードコードされた `GRID_PITCH = 60` を、現在の `cellSizeAtom` の値から動的に取得するよう修正する。

```typescript
// 変更前
const GRID_PITCH = 60;
// ...
const dx = (previousBounds.minX - bounds.minX) * GRID_PITCH;

// 変更後
const cellSize = get(cellSizeAtom);
const pitch = cellSize + CELL_GAP;
const dx = (previousBounds.minX - bounds.minX) * pitch;
```

`circuitAtom.ts` から `cellSizeAtom` を import する。循環依存は発生しない（`circuitAtom.ts` は `viewportAtom.ts` を import していない）。

### 3. GridView への統合

GridView コンポーネント内で `useGridZoom` を呼び出し、既存の `containerRef` を渡す。

```typescript
// GridView.tsx 内
const { isDragging, handlers } = useGridDrag();
useGridZoom(containerRef);  // 追加
```

`useGridZoom` はネイティブイベントリスナーで動作するため、JSX 側の変更は不要。

## 変更対象ファイル

### 新規作成

| ファイル | 内容 |
|---|---|
| `src/web/hooks/useGridZoom.ts` | ホイールズーム処理フック |
| `src/tests/web/useGridZoom.spec.tsx` | ズームフックのテスト |

### 変更

| ファイル | 変更内容 |
|---|---|
| `src/web/stores/viewportAtom.ts` | `GRID_PITCH` を `cellSizeAtom` から動的取得、`CELL_GAP` の import 追加 |
| `src/web/components/GridView.tsx` | `useGridZoom` の呼び出し追加 |

## 実装タスク

1. `src/web/hooks/useGridZoom.ts` を新設
   - `useEffect` でネイティブ `wheel` イベントリスナーを登録（`{ passive: false }`）
   - カーソル中心ズームのアルゴリズムを実装
   - セルサイズのクランプ処理（16〜256px）
2. `src/web/stores/viewportAtom.ts` を修正
   - `GRID_PITCH` 定数を削除し、`cellSizeAtom` + `CELL_GAP` から算出するよう変更
3. `src/web/components/GridView.tsx` を修正
   - `useGridZoom(containerRef)` を呼び出し追加
4. テストを追加
   - `useGridZoom` のユニットテスト（ズームイン / ズームアウト / クランプ / offset 補正）
   - `viewportAtom` の既存テストに動的ピッチのケース追加

## 制約・注意事項

- `CELL_GAP` と `PADDING` は引き続き 0 で固定。アルゴリズムは一般化可能だが現時点では簡略化する
- Toolbar の `input[type=number]` によるセルサイズ変更は既存のまま維持（ズーム操作と共存）
- セルサイズの永続化（localStorage 等）はスコープ外
- トラックパッドの場合、`deltaY` が細かい値で連続するため、ズーム速度が自然に調整される（`deltaY` は符号のみ使用し、1ステップ分のズーム倍率を適用）
