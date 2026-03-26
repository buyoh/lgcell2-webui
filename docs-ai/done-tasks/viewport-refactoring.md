# ビューポート管理のリファクタリング

## ステータス

**完了**

- [x] `GridViewport` 型と `viewportAtom` の追加
- [x] `useGridDrag` の offset を viewportAtom 経由に変更
- [x] GridView から定数・座標変換・bounds 補正ロジックを抽出
- [x] テストの追加・修正

## 進捗メモ

- `src/web/stores/viewportAtom.ts` を追加し、viewport offset と bounds 同期処理を Atom に集約
- `src/web/utils/gridGeometry.ts` を追加し、描画定数と座標変換・可視範囲計算を分離
- `useGridDrag` はドラッグイベント処理のみに責務を限定し、offset の保持を Jotai に移譲
- `GridView` は viewport Atom と geometry utility を利用する形へ整理
- `gridGeometry.spec.ts` と `viewportAtom.spec.ts` を追加し、既存 `useGridDrag.spec.ts` を更新
- `npm test -- --runInBand` で今回追加した viewport 関連テストは通過。既存失敗は `docs-ai/tasks/failing-tests-viewport-refactoring.md` に記録

## 概要

スクロール位置（offset）やグリッド描画に関連する定数・変換ロジック・bounds 変化時の補正処理がGridViewコンポーネントとuseGridDragフックに散在しており、責務が不明確になっている。これらを整理して1箇所に集約する。

## 現状の問題

### 散在している関連値

| 値 | 現在の場所 | 役割 |
|---|---|---|
| `offset` (x, y) | `useGridDrag` (useState) | SVG viewBox のスクロール位置 |
| `adjustOffset()` | `useGridDrag` | bounds変化時にoffsetを補正する関数 |
| `prevBoundsRef` | `GridView` | bounds変化の検出・offset補正のトリガー |
| `CELL_SIZE`, `CELL_GAP`, `PADDING` | `GridView` (モジュールスコープ定数) | 座標変換に使うグリッド定数 |
| `gridToSvg()`, `cellCenter()` | `GridView` (モジュールスコープ関数) | グリッド座標→SVG座標の変換関数 |
| `startGx`, `startGy`, `visibleCols`, `visibleRows` | `GridView` (レンダ内計算) | 可視セル範囲の算出 |

### 問題点

1. **useGridDrag が offset と adjustOffset を管理するが、bounds 補正のロジックは GridView にある**  
   → offset の変更理由が2箇所に分かれており、offset に関する不変条件が把握しにくい

2. **座標変換関数（`gridToSvg`、`cellCenter`）が GridView のモジュールスコープにある**  
   → 他のコンポーネントやフックから再利用不可能（例: 今後セルのツールチップ等を追加する場合）

3. **定数（`CELL_SIZE` 等）が GridView に閉じている**  
   → セルサイズ変更機能（tasks/cell-size-control.md）との統合時に問題になる

## 設計方針

### 1. グリッド定数・座標変換ユーティリティの抽出

`src/web/utils/gridGeometry.ts` を新設し、座標変換関数とグリッド定数を集約する。

```typescript
// グリッド描画の定数
export const CELL_SIZE = 60;
export const CELL_GAP = 0;
export const PADDING = 0;
export const ARROW_OFFSET = CELL_SIZE / 2 + 4;

/** グリッド座標をSVG座標に変換 */
export function gridToSvg(
  gx: number,
  gy: number,
  minX: number,
  minY: number
): { x: number; y: number };

/** グリッド座標からセル中心のSVG座標を取得 */
export function cellCenter(
  gx: number,
  gy: number,
  minX: number,
  minY: number
): { cx: number; cy: number };
```

### 2. viewport Atom の導入

`src/web/stores/viewportAtom.ts` を新設し、ビューポート状態を Jotai Atom で管理する。

```typescript
import { atom } from 'jotai';

/** ビューポートのスクロール位置 */
export interface ViewportOffset {
  x: number;
  y: number;
}

/** ビューポートのスクロール位置を管理する Atom */
export const viewportOffsetAtom = atom<ViewportOffset>({ x: 0, y: 0 });
```

offset を Atom に移すことで：
- `useGridDrag` が useState で管理する必要がなくなる
- bounds 変化時の補正を GridView 外からも行える
- 将来的にキーボードスクロール等の別入力源からも offset を変更できる

### 3. useGridDrag の簡素化

offset の保持を viewportAtom に委譲する。フックはドラッグ操作のイベントハンドリングのみに注力する。

```typescript
export interface UseGridDragResult {
  isDragging: boolean;
  handlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  };
}

export function useGridDrag(): UseGridDragResult;
```

- `offset` と `adjustOffset` を公開インターフェースから削除
- 内部で `useAtom(viewportOffsetAtom)` を使い、ドラッグ中にoffsetを更新

### 4. bounds 変化時の補正

GridView の `useEffect` + `prevBoundsRef` で行っている補正を、`circuitAtom` の派生 Atom として表現する。

`viewportAtom.ts` に bounds 変化監視用の write-only Atom を追加:

```typescript
import { atom } from 'jotai';

/** bounds 変化時にビューポートオフセットを補正する write-only Atom */
export const syncViewportWithBoundsAtom = atom(
  null,
  (get, set, bounds: { minX: number; minY: number }) => {
    // 前回の bounds と比較して差分を offset に加算する
  }
);
```

この Atom を CircuitContainer（または GridView）で bounds 変化時に呼び出す。

## 変更対象ファイル

### 新規作成

```
src/web/
├── utils/
│   └── gridGeometry.ts           # 定数・座標変換ユーティリティ
└── stores/
    └── viewportAtom.ts           # ビューポートオフセットの Atom
```

### 変更

```
src/web/
├── components/
│   └── GridView.tsx              # 定数・関数の import 元変更、prevBoundsRef 削除
├── hooks/
│   └── useGridDrag.ts            # offset 管理を viewportAtom に委譲
```

### テスト

```
src/tests/web/
├── useGridDrag.spec.ts           # offset 関連テストの更新
├── gridGeometry.spec.ts          # 座標変換のテスト（新規）
└── viewportAtom.spec.ts          # Atom のテスト（新規）
```

## 制約・注意事項

- `adjustOffset` を削除し viewportAtom に統一したあと、`useGridDrag` のテストも更新が必要
- 将来のセルサイズ変更機能（`cell-size-control.md`）では `CELL_SIZE` を Atom 化するが、今回は定数のままでよい。ただしユーティリティ関数として切り出しておくことで将来引数化しやすくなる
