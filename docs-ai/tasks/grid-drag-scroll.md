# グリッドのドラッグスクロール

## ステータス

**未着手**

- [ ] useGridDrag フック実装
- [ ] GridView にドラッグスクロール統合
- [ ] SVG テキスト選択の防止
- [ ] テストの追加

## 概要

GridView 上でマウスドラッグ（パン操作）によりグリッドをスクロール・移動できるようにする。画面端のセルは見切れる。また、SVG 内のテキストがドラッグ時に選択されてしまう問題を防ぐ。

## 現状

- GridView は `overflow: hidden` の `.grid-view` div 内に固定ピクセルサイズの SVG を配置
- `ResizeObserver` でコンテナサイズを計測し、コンテナを埋めるセル数を算出
- SVG 内の `<text>` 要素がドラッグ操作でテキスト選択されてしまう
- スクロール・パン機能は存在しない

## 変更方針

### 1. ドラッグスクロールの仕組み

SVG の viewBox をオフセットすることでパンを実現する。

- `offset` state (`{ x: number, y: number }`) を管理する（ピクセル単位、SVG 論理座標上の左上位置）
- SVG の `viewBox` を `"offset.x offset.y viewWidth viewHeight"` に設定
- マウスドラッグで `offset` を更新する

#### SVG サイズ

現状 SVG の `width`/`height` はセル数から計算した固定値を使っている。viewBox によるパン方式に変更する:

- SVG 要素は `width="100%"` `height="100%"` に変更し、コンテナいっぱいに広げる
- `viewBox` で表示範囲を制御する
- 描画するセル範囲は viewBox の表示範囲から動的に計算する（画面外のセルは描画しない）

#### viewBox の計算

```
viewBox = `${offset.x} ${offset.y} ${containerSize.width} ${containerSize.height}`
```

`containerSize` は既存の `ResizeObserver` から取得済み。

#### 描画対象セル範囲

viewBox の範囲からグリッド座標を逆算し、画面内に収まるセルのみ描画する（パフォーマンス対策）:

```typescript
const startGx = Math.floor(offset.x / CELL_SIZE) + minX;
const startGy = Math.floor(offset.y / CELL_SIZE) + minY;
const endGx = startGx + Math.ceil(containerSize.width / CELL_SIZE) + 1;
const endGy = startGy + Math.ceil(containerSize.height / CELL_SIZE) + 1;
```

### 2. ドラッグ操作

`mousedown` → `mousemove` → `mouseup` でドラッグを実装する。

#### ドラッグ処理

1. `mousedown`: ドラッグ開始。開始位置 (`startX`, `startY`) と開始時の `offset` を記録
2. `mousemove`: `offset` を `startOffset - (currentPos - startPos)` で更新（ドラッグ方向と逆にスクロール）
3. `mouseup`: ドラッグ終了

#### カスタムフック: `useGridDrag`

ドラッグロジックをカスタムフックに分離する。

**ファイル**: `src/web/hooks/useGridDrag.ts`

```typescript
interface UseGridDragResult {
  offset: { x: number; y: number };
  handlers: {
    onMouseDown: (e: React.MouseEvent) => void;
  };
}
```

- `mousemove` / `mouseup` は `window` に登録する（要素外にドラッグが出ても追従するため）
- cleanup は `useEffect` の返却関数で行う

### 3. テキスト選択の防止

- `.grid-view` の CSS に `user-select: none` を追加
- SVG の `<text>` 要素にアクセスする pointer-events を無効化する必要はない（`user-select: none` で十分）
- ドラッグ中のブラウザデフォルトのドラッグ動作を防ぐため、`mousedown` で `e.preventDefault()` を呼ぶ

### 4. カーソル表示

- 通常時: `cursor: grab`
- ドラッグ中: `cursor: grabbing`
- ドラッグ中フラグをフックから返し、CSS クラスで切り替える

## 変更対象ファイル

### 新規作成

| ファイル | 内容 |
|---|---|
| `src/web/hooks/useGridDrag.ts` | ドラッグスクロールのカスタムフック |

### 変更

| ファイル | 変更内容 |
|---|---|
| `src/web/components/GridView.tsx` | useGridDrag 統合、viewBox 方式、描画範囲の動的計算 |
| `src/web/components/styles/gridView.scss` | `user-select: none`, `cursor: grab/grabbing` |

### テスト

| ファイル | 内容 |
|---|---|
| `src/tests/web/useGridDrag.spec.ts` | useGridDrag フックのユニットテスト |

## 制約・注意事項

- タッチデバイスのサポートは今回のスコープ外。マウス操作のみ対応
- ズーム機能は今回のスコープ外
- offset に上限・下限は設けない（無限スクロール）
- パフォーマンス: 画面外のセルを描画しないことで、大きなオフセットでも描画コストを一定に保つ
