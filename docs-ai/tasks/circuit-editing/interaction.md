# インタラクション設計

## エディタモード

ツールバーで排他的に一つのモードを選択する。

### モード一覧

| モード | 説明 | セルクリック時の動作 |
|---|---|---|
| View | 閲覧のみ | なし |
| Positive | Positive Wire を追加 | セルを選択 |
| Negative | Negative Wire を追加 | セルを選択 |
| Delete | Wire を削除 | セルを選択 |

### 拡張性

モードは `EditorMode` 型として定義し、今後のモード追加（コピーペーストなど）に備える。

```typescript
type EditorMode = 'view' | 'positive' | 'negative' | 'delete';
```

新しいモードを追加する場合は、この union 型にリテラルを追加し、対応するロジックを実装する。

## マウス操作

### 右クリックドラッグによるスクロール

現在、左クリックドラッグでスクロールしているが、右クリックドラッグに変更する。

#### 変更内容

- `useGridDrag` の `onMouseDown` で `event.button === 2`（右ボタン）のみドラッグを開始する
- `contextmenu` イベントを `preventDefault()` して右クリックメニューの表示を抑制する
- `mousemove` / `mouseup` のリスナーは変更なし
- カーソル表示:
  - 通常時: デフォルトカーソル（`default`）
  - 右クリックドラッグ中: `grabbing`

#### useGridDrag の変更

```typescript
// 変更前
const onMouseDown = useCallback((event: React.MouseEvent<HTMLElement>) => {
  event.preventDefault();
  // ... ドラッグ開始
}, [offset.x, offset.y]);

// 変更後
const onMouseDown = useCallback((event: React.MouseEvent<HTMLElement>) => {
  if (event.button !== 2) return; // 右クリックのみ
  event.preventDefault();
  // ... ドラッグ開始
}, [offset.x, offset.y]);
```

GridView 側で contextmenu を抑制:

```typescript
<div
  className="grid-view"
  onContextMenu={(e) => e.preventDefault()}
  onMouseDown={handlers.onMouseDown}
>
```

### 左クリックによるセル選択

View モード以外で、セルを左クリックすることでセルを選択する。

#### 動作仕様

1. セルをクリック → そのセルが選択される（最大2つまで）
2. 同じセルを再度クリック → そのセルの選択が解除される
3. 2つ目のセルを選択した時点で Wire 操作が発動し、選択がクリアされる
4. セルが存在しない座標をクリックした場合 → 選択をすべてクリアする
5. View モードではクリックしても何も起きない

#### クリック位置からグリッド座標への変換

SVG 上のクリック位置をグリッド座標に変換する。viewBox によるオフセットを考慮:

```typescript
function svgPointToGrid(
  clientX: number,
  clientY: number,
  svgElement: SVGSVGElement,
  minX: number,
  minY: number
): Pos | null {
  // SVG座標系に変換
  const pt = svgElement.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const svgPt = pt.matrixTransform(svgElement.getScreenCTM()!.inverse());

  // グリッド座標に変換
  const gx = Math.floor((svgPt.x - PADDING) / (CELL_SIZE + CELL_GAP)) + minX;
  const gy = Math.floor((svgPt.y - PADDING) / (CELL_SIZE + CELL_GAP)) + minY;

  return { x: gx, y: gy };
}
```

#### 選択状態の表示

- 選択されたセルは枠線を強調表示する（例: 黄色の太枠 `stroke: #FFD700`, `strokeWidth: 3`）
- 1つ目の選択セル: ソースを示す色（例: 黄色枠）
- 2つ目の選択セル: 操作が即時実行されるため表示は一瞬

## Wire 操作

### Wire 追加（Positive / Negative モード）

2つのセルが選択された時点で自動実行される。

1. 1つ目の選択セル → src（起点）
2. 2つ目の選択セル → dst（終点）
3. モードに応じた kind (`'positive'` or `'negative'`) で Wire を追加
4. 同じ src→dst かつ同じ kind の Wire が既に存在する場合は何もしない
5. 選択をクリアする

#### 回路データの更新

`circuitInputAtom` の `wires` 配列に新しいエントリを追加:

```typescript
const newWire: WasmWireInput = {
  src: [srcCell.x, srcCell.y],
  dst: [dstCell.x, dstCell.y],
  kind: mode,  // 'positive' or 'negative'
};
```

### Wire 削除（Delete モード）

2つのセルが選択された時点で自動実行される。

1. 1つ目の選択セル → src（起点）
2. 2つ目の選択セル → dst（終点）
3. src→dst の Wire が存在する場合、**kind にかかわらず**すべて削除する
4. Wire が存在しない場合は何もしない
5. 選択をクリアする

#### 回路データの更新

`circuitInputAtom` の `wires` 配列から該当エントリをフィルタで除去:

```typescript
const updatedWires = currentWires.filter(
  (w) => !(w.src[0] === src.x && w.src[1] === src.y &&
           w.dst[0] === dst.x && w.dst[1] === dst.y)
);
```

### Wire削除時の孤立セルについて

Wire のみで暗黙的に定義されているセルは、すべての Wire が除去されると消滅する。これは `parseCircuit` がワイヤの端点からセルを導出している現行の動作で自然に処理される。
