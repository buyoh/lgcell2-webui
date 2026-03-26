# グリッドデザイン変更

## ステータス

**未着手**

- [ ] GridView 定数・座標変換の変更
- [ ] GridView SVGビューポートのフルスクリーン化
- [ ] GridView セル描画の変更（罫線スタイル）
- [ ] GridView ワイヤ描画の調整
- [ ] gridView.scss の変更
- [ ] テストの更新

## 概要

GridView のグリッド表示を、隙間のある独立セルから、罫線のように画面全体を埋めるグリッドに変更する。

## 現状

- セルサイズ 60×60px、セル間ギャップ 10px、パディング 20px
- SVG のサイズは回路の `bounds` から計算された固定値
- `.grid-view` は `overflow: auto` で、コンテンツがはみ出た場合スクロール
- セルは `<rect>` で個別に描画し、黒枠 (`stroke`) で囲んでいる

## 変更方針

### 1. グリッドを隙間なく詰める

- `CELL_GAP` を `0` に変更
- `PADDING` を `0` に変更
- セル同士が隣接し、罫線のように境界線が見える状態にする

#### 座標変換（変更後）

```
CELL_SIZE = 60
CELL_GAP = 0
PADDING = 0

sx = (gx - bounds.minX) * CELL_SIZE
sy = (gy - bounds.minY) * CELL_SIZE
```

### 2. 画面全体に表示する

- SVG の `width` / `height` を固定値ではなく、親要素の `100%` にする
- SVG に `viewBox` を設定し、回路データの範囲を表す論理座標を指定する
- `.grid-view` コンテナが Flex で親のスペースを埋める（既に `flex: 1` が設定済み）
- 画面全体にグリッドが広がるようにする

#### viewBox の計算

回路データの bounds に基づいて最小限の viewBox を設定する:

```
viewBox = "0 0 {cols * CELL_SIZE} {rows * CELL_SIZE}"
```

ここで:
- `cols = maxX - minX + 1`
- `rows = maxY - minY + 1`

SVG 要素には `width="100%"` `height="100%"` を設定し、親コンテナいっぱいに広がるようにする。`preserveAspectRatio="xMidYMid meet"` でアスペクト比を維持しつつ中央寄せする。

### 3. セル描画の変更

- セルの `<rect>` の `stroke` はそのまま維持（罫線として機能する）
- `strokeWidth` は 1 のまま
- 隣接セルの枠線が重なって太くならないよう注意（SVG の stroke は要素の中心に描画されるため、隣接する rect の stroke が重なり合い、自然に 1px の罫線に見える）

### 4. ワイヤ描画の調整

- `ARROW_OFFSET` を `CELL_SIZE / 2 + 6` から `CELL_SIZE / 2` に変更（CELL_GAP が 0 になるため、余白分の `+6` が不要）
- ワイヤの開始・終了位置はセル境界のままだが、GAP がなくなるため隣接セル間のワイヤは非常に短くなる。表示上は矢頭が見える程度のスペースを確保する必要がある
- `ARROW_OFFSET` は `CELL_SIZE / 2 + 4` 程度に調整し、セル枠から少し内側で矢頭が終わるようにする

## 変更対象ファイル

### 変更

| ファイル | 変更内容 |
|---|---|
| `src/web/components/GridView.tsx` | 定数変更、viewBox 導入、SVG サイズを 100% に |
| `src/web/components/styles/gridView.scss` | padding 削除、SVG フルサイズ化 |

### テスト

既存の GridView に関する直接的なユニットテストはないため、テストの追加・修正は不要。

## 制約・注意事項

- セルサイズ (`CELL_SIZE`) は `60` のまま変更しない（将来的に可変にする設計は維持）
- ワイヤの矢頭が隣接セルの枠線と重なった場合に見にくくなる可能性がある。`ARROW_OFFSET` を調整して対応する
- `preserveAspectRatio` の設定により、ビューポートのアスペクト比と回路のアスペクト比が異なる場合、余白が生じる。これは許容する
