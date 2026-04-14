# GridView SVG ビューポートが正方形になる問題の修正

**重要度: medium**

## 問題点

画面幅を狭めて縦長にすると、GridView の SVG 領域が正方形のままとなり、画面下部に隙間ができる。

## 原因

CSS レイアウトの連鎖における高さ伝播の欠落が原因。

### レイアウト階層

```
.circuit-container__editor       (display: flex; flex-direction: column)
  └── .circuit-container__grid-area  (flex: 1; overflow: hidden; position: relative)
        └── <PaneAtomsContext.Provider>  (React Provider、DOM ノードなし)
              └── .grid-view             (flex: 1; overflow: hidden)
                    └── <svg width="100%" height="100%" viewBox="...">
```

### 問題の詳細

1. `.circuit-container__grid-area` は親 flex コンテナ（`__editor`）の子として `flex: 1` で正しく高さを持つ
2. しかし `__grid-area` 自身は `display: flex` を持たないため、通常のブロックレイアウト
3. `.grid-view` は `flex: 1` を指定しているが、親がフレックスコンテナでないため**無効**
4. `.grid-view` は `height` 未指定のため `height: auto`（内容依存）
5. SVG の `height="100%"` は親の高さが `auto` のため、viewBox のアスペクト比から高さを決定
6. 初回レンダリング時 `containerSize` は `{width:0, height:0}` → `viewBox="0 0 1 1"`（正方形）
7. SVG が正方形にレンダリングされ、`.grid-view` の高さも正方形に確定
8. ResizeObserver が `.grid-view` を測定 → `{width: X, height: X}`（正方形）→ viewBox も正方形
9. 循環依存により**正方形で安定**してしまう

## 解決策

`.grid-view` に明示的なサイズ指定を追加し、親要素のスペースを正しく埋めるようにする。

### 修正内容

**`src/web/components/styles/gridView.scss`** の `.grid-view` に `width: 100%; height: 100%;` を追加する。

```scss
.grid-view {
  flex: 1;
  width: 100%;        /* 追加 */
  height: 100%;       /* 追加 */
  background-color: $surface-grid;
  overflow: hidden;
  user-select: none;
  cursor: default;
  // ...
}
```

これにより `.grid-view` は親 `.circuit-container__grid-area` の 100% サイズを占有する。
`overflow: hidden` により内容がはみ出すことはない。

ResizeObserver は `.grid-view` の `contentRect` を測定するため、
内容ではなく親から継承した正しいサイズが `containerSize` に反映される。

### 代替案

- `.circuit-container__grid-area` に `display: flex` を追加し、`.grid-view` の `flex: 1` を活かす
  - こちらも正しく動作するが、`.grid-view` 側を自己完結させる方がシンプル

## 影響範囲

- `src/web/components/styles/gridView.scss`（`.grid-view` クラス）
- 表示の変更のみ。ロジック・状態管理への影響なし

## テスト

- CSS のみの変更のため jsdom 環境ではレイアウトの検証不可。ブラウザで目視確認が必要
- 既存テスト 22 スイート / 205 テスト全パス確認済み

## 進捗

- [x] 原因調査・設計
- [x] `gridView.scss` に `width: 100%; height: 100%;` 追加
- [x] 全テストパス確認（22 suites / 205 tests passed）
