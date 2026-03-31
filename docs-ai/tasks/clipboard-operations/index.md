# コピー・ペースト・削除操作

## ステータス

**Phase 1 完了**

- [x] Phase 1: CircuitOperations サービスモジュールの作成・統合
- [ ] Phase 2: 矩形セル選択の実装
- [ ] Phase 3: コンテキストメニュー・コピー・ペースト・削除の実装

## 概要

View モードで矩形範囲によるセル選択を行い、右クリックのコンテキストメニューからコピー・ペースト・削除を実行する機能を追加する。

回路編集操作のロジックを `CircuitOperations` サービスモジュールとして集約し、既存の `addWire` / `removeWire` も含めた一貫した操作体系を構築する。

## 現状

- View モードではクリック/ドラッグ操作は存在しない
- 右クリックはドラッグ（パン操作）のみで、コンテキストメニューは未実装
- 回路編集ロジックは `circuitEditor.ts` に `addWire` / `removeWire` のみが存在
- `useCellSelection` フックが `circuitEditor.ts` を直接呼び出し、ロジックがフックに分散している

## 機能仕様

### 矩形範囲選択（View モード）

- 左クリックドラッグで矩形範囲を選択
- Ctrl を押しながらドラッグすると、既存の選択に範囲を追加
- 選択対象はセル。ワイヤは両端点が選択セルに含まれる場合に選択状態となる
- 選択領域は半透明の矩形として描画

### コンテキストメニュー（View モード・ドラッグなし右クリック）

右クリックでドラッグせずにリリースした場合にコンテキストメニューを表示する。メニュー項目:

| 項目 | 英語表記 | 動作 |
|---|---|---|
| コピー | Copy | 選択中のセルとワイヤを記憶 |
| ペースト | Paste | 記憶した内容を左上基準でペースト |
| 削除 | Delete | 選択中のワイヤ（両端が選択セル）を削除 |
| 関連するWireも削除 | Delete with Related Wires | どちらかの端点が選択セルであるワイヤを削除 |

- ペースト時、ペースト先のセルが既存セルと重複する場合は DOM ベースのエラーポップアップを表示する（`alert()` は使用しない）
- コンテキストメニュー項目は選択状態に応じて disabled にする（例: 選択なしで Copy は無効）
- UI テキストはすべて英語

### 右クリックドラッグとの共存

現在右クリックドラッグでパン操作を行っているため、右クリック操作を以下のように分岐する:

- 右クリック mousedown → ドラッグ開始準備（すぐにドラッグモードに入らない）
- mousemove が閾値（5px）を超えた → パンドラッグとして動作
- mousemove が閾値未満で mouseup → コンテキストメニューを表示

## サブドキュメント

| ドキュメント | 内容 |
|---|---|
| [operations.md](operations.md) | CircuitOperations サービスモジュール設計 |
| [selection-and-ui.md](selection-and-ui.md) | 矩形選択・コンテキストメニュー・エラーポップアップ |

## Phase 1: CircuitOperations サービスモジュール

既存の `circuitEditor.ts` を `circuitOperations.ts` にリネームし、既存関数を保持しつつ新しい操作関数を追加する。`useCellSelection` を更新して新モジュールを使用する。

詳細は [operations.md](operations.md) を参照。

## Phase 2: 矩形セル選択

View モードでの矩形ドラッグ選択を実装する。選択状態は `selectionAtom.ts` で管理する。`useRectangleSelection` フックがドラッグ操作を、GridView がオーバーレイ描画を担当する。

詳細は [selection-and-ui.md](selection-and-ui.md) を参照。

## Phase 3: コンテキストメニュー・操作 UI

コンテキストメニューコンポーネント、エラーポップアップコンポーネントを追加し、コピー・ペースト・削除操作を結合する。

詳細は [selection-and-ui.md](selection-and-ui.md) を参照。

## 変更対象ファイル

### 新規作成

```
src/web/
├── services/
│   └── circuitOperations.ts      # 回路操作ロジック統合モジュール
├── stores/
│   └── selectionAtom.ts           # 選択状態・クリップボードの Atom
├── hooks/
│   └── useRectangleSelection.ts   # 矩形ドラッグ選択フック
├── components/
│   ├── ContextMenu.tsx            # 右クリックコンテキストメニュー
│   ├── ErrorPopup.tsx             # エラーポップアップ
│   └── styles/
│       ├── contextMenu.scss       # コンテキストメニューのスタイル
│       └── errorPopup.scss        # エラーポップアップのスタイル
└── types/
    (circuit.ts への型追加)
```

### 変更

```
src/web/
├── services/
│   └── circuitEditor.ts           # circuitOperations.ts にリネーム
├── hooks/
│   ├── useCellSelection.ts        # circuitOperations を使用するよう変更
│   └── useGridDrag.ts             # ドラッグ閾値の導入、コンテキストメニュー対応
├── components/
│   ├── GridView.tsx               # 選択矩形・選択セル/ワイヤの描画
│   └── styles/
│       └── gridView.scss          # 選択領域のスタイル追加
├── containers/
│   └── CircuitContainer.tsx       # 新フック・コンポーネントの統合
└── types/
    └── circuit.ts                 # ClipboardData, SelectionRect 型の追加
```

### テスト

```
src/tests/web/
├── circuitOperations.spec.ts      # 新規: 操作モジュール全体のテスト
├── selectionAtom.spec.ts          # 新規: 選択/クリップボード Atom のテスト
├── useRectangleSelection.spec.ts  # 新規: 矩形選択フックのテスト
├── ContextMenu.spec.tsx           # 新規: コンテキストメニューのテスト
├── ErrorPopup.spec.tsx            # 新規: エラーポップアップのテスト
├── useCellSelection.spec.ts       # 変更: import パス更新
└── circuitEditor.spec.ts          # リネームまたは import 更新
```

## 制約・注意事項

- 既存モード（positive / negative / delete）の動作は変更しない
- 矩形選択は View モードのみで動作する
- 右クリックドラッグ（パン操作）は全モードで引き続き動作する
- ペースト先の衝突判定はセル（ワイヤの端点）の重複で判定する
- クリップボードはアプリケーション内のみ（OS クリップボードは使用しない）
- `circuitEditor.ts` のリネーム時、既存テスト・import を追従させる
- ファイル削除は `.trash/` ディレクトリへ移動する（`rm` コマンドは使わない）
