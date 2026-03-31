# 色定義の統合

## ステータス

- [x] `_colors.scss` の作成（SCSS 変数定義）
- [x] `colors.ts` の作成（TSX 用定数）
- [x] 各 SCSS ファイルのハードコード色を変数に置換
- [x] GridView.tsx のインライン色を定数に置換
- [x] テストの確認・修正（71 tests passed）

## 概要

すべての色定義がハードコードで各ファイルに散在しており、保守性が低い。色定義を 1 箇所に集約し、重複・類似色を統合する。

## 現状

### 色定義の散在

色はすべてハードコードされており、SCSS 変数・CSS カスタムプロパティは一切使われていない。以下の 5 ファイルに分散している。

| ファイル | 用途 | 色の数 |
| --- | --- | --- |
| `components/styles/default.scss` | ページ全体のベース | 4 |
| `components/styles/gridView.scss` | グリッドキャンバス | 1 |
| `components/styles/toolbar.scss` | ツールバー UI | 11 |
| `components/styles/executionPanel.scss` | 実行パネル UI | 5 |
| `components/GridView.tsx` | SVG インライン色 | 8 |

### 重複・類似色

| カテゴリ | 現在の値 | 使用箇所 |
| --- | --- | --- |
| 赤 | `#f44336`, `#e74c3c` | toolbar negative / execution reset |
| オレンジ | `#ff9800`, `#f39c12` | toolbar delete / execution pause |
| 白 | `white`, `#fff`, `#FFFFFF` | 複数ファイル |
| ケース不一致 | `#2196f3` / `#2196F3`, `#f44336` / `#F44336` | SCSS (小文字) / TSX (大文字) |

## 設計方針

### ファイル構成

SCSS と TSX の両方で色を使用するため、2 ファイルで管理する。

| ファイル | 用途 | 参照元 |
| --- | --- | --- |
| `src/web/styles/_colors.scss` | SCSS 変数（正規の色定義） | 各 `.scss` ファイルから `@use` |
| `src/web/styles/colors.ts` | TypeScript 定数 | `GridView.tsx` など TSX から `import` |

`_colors.scss` を正規の色定義とし、`colors.ts` は同一の値を TypeScript 定数として提供する。`colors.ts` の先頭に `_colors.scss` との同期を促すコメントを記載する。

### 色の統合

役割や色が近い以下のペアを統合する。

| 統合前 | 統合後 | 理由 |
| --- | --- | --- |
| `#f44336` + `#e74c3c` | `#e74c3c` | 共に「否定・停止・危険」の赤。Flat UI 系に統一 |
| `#ff9800` + `#f39c12` | `#f39c12` | 共に「警告・注意」のオレンジ。Flat UI 系に統一 |
| `white` / `#fff` / `#FFFFFF` | `$white: #ffffff` | 表記ゆれの統一 |
| `#333` / `#333333` | `$text-primary: #333333` | 省略形の統一 |

### SCSS 変数定義

```scss
// === ブランド / プライマリ ===
$primary:              #2c3e50;  // ヘッダー・ツールバー背景
$primary-dark:         #1a252f;  // ツールバー下線
$primary-mid:          #34495e;  // 入力フィールド背景
$primary-border:       #5a6d7e;  // 入力フィールドボーダー

// === サーフェス / 背景 ===
$surface-body:         #f5f5f5;  // ページ背景
$surface-grid:         #f0f0f0;  // グリッドキャンバス背景
$surface-panel:        #ecf0f1;  // パネル背景
$surface-panel-border: #bdc3c7;  // パネルボーダー

// === セマンティックカラー ===
$color-positive:       #2196f3;  // 正（青）：ポジティブワイヤ、ポジティブボタン
$color-negative:       #e74c3c;  // 負（赤）：ネガティブワイヤ、リセット、ネガティブボタン
$color-warning:        #f39c12;  // 警告（オレンジ）：一時停止、削除
$color-success:        #27ae60;  // 成功（緑）：スタート
$color-neutral:        #607d8b;  // 中立（ブルーグレー）：ビューモード

// === テキスト ===
$text-primary:         #333333;  // 本文・セル枠線
$text-secondary:       #666666;  // 座標ラベル
$text-light:           #ecf0f1;  // 暗い背景上のテキスト（= $surface-panel）
$white:                #ffffff;  // 白テキスト・アクティブセル

// === 回路固有 ===
$cell-inactive:        #cccccc;  // 非アクティブセル
$cell-selected:        #ffd700;  // 選択ハイライト（金）

// === 透過 ===
$btn-active-border:    rgba(255, 255, 255, 0.6);
$focus-shadow:         rgba($color-positive, 0.2);
```

