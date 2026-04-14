# サブ回路配置モード

## ステータス

- [x] Phase 1: 配置ロジック・データモデル拡張
  - [x] `EditorMode` に `'place-sub'` を追加
  - [x] `placementTargetAtom` の追加
  - [x] `circuitInputAtom` の読み書きをサブ回路の `modules` に対応
  - [x] `parseCircuit` をモジュールポートセルに対応
  - [x] `Circuit` 型にモジュール描画情報を追加
  - [x] `circuitOperations.ts` に `addModule()` / `validateModulePlacement()` 追加
  - [x] テストの作成
- [x] Phase 2: UI コンポーネント・統合
  - [x] Toolbar に Place モードボタンとサブ回路セレクタを追加
  - [x] GridView にモジュールポート・境界の描画を追加
  - [x] `useCellSelection` を配置モードに対応
  - [x] `ErrorPopup` コンポーネントの作成（既存）
  - [x] `CircuitContainer` への統合
  - [x] テストの作成

## 概要

サブ回路定義を親回路（またはネスト先サブ回路）にモジュールとしてインスタンス化するための配置モードを追加する。

### 現状

- サブ回路定義の作成・編集は完了済み（`CircuitListSidebar` からの作成、タブでの編集）
- `WasmModuleInput` 型は WASM 側で定義済みだが、WebUI にモジュールを追加する UI は存在しない
- `circuitInputAtom` のサブ回路読み書きハンドラが `modules` フィールドを無視している
- `parseCircuit` がワイヤのみからセルを抽出しており、モジュールポートが描画されない

### 変更の要旨

1. **配置モード**: 新しいエディタモード `'place-sub'` を追加。Toolbar にサブ回路選択 UI を表示
2. **配置操作**: グリッドのセルクリックで、選択中のサブ回路をモジュールとしてインスタンス化
3. **占有領域**: 配置されたモジュールは、縦 `max(input数, output数)` × 横 2 の長方形を占有
4. **バリデーション**: 配置不可の場合はエラーポップアップを表示
5. **描画拡張**: モジュールポートセルとモジュール境界を GridView に表示

### 配置の動作

```
クリック位置 (px, py) を左上とする:

  入力列 (x=px)       出力列 (x=px+1)
  ┌─────────────────┬─────────────────┐
  │ input[0]        │ output[0]       │  y = py
  │ input[1]        │ output[1]       │  y = py+1
  │ ...             │ ...             │
  │ input[n-1]      │ output[m-1]     │  y = py+h-1
  └─────────────────┴─────────────────┘

  h = max(input数, output数)
  input数 < h の場合、入力列の下部セルは空き
  output数 < h の場合、出力列の下部セルは空き
```

## サブドキュメント

| ドキュメント | 内容 |
|---|---|
| [placement-logic.md](placement-logic.md) | データモデル拡張・配置バリデーション・サービス関数 |
| [ui.md](ui.md) | UI コンポーネント・インタラクション設計 |

## 変更対象ファイル

### 新規作成

```
src/web/
└── components/
    ├── ErrorPopup.tsx             # エラーポップアップ
    └── styles/
        └── errorPopup.scss        # エラーポップアップのスタイル
```

### 変更

```
src/web/
├── types/
│   └── circuit.ts                # EditorMode 拡張、ModuleRect 型追加
├── stores/
│   ├── editorAtom.ts             # placementTargetAtom 追加
│   └── circuitAtom.ts            # サブ回路 modules 読み書き対応
├── services/
│   ├── circuitOperations.ts      # addModule / validateModulePlacement 追加
│   └── circuitParser.ts          # モジュールポートセル対応
├── components/
│   ├── Toolbar.tsx               # Place モードボタン・サブ回路セレクタ
│   ├── GridView.tsx              # モジュールポート・境界描画
│   └── styles/
│       ├── toolbar.scss          # Place モード UI のスタイル
│       └── gridView.scss         # モジュール描画のスタイル
├── containers/
│   └── CircuitContainer.tsx      # 配置ロジック統合
└── hooks/
    └── useCellSelection.ts       # place-sub モード対応
```
