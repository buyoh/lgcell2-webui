# セル選択のバグ修正: Wire未接続セルの選択不可

## ステータス

**未着手**

- [ ] `useCellSelection` の `cellExists` 判定ロジックを修正
- [ ] GridView の `onCellClick` 呼び出しを修正
- [ ] テストの追加・修正

## 概要

### 問題

Wire操作のためにセルを選択する際、既にWire（辺）が関連付けられているセルしか選択できない。Wireが接続されていないグリッド位置をクリックすると、選択がすべてクリアされてしまう。

### 原因

1. `parseCircuit` がワイヤの端点からのみセル (`circuit.cells`) を導出する
2. GridView で各セルの `exists` フラグが `cellSet.has(key)` で判定されるため、Wireに関連しないグリッド位置は `exists = false`
3. `useCellSelection.handleCellClick` は `cellExists === false` の場合に選択をクリアするため、Wire未接続のグリッド位置が選択できない

### あるべき動作

- グリッド上に描画されているすべてのセル（＝rectが表示されている座標）は、Wire接続の有無にかかわらず選択可能であるべき
- 選択クリアは「グリッドの背景（セルではない場所）をクリックした場合」にのみ発動すべき

## 修正方針

### `useCellSelection` の変更

`cellExists` パラメータの意味を再定義する:

- `true`: グリッド上のセル（rect）をクリックした → セル選択として処理
- `false`: グリッドの背景をクリックした → 選択クリア

GridView上に描画されるすべてのグリッド座標は「存在するセル」として扱う。

### GridView の変更

現在、セルの rect の `onClick` で `onCellClick({ x: gx, y: gy }, exists)` を呼んでいるが、 rect がクリックされたということはグリッド上の座標なので、常に `true` を渡すように変更する:

```typescript
// 変更前
onClick={(e) => {
  e.stopPropagation();
  onCellClick({ x: gx, y: gy }, exists);
}}

// 変更後
onClick={(e) => {
  e.stopPropagation();
  onCellClick({ x: gx, y: gy }, true);
}}
```

背景クリックによる選択クリアは、SVG要素自体に `onClick` を追加して実現する:

```typescript
<svg
  onClick={() => onCellClick({ x: 0, y: 0 }, false)}
  ...
>
```

セルの rect の `onClick` では `e.stopPropagation()` を呼んでいるため、SVGの `onClick` はセル以外の背景クリック時のみ発火する。

## 変更対象ファイル

### 変更

```
src/web/
├── components/
│   └── GridView.tsx              # rect の onCellClick 呼び出し修正、SVG 背景クリック追加
```

### テスト

```
src/tests/web/
└── useCellSelection.spec.ts      # Wire未接続セルの選択テスト追加
```

## テスト追加内容

- `positive` モードで Wire未接続のセル（`cellExists=true`）を選択できることを確認
- 2つの Wire未接続セルを選択して Wire が追加されることを確認
- 背景クリック（`cellExists=false`）で選択がクリアされることを確認