### TypeScript 定数定義

GridView.tsx の SVG インライン色で使用する値のみ定義する。

```ts
/**
 * SVG 描画用の色定数。
 * 正規の色定義は _colors.scss を参照。値を変更する場合は両方を同期すること。
 */
export const COLOR = {
  positive:      '#2196f3',
  negative:      '#e74c3c',
  cellActive:    '#ffffff',
  cellInactive:  '#cccccc',
  cellSelected:  '#ffd700',
  cellStroke:    '#333333',
  coordLabel:    '#666666',
} as const;
```

### 各ファイルの変更内容

#### SCSS ファイル

各 SCSS ファイルの先頭に `@use '../styles/colors' as *;`（パスはファイル位置に応じて調整）を追加し、ハードコード値を SCSS 変数に置換する。

**default.scss**

| 変更前 | 変更後 |
| --- | --- |
| `background-color: #f5f5f5` | `background-color: $surface-body` |
| `color: #333` | `color: $text-primary` |
| `background-color: #2c3e50` | `background-color: $primary` |
| `color: white` | `color: $white` |

**gridView.scss**

| 変更前 | 変更後 |
| --- | --- |
| `background-color: #f0f0f0` | `background-color: $surface-grid` |

**toolbar.scss**

| 変更前 | 変更後 |
| --- | --- |
| `background-color: #2c3e50` | `background-color: $primary` |
| `border-bottom: 1px solid #1a252f` | `border-bottom: 1px solid $primary-dark` |
| `color: #ecf0f1` | `color: $text-light` |
| `color: #fff` | `color: $white` |
| `rgba(255, 255, 255, 0.6)` | `$btn-active-border` |
| `background-color: #2196f3` | `background-color: $color-positive` |
| `background-color: #f44336` | `background-color: $color-negative` |
| `background-color: #ff9800` | `background-color: $color-warning` |
| `background-color: #607d8b` | `background-color: $color-neutral` |
| `background-color: #34495e` | `background-color: $primary-mid` |
| `border: 1px solid #5a6d7e` | `border: 1px solid $primary-border` |
| `color: #ecf0f1` | `color: $text-light` |
| `border-color: #2196f3` | `border-color: $color-positive` |
| `rgba(33, 150, 243, 0.2)` | `$focus-shadow` |

**executionPanel.scss**

| 変更前 | 変更後 |
| --- | --- |
| `background-color: #ecf0f1` | `background-color: $surface-panel` |
| `border-top: 1px solid #bdc3c7` | `border-top: 1px solid $surface-panel-border` |
| `color: #2c3e50` | `color: $primary` |
| `color: #fff` | `color: $white` |
| `background-color: #27ae60` | `background-color: $color-success` |
| `background-color: #f39c12` | `background-color: $color-warning` |
| `background-color: #e74c3c` | `background-color: $color-negative` |

#### GridView.tsx

`import { COLOR } from '../styles/colors';` を追加し、インラインの色文字列を定数に置換する。

| 変更前 | 変更後 |
| --- | --- |
| `fill="#2196F3"` (positive arrow) | `fill={COLOR.positive}` |
| `fill="#F44336"` (negative arrow) | `fill={COLOR.negative}` |
| `'#FFFFFF'` (active cell fill) | `COLOR.cellActive` |
| `'#CCCCCC'` (inactive cell fill) | `COLOR.cellInactive` |
| `'#FFD700'` (selected stroke) | `COLOR.cellSelected` |
| `'#333333'` (default stroke) | `COLOR.cellStroke` |
| `fill="#666666"` (coord label) | `fill={COLOR.coordLabel}` |
| `'#2196F3'` / `'#F44336'` (wire color) | `COLOR.positive` / `COLOR.negative` |

注意: SVG の `fill` / `stroke` プレゼンテーション属性に変数を使う場合、`fill={COLOR.positive}` のように JSX 式に変更する。既に JSX 式になっている箇所は文字列リテラルを定数に置換するだけでよい。

## 変更対象ファイル

```
src/web/
├── styles/
│   ├── _colors.scss            (新規) SCSS 変数定義
│   └── colors.ts               (新規) TypeScript 色定数
├── components/
│   ├── GridView.tsx             (修正) インライン色を定数に置換
│   └── styles/
│       ├── default.scss         (修正) 変数に置換
│       ├── gridView.scss        (修正) 変数に置換
│       ├── toolbar.scss         (修正) 変数に置換
│       └── executionPanel.scss  (修正) 変数に置換
```

テストファイルに色のハードコードがある場合は `colors.ts` からインポートするよう修正する。
